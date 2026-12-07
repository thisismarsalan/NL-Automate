"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ClipboardEvent as ReactClipboardEvent, DragEvent as ReactDragEvent } from "react";

import {
  DEFAULT_HERO,
  DEFAULT_SECTION,
} from "@/lib/banners/types";
import type { BannerTheme, BannerThemeOverrides, CampaignIssue, HeroMode, HeroTextSide, Product } from "@/lib/banners/types";
import { getTheme, THEMES } from "@/lib/banners/themes";
import {
  detectSheetMode,
  guessCampaignColumns,
  guessColumns,
  isSupportedSpreadsheet,
  parseSpreadsheet,
  toIssues,
  toProducts,
} from "@/lib/banners/excel";
import type {
  CampaignColumnMap,
  ColumnMap,
  ParsedSheet,
  SheetMode,
} from "@/lib/banners/excel";
import { buildBannerSet } from "@/lib/banners/assemble";
import { DEFAULT_HERO_PHOTO_STYLE } from "@/lib/banners/svg";
import type { HeroPhotoStyle } from "@/lib/banners/svg";
import type { BannerSpec } from "@/lib/banners/assemble";
import { suggestHeroPrompt } from "@/lib/banners/hero-prompt";
import { parseNewsletterPdf } from "@/lib/banners/newsletter-pdf";
import { SAMPLE_PRODUCTS } from "@/lib/banners/sample";
import {
  buildZip,
  downloadBlob,
  downloadText,
  inlineSvgAssets,
  svgToPngBlob,
} from "@/lib/banners/export";
import { Badge, Button, Card, CardHeader } from "@/components/ui";
import { useSupabaseAuth } from "@/components/auth/SupabaseGate";
import { getSupabaseClient } from "@/lib/supabase/client";

const EMPTY_CAMPAIGN_MAP: CampaignColumnMap = {
  date: "",
  day: "",
  heading: "",
  content: "",
  high: "",
  low: "",
};

const MAX_HERO_IMAGE_BYTES = 8 * 1024 * 1024;
const MAX_HERO_REFERENCE_IMAGES = 3;
const MAX_HERO_REFERENCE_BYTES = 600 * 1024;
const FONT_OPTIONS = [
  { name: "Playfair Display", value: "'Playfair Display', Georgia, 'Times New Roman', serif" },
  { name: "Georgia", value: "Georgia, 'Times New Roman', serif" },
  { name: "Times New Roman", value: "'Times New Roman', Times, serif" },
  { name: "Poppins", value: "Poppins, 'Segoe UI', Helvetica, Arial, sans-serif" },
  { name: "Arial", value: "Arial, Helvetica, sans-serif" },
  { name: "Trebuchet MS", value: "'Trebuchet MS', Arial, sans-serif" },
  { name: "Verdana", value: "Verdana, Arial, sans-serif" },
];

interface HeroReferenceImage {
  id: string;
  name: string;
  mimeType: string;
  dataUrl: string;
}

interface BannerPriceSet {
  id: string;
  title: string;
  products: Product[];
}

interface CustomBannerTemplate {
  id: string;
  name: string;
  baseThemeId: string;
  themeOverrides: BannerThemeOverrides;
  designImage: string;
}

const CUSTOM_TEMPLATES_STORAGE_KEY = "nl-automate.custom-banner-templates.v1";
const MAX_CUSTOM_TEMPLATE_IMAGE_BYTES = 850 * 1024;
const MAX_CUSTOM_TEMPLATES = 8;

function readAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error("Could not read file"));
    reader.readAsDataURL(blob);
  });
}

async function prepareCustomTemplateImage(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("Choose an image file for the template.");
  if (file.size > 12 * 1024 * 1024) throw new Error("Template image must be 12 MB or smaller before compression.");
  const bitmap = await createImageBitmap(file);
  let scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  let blob: Blob | null = null;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) break;
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.76));
    if (blob && blob.size <= MAX_CUSTOM_TEMPLATE_IMAGE_BYTES) break;
    scale *= 0.75;
  }
  bitmap.close();
  if (!blob || blob.size > MAX_CUSTOM_TEMPLATE_IMAGE_BYTES) throw new Error("Template image could not be compressed under 850 KB.");
  return readAsDataUrl(blob);
}

async function prepareHeroReference(file: File): Promise<HeroReferenceImage> {
  if (!file.type.startsWith("image/")) throw new Error(`${file.name} is not an image.`);
  if (file.size > MAX_HERO_IMAGE_BYTES) throw new Error(`${file.name} is larger than 8 MB.`);
  const bitmap = await createImageBitmap(file);
  let scale = Math.min(1, 1024 / Math.max(bitmap.width, bitmap.height));
  let blob: Blob | null = null;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) break;
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.78));
    if (blob && blob.size <= MAX_HERO_REFERENCE_BYTES) break;
    scale *= 0.75;
  }
  bitmap.close();
  if (!blob || blob.size > MAX_HERO_REFERENCE_BYTES) throw new Error(`${file.name} could not be compressed under 600 KB.`);
  return { id: crypto.randomUUID(), name: file.name || "Reference image", mimeType: "image/jpeg", dataUrl: await readAsDataUrl(blob) };
}

function shortLink(url: string): string {
  try {
    const parsed = new URL(url);
    return parsed.pathname.split("/").filter(Boolean).slice(-1)[0] ?? parsed.hostname;
  } catch {
    return url;
  }
}

export function BannerStudio() {
  const auth = useSupabaseAuth();
  const supabase = useMemo(() => getSupabaseClient(), []);
  const fileRef = useRef<HTMLInputElement>(null);
  const heroFileRef = useRef<HTMLInputElement>(null);
  const heroReferencesFileRef = useRef<HTMLInputElement>(null);

  const [sheet, setSheet] = useState<ParsedSheet | null>(null);
  const [headers, setHeaders] = useState<string[]>([]);
  const [rows, setRows] = useState<ParsedSheet["rows"]>([]);
  const [mode, setMode] = useState<SheetMode>("products");

  const [map, setMap] = useState<ColumnMap>({ name: "", price: "", image: "", link: "" });
  const [campaignMap, setCampaignMap] = useState<CampaignColumnMap>(EMPTY_CAMPAIGN_MAP);
  const [selectedIssue, setSelectedIssue] = useState<string | null>(null);
  const [resolving, setResolving] = useState(false);
  const [resolveSummary, setResolveSummary] = useState<{ ok: number; failed: number } | null>(null);

  const [products, setProducts] = useState<Product[]>([]);
  const [priceSets, setPriceSets] = useState<BannerPriceSet[] | null>(null);
  const [pricePdfName, setPricePdfName] = useState<string | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);

  const [themeId, setThemeId] = useState<string>(THEMES[0].id);
  const [selectedTemplateIds, setSelectedTemplateIds] = useState<string[]>([THEMES[0].id]);
  const [customTemplates, setCustomTemplates] = useState<CustomBannerTemplate[]>([]);
  const [customTemplatesReady, setCustomTemplatesReady] = useState(false);
  const [themeOverrides, setThemeOverrides] = useState<BannerThemeOverrides>({});
  const [heroMode, setHeroMode] = useState<HeroMode>("collage");
  const [hero, setHero] = useState({ ...DEFAULT_HERO });
  const [heroImage, setHeroImage] = useState("");
  const [heroImageGenerated, setHeroImageGenerated] = useState(false);
  const [heroGenerationError, setHeroGenerationError] = useState("");
  const [heroReferences, setHeroReferences] = useState<HeroReferenceImage[]>([]);
  const [heroReferencesDragging, setHeroReferencesDragging] = useState(false);
  const [heroTextSide, setHeroTextSide] = useState<HeroTextSide>("right");
  const [heroPhotoStyle, setHeroPhotoStyle] = useState<HeroPhotoStyle>({ ...DEFAULT_HERO_PHOTO_STYLE });
  const [heroPrompt, setHeroPrompt] = useState("");
  const [aiConfigured, setAiConfigured] = useState<boolean | null>(null);
  const [aiBusy, setAiBusy] = useState(false);

  const [includeSection, setIncludeSection] = useState(false);
  const [sectionsText, setSectionsText] = useState(DEFAULT_SECTION.text);

  const [busy, setBusy] = useState<string | null>(null);
  const [folderExportFormat, setFolderExportFormat] = useState<"svg" | "png">("png");
  const [notice, setNotice] = useState<string | null>(null);

  const activeTemplateId = selectedTemplateIds[0] ?? themeId;
  const activeCustomTemplate = customTemplates.find((template) => template.id === activeTemplateId);
  const activeBaseThemeId = activeCustomTemplate?.baseThemeId ?? themeId;
  const activeThemeOverrides = activeCustomTemplate?.themeOverrides ?? themeOverrides;
  const baseTheme: BannerTheme = getTheme(activeBaseThemeId);
  const theme: BannerTheme = useMemo(() => ({ ...baseTheme, ...activeThemeOverrides }), [baseTheme, activeThemeOverrides]);

  const flash = useCallback((message: string) => {
    setNotice(message);
    window.setTimeout(() => setNotice(null), 4000);
  }, []);

  useEffect(() => {
    if (auth?.user.id) return;
    const timeoutId = window.setTimeout(() => {
      try {
        const raw = localStorage.getItem(CUSTOM_TEMPLATES_STORAGE_KEY);
        const saved = raw ? JSON.parse(raw) as CustomBannerTemplate[] : [];
        const templates = Array.isArray(saved)
          ? saved.filter((item) => item && typeof item.id === "string" && typeof item.name === "string" && typeof item.designImage === "string" && THEMES.some((preset) => preset.id === item.baseThemeId)).slice(0, MAX_CUSTOM_TEMPLATES)
          : [];
        setCustomTemplates(templates);
      } catch {
        setCustomTemplates([]);
        setNotice("Saved browser templates could not be read; you can still create new templates.");
      } finally {
        setCustomTemplatesReady(true);
      }
    }, 0);
    return () => window.clearTimeout(timeoutId);
  }, [auth?.user.id]);

  useEffect(() => {
    if (!supabase || !auth?.user.id) return;
    let cancelled = false;
    let loadSucceeded = false;
    const loadTemplates = async () => {
      try {
        const { data, error } = await supabase.from("banner_templates")
          .select("id,name,base_theme_id,theme_overrides,design_image_data_url")
          .eq("owner_id", auth.user.id)
          .order("updated_at", { ascending: false });
        if (error) throw error;
        let templates: CustomBannerTemplate[] = (data ?? []).map((row) => ({
          id: row.id,
          name: row.name,
          baseThemeId: row.base_theme_id,
          themeOverrides: row.theme_overrides as BannerThemeOverrides,
          designImage: row.design_image_data_url,
        }));
        if (!templates.length) {
          try {
            const raw = localStorage.getItem(CUSTOM_TEMPLATES_STORAGE_KEY);
            const legacy = raw ? JSON.parse(raw) as CustomBannerTemplate[] : [];
            if (Array.isArray(legacy) && legacy.length) {
              templates = legacy.filter((item) => item && typeof item.name === "string" && typeof item.designImage === "string" && THEMES.some((preset) => preset.id === item.baseThemeId)).slice(0, MAX_CUSTOM_TEMPLATES).map((item) => ({ ...item, id: crypto.randomUUID() }));
              const { error: migrationError } = await supabase.from("banner_templates").insert(templates.map((item) => ({
                id: item.id,
                owner_id: auth.user.id,
                name: item.name || "My design",
                base_theme_id: item.baseThemeId,
                theme_overrides: item.themeOverrides ?? {},
                design_image_data_url: item.designImage,
              })));
              if (migrationError) throw migrationError;
              localStorage.removeItem(CUSTOM_TEMPLATES_STORAGE_KEY);
            }
          } catch (migrationError) {
            if (!cancelled) setNotice(migrationError instanceof Error ? `Could not migrate local templates: ${migrationError.message}` : "Could not migrate local templates.");
          }
        }
        if (!cancelled) setCustomTemplates(templates);
        loadSucceeded = true;
      } catch (error) {
        if (!cancelled) setNotice(error instanceof Error ? `Could not load Supabase templates: ${error.message}` : "Could not load Supabase templates.");
      } finally {
        if (!cancelled && loadSucceeded) setCustomTemplatesReady(true);
      }
    };
    void loadTemplates();
    return () => { cancelled = true; };
  }, [supabase, auth?.user.id]);

  useEffect(() => {
    if (!customTemplatesReady || !supabase || !auth?.user.id) return;
    const timeoutId = window.setTimeout(() => {
      const rows = customTemplates.map((item) => ({
        id: item.id,
        owner_id: auth.user.id,
        name: item.name.trim() || "My design",
        base_theme_id: item.baseThemeId,
        theme_overrides: item.themeOverrides,
        design_image_data_url: item.designImage,
      }));
      void (async () => {
        try {
          if (rows.length) {
            const { error } = await supabase.from("banner_templates").upsert(rows, { onConflict: "id" });
            if (error) throw error;
          }
          let deletion = supabase.from("banner_templates").delete().eq("owner_id", auth.user.id);
          if (rows.length) deletion = deletion.not("id", "in", `(${rows.map((row) => row.id).join(",")})`);
          const { error: deleteError } = await deletion;
          if (deleteError) throw deleteError;
        } catch (error) {
          setNotice(error instanceof Error ? `Supabase template save failed: ${error.message}` : "Supabase template save failed.");
        }
      })();
    }, 500);
    return () => window.clearTimeout(timeoutId);
  }, [customTemplates, customTemplatesReady, supabase, auth?.user.id]);

  useEffect(() => {
    if (!customTemplatesReady || auth?.user.id) return;
    const timeoutId = window.setTimeout(() => {
      try {
        localStorage.setItem(CUSTOM_TEMPLATES_STORAGE_KEY, JSON.stringify(customTemplates));
      } catch {
        setNotice("Browser storage is full; custom template changes could not be saved.");
      }
    }, 300);
    return () => window.clearTimeout(timeoutId);
  }, [customTemplates, customTemplatesReady, auth?.user.id]);

  const updateActiveTemplateOverrides = useCallback((patch: BannerThemeOverrides) => {
    if (activeCustomTemplate) {
      setCustomTemplates((current) => current.map((template) => template.id === activeCustomTemplate.id
        ? { ...template, themeOverrides: { ...template.themeOverrides, ...patch } }
        : template));
    } else {
      setThemeOverrides((current) => ({ ...current, ...patch }));
    }
  }, [activeCustomTemplate]);

  const addCustomTemplate = useCallback(async (file: File | null) => {
    if (!file) return;
    if (customTemplates.length >= MAX_CUSTOM_TEMPLATES) {
      flash(`You can save up to ${MAX_CUSTOM_TEMPLATES} custom templates in this browser.`);
      return;
    }
    try {
      const designImage = await prepareCustomTemplateImage(file);
      const id = crypto.randomUUID();
      const name = file.name.replace(/\.[^.]+$/, "").slice(0, 40) || "My design";
      const template: CustomBannerTemplate = { id, name, baseThemeId: activeBaseThemeId, themeOverrides: { ...activeThemeOverrides }, designImage };
      setCustomTemplates((current) => [...current, template]);
      setSelectedTemplateIds([id]);
      setThemeId(template.baseThemeId);
      setHeroMode("photo");
      flash("Custom design saved to your template library. Edit its name, colors, and fonts here.");
    } catch (error) {
      flash(error instanceof Error ? error.message : "Could not add this template image.");
    }
  }, [activeBaseThemeId, activeThemeOverrides, customTemplates.length, flash]);

  // Ask the server once whether AI generation is available, so the button can say so up front.
  useEffect(() => {
    let cancelled = false;
    fetch("/api/hero-image")
      .then((r) => r.json())
      .then((d: { configured?: boolean }) => {
        if (!cancelled) setAiConfigured(Boolean(d?.configured));
      })
      .catch(() => {
        if (!cancelled) setAiConfigured(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const issues = useMemo(() => toIssues(rows, campaignMap), [rows, campaignMap]);

  const resetIssue = useCallback(() => {
    setSelectedIssue(null);
    setResolveSummary(null);
  }, []);

  const clearUploadedFile = useCallback(() => {
    setSheet(null);
    setHeaders([]);
    setRows([]);
    setMap({ name: "", price: "", image: "", link: "" });
    setCampaignMap(EMPTY_CAMPAIGN_MAP);
    setMode("products");
    setProducts([]);
    setPriceSets(null);
    setPricePdfName(null);
    setParseError(null);
    setHeroImage("");
    setHeroReferences([]);
    setHeroMode("collage");
    setResolveSummary(null);
    resetIssue();
    if (fileRef.current) fileRef.current.value = "";
  }, [resetIssue]);

  const onFile = useCallback(
    async (file: File | undefined | null) => {
      if (!file) return;
      clearUploadedFile();

      if (file.name.toLowerCase().endsWith(".pdf")) {
        setResolving(true);
        try {
          const parsed = await parseNewsletterPdf(file);
          const sets: BannerPriceSet[] = [
            { id: "high-usd", title: "1 · High Price · USD", products: parsed.highUsd },
            { id: "high-pkr", title: "2 · High Price · PKR", products: parsed.highPkr },
            { id: "low-usd", title: "3 · Low Price · USD", products: parsed.lowUsd },
            { id: "low-pkr", title: "4 · Low Price · PKR", products: parsed.lowPkr },
          ];
          setParseError(null);
          setPriceSets(sets);
          setPricePdfName(file.name);
          setSheet(null);
          setHeaders([]);
          setRows([]);
          setMode("products");
          setProducts([...parsed.highUsd, ...parsed.lowUsd]);
          resetIssue();
          setHeroImage("");
          setHeroReferences([]);
          setHeroMode("collage");
          flash(`Loaded ${sets.reduce((total, set) => total + set.products.length, 0)} products across four price sets`);
        } catch (error) {
          setParseError(error instanceof Error ? error.message : "Could not read product data from this PDF.");
        } finally {
          setResolving(false);
        }
        return;
      }

      if (!isSupportedSpreadsheet(file.name)) {
        setParseError(
          `"${file.name}" is not a supported file. Upload a newsletter PDF or .xlsx, .xls, .csv or .ods spreadsheet.`
        );
        return;
      }

      try {
        const parsed = await parseSpreadsheet(file);
        if (parsed.rows.length === 0) {
          setParseError("That sheet has no data rows.");
          return;
        }
        const detected = detectSheetMode(parsed.headers);
        setSheet(parsed);
        setHeaders(parsed.headers);
        setRows(parsed.rows);
        setMode(detected);
        setMap(guessColumns(parsed.headers));
        setCampaignMap(guessCampaignColumns(parsed.headers));
        setProducts([]);
        setPriceSets(null);
        setPricePdfName(null);
        resetIssue();
        setHeroImage("");
        setHeroReferences([]);
      } catch (error) {
        setParseError(
          error instanceof Error ? error.message : "Could not read that file."
        );
      }
    },
    [clearUploadedFile, flash, resetIssue]
  );

  const applyMapping = useCallback(async () => {
    const next = toProducts(rows, map);
    if (next.length === 0) {
      setParseError("No usable rows — check the product-link, name, or image columns.");
      return;
    }

    setParseError(null);
    setResolveSummary(null);
    const links = Array.from(new Set(next.map((product) => product.link).filter(Boolean)));

    if (links.length === 0) {
      setProducts(next);
      flash(`Loaded ${next.length} products from “${sheet?.sheetName ?? "sheet"}”`);
      return;
    }

    setResolving(true);
    try {
      const resolvedByUrl = new Map<
        string,
        { ok: boolean; product?: Product; error?: string }
      >();

      // The resolver accepts up to 40 product links per request.
      for (let start = 0; start < links.length; start += 40) {
        const batch = links.slice(start, start + 40);
        const response = await fetch("/api/products/resolve", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ urls: batch }),
        });
        const data = (await response.json()) as {
          resolved?: Array<{ url: string; ok: boolean; product?: Product; error?: string }>;
          error?: string;
        };
        if (!response.ok || !data.resolved) {
          throw new Error(data.error ?? `Resolver answered ${response.status}`);
        }
        for (const result of data.resolved) resolvedByUrl.set(result.url, result);
      }

      const okLinks = new Set<string>();
      const failedLinks = new Set<string>();
      const hydrated = next.map((product) => {
        const resolved = resolvedByUrl.get(product.link);
        if (resolved?.ok && resolved.product) {
          okLinks.add(product.link);
          return {
            ...resolved.product,
            id: product.id,
            name:
              product.name === "Untitled product" ||
              product.name === product.link ||
              /^https?:\/\//i.test(product.name)
                ? resolved.product.name
                : product.name,
            price: product.price || resolved.product.price,
            imageUrl: product.imageUrl || resolved.product.imageUrl,
            link: resolved.product.link || product.link,
            inBody: product.inBody,
            inHero: product.inHero,
            source: product.source,
          };
        }
        if (resolved && !resolved.ok) {
          failedLinks.add(product.link);
          return {
            ...product,
            note: `${resolved.error ?? "Could not resolve product"} — ${shortLink(product.link)}`,
          };
        }
        return product;
      });

      const ok = okLinks.size;
      const failed = failedLinks.size;
      setProducts(hydrated);
      setResolveSummary({ ok, failed });
      flash(
        failed
          ? `Loaded ${ok}/${links.length} product links — unresolved rows are marked below.`
          : `Loaded ${hydrated.length} products with store details from “${sheet?.sheetName ?? "sheet"}”`
      );
    } catch (error) {
      setProducts(next);
      setParseError(
        error instanceof Error
          ? `Could not fetch product details: ${error.message}`
          : "Could not fetch product details from the links."
      );
    } finally {
      setResolving(false);
    }
  }, [rows, map, sheet, flash]);

  /** Resolves every High + Low link of one issue through the store, then lays the issue out. */
  const loadIssue = useCallback(
    async (issue: CampaignIssue) => {
      setResolving(true);
      setParseError(null);
      const links = [...issue.highLinks, ...issue.lowLinks];

      try {
        const response = await fetch("/api/products/resolve", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ urls: links }),
        });
        const data = (await response.json()) as {
          resolved?: Array<{ url: string; ok: boolean; product?: Product; error?: string }>;
          error?: string;
        };
        if (!response.ok || !data.resolved) {
          throw new Error(data.error ?? `Resolver answered ${response.status}`);
        }

        const next: Product[] = data.resolved.map((entry, index) => {
          const source: Product["source"] = index < issue.highLinks.length ? "high" : "low";
          if (entry.ok && entry.product) {
            return { ...entry.product, id: `${entry.product.id}-${index}`, source };
          }
          return {
            id: `unresolved-${index}`,
            name: "Unresolved link",
            price: "",
            imageUrl: "",
            link: entry.url,
            inBody: source === "high",
            inHero: false,
            source,
            note: `${entry.error ?? "Could not resolve"} — ${shortLink(entry.url)}`,
          };
        });

        const okCount = data.resolved.filter((r) => r.ok).length;
        setProducts(next);
        setResolveSummary({ ok: okCount, failed: data.resolved.length - okCount });
        setSelectedIssue(issue.id);
        if (issue.heading) setHero((h) => ({ ...h, headline: issue.heading }));
        setSectionsText(issue.steps.length ? issue.steps.join("\n") : DEFAULT_SECTION.text);
        setIncludeSection(issue.steps.length > 0);
        setHeroMode("photo");
        setHeroPrompt(suggestHeroPrompt(issue.heading || hero.headline, theme, heroTextSide));
        flash(
          okCount === data.resolved.length
            ? `Resolved ${okCount} products for ${issue.date || "this issue"}`
            : `Resolved ${okCount}/${data.resolved.length} — ${data.resolved.length - okCount} link(s) need attention`
        );
      } catch (error) {
        setParseError(error instanceof Error ? error.message : "Could not resolve the links.");
      } finally {
        setResolving(false);
      }
    },
    [flash, hero.headline, heroTextSide, theme]
  );

  const patchProduct = useCallback((id: string, patch: Partial<Product>) => {
    setProducts((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  }, []);

  /** Patches a product wherever it lives — manual list or a price set. */
  const patchBannerProduct = useCallback((id: string, patch: Partial<Product>) => {
    setProducts((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
    setPriceSets((prev) =>
      prev
        ? prev.map((set) => ({
            ...set,
            products: set.products.map((p) => (p.id === id ? { ...p, ...patch } : p)),
          }))
        : prev
    );
  }, []);

  /** Swaps a body banner with its neighbour (body order only — spares stay put). */
  const moveProduct = useCallback((id: string, direction: -1 | 1) => {
    setProducts((prev) => {
      const bodyIds = prev.filter((p) => p.inBody).map((p) => p.id);
      const position = bodyIds.indexOf(id);
      const target = position + direction;
      if (position === -1 || target < 0 || target >= bodyIds.length) return prev;
      const a = bodyIds[position];
      const b = bodyIds[target];
      return prev.map((p) => (p.id === a ? prev.find((x) => x.id === b)! : p.id === b ? prev.find((x) => x.id === a)! : p));
    });
  }, []);

  const onHeroFile = useCallback(
    async (file: File | null | undefined) => {
      if (!file) return;
      if (!file.type.startsWith("image/")) {
        flash("Please choose an image file (JPG, PNG or WEBP).");
        return;
      }
      if (file.size > MAX_HERO_IMAGE_BYTES) {
        flash("Hero image must be under 8 MB.");
        return;
      }
      try {
        setHeroImage(await readAsDataUrl(file));
        setHeroImageGenerated(false);
        setHeroGenerationError("");
        setHeroMode("photo");
        flash("Hero image set");
      } catch {
        flash("Could not read that image.");
      }
    },
    [flash]
  );

  const addHeroReferences = useCallback(async (files: File[]) => {
    const capacity = MAX_HERO_REFERENCE_IMAGES - heroReferences.length;
    if (capacity <= 0) {
      flash(`Use up to ${MAX_HERO_REFERENCE_IMAGES} reference images at a time.`);
      return;
    }
    const accepted = files.slice(0, capacity);
    const prepared: HeroReferenceImage[] = [];
    for (const file of accepted) {
      try {
        prepared.push(await prepareHeroReference(file));
      } catch (error) {
        flash(error instanceof Error ? error.message : `Could not read ${file.name}.`);
      }
    }
    if (prepared.length) {
      setHeroReferences((current) => [...current, ...prepared].slice(0, MAX_HERO_REFERENCE_IMAGES));
      setHeroMode("photo");
      flash(`${prepared.length} reference image${prepared.length === 1 ? "" : "s"} added to the prompt`);
    }
    if (files.length > capacity) flash(`Only ${MAX_HERO_REFERENCE_IMAGES} reference images can be attached at a time.`);
  }, [flash, heroReferences.length]);

  const pasteHeroReferences = useCallback(async () => {
    if (!navigator.clipboard?.read) {
      flash("Clipboard image access is unavailable here. Use Ctrl+V/⌘+V in the prompt or upload image files.");
      return;
    }
    try {
      const clipboardItems = await navigator.clipboard.read();
      const files: File[] = [];
      for (const item of clipboardItems) {
        for (const imageType of item.types.filter((type) => type.startsWith("image/"))) {
          const blob = await item.getType(imageType);
          const extension = imageType.split("/")[1]?.replace("jpeg", "jpg") || "png";
          files.push(new File([blob], `reference-${files.length + 1}.${extension}`, { type: imageType }));
          if (files.length >= MAX_HERO_REFERENCE_IMAGES) break;
        }
        if (files.length >= MAX_HERO_REFERENCE_IMAGES) break;
      }
      if (!files.length) {
        flash("No image found in the clipboard. Copy one or more images first.");
        return;
      }
      await addHeroReferences(files);
    } catch {
      flash("Could not read the clipboard. Allow clipboard access, or paste images directly into the prompt.");
    }
  }, [addHeroReferences, flash]);

  const pasteHeroImage = useCallback(async () => {
    if (!navigator.clipboard?.read) {
      flash("Clipboard image access is unavailable here. Copy an image, then press Ctrl+V while Banner Studio is open.");
      return;
    }
    try {
      const items = await navigator.clipboard.read();
      for (const item of items) {
        const imageType = item.types.find((type) => type.startsWith("image/"));
        if (!imageType) continue;
        const blob = await item.getType(imageType);
        const extension = imageType.split("/")[1]?.replace("jpeg", "jpg") || "png";
        await onHeroFile(new File([blob], `pasted-image.${extension}`, { type: imageType }));
        return;
      }
      flash("No image found in the clipboard. Copy an image first, then paste again.");
    } catch {
      flash("Could not read the clipboard. Allow clipboard access, or copy the image and press Ctrl+V.");
    }
  }, [flash, onHeroFile]);

  const onPasteHeroReferences = useCallback((event: ReactClipboardEvent<HTMLTextAreaElement>) => {
    const imageFiles = Array.from(event.clipboardData.items)
      .filter((item) => item.type.startsWith("image/"))
      .map((item) => item.getAsFile())
      .filter((file): file is File => Boolean(file));
    if (!imageFiles.length) {
      imageFiles.push(...Array.from(event.clipboardData.files).filter((file) => file.type.startsWith("image/")));
    }
    if (!imageFiles.length) return;
    event.preventDefault();
    void addHeroReferences(imageFiles);
  }, [addHeroReferences]);

  const onDropHeroReferences = useCallback((event: ReactDragEvent<HTMLDivElement>) => {
    event.preventDefault();
    const files = Array.from(event.dataTransfer.files).filter((file) => file.type.startsWith("image/"));
    if (!files.length) {
      flash("Drop image files to attach them as references.");
      return;
    }
    void addHeroReferences(files);
  }, [addHeroReferences, flash]);

  const generateHero = useCallback(async () => {
    setAiBusy(true);
    setHeroGenerationError("");
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 55_000);
    try {
      const response = await fetch("/api/hero-image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: heroPrompt,
          images: heroReferences.map((image) => ({ mimeType: image.mimeType, data: image.dataUrl.split(",")[1] ?? "" })),
        }),
        signal: controller.signal,
      });
      const responseText = await response.text();
      let data: { image?: string; message?: string; error?: string };
      try {
        data = JSON.parse(responseText) as typeof data;
      } catch {
        throw new Error(responseText.slice(0, 300) || `Image service returned an unreadable response (${response.status}).`);
      }
      if (!response.ok || !data.image) {
        if (data.error === "not-configured") setAiConfigured(false);
        const message = data.message ?? (data.error && data.error !== "not-configured" ? data.error : "AI generation failed.");
        setHeroGenerationError(message);
        flash(message);
        return;
      }
      setHeroImage(data.image);
      setHeroImageGenerated(true);
      setHeroMode("photo");
      flash("Hero image generated and previewed below.");
    } catch (error) {
      const message = error instanceof Error && error.name === "AbortError"
        ? "Image generation timed out after 55 seconds. Try again with fewer or smaller reference images."
        : error instanceof Error ? error.message : "Could not reach the Gemini image API.";
      setHeroGenerationError(message);
      flash(message);
    } finally {
      window.clearTimeout(timeoutId);
      setAiBusy(false);
    }
  }, [flash, heroPrompt, heroReferences]);

  const copyPrompt = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(heroPrompt);
      flash("Prompt copied — paste it into Midjourney / DALL·E / Canva.");
    } catch {
      flash("Clipboard blocked — select the prompt text and copy manually.");
    }
  }, [flash, heroPrompt]);

  const bodyProducts = useMemo(() => products.filter((p) => p.inBody), [products]);
  const heroProducts = useMemo(() => products.filter((p) => p.inHero), [products]);
  const spare = useMemo(() => products.filter((p) => !p.inBody), [products]);
  const sections = useMemo(
    () =>
      sectionsText
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean),
    [sectionsText]
  );

  const bannerGroups = useMemo(() => {
    const groups: BannerPriceSet[] = priceSets ?? (products.length ? [{ id: "products", title: "Banner set", products }] : []);
    const activeIds = selectedTemplateIds.length ? selectedTemplateIds : [themeId];
    return groups.flatMap((group) => activeIds.map((templateId) => {
      const customTemplate = customTemplates.find((template) => template.id === templateId);
      const preset = THEMES.find((item) => item.id === templateId);
      const variantThemeId = customTemplate?.baseThemeId ?? preset?.id ?? themeId;
      const variantOverrides = customTemplate?.themeOverrides ?? themeOverrides;
      const designImage = customTemplate?.designImage || heroImage;
      const variantName = customTemplate?.name ?? preset?.name ?? "Banner design";
      const generated = buildBannerSet({
        products: group.products,
        themeId: variantThemeId,
        themeOverrides: variantOverrides,
        heroMode: customTemplate?.designImage ? "photo" : heroMode,
        hero,
        heroImage: designImage,
        heroTextSide,
        heroPhotoStyle,
        sections: includeSection ? sections : [],
      });
      const variantId = templateId.replace(/[^a-zA-Z0-9-]+/g, "-");
      const variantSuffix = activeIds.length > 1 ? `-${variantId}` : "";
      return {
        ...group,
        id: `${group.id}${variantSuffix}`,
        title: activeIds.length > 1 ? `${group.title} · ${variantName}` : group.title,
        banners: generated.map((item) => ({
          ...item,
          id: `${group.id}${variantSuffix}-${item.id}`,
          fileBase: `${priceSets ? `${group.id}-` : ""}${activeIds.length > 1 ? `${variantId}-` : ""}${item.fileBase}`,
        })),
      };
    }));
  }, [priceSets, products, selectedTemplateIds, customTemplates, themeId, themeOverrides, heroMode, hero, heroImage, heroTextSide, heroPhotoStyle, includeSection, sections]);
  const banners = useMemo(() => bannerGroups.flatMap((group) => group.banners), [bannerGroups]);

  const exportSvg = useCallback((item: BannerSpec) => {
    downloadText(item.svg, `${item.fileBase}.svg`, "image/svg+xml;charset=utf-8");
  }, []);

  const exportPng = useCallback(
    async (item: BannerSpec) => {
      setBusy(item.id);
      try {
        const inlined = await inlineSvgAssets(item.svg);
        const blob = await svgToPngBlob(inlined, item.width, item.height);
        downloadBlob(blob, `${item.fileBase}.png`);
        flash(`Saved ${item.fileBase}.png at ${item.width}×${item.height}`);
      } catch (error) {
        flash(error instanceof Error ? error.message : "PNG export failed for this banner.");
      } finally {
        setBusy(null);
      }
    },
    [flash]
  );

  const exportAll = useCallback(
    async (format: "svg" | "png") => {
      if (banners.length === 0) return;
      setBusy("all");
      try {
        const entries = [];
        for (const item of banners) {
          if (format === "svg") {
            entries.push({
              name: `${item.fileBase}.svg`,
              blob: new Blob([item.svg], { type: "image/svg+xml;charset=utf-8" }),
            });
          } else {
            const inlined = await inlineSvgAssets(item.svg);
            entries.push({
              name: `${item.fileBase}.png`,
              blob: await svgToPngBlob(inlined, item.width, item.height),
            });
          }
        }
        downloadBlob(await buildZip(entries), `nl-automate-banners-${format}.zip`);
        flash(`Zipped ${entries.length} ${format.toUpperCase()} files`);
      } catch (error) {
        flash(error instanceof Error ? error.message : "Bulk export failed.");
      } finally {
        setBusy(null);
      }
    },
    [banners, flash]
  );

  const exportPriceSetFolders = useCallback(async (format: "svg" | "png") => {
    if (!priceSets?.length || !bannerGroups.length) return;
    setBusy("folders");
    try {
      const entries = [];
      for (const group of bannerGroups) {
        const priceSet = priceSets.find((set) => group.id === set.id || group.id.startsWith(`${set.id}-`));
        const folderName = (priceSet?.title ?? group.title).replace(/[<>:"/\\|?*]/g, "-").replace(/[. ]+$/g, "");
        for (const item of group.banners) {
          if (format === "svg") {
            entries.push({
              name: `${folderName}/${item.fileBase}.svg`,
              blob: new Blob([item.svg], { type: "image/svg+xml;charset=utf-8" }),
            });
          } else {
            const inlined = await inlineSvgAssets(item.svg);
            entries.push({
              name: `${folderName}/${item.fileBase}.png`,
              blob: await svgToPngBlob(inlined, item.width, item.height),
            });
          }
        }
      }
      downloadBlob(await buildZip(entries), `nl-automate-four-price-sets-${format}.zip`);
      flash(`Downloaded ${entries.length} ${format.toUpperCase()} banners in ${priceSets.length} category folders.`);
    } catch (error) {
      flash(error instanceof Error ? error.message : "Could not create the four-category ZIP.");
    } finally {
      setBusy(null);
    }
  }, [bannerGroups, flash, priceSets]);

  const loadSample = () => {
    clearUploadedFile();
    setProducts(SAMPLE_PRODUCTS);
    flash("Loaded 4 sample products");
  };

  return (
    <div className="space-y-6 px-8 py-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Banner Studio</h1>
          <p className="mt-1 text-sm text-slate-500">
            Planning sheet → hero banner (1600×883) + body banners (1600×729). Product
            names, prices and images are pulled from the store automatically.
          </p>
        </div>
        <div className="flex gap-2">
          {notice ? (
            <span className="self-center text-xs font-medium text-emerald-600">{notice}</span>
          ) : null}
          <Button
            variant="secondary"
            onClick={() => void exportAll("svg")}
            disabled={banners.length <= 1 || busy !== null}
          >
            {busy === "all" ? "Working…" : "All SVG (.zip)"}
          </Button>
          <Button
            onClick={() => void exportAll("png")}
            disabled={banners.length <= 1 || busy !== null}
          >
            All PNG (.zip)
          </Button>
          {priceSets ? (
            <div className="flex items-center gap-1.5 rounded-lg border border-brand-200 bg-brand-50 p-1">
              <label className="sr-only" htmlFor="price-set-folder-format">Category folder image format</label>
              <select
                id="price-set-folder-format"
                value={folderExportFormat}
                onChange={(event) => setFolderExportFormat(event.target.value as "svg" | "png")}
                disabled={busy !== null}
                className="rounded-md border-0 bg-transparent px-2 py-1.5 text-sm text-brand-900 outline-none focus:ring-2 focus:ring-brand-400"
              >
                <option value="png">PNG</option>
                <option value="svg">SVG</option>
              </select>
              <Button
                variant="secondary"
                onClick={() => void exportPriceSetFolders(folderExportFormat)}
                disabled={banners.length === 0 || busy !== null}
                title="Download all four price groups in separate named folders inside one ZIP"
              >
                {busy === "folders" ? "Packing folders…" : "4 folders (.zip)"}
              </Button>
            </div>
          ) : null}
        </div>
      </header>

      {/* Step 1 — upload */}
      <Card>
        <CardHeader
          title="1 · Upload your sheet or newsletter PDF"
          description="Upload a campaign plan/product sheet, or a link-enabled Newsletter Automation PDF to build High USD, High PKR, Low USD, and Low PKR banner sets. Spreadsheets are parsed in your browser (up to 25 MB and 250,000 worksheet cells); the file is not uploaded."
        />
        <div className="px-5 py-4">
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              void onFile(e.dataTransfer.files?.[0]);
            }}
            onClick={() => fileRef.current?.click()}
            className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-6 py-10 text-center transition hover:border-brand-400 hover:bg-brand-50/40"
          >
            <div className="text-2xl" aria-hidden>
              📄
            </div>
            <div className="mt-2 text-sm font-medium text-slate-800">
              Drop an Excel/CSV sheet or Newsletter PDF here, or click to browse
            </div>
            <div className="mt-1 text-xs text-slate-500">PDF imports create four price sets; spreadsheet imports keep the existing workflow.</div>
            <input
              ref={fileRef}
              type="file"
              accept=".pdf,.xlsx,.xls,.xlsm,.csv,.tsv,.ods"
              className="hidden"
              onChange={(e) => {
                const file = e.currentTarget.files?.[0];
                e.currentTarget.value = "";
                void onFile(file);
              }}
            />
          </div>

          {parseError ? (
            <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
              {parseError}
            </p>
          ) : null}

          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span>No sheet handy?</span>
            <button
              type="button"
              className="font-medium text-brand-600 hover:text-brand-700"
              onClick={loadSample}
            >
              Load sample products →
            </button>
          </div>

          {sheet ? (
            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-600">
              <Badge tone="green">
                {sheet.sheetName} · {rows.length} rows
              </Badge>
              <button
                type="button"
                className="font-medium text-brand-600 hover:text-brand-700"
                onClick={clearUploadedFile}
              >
                Remove file
              </button>
            </div>
          ) : null}
          {priceSets ? (
            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-600">
              <Badge tone="green">{pricePdfName ?? "Newsletter PDF"} · 4 price sets · {priceSets.reduce((total, set) => total + set.products.length, 0)} products</Badge>
              <button type="button" className="font-medium text-brand-600 hover:text-brand-700" onClick={clearUploadedFile}>Remove PDF</button>
            </div>
          ) : null}
        </div>
      </Card>

      {/* Step 2 — sheet type, columns, issue picker */}
      {sheet ? (
        <Card>
          <CardHeader
            title="2 · Read the sheet"
            description="Sheet type is detected from the headers — switch it if the guess is wrong, and fix any column below."
            action={
              <div className="flex gap-2">
                {(
                  [
                    { id: "campaign", label: "Campaign plan" },
                    { id: "products", label: "Product list" },
                  ] as const
                ).map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => setMode(option.id)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                      mode === option.id
                        ? "border-brand-500 bg-brand-50 text-brand-700"
                        : "border-slate-200 text-slate-600 hover:border-slate-300"
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            }
          />

          {mode === "campaign" ? (
            <div className="px-5 py-4">
              <div className="grid gap-4 sm:grid-cols-3 xl:grid-cols-6">
                <ColumnSelect label="Date" value={campaignMap.date} headers={headers} onChange={(v) => setCampaignMap((m) => ({ ...m, date: v }))} />
                <ColumnSelect label="Day" value={campaignMap.day} headers={headers} onChange={(v) => setCampaignMap((m) => ({ ...m, day: v }))} />
                <ColumnSelect label="Main heading" value={campaignMap.heading} headers={headers} onChange={(v) => setCampaignMap((m) => ({ ...m, heading: v }))} />
                <ColumnSelect label="Newsletter content" value={campaignMap.content} headers={headers} onChange={(v) => setCampaignMap((m) => ({ ...m, content: v }))} hint="Step 1/2/3 → section headers" />
                <ColumnSelect label="High product links" value={campaignMap.high} headers={headers} onChange={(v) => setCampaignMap((m) => ({ ...m, high: v }))} hint="Become body banners, in order" />
                <ColumnSelect label="Low product links" value={campaignMap.low} headers={headers} onChange={(v) => setCampaignMap((m) => ({ ...m, low: v }))} hint="Spare pool" />
              </div>

              {issues.length === 0 ? (
                <p className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">
                  No issues found — make sure the Main heading and High product links columns are set.
                </p>
              ) : (
                <>
                  <div className="mb-2 mt-5 text-xs font-medium text-slate-600">
                    Pick the issue to build · {issues.length} found
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {issues.map((issue) => {
                      const active = selectedIssue === issue.id;
                      return (
                        <button
                          key={issue.id}
                          type="button"
                          disabled={resolving}
                          onClick={() => void loadIssue(issue)}
                          className={`rounded-xl border p-3 text-left transition disabled:opacity-60 ${
                            active
                              ? "border-brand-500 bg-brand-50 ring-1 ring-brand-200"
                              : "border-slate-200 hover:border-slate-300"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-medium text-slate-500">
                              {issue.date || "—"}
                              {issue.day ? ` · ${issue.day}` : ""}
                            </span>
                            {active ? <Badge tone="green">loaded</Badge> : null}
                          </div>
                          <div className="mt-1 line-clamp-2 text-sm font-medium text-slate-800">
                            {issue.heading || "(no heading)"}
                          </div>
                          <div className="mt-1 text-[11px] text-slate-500">
                            {issue.highLinks.length} high · {issue.lowLinks.length} low
                            {issue.steps.length ? ` · ${issue.steps.length} sections` : ""}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  {resolving ? (
                    <p className="mt-3 text-xs font-medium text-brand-700">
                      Contacting the store for names, prices and images…
                    </p>
                  ) : null}
                  {resolveSummary && !resolving ? (
                    <p className="mt-3 text-xs text-slate-600">
                      Resolved {resolveSummary.ok} of {resolveSummary.ok + resolveSummary.failed} links
                      {resolveSummary.failed ? " — unresolved rows are listed below in red, fix or untick them." : "."}
                    </p>
                  ) : null}
                </>
              )}
            </div>
          ) : (
            <div className="px-5 py-4">
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <ColumnSelect label="Product name" value={map.name} headers={headers} onChange={(v) => setMap((m) => ({ ...m, name: v }))} />
                <ColumnSelect label="Price" value={map.price} headers={headers} onChange={(v) => setMap((m) => ({ ...m, price: v }))} />
                <ColumnSelect label="Image URL" value={map.image} headers={headers} onChange={(v) => setMap((m) => ({ ...m, image: v }))} hint="Direct .jpg/.png/.webp link works best" />
                <ColumnSelect label="Product link" value={map.link} headers={headers} onChange={(v) => setMap((m) => ({ ...m, link: v }))} hint="Fetches missing name, price, and image from a Shopify product URL" />
              </div>
              <div className="mt-4 border-t border-slate-200 pt-3">
                <Button onClick={() => void applyMapping()} disabled={resolving}>
                  {resolving ? "Fetching product details…" : "Load products"}
                </Button>
                {resolving ? (
                  <p className="mt-2 text-xs font-medium text-brand-700">
                    Fetching product names, prices, and images from the links…
                  </p>
                ) : null}
                {resolveSummary && !resolving ? (
                  <p className="mt-2 text-xs text-slate-600">
                    Fetched details for {resolveSummary.ok} of {resolveSummary.ok + resolveSummary.failed} product links.
                    {resolveSummary.failed ? " Unresolved products are marked below in red." : ""}
                  </p>
                ) : null}
              </div>
            </div>
          )}
        </Card>
      ) : null}

      {/* Step 3 — products */}
      {priceSets ? (
        <Card>
          <CardHeader title="3 · Four price-based banner sets" description={`Imported from ${pricePdfName ?? "the newsletter PDF"}. Product names, prices, image links, and store URLs are taken from the PDF.`} />
          <div className="grid gap-3 p-5 sm:grid-cols-2 xl:grid-cols-4">
            {priceSets.map((set) => <div key={set.id} className="rounded-lg border border-slate-200 bg-slate-50 p-3"><div className="text-sm font-semibold text-slate-800">{set.title}</div><div className="mt-1 text-xs text-slate-600">{set.products.length} products · one banner per product plus a hero banner</div></div>)}
          </div>
        </Card>
      ) : null}
      {products.length > 0 && !priceSets ? (
        <Card>
          <CardHeader
            title="3 · Products"
            description="Body banners are generated top to bottom. Tick “hero” only if you use the collage layout."
            action={
              <Badge tone="blue">
                {bodyProducts.length} body · {spare.length} spare
              </Badge>
            }
          />

          {spare.length > 0 ? (
            <div className="border-b border-slate-200 px-5 py-3">
              <div className="mb-2 text-xs font-medium text-slate-600">
                Spare pool · click to add as a body banner
              </div>
              <div className="flex flex-wrap gap-2">
                {spare.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => patchProduct(p.id, { inBody: true })}
                    className="flex items-center gap-2 rounded-full border border-slate-200 bg-white py-1 pl-1 pr-3 text-xs text-slate-700 transition hover:border-brand-400 hover:bg-brand-50"
                  >
                    <span className="h-6 w-6 shrink-0 overflow-hidden rounded-full bg-slate-100">
                      {p.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={p.imageUrl} alt="" className="h-full w-full object-cover" />
                      ) : null}
                    </span>
                    <span className="max-w-56 truncate">{p.name}</span>
                    <span className="font-medium text-brand-600">+ add</span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          <div className="scroll-slim max-h-96 overflow-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-white">
                <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
                  <th className="px-4 py-2.5 font-medium">Image</th>
                  <th className="px-4 py-2.5 font-medium">Name</th>
                  <th className="px-4 py-2.5 font-medium">Price</th>
                  <th className="px-4 py-2.5 text-center font-medium">Body</th>
                  <th className="px-4 py-2.5 text-center font-medium">Hero</th>
                  <th className="px-4 py-2.5 text-center font-medium">Order</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {products.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-2">
                      <div className="h-12 w-12 overflow-hidden rounded-md bg-slate-100 ring-1 ring-slate-200">
                        {p.imageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={p.imageUrl}
                            alt=""
                            className="h-full w-full object-cover"
                            onError={(e) => {
                              (e.currentTarget as HTMLImageElement).style.opacity = "0.25";
                            }}
                          />
                        ) : null}
                      </div>
                    </td>
                    <td className="px-4 py-2">
                      <input
                        value={p.name}
                        onChange={(e) => patchProduct(p.id, { name: e.target.value })}
                        className="w-full min-w-40 rounded-md border border-transparent bg-transparent px-1.5 py-1 text-slate-800 hover:border-slate-300 focus:border-brand-500 focus:outline-none"
                      />
                      <input
                        value={p.imageUrl}
                        placeholder="image URL"
                        onChange={(e) => patchProduct(p.id, { imageUrl: e.target.value })}
                        className="mt-0.5 w-full min-w-40 rounded-md border border-transparent bg-transparent px-1.5 py-0.5 font-mono text-[10px] text-slate-400 hover:border-slate-300 focus:border-brand-500 focus:outline-none"
                      />
                      {p.note ? (
                        <p className="mt-0.5 px-1.5 text-[11px] font-medium text-rose-600">{p.note}</p>
                      ) : null}
                    </td>
                    <td className="px-4 py-2">
                      <input
                        value={p.price}
                        onChange={(e) => patchProduct(p.id, { price: e.target.value })}
                        className="w-24 rounded-md border border-slate-300 px-2 py-1 text-slate-800 focus:border-brand-500 focus:outline-none"
                      />
                    </td>
                    <td className="px-4 py-2 text-center">
                      <input
                        type="checkbox"
                        checked={p.inBody}
                        onChange={(e) => patchProduct(p.id, { inBody: e.target.checked })}
                        className="h-4 w-4 accent-brand-600"
                        aria-label={`Include ${p.name} in body banners`}
                      />
                    </td>
                    <td className="px-4 py-2 text-center">
                      <input
                        type="checkbox"
                        checked={p.inHero}
                        onChange={(e) => patchProduct(p.id, { inHero: e.target.checked })}
                        className="h-4 w-4 accent-brand-600"
                        aria-label={`Include ${p.name} in hero collage`}
                      />
                    </td>
                    <td className="px-4 py-2 text-center">
                      <div className="inline-flex gap-1">
                        <button
                          type="button"
                          disabled={!p.inBody}
                          onClick={() => moveProduct(p.id, -1)}
                          className="rounded border border-slate-200 px-1.5 text-xs text-slate-600 hover:border-brand-400 disabled:opacity-30"
                          aria-label="Move up"
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          disabled={!p.inBody}
                          onClick={() => moveProduct(p.id, 1)}
                          className="rounded border border-slate-200 px-1.5 text-xs text-slate-600 hover:border-brand-400 disabled:opacity-30"
                          aria-label="Move down"
                        >
                          ↓
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : null}

      {/* Step 4 — design settings */}
      {products.length > 0 ? (
        <Card>
          <CardHeader
            title="4 · Design"
            description="Themes are transcribed from your existing newsletters. The hero is a full-bleed generated image with the headline on top."
          />

          <div className="grid gap-5 px-5 py-4 lg:grid-cols-2">
            <div>
              <div className="mb-2 text-xs font-medium text-slate-600">Theme</div>
              <p className="mb-2 text-[11px] text-slate-500">Select one or more styles. Every selected style creates its own complete banner set for comparison.</p>
              <div className="grid grid-cols-2 gap-2">
                {THEMES.map((t) => {
                  const selected = selectedTemplateIds.includes(t.id);
                  return <button
                    key={t.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => {
                      if (selected) {
                        if (selectedTemplateIds.length === 1) return;
                        const remaining = selectedTemplateIds.filter((id) => id !== t.id);
                        setSelectedTemplateIds(remaining);
                        if (activeTemplateId === t.id) {
                          const remainingTemplate = customTemplates.find((item) => item.id === remaining[0]);
                          setThemeId(remainingTemplate?.baseThemeId ?? remaining[0] ?? themeId);
                        }
                      } else {
                        setThemeId(t.id);
                        setThemeOverrides({});
                        setSelectedTemplateIds((current) => [t.id, ...current]);
                      }
                    }}
                    className={`flex items-center gap-2.5 rounded-lg border px-3 py-2 text-left text-sm transition ${selected ? "border-brand-500 bg-brand-50 ring-1 ring-brand-200" : "border-slate-200 hover:border-slate-300"}`}
                  >
                    <input type="checkbox" checked={selected} readOnly className="h-4 w-4 accent-brand-600" />
                    <span className={`h-7 w-7 shrink-0 rounded-md bg-gradient-to-br ${t.swatch} ring-1 ring-black/10`} />
                    <span className="font-medium text-slate-800">{t.name}</span>
                  </button>;
                })}
                {customTemplates.map((template) => {
                  const selected = selectedTemplateIds.includes(template.id);
                  return <div key={template.id} className={`rounded-lg border p-2 ${selected ? "border-brand-500 bg-brand-50 ring-1 ring-brand-200" : "border-slate-200"}`}>
                    <button type="button" aria-pressed={selected} onClick={() => {
                      if (selected) {
                        if (selectedTemplateIds.length === 1) return;
                        const remaining = selectedTemplateIds.filter((id) => id !== template.id);
                        setSelectedTemplateIds(remaining);
                        if (activeTemplateId === template.id) {
                          const nextCustom = customTemplates.find((item) => item.id === remaining[0]);
                          setThemeId(nextCustom?.baseThemeId ?? remaining[0] ?? template.baseThemeId);
                        }
                      } else {
                        setSelectedTemplateIds((current) => [template.id, ...current]);
                        setThemeId(template.baseThemeId);
                      }
                    }} className="flex w-full items-center gap-2 text-left text-sm">
                      <input type="checkbox" checked={selected} readOnly className="h-4 w-4 accent-brand-600" />
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={template.designImage} alt="" className="h-8 w-10 shrink-0 rounded-md object-cover ring-1 ring-black/10" />
                      <span className="min-w-0 flex-1 truncate font-medium text-slate-800">{template.name}</span>
                    </button>
                    <label className="mt-2 block text-[10px] text-slate-500">Template name<input aria-label={`Rename ${template.name}`} value={template.name} onChange={(event) => setCustomTemplates((current) => current.map((item) => item.id === template.id ? { ...item, name: event.target.value.slice(0, 40) } : item))} className="mt-1 w-full rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700" /></label>
                    <div className="mt-2 flex items-center justify-between gap-2 border-t border-slate-200 pt-2">
                      <label className="cursor-pointer text-[10px] font-medium text-brand-700 hover:text-brand-900">Replace image<input type="file" accept="image/*" className="hidden" onChange={async (event) => { const file = event.currentTarget.files?.[0]; event.currentTarget.value = ""; if (!file) return; try { const designImage = await prepareCustomTemplateImage(file); setCustomTemplates((current) => current.map((item) => item.id === template.id ? { ...item, designImage } : item)); flash("Template design image updated."); } catch (error) { flash(error instanceof Error ? error.message : "Could not replace template image."); } }} /></label>
                      <button type="button" onClick={() => { const remaining = selectedTemplateIds.filter((id) => id !== template.id); const nextId = remaining[0] ?? THEMES[0].id; const nextCustom = customTemplates.find((item) => item.id === nextId); setThemeId(nextCustom?.baseThemeId ?? nextId); setCustomTemplates((current) => current.filter((item) => item.id !== template.id)); setSelectedTemplateIds(remaining.length ? remaining : [THEMES[0].id]); flash(`Deleted template “${template.name}”.`); }} className="text-[10px] font-medium text-rose-600 hover:text-rose-800">Delete</button>
                    </div>
                  </div>;
                })}
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-3">
                <label className={`rounded-lg border border-dashed border-brand-300 px-3 py-2 text-xs font-medium text-brand-700 ${customTemplatesReady ? "cursor-pointer hover:bg-brand-50" : "cursor-wait opacity-60"}`}>{customTemplatesReady ? "＋ Upload design as template" : "Loading saved templates…"}<input type="file" accept="image/*" disabled={!customTemplatesReady} className="hidden" onChange={(event) => { void addCustomTemplate(event.currentTarget.files?.[0] ?? null); event.currentTarget.value = ""; }} /></label>
                <span className="text-[10px] text-slate-400">Custom templates are saved in this browser ({customTemplates.length}/{MAX_CUSTOM_TEMPLATES}).</span>
              </div>
              <p className="mt-2 text-[10px] leading-relaxed text-slate-500">An uploaded design becomes the shared hero background. Headline, sub-headline, CTA, palette, fonts, and product banners remain editable; any text already baked into the uploaded image stays part of that image and can be changed by replacing it.</p>

              <div className="mt-4 rounded-xl border border-slate-200 p-3">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div><h3 className="text-xs font-semibold text-slate-800">Custom palette & typography</h3><p className="mt-0.5 text-[11px] text-slate-500">Adjust colors and fonts; changes update every banner preview.</p></div>
                  <button type="button" onClick={() => { if (activeCustomTemplate) setCustomTemplates((current) => current.map((item) => item.id === activeCustomTemplate.id ? { ...item, themeOverrides: {} } : item)); else setThemeOverrides({}); }} className="text-xs font-medium text-brand-700 hover:text-brand-900">Reset</button>
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {([
                    { key: "background", label: "Product panel", value: activeThemeOverrides.background ?? baseTheme.background },
                    { key: "heroBackground", label: "Hero background", value: activeThemeOverrides.heroBackground ?? baseTheme.heroBackground },
                    { key: "primary", label: "Accent / badge", value: activeThemeOverrides.primary ?? baseTheme.primary },
                    { key: "text", label: "Text", value: activeThemeOverrides.text ?? baseTheme.text },
                  ] as const).map((color) => (
                    <label key={color.key} className="flex items-center gap-2 rounded-lg border border-slate-100 px-2 py-1.5 text-[11px] text-slate-600">
                      <input type="color" value={color.value} onChange={(event) => updateActiveTemplateOverrides({ [color.key]: event.target.value })} className="h-7 w-8 cursor-pointer rounded border-0 bg-transparent p-0" />
                      <span>{color.label}</span>
                    </label>
                  ))}
                </div>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <label className="block"><span className="mb-1 block text-[11px] font-medium text-slate-600">Headline font</span><select value={activeThemeOverrides.headlineFont ?? baseTheme.headlineFont} onChange={(event) => updateActiveTemplateOverrides({ headlineFont: event.target.value })} className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs">{FONT_OPTIONS.map((font) => <option key={font.name} value={font.value}>{font.name}</option>)}</select></label>
                  <label className="block"><span className="mb-1 block text-[11px] font-medium text-slate-600">Product / body font</span><select value={activeThemeOverrides.bodyFont ?? baseTheme.bodyFont} onChange={(event) => updateActiveTemplateOverrides({ bodyFont: event.target.value })} className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs">{FONT_OPTIONS.map((font) => <option key={font.name} value={font.value}>{font.name}</option>)}</select></label>
                </div>
                <p className="mt-2 text-[10px] text-slate-400">Font choice applies to editable SVG and raster exports, using fonts installed on the viewing system.</p>
              </div>

              <div className="mt-4 rounded-xl border border-slate-200 p-3">
                <h3 className="text-xs font-semibold text-slate-800">Body banner layout</h3>
                <p className="mt-0.5 text-[11px] text-slate-500">Change the product banner design — image side, card style, and text alignment. Applies to body banners in this design unless individually flipped.</p>
                <div className="mt-3 grid gap-3 sm:grid-cols-3">
                  <div>
                    <div className="mb-1 text-[11px] font-medium text-slate-600">Image side</div>
                    <div className="flex flex-wrap gap-1.5">
                      {([
                        { id: "alternate", label: "Alternate" },
                        { id: "left", label: "Left" },
                        { id: "right", label: "Right" },
                      ] as const).map((option) => (
                        <button
                          key={option.id}
                          type="button"
                          onClick={() => updateActiveTemplateOverrides({ bodyImageSide: option.id })}
                          aria-pressed={(activeThemeOverrides.bodyImageSide ?? baseTheme.bodyImageSide) === option.id}
                          className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${(activeThemeOverrides.bodyImageSide ?? baseTheme.bodyImageSide) === option.id ? "border-brand-500 bg-brand-50 text-brand-700" : "border-slate-200 text-slate-600 hover:border-slate-300"}`}
                        >
                          {option.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="mb-1 text-[11px] font-medium text-slate-600">Card style</div>
                    <div className="flex flex-wrap gap-1.5">
                      {([
                        { id: "bordered", label: "Bordered" },
                        { id: "plain", label: "Plain" },
                      ] as const).map((option) => (
                        <button
                          key={option.id}
                          type="button"
                          onClick={() => updateActiveTemplateOverrides({ cardStyle: option.id })}
                          aria-pressed={(activeThemeOverrides.cardStyle ?? baseTheme.cardStyle) === option.id}
                          className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${(activeThemeOverrides.cardStyle ?? baseTheme.cardStyle) === option.id ? "border-brand-500 bg-brand-50 text-brand-700" : "border-slate-200 text-slate-600 hover:border-slate-300"}`}
                        >
                          {option.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="mb-1 text-[11px] font-medium text-slate-600">Text alignment</div>
                    <div className="flex flex-wrap gap-1.5">
                      {([
                        { id: "left", label: "Left" },
                        { id: "center", label: "Center" },
                        { id: "right", label: "Right" },
                      ] as const).map((option) => (
                        <button
                          key={option.id}
                          type="button"
                          onClick={() => updateActiveTemplateOverrides({ textAlign: option.id })}
                          aria-pressed={(activeThemeOverrides.textAlign ?? baseTheme.textAlign) === option.id}
                          className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${(activeThemeOverrides.textAlign ?? baseTheme.textAlign) === option.id ? "border-brand-500 bg-brand-50 text-brand-700" : "border-slate-200 text-slate-600 hover:border-slate-300"}`}
                        >
                          {option.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
                <p className="mt-2 text-[10px] text-slate-400">Tip: use “Flip image side” on a banner preview to override that product across designs; use “Use layout” to clear it.</p>
              </div>

              <div className="mt-4 mb-2 text-xs font-medium text-slate-600">Hero layout</div>
              <div className="flex gap-2">
                {(
                  [
                    { id: "photo", label: "Generated image (full bleed)" },
                    { id: "collage", label: "Product collage" },
                  ] as const
                ).map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => setHeroMode(option.id)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                      heroMode === option.id
                        ? "border-brand-500 bg-brand-50 text-brand-700"
                        : "border-slate-200 text-slate-600 hover:border-slate-300"
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>

              {heroMode === "photo" ? (
                <div className="mt-3 space-y-3">
                  <div className="flex items-center gap-3">
                    <div className="h-16 w-28 shrink-0 overflow-hidden rounded-md bg-slate-200 ring-1 ring-slate-300">
                      {heroImage ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={heroImage} alt="" className="h-full w-full object-cover" />
                      ) : (
                        <div className="flex h-full items-center justify-center text-[10px] text-slate-500">
                          no image
                        </div>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Button variant="secondary" onClick={() => heroFileRef.current?.click()}>
                        {heroImage ? "Replace image" : "Upload image"}
                      </Button>
                      <Button variant="secondary" onClick={() => void pasteHeroImage()}>Paste image</Button>
                      {heroImage ? (
                        <button
                          type="button"
                          className="text-xs font-medium text-slate-500 hover:text-slate-700"
                          onClick={() => setHeroImage("")}
                        >
                          Clear
                        </button>
                      ) : null}
                      <input
                        ref={heroFileRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          void onHeroFile(e.target.files?.[0]);
                          e.target.value = "";
                        }}
                      />
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-500">{priceSets ? "Upload/Paste one hero image to reuse it across all four price sets. The product banners keep their own product photos." : "Upload/Paste image sets the hero directly. Add multiple references in the Gemini composer below to guide a new generation."}</p>

                  <div
                    className={`relative rounded-2xl border bg-white p-3 shadow-sm transition ${heroReferencesDragging ? "border-brand-500 ring-2 ring-brand-200" : "border-slate-200"}`}
                    onDragEnter={(event) => { if (Array.from(event.dataTransfer.types).includes("Files")) { event.preventDefault(); setHeroReferencesDragging(true); } }}
                    onDragOver={(event) => { if (Array.from(event.dataTransfer.types).includes("Files")) event.preventDefault(); }}
                    onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setHeroReferencesDragging(false); }}
                    onDrop={(event) => { setHeroReferencesDragging(false); onDropHeroReferences(event); }}
                  >
                    {heroReferencesDragging ? <div className="pointer-events-none absolute inset-2 z-10 flex items-center justify-center rounded-xl border-2 border-dashed border-brand-500 bg-brand-50/95 text-sm font-semibold text-brand-800">Drop up to {MAX_HERO_REFERENCE_IMAGES} reference images here</div> : null}
                    <div className="mb-3 flex items-center justify-between gap-2 px-1">
                      <div>
                        <div className="text-sm font-semibold text-slate-800">Create with Gemini</div>
                        <div className="text-[11px] text-slate-500">Attach up to {MAX_HERO_REFERENCE_IMAGES} reference images with your prompt.</div>
                      </div>
                      <Badge tone={aiConfigured ? "green" : aiConfigured === false ? "amber" : "blue"}>
                        {aiConfigured ? "API key detected" : aiConfigured === false ? "No API key" : "Checking…"}
                      </Badge>
                    </div>
                    {heroReferences.length ? (
                      <div className="mb-3 flex flex-wrap gap-2">
                        {heroReferences.map((reference) => (
                          <div key={reference.id} className="relative h-20 w-20 overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={reference.dataUrl} alt={reference.name} title={reference.name} className="h-full w-full object-cover" />
                            <button type="button" onClick={() => setHeroReferences((items) => items.filter((item) => item.id !== reference.id))} aria-label={`Remove ${reference.name}`} className="absolute right-1 top-1 rounded-full bg-slate-950/75 px-1.5 text-xs font-semibold text-white hover:bg-slate-950">×</button>
                          </div>
                        ))}
                      </div>
                    ) : null}
                    <textarea
                      value={heroPrompt}
                      onChange={(e) => setHeroPrompt(e.target.value)}
                      onPaste={onPasteHeroReferences}
                      rows={4}
                      maxLength={1500}
                      className="w-full resize-y border-0 bg-transparent px-2 py-2 text-sm leading-relaxed text-slate-800 outline-none placeholder:text-slate-400 focus:ring-0"
                      placeholder="Message Gemini… Describe the hero image you want. Paste one or more images here, drag them in, or attach files below."
                      aria-label="Describe the hero image and paste reference images"
                    />
                    <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                      <input
                        ref={heroReferencesFileRef}
                        type="file"
                        accept="image/*"
                        multiple
                        className="hidden"
                        onChange={(event) => { void addHeroReferences(Array.from(event.target.files ?? [])); event.currentTarget.value = ""; }}
                      />
                      <Button variant="secondary" onClick={() => heroReferencesFileRef.current?.click()} disabled={heroReferences.length >= MAX_HERO_REFERENCE_IMAGES}>＋ Add up to {MAX_HERO_REFERENCE_IMAGES}</Button>
                      <Button variant="secondary" onClick={() => void pasteHeroReferences()} disabled={heroReferences.length >= MAX_HERO_REFERENCE_IMAGES}>Paste references</Button>
                      <Button variant="ghost" onClick={() => void copyPrompt()} disabled={!heroPrompt.trim()}>Copy prompt</Button>
                      <Button variant="ghost" onClick={() => setHeroPrompt(suggestHeroPrompt(hero.headline, theme, heroTextSide))}>Reset</Button>
                      <div className="ml-auto">
                        <Button onClick={() => void generateHero()} disabled={aiConfigured !== true || aiBusy || !heroPrompt.trim()}>
                          {aiBusy ? "Generating…" : "Generate image"}
                        </Button>
                      </div>
                    </div>
                    <p className="mt-2 px-1 text-[10px] text-slate-400">Paste, multi-select, or drag-and-drop up to 3 reference images. Images are resized before sending; JPEG, PNG, and WebP are supported.</p>
                    {aiBusy ? <p role="status" className="mt-3 rounded-lg bg-brand-50 px-3 py-2 text-xs font-medium text-brand-800">Gemini is generating your image. It will appear here when ready…</p> : null}
                    {heroGenerationError ? <p role="alert" className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800">Image generation failed: {heroGenerationError}</p> : null}
                    {heroImageGenerated && heroImage ? (
                      <div className="mt-3 overflow-hidden rounded-xl border border-emerald-200 bg-slate-50">
                        <div className="flex items-center justify-between gap-2 border-b border-emerald-100 bg-emerald-50 px-3 py-2">
                          <span className="text-xs font-semibold text-emerald-800">Generated hero · applied to banner preview</span>
                          <button type="button" onClick={() => { setHeroImage(""); setHeroImageGenerated(false); }} className="text-xs font-medium text-slate-600 hover:text-slate-900">Remove</button>
                        </div>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={heroImage} alt="Generated hero image preview" className="max-h-80 w-full bg-slate-100 object-contain" />
                      </div>
                    ) : null}
                    {aiConfigured === false ? (
                      <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
                        Set <code className="rounded bg-slate-100 px-1">GEMINI_API_KEY</code> in Vercel →
                        Project → Settings → Environment Variables to enable. You can still upload or paste a finished hero image above.
                      </p>
                    ) : null}
                  </div>

                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-medium text-slate-600">Headline side</span>
                    {(
                      [
                        { id: "right", label: "Right" },
                        { id: "left", label: "Left" },
                      ] as const
                    ).map((option) => (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => setHeroTextSide(option.id)}
                        className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                          heroTextSide === option.id
                            ? "border-brand-500 bg-brand-50 text-brand-700"
                            : "border-slate-200 text-slate-600 hover:border-slate-300"
                        }`}
                      >
                        {option.label}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="mt-3 text-xs text-slate-500">
                  {priceSets ? "Each price-set hero uses up to three product images from that set." : <>Uses the {heroProducts.length} product(s) ticked “hero”.{" "}{heroProducts.length === 0 ? "Tick at least one in step 3 — otherwise the hero has no imagery." : ""}</>}
                </p>
              )}
            </div>

            <div className="space-y-3">
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-slate-600">Hero headline</span>
                <input
                  value={hero.headline}
                  onChange={(e) => setHero((h) => ({ ...h, headline: e.target.value }))}
                  placeholder="Type a custom headline"
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-brand-500 focus:outline-none"
                />
                {priceSets ? <p className="text-[11px] text-slate-500">This custom headline is applied to all four price-set hero banners.</p> : null}
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-slate-600">Sub-headline</span>
                <input
                  value={hero.subheadline}
                  onChange={(e) => setHero((h) => ({ ...h, subheadline: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-brand-500 focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-slate-600">CTA label</span>
                <input
                  value={hero.cta}
                  onChange={(e) => setHero((h) => ({ ...h, cta: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-brand-500 focus:outline-none"
                />
              </label>

              <div className="rounded-lg border border-slate-200 p-3 space-y-3">
                <div className="flex items-center justify-between gap-2"><h3 className="text-sm font-semibold text-slate-800">Photo hero text &amp; gradient</h3><Button variant="ghost" onClick={() => setHeroPhotoStyle({ ...DEFAULT_HERO_PHOTO_STYLE })}>Reset style</Button></div>
                <p className="text-xs text-slate-500">Applies to photo heroes, including custom image templates, in preview and exports. Use the headline and body font controls above. Text baked into an uploaded image cannot be edited.</p>
                <div className="grid grid-cols-2 gap-3">
                  {([ ["textColor", "Text color"], ["ctaFill", "Button color"], ["ctaText", "Button text color"], ["overlayColor", "Gradient color"] ] as const).map(([key, label]) => <label key={key} className="text-xs font-medium text-slate-600">{label}<input type="color" value={heroPhotoStyle[key] || theme.primary} onChange={(event) => setHeroPhotoStyle((old) => ({ ...old, [key]: event.target.value }))} className="mt-1 block h-9 w-full cursor-pointer rounded border border-slate-300" /></label>)}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  {([ ["headlineSize", "Headline size", 20, 160], ["subheadlineSize", "Sub-headline size", 12, 80], ["textX", "Side margin", 0, 500], ["textY", "Vertical offset", -300, 300] ] as const).map(([key, label, min, max]) => <label key={key} className="text-xs font-medium text-slate-600">{label} · {heroPhotoStyle[key]} px<input type="range" min={min} max={max} value={heroPhotoStyle[key]} onChange={(event) => setHeroPhotoStyle((old) => ({ ...old, [key]: Number(event.target.value) }))} className="mt-1 block w-full accent-brand-600" /></label>)}
                </div>
                <div className="flex flex-wrap gap-4 text-xs text-slate-700">
                  <label><input type="checkbox" checked={heroPhotoStyle.headlineBold} onChange={(event) => setHeroPhotoStyle((old) => ({ ...old, headlineBold: event.target.checked }))} /> Bold headline</label>
                  <label><input type="checkbox" checked={heroPhotoStyle.headlineItalic} onChange={(event) => setHeroPhotoStyle((old) => ({ ...old, headlineItalic: event.target.checked }))} /> Italic headline</label>
                </div>
                <label className="block text-xs font-medium text-slate-600">Gradient direction
                  <select value={heroPhotoStyle.overlayDirection} onChange={(event) => setHeroPhotoStyle((old) => ({ ...old, overlayDirection: event.target.value as HeroPhotoStyle["overlayDirection"] }))} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm"><option value="auto">Automatic (toward text)</option><option value="left">Toward left</option><option value="right">Toward right</option><option value="up">Toward top</option><option value="down">Toward bottom</option></select>
                </label>
                <div className="grid grid-cols-3 gap-3">
                  {([ ["overlayStart", "Start"], ["overlayMiddle", "Middle"], ["overlayEnd", "End"] ] as const).map(([key, label]) => <label key={key} className="text-xs font-medium text-slate-600">{label} opacity · {heroPhotoStyle[key]}%<input type="range" min="0" max="100" value={heroPhotoStyle[key]} onChange={(event) => setHeroPhotoStyle((old) => ({ ...old, [key]: Number(event.target.value) }))} className="mt-1 block w-full accent-brand-600" /></label>)}
                </div>
                <p className="text-[11px] text-slate-500">Set all three opacity values to 0% to remove the overlay.</p>
              </div>

              <div className="rounded-lg border border-slate-200 p-3">
                <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={includeSection}
                    onChange={(e) => setIncludeSection(e.target.checked)}
                    className="h-4 w-4 accent-brand-600"
                  />
                  Section header banners
                </label>
                {includeSection ? (
                  <>
                    <textarea
                      value={sectionsText}
                      onChange={(e) => setSectionsText(e.target.value)}
                      rows={3}
                      className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-brand-500 focus:outline-none"
                      placeholder={"One header per line\nFlowers to Save the Day!"}
                    />
                    <p className="mt-1 text-[11px] text-slate-500">
                      {priceSets ? `${sections.length} section header${sections.length === 1 ? "" : "s"} will be added within each price set.` : <>{sections.length} header{sections.length === 1 ? "" : "s"} spread evenly over {bodyProducts.length} body banners.</>}
                    </p>
                  </>
                ) : (
                  <p className="mt-1 text-[11px] text-slate-500">
                    Off by default — turn on for issues that use them.
                  </p>
                )}
              </div>
            </div>
          </div>
        </Card>
      ) : null}

      {/* Step 5 — output */}
      {products.length > 0 ? (
        <div>
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="text-sm font-semibold tracking-tight text-slate-900">5 · Output</h2>
            <span className="text-xs text-slate-500">
              {priceSets ? `${bannerGroups.length} price sets · ${banners.length} banners` : `${banners.length} banner${banners.length === 1 ? "" : "s"}`} · click SVG for Figma / Canva, PNG for exact-size pixels
            </span>
          </div>

          <div className="space-y-8">
            {bannerGroups.map((group) => (
              <section key={group.id} className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-800">{group.title}</h3>
                  <Badge tone="blue">{group.products.length} products · {group.banners.length} banners</Badge>
                </div>
                {group.banners.map((item) => (
              <Card key={item.id} className="overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-2.5">
                  <div className="flex items-center gap-2">
                    <Badge tone={item.kind === "hero" ? "violet" : item.kind === "section" ? "amber" : "blue"}>
                      {item.kind}
                    </Badge>
                    <span className="text-xs text-slate-600">{item.label}</span>
                  </div>
                  <div className="flex gap-2">
                    {item.kind === "body" && item.productId ? (
                      <Button
                        variant="secondary"
                        onClick={() => patchBannerProduct(item.productId!, { bodyImageSide: item.imageLeft ? "right" : "left" })}
                        title="Move this banner's product image to the other side"
                      >
                        Flip image side
                      </Button>
                    ) : null}
                    {item.kind === "body" && item.productId && item.hasImageSideOverride ? (
                      <Button variant="secondary" onClick={() => patchBannerProduct(item.productId!, { bodyImageSide: undefined })}>
                        Use layout
                      </Button>
                    ) : null}
                    <Button variant="secondary" onClick={() => exportSvg(item)}>
                      SVG
                    </Button>
                    <Button onClick={() => void exportPng(item)} disabled={busy !== null}>
                      {busy === item.id ? "Rendering…" : "PNG"}
                    </Button>
                  </div>
                </div>
                <div className="banner-frame bg-slate-100 px-4 py-4">
                  <div
                    className="banner-canvas overflow-hidden rounded-lg shadow-sm ring-1 ring-slate-900/10"
                    dangerouslySetInnerHTML={{ __html: item.svg }}
                  />
                </div>
              </Card>
                ))}
              </section>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function ColumnSelect({
  label,
  value,
  headers,
  onChange,
  hint,
}: {
  label: string;
  value: string;
  headers: string[];
  onChange: (value: string) => void;
  hint?: string;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-medium text-slate-600">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-800 focus:border-brand-500 focus:outline-none"
      >
        <option value="">— not present —</option>
        {headers.map((h) => (
          <option key={h} value={h}>
            {h}
          </option>
        ))}
      </select>
      {hint ? <span className="mt-1 block text-[11px] text-slate-400">{hint}</span> : null}
    </label>
  );
}
