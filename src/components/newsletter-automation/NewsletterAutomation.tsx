"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import * as XLSX from "@e965/xlsx";

import { Badge, Button, Card, CardHeader, Input, PageHeader } from "@/components/ui";
import { useSupabaseAuth } from "@/components/auth/SupabaseGate";
import { getSupabaseClient } from "@/lib/supabase/client";
import type { ProductPair, StoreProduct } from "@/lib/newsletter-automation";

type NewsletterExportFormat = "xlsx" | "pdf" | "docx";

interface AutomationSettings {
  exportFormat: NewsletterExportFormat;
  internationalUrl: string;
  localUrl: string;
  theme: string;
  categories: string;
  thresholdUsd: string;
  quantity: string;
  excludeCategories: string;
  discountedOnly: boolean;
  newsletterDate: string;
}

interface NewsletterHistory {
  id: string;
  createdAt: string;
  newsletterDate: string;
  theme: string;
  thresholdUsd: number;
  high: ProductPair[];
  low: ProductPair[];
  exportName: string;
  exportFormat?: NewsletterExportFormat;
}

function localDate() {
  const date = new Date();
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 10);
}

const SETTINGS_KEY = "nl-automate:newsletter-automation:settings:v1";
const HISTORY_KEY = "nl-automate:newsletter-automation:history:v1";
const SEEN_PAIR_IDS_KEY = "nl-automate:newsletter-automation:seen-pairs:v1";
const DEFAULT_SETTINGS: AutomationSettings = {
  exportFormat: "xlsx",
  internationalUrl: "https://int.sentimentsexpress.com/",
  localUrl: "https://sentimentsexpress.com/",
  theme: "",
  categories: "",
  thresholdUsd: "40",
  quantity: "10",
  excludeCategories: "",
  discountedOnly: false,
  newsletterDate: localDate(),
};
const CAMPAIGN_THEMES = [
  "Birthday", "Eid", "Wedding", "Anniversary", "Valentine's Day", "Mother's Day",
  "Father's Day", "Congratulations", "Get Well Soon", "New Baby", "Graduation",
];
const COMMON_CATEGORIES = ["Cakes", "Flowers", "Hampers"];

type LocalValue<T> = T | ((previous: T) => T);

function subscribeToStorage(key: string, callback: () => void) {
  const eventName = `nl-automate-storage:${key}`;
  const onStorage = (event: StorageEvent) => {
    if (event.key === key || event.key === null) callback();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(eventName, callback);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(eventName, callback);
  };
}

function getStoredValue(key: string, fallback: string) {
  try {
    return window.localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}

function useLocalJson<T>(key: string, fallback: T): [T, (value: LocalValue<T>) => void] {
  const defaultJson = useMemo(() => JSON.stringify(fallback), [fallback]);
  const raw = useSyncExternalStore(
    (callback) => subscribeToStorage(key, callback),
    () => getStoredValue(key, defaultJson),
    () => defaultJson
  );
  const value = useMemo(() => {
    try { return JSON.parse(raw) as T; } catch { return fallback; }
  }, [raw, fallback]);
  const setValue = useCallback((next: LocalValue<T>) => {
    const previousRaw = getStoredValue(key, JSON.stringify(fallback));
    let previous: T;
    try { previous = JSON.parse(previousRaw) as T; } catch { previous = fallback; }
    const resolved = typeof next === "function" ? (next as (old: T) => T)(previous) : next;
    try {
      window.localStorage.setItem(key, JSON.stringify(resolved));
      window.dispatchEvent(new Event(`nl-automate-storage:${key}`));
    } catch { /* Storage can be disabled or full; keep the current page usable. */ }
  }, [fallback, key]);
  return [value, setValue];
}

function splitList(value: string): string[] {
  return value.split(/[\n,;]+/).map((part) => part.trim()).filter(Boolean);
}

function money(value: number, currency: string): string {
  try { return new Intl.NumberFormat(currency === "PKR" ? "en-PK" : "en-US", { style: "currency", currency, maximumFractionDigits: 2 }).format(value); }
  catch { return `${currency} ${value.toFixed(2)}`; }
}

function safeFilePart(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 45) || "newsletter";
}

function repeatGuardKeys(pair: ProductPair): string[] {
  return [pair.id, `international:${pair.international.handle}`, `local:${pair.local.handle}`];
}

function rowsForSheet(pairs: ProductPair[], website: "international" | "local") {
  const priceColumn = website === "international" ? "Dollar Price" : "PKR Price";
  const columns = ["Product Name", "Image Link", "Product Link", priceColumn];
  const rows: Record<string, string | number> [] = pairs.map((pair) => {
    const product: StoreProduct = pair[website];
    return {
      "Product Name": pair.international.title,
      "Image Link": product.imageUrl,
      "Product Link": product.url,
      [priceColumn]: product.price,
    };
  });
  const sheet = XLSX.utils.json_to_sheet(rows, { header: columns });
  pairs.forEach((pair, index) => {
    const product = pair[website];
    const row = index + 2;
    const productCell = XLSX.utils.encode_cell({ r: row - 1, c: columns.indexOf("Product Link") });
    const imageCell = XLSX.utils.encode_cell({ r: row - 1, c: columns.indexOf("Image Link") });
    if (product.url) sheet[productCell].l = { Target: product.url, Tooltip: "Open product page" };
    if (product.imageUrl) sheet[imageCell].l = { Target: product.imageUrl, Tooltip: "Open product image" };
  });
  sheet["!cols"] = columns.map((column) => ({ wch: Math.max(14, Math.min(34, column.length + 4)) }));
  return sheet;
}

function createWorkbook(high: ProductPair[], low: ProductPair[]) {
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, rowsForSheet(high, "international"), "International - High Price");
  XLSX.utils.book_append_sheet(workbook, rowsForSheet(high, "local"), "Local - High Price");
  XLSX.utils.book_append_sheet(workbook, rowsForSheet(low, "international"), "International - Low Price");
  XLSX.utils.book_append_sheet(workbook, rowsForSheet(low, "local"), "Local - Low Price");
  return workbook;
}

function downloadWorkbook(high: ProductPair[], low: ProductPair[], filename: string) {
  const workbook = createWorkbook(high, low);
  XLSX.writeFile(workbook, filename, { compression: true });
}

function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function downloadPdf(high: ProductPair[], low: ProductPair[], filename: string, theme: string, date: string) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const pdf = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  let cursorY = 46;

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(19);
  pdf.text("Newsletter Products", 36, cursorY);
  cursorY += 20;
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(10);
  pdf.text(`Campaign: ${theme || "Unthemed"}    Date: ${date}`, 36, cursorY);
  cursorY += 24;

  const addSegment = (title: string, pairs: ProductPair[]) => {
    if (!pairs.length) return;
    if (cursorY > pdf.internal.pageSize.getHeight() - 70) {
      pdf.addPage();
      cursorY = 40;
    }
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(13);
    pdf.text(title, 36, cursorY);
    cursorY += 8;
    autoTable(pdf, {
      startY: cursorY,
      margin: { left: 36, right: 36 },
      head: [["Product Name", "Image Link", "Product Link", "Dollar Price", "PKR Price"]],
      body: pairs.map((pair) => [
        pair.international.title,
        pair.international.imageUrl ? "View image" : "—",
        pair.international.url || pair.local.url ? "International | Local" : "—",
        money(pair.international.price, "USD"),
        money(pair.local.price, "PKR"),
      ]),
      theme: "grid",
      styles: { font: "helvetica", fontSize: 8, cellPadding: 5, overflow: "linebreak" },
      headStyles: { fillColor: [30, 64, 110], textColor: 255 },
      columnStyles: { 0: { cellWidth: 250 }, 1: { cellWidth: 72 }, 2: { cellWidth: 118 }, 3: { cellWidth: 92 }, 4: { cellWidth: 92 } },
      didDrawCell: ({ section, column, row, cell, doc }) => {
        if (section !== "body") return;
        const pair = pairs[row.index];
        if (!pair) return;
        if (column.index === 1 && pair.international.imageUrl) {
          doc.link(cell.x, cell.y, cell.width, cell.height, { url: pair.international.imageUrl });
        }
        if (column.index === 2) {
          const halfWidth = cell.width / 2;
          if (pair.international.url) doc.link(cell.x, cell.y, halfWidth, cell.height, { url: pair.international.url });
          if (pair.local.url) doc.link(cell.x + halfWidth, cell.y, halfWidth, cell.height, { url: pair.local.url });
        }
      },
    });
    const lastTable = (pdf as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable;
    cursorY = (lastTable?.finalY ?? cursorY) + 22;
  };

  addSegment("High price products", high);
  addSegment("Low price products", low);
  pdf.save(filename);
}

async function downloadWord(high: ProductPair[], low: ProductPair[], filename: string, theme: string, date: string) {
  const {
    Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, ExternalHyperlink,
    HeadingLevel, PageOrientation, WidthType,
  } = await import("docx");
  const widths = [4800, 1400, 2600, 2600, 2600];
  const makeTable = (pairs: ProductPair[]) => {
    const headers = ["Product Name", "Image Link", "Product Link", "Dollar Price", "PKR Price"];
    const headerRow = new TableRow({ children: headers.map((header, index) => new TableCell({
      children: [new Paragraph({ children: [new TextRun({ text: header, bold: true })] })],
      width: { size: widths[index], type: WidthType.DXA },
      shading: { fill: "DCE7F5" },
    })) });
    const rows = pairs.map((pair) => {
      const imageChildren = pair.international.imageUrl
        ? [new ExternalHyperlink({ children: [new TextRun({ text: "View image", style: "Hyperlink" })], link: pair.international.imageUrl })]
        : [new TextRun("—")];
      const productChildren = [
        ...(pair.international.url ? [new ExternalHyperlink({ children: [new TextRun({ text: "International", style: "Hyperlink" })], link: pair.international.url })] : []),
        ...(pair.international.url && pair.local.url ? [new TextRun(" | ")] : []),
        ...(pair.local.url ? [new ExternalHyperlink({ children: [new TextRun({ text: "Local", style: "Hyperlink" })], link: pair.local.url })] : []),
        ...(!pair.international.url && !pair.local.url ? [new TextRun("—")] : []),
      ];
      const values = [
        [new TextRun(pair.international.title)],
        imageChildren,
        productChildren,
        [new TextRun(money(pair.international.price, "USD"))],
        [new TextRun(money(pair.local.price, "PKR"))],
      ];
      return new TableRow({ children: values.map((children, index) => new TableCell({
        children: [new Paragraph({ children })],
        width: { size: widths[index], type: WidthType.DXA },
      })) });
    });
    return new Table({ rows: [headerRow, ...rows], width: { size: widths.reduce((sum, width) => sum + width, 0), type: WidthType.DXA }, columnWidths: widths });
  };

  const children: (import("docx").Paragraph | import("docx").Table)[] = [
    new Paragraph({ text: "Newsletter Products", heading: HeadingLevel.TITLE }),
    new Paragraph({ children: [new TextRun({ text: `Campaign: ${theme || "Unthemed"}    Date: ${date}`, color: "475569" })] }),
  ];
  if (high.length) children.push(new Paragraph({ text: "High price products", heading: HeadingLevel.HEADING_1 }), makeTable(high));
  if (low.length) children.push(new Paragraph({ text: "Low price products", heading: HeadingLevel.HEADING_1 }), makeTable(low));

  const document = new Document({ sections: [{
    properties: { page: {
      size: { width: 16838, height: 11906, orientation: PageOrientation.LANDSCAPE },
      margin: { top: 720, right: 720, bottom: 720, left: 720 },
    } },
    children,
  }] });
  saveBlob(await Packer.toBlob(document), filename);
}

async function downloadNewsletterFile(high: ProductPair[], low: ProductPair[], filename: string, format: NewsletterExportFormat, theme: string, date: string) {
  if (format === "xlsx") downloadWorkbook(high, low, filename);
  else if (format === "pdf") await downloadPdf(high, low, filename, theme, date);
  else await downloadWord(high, low, filename, theme, date);
}

function moveItem(items: ProductPair[], index: number, step: -1 | 1) {
  const nextIndex = index + step;
  if (nextIndex < 0 || nextIndex >= items.length) return items;
  const copy = [...items];
  [copy[index], copy[nextIndex]] = [copy[nextIndex], copy[index]];
  return copy;
}

function ProductCard({ pair, side, onRemove, onReplace, onMove, first, last, replacementCount }: {
  pair: ProductPair;
  side: "high" | "low";
  onRemove: () => void;
  onReplace: () => void;
  onMove: (step: -1 | 1) => void;
  first: boolean;
  last: boolean;
  replacementCount: number;
}) {
  const intl = pair.international;
  const local = pair.local;
  return (
    <div className="grid gap-3 border-b border-slate-100 p-4 last:border-b-0 lg:grid-cols-[64px_1fr_1fr_auto] lg:items-center">
      <div className="flex items-center gap-2 lg:block">
        <span className="text-xs font-semibold text-slate-500">#{" "}</span>
        <span className="font-mono text-sm font-semibold text-slate-800">{pair.id.slice(0, 8)}</span>
      </div>
      <div className="flex min-w-0 items-center gap-3">
        {intl.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={intl.imageUrl} alt="" className="h-12 w-12 rounded-lg border border-slate-200 object-cover" />
        ) : <div className="h-12 w-12 rounded-lg bg-slate-100" />}
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold text-slate-900">{intl.title}</div>
          <div className="mt-0.5 text-xs text-slate-500">Intl · {money(intl.price, "USD")} · {intl.productType || "Uncategorized"}</div>
          <div className="mt-0.5 text-[11px] text-slate-500">{intl.stockStatus}{intl.discountPercent ? ` · ${intl.discountPercent}% off` : ""}</div>
        </div>
      </div>
      <div className="flex min-w-0 items-center gap-3">
        {local.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={local.imageUrl} alt="" className="h-12 w-12 rounded-lg border border-slate-200 object-cover" />
        ) : <div className="h-12 w-12 rounded-lg bg-slate-100" />}
        <div className="min-w-0">
          <div className="truncate text-sm font-medium text-slate-800">{local.title}</div>
          <div className="mt-0.5 text-xs text-slate-500">Local · {money(local.price, "PKR")} · {local.productType || "Uncategorized"}</div>
          <div className="mt-0.5 text-[11px] text-slate-500">{local.stockStatus}{local.discountPercent ? ` · ${local.discountPercent}% off` : ""}</div>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-1.5 lg:justify-end">
        <Badge tone={pair.needsReview ? (pair.approved ? "green" : "amber") : "blue"}>
          {pair.needsReview ? (pair.approved ? "Match approved" : "Review match") : `Matched · ${pair.matchMethod}`}
        </Badge>
        <button type="button" disabled={first} onClick={() => onMove(-1)} className="rounded-md border border-slate-200 px-2 py-1 text-xs text-slate-600 disabled:opacity-30" aria-label="Move product up">↑</button>
        <button type="button" disabled={last} onClick={() => onMove(1)} className="rounded-md border border-slate-200 px-2 py-1 text-xs text-slate-600 disabled:opacity-30" aria-label="Move product down">↓</button>
        <button type="button" disabled={!replacementCount} onClick={onReplace} className="rounded-md border border-brand-200 px-2 py-1 text-xs font-medium text-brand-700 disabled:opacity-40">Replace</button>
        <button type="button" onClick={onRemove} className="rounded-md border border-rose-200 px-2 py-1 text-xs font-medium text-rose-700">Remove</button>
        <span className="sr-only">{side} segment</span>
      </div>
    </div>
  );
}

export function NewsletterAutomation() {
  const auth = useSupabaseAuth();
  const supabase = useMemo(() => getSupabaseClient(), []);
  const [settings, setSettings] = useLocalJson(SETTINGS_KEY, DEFAULT_SETTINGS);
  const [history, setHistory] = useLocalJson<NewsletterHistory[]>(HISTORY_KEY, []);
  const [seenPairIds, setSeenPairIds] = useLocalJson<string[]>(SEEN_PAIR_IDS_KEY, []);
  const [high, setHigh] = useState<ProductPair[]>([]);
  const [low, setLow] = useState<ProductPair[]>([]);
  const [candidates, setCandidates] = useState<ProductPair[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [hasGenerated, setHasGenerated] = useState(false);
  const [approved, setApproved] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [categoryDraft, setCategoryDraft] = useState("");
  const busyRef = useRef(false);
  const [cloudDataReady, setCloudDataReady] = useState(false);
  const legacySettingsRef = useRef(settings);
  const legacyHistoryRef = useRef(history);
  const legacySeenRef = useRef(seenPairIds);

  useEffect(() => {
    if (!supabase || !auth?.user.id) return;
    let cancelled = false;
    let loadSucceeded = false;
    const loadCloudData = async () => {
      try {
        const [settingsResult, historyResult, seenResult] = await Promise.all([
          supabase.from("newsletter_settings").select("settings").eq("owner_id", auth.user.id).maybeSingle(),
          supabase.from("newsletter_history").select("id,created_at,newsletter_date,theme,threshold_usd,high_products,low_products,export_name,export_format").eq("owner_id", auth.user.id).order("created_at", { ascending: false }).limit(30),
          supabase.from("newsletter_seen_products").select("product_key").eq("owner_id", auth.user.id),
        ]);
        if (settingsResult.error) throw settingsResult.error;
        if (historyResult.error) throw historyResult.error;
        if (seenResult.error) throw seenResult.error;
        if (settingsResult.data?.settings) setSettings({ ...DEFAULT_SETTINGS, ...(settingsResult.data.settings as Partial<AutomationSettings>) });
        else {
          const { error } = await supabase.from("newsletter_settings").upsert({ owner_id: auth.user.id, settings: legacySettingsRef.current }, { onConflict: "owner_id" });
          if (error) throw error;
        }
        const cloudHistory: NewsletterHistory[] = (historyResult.data ?? []).map((row) => ({
          id: row.id,
          createdAt: row.created_at,
          newsletterDate: row.newsletter_date ?? "",
          theme: row.theme ?? "",
          thresholdUsd: Number(row.threshold_usd ?? 40),
          high: row.high_products as ProductPair[],
          low: row.low_products as ProductPair[],
          exportName: row.export_name ?? "newsletter.xlsx",
          exportFormat: row.export_format as NewsletterExportFormat,
        }));
        const cloudSeen = (seenResult.data ?? []).map((row) => row.product_key);
        if (cloudHistory.length) {
          setHistory(cloudHistory);
        } else if (legacyHistoryRef.current.length) {
          const { error } = await supabase.from("newsletter_history").insert(legacyHistoryRef.current.map((entry) => ({
            id: entry.id,
            owner_id: auth.user.id,
            newsletter_date: entry.newsletterDate || null,
            theme: entry.theme,
            threshold_usd: entry.thresholdUsd,
            export_format: entry.exportFormat ?? "xlsx",
            export_name: entry.exportName,
            high_products: entry.high,
            low_products: entry.low,
            created_at: entry.createdAt,
          })));
          if (error) throw error;
        }
        if (cloudSeen.length) setSeenPairIds(cloudSeen);
        else if (legacySeenRef.current.length) {
          const { error } = await supabase.from("newsletter_seen_products").upsert(legacySeenRef.current.map((product_key) => ({ owner_id: auth.user.id, product_key })), { onConflict: "owner_id,product_key" });
          if (error) throw error;
        }
        loadSucceeded = true;
      } catch (error) {
        if (!cancelled) setError(error instanceof Error ? `Supabase history sync failed: ${error.message}` : "Supabase history sync failed.");
      } finally {
        if (!cancelled && loadSucceeded) setCloudDataReady(true);
      }
    };
    void loadCloudData();
    return () => { cancelled = true; };
  }, [supabase, auth?.user.id, setSettings, setHistory, setSeenPairIds]);

  useEffect(() => {
    if (!cloudDataReady || !supabase || !auth?.user.id) return;
    const timeoutId = window.setTimeout(() => {
      void (async () => {
        try {
          const { error: settingsError } = await supabase.from("newsletter_settings").upsert({ owner_id: auth.user.id, settings }, { onConflict: "owner_id" });
          if (settingsError) throw settingsError;
          const historyRows = history.map((entry) => ({
            id: entry.id,
            owner_id: auth.user.id,
            newsletter_date: entry.newsletterDate || null,
            theme: entry.theme,
            threshold_usd: entry.thresholdUsd,
            export_format: entry.exportFormat ?? "xlsx",
            export_name: entry.exportName,
            high_products: entry.high,
            low_products: entry.low,
            created_at: entry.createdAt,
          }));
          if (historyRows.length) {
            const { error } = await supabase.from("newsletter_history").upsert(historyRows, { onConflict: "id" });
            if (error) throw error;
          }
          let removeOldHistory = supabase.from("newsletter_history").delete().eq("owner_id", auth.user.id);
          if (historyRows.length) removeOldHistory = removeOldHistory.not("id", "in", `(${historyRows.map((row) => row.id).join(",")})`);
          const { error: removeHistoryError } = await removeOldHistory;
          if (removeHistoryError) throw removeHistoryError;
          if (seenPairIds.length) {
            const { error } = await supabase.from("newsletter_seen_products").upsert(seenPairIds.map((product_key) => ({ owner_id: auth.user.id, product_key })), { onConflict: "owner_id,product_key" });
            if (error) throw error;
          }
        } catch (error) {
          setError(error instanceof Error ? `Supabase save failed: ${error.message}` : "Supabase save failed.");
        }
      })();
    }, 500);
    return () => window.clearTimeout(timeoutId);
  }, [cloudDataReady, settings, history, seenPairIds, supabase, auth?.user.id]);

  const updateSettings = useCallback((patch: Partial<AutomationSettings>) => {
    setSettings((current) => ({ ...current, ...patch }));
  }, [setSettings]);

  const generate = useCallback(async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setLoading(true);
    setError("");
    setStatus("Fetching live products and matching both stores…");
    const excludedPairIds = [...new Set([
      ...seenPairIds,
      ...history.flatMap((record) => [...record.high, ...record.low].flatMap(repeatGuardKeys)),
    ])];
    try {
      const response = await fetch("/api/newsletter-automation/discover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          internationalUrl: settings.internationalUrl,
          localUrl: settings.localUrl,
          theme: settings.theme,
          categories: splitList(settings.categories),
          excludeCategories: splitList(settings.excludeCategories),
          thresholdUsd: Number(settings.thresholdUsd),
          quantity: Number(settings.quantity),
          discountedOnly: settings.discountedOnly,
          excludedPairIds,
        }),
      });
      const data = await response.json() as {
        pairs?: ProductPair[];
        high?: ProductPair[];
        low?: ProductPair[];
        warnings?: string[];
        error?: string;
      };
      if (!response.ok || !data.pairs || !data.high || !data.low) throw new Error(data.error ?? `Product discovery failed (${response.status}).`);
      setCandidates(data.pairs);
      setHigh(data.high);
      setLow(data.low);
      setSeenPairIds((ids) => [...new Set([
        ...ids,
        ...history.flatMap((record) => [...record.high, ...record.low].flatMap(repeatGuardKeys)),
        ...data.high!.flatMap(repeatGuardKeys),
        ...data.low!.flatMap(repeatGuardKeys),
      ])]);
      setHasGenerated(true);
      setApproved(false);
      setStatus(`${data.high.length} high-price and ${data.low.length} low-price matched pair(s) ready to review. ${data.warnings?.join(" ") ?? ""}`);
      if (!data.high.length && !data.low.length) setStatus("No new eligible matched products found. Previously generated products are skipped; try broader filters or check again after the store catalog changes.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load product data.");
      setStatus("");
    } finally {
      busyRef.current = false;
      setLoading(false);
    }
  }, [history, seenPairIds, setSeenPairIds, settings]);

  const allSelectedIds = useMemo(() => new Set([...high, ...low].map((pair) => pair.id)), [high, low]);
  const replacementOptions = useCallback((segment: "high" | "low", currentId: string) => {
    const threshold = Number(settings.thresholdUsd);
    return candidates.filter((pair) => {
      if (pair.id === currentId || allSelectedIds.has(pair.id) || (pair.needsReview && !pair.approved)) return false;
      return segment === "high" ? pair.international.price >= threshold : pair.international.price < threshold;
    }).sort((a, b) => b.relevance - a.relevance);
  }, [allSelectedIds, candidates, settings.thresholdUsd]);

  const addPair = useCallback((pair: ProductPair): string | null => {
    if ([...high, ...low].some((item) => item.id === pair.id || item.international.handle === pair.international.handle || item.local.handle === pair.local.handle)) return "This product is already in a list.";
    const threshold = Number(settings.thresholdUsd);
    const segment = pair.international.price >= (Number.isFinite(threshold) ? threshold : 40) ? "high" : "low";
    if ((segment === "high" ? high : low).length >= 100) return "Each list can contain at most 100 products.";
    if (segment === "high") setHigh((items) => [...items, pair]); else setLow((items) => [...items, pair]);
    setSeenPairIds((ids) => [...new Set([...ids, ...repeatGuardKeys(pair)])]);
    setHasGenerated(true);
    setApproved(false);
    return null;
  }, [high, low, settings.thresholdUsd, setSeenPairIds]);

  const replacePair = useCallback((segment: "high" | "low", index: number) => {
    const current = segment === "high" ? high : low;
    const candidatesForSlot = replacementOptions(segment, current[index].id);
    if (!candidatesForSlot.length) return;
    const replacement = candidatesForSlot[0];
    const update = (items: ProductPair[]) => items.map((item, itemIndex) => itemIndex === index ? replacement : item);
    if (segment === "high") setHigh(update); else setLow(update);
    setSeenPairIds((ids) => [...new Set([...ids, ...repeatGuardKeys(replacement)])]);
  }, [high, low, replacementOptions, setSeenPairIds]);

  const approveUncertain = useCallback((pair: ProductPair) => {
    const approvedPair = { ...pair, approved: true };
    setCandidates((items) => items.map((item) => item.id === pair.id ? approvedPair : item));
    setSeenPairIds((ids) => [...new Set([...ids, ...repeatGuardKeys(pair)])]);
    const threshold = Number(settings.thresholdUsd);
    if (pair.international.price >= threshold) {
      setHigh((items) => items.length < Number(settings.quantity) && !items.some((item) => item.id === pair.id) ? [...items, approvedPair] : items);
    } else {
      setLow((items) => items.length < Number(settings.quantity) && !items.some((item) => item.id === pair.id) ? [...items, approvedPair] : items);
    }
  }, [setSeenPairIds, settings.quantity, settings.thresholdUsd]);

  const approveAndExport = useCallback(async () => {
    if ((!high.length && !low.length) || exporting) return;
    setExporting(true);
    setError("");
    setStatus("Preparing your selected file format…");
    const date = settings.newsletterDate || new Date().toISOString().slice(0, 10);
    const exportFormat = settings.exportFormat ?? "xlsx";
    const fileName = `newsletter-products-${date}-${safeFilePart(settings.theme)}.${exportFormat}`;
    try {
      await downloadNewsletterFile(high, low, fileName, exportFormat, settings.theme, date);
      const entry: NewsletterHistory = {
        id: crypto.randomUUID(),
        createdAt: new Date().toISOString(),
        newsletterDate: date,
        theme: settings.theme,
        thresholdUsd: Number(settings.thresholdUsd),
        high,
        low,
        exportName: fileName,
        exportFormat,
      };
      setHistory((items) => [entry, ...items].slice(0, 30));
      setApproved(true);
      setStatus(`Approved and downloaded ${fileName}. Selection saved in this browser's history.`);
    } catch (cause) {
      setStatus("");
      setError(cause instanceof Error ? cause.message : "The file could not be created. Please try again.");
    } finally {
      setExporting(false);
    }
  }, [exporting, high, low, setHistory, settings]);

  const downloadHistoryEntry = useCallback(async (entry: NewsletterHistory, format: NewsletterExportFormat) => {
    try {
      const baseName = entry.exportName.replace(/\.(xlsx|pdf|docx)$/i, "") || `newsletter-products-${entry.newsletterDate}-${safeFilePart(entry.theme)}`;
      await downloadNewsletterFile(entry.high, entry.low, `${baseName}.${format}`, format, entry.theme, entry.newsletterDate);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The saved file could not be recreated.");
    }
  }, []);

  const deleteHistoryEntry = useCallback((id: string) => {
    if (!window.confirm("Delete this newsletter from history? This will not reset the no-repeat product list.")) return;
    const historicalPairIds = history.flatMap((record) => [...record.high, ...record.low].flatMap(repeatGuardKeys));
    setSeenPairIds((ids) => [...new Set([...ids, ...historicalPairIds])]);
    setHistory((items) => items.filter((item) => item.id !== id));
  }, [history, setHistory, setSeenPairIds]);
  const clearHistory = useCallback(() => {
    if (!history.length || !window.confirm("Delete all saved newsletter history? Previously generated products will still be skipped.")) return;
    const historicalPairIds = history.flatMap((record) => [...record.high, ...record.low].flatMap(repeatGuardKeys));
    setSeenPairIds((ids) => [...new Set([...ids, ...historicalPairIds])]);
    setHistory([]);
  }, [history, setHistory, setSeenPairIds]);

  const activeCategories = useMemo(() => [...new Set([...COMMON_CATEGORIES, ...candidates.map((pair) => pair.international.productType).filter(Boolean)])].sort(), [candidates]);
  const selectedCategories = useMemo(() => splitList(settings.categories), [settings.categories]);
  const addCategory = useCallback((value: string) => {
    const category = value.trim().replace(/[,;]+$/, "").trim();
    if (!category || selectedCategories.some((item) => item.toLowerCase() === category.toLowerCase())) return;
    updateSettings({ categories: [...selectedCategories, category].join(", ") });
  }, [selectedCategories, updateSettings]);
  const removeCategory = useCallback((value: string) => {
    updateSettings({ categories: selectedCategories.filter((item) => item.toLowerCase() !== value.toLowerCase()).join(", ") });
  }, [selectedCategories, updateSettings]);
  const reviewedPairs = useMemo(() => candidates.filter((pair) => pair.needsReview && !pair.approved && !allSelectedIds.has(pair.id)), [allSelectedIds, candidates]);

  return (
    <>
      <PageHeader
        title="Newsletter Automation"
        description="Discover live Shopify products, match them across international and local stores, then review and export four synchronized product lists."
        action={<Badge tone="blue">USD threshold · actual local PKR prices</Badge>}
      />
      <div className="space-y-6 px-5 py-6 md:px-8">
        <Card>
          <CardHeader title="1 · Set up this newsletter" description="Website URLs and defaults are saved in this browser. Store feeds are checked fresh each time." />
          <div className="grid gap-4 p-5 sm:grid-cols-2 xl:grid-cols-3">
            <Input label="International website URL (USD)" type="url" value={settings.internationalUrl} onChange={(event) => updateSettings({ internationalUrl: event.target.value })} placeholder="https://int.example.com/" />
            <Input label="Local website URL (PKR)" type="url" value={settings.localUrl} onChange={(event) => updateSettings({ localUrl: event.target.value })} placeholder="https://example.com/" />
            <Input label="Newsletter date" type="date" value={settings.newsletterDate} onChange={(event) => updateSettings({ newsletterDate: event.target.value })} />
            <div className="space-y-2">
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-slate-600">Theme / campaign</span>
                <input value={settings.theme} onChange={(event) => updateSettings({ theme: event.target.value })} placeholder="e.g. Eid gifts, birthday, wedding" className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100" />
              </label>
              <label className="block">
                <span className="sr-only">Choose a campaign keyword</span>
                <select value={CAMPAIGN_THEMES.find((theme) => theme.toLowerCase() === settings.theme.trim().toLowerCase()) ?? ""} onChange={(event) => { if (event.target.value) updateSettings({ theme: event.target.value }); }} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-600 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100">
                  <option value="">Choose a campaign keyword…</option>
                  {CAMPAIGN_THEMES.map((theme) => <option value={theme} key={theme}>{theme}</option>)}
                </select>
              </label>
              <p className="text-xs text-slate-500">Campaign choose ya theme type karein; Generate Now par matching live products automatically select honge.</p>
            </div>
            <div className="space-y-2">
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-slate-600">Include categories (optional · select multiple)</span>
                <select value="" onChange={(event) => addCategory(event.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-600 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100">
                  <option value="">Add a store category…</option>
                  {activeCategories.filter((category) => !selectedCategories.some((selected) => selected.toLowerCase() === category.toLowerCase())).map((category) => <option value={category} key={category}>{category}</option>)}
                </select>
              </label>
              <div className="flex gap-2">
                <input value={categoryDraft} onChange={(event) => setCategoryDraft(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === ",") { event.preventDefault(); addCategory(categoryDraft); setCategoryDraft(""); } }} placeholder="Or type a category" aria-label="Type a category to include" className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100" />
                <Button type="button" variant="secondary" onClick={() => { addCategory(categoryDraft); setCategoryDraft(""); }} disabled={!categoryDraft.trim()}>Add</Button>
              </div>
              {selectedCategories.length ? <div className="flex flex-wrap gap-2" aria-label="Selected categories">
                {selectedCategories.map((category) => <span key={category} className="inline-flex items-center gap-1.5 rounded-full border border-brand-200 bg-brand-50 py-1 pl-3 pr-1 text-xs font-medium text-brand-800">
                  {category}<button type="button" onClick={() => removeCategory(category)} aria-label={`Remove ${category}`} className="rounded-full px-1.5 py-0.5 text-brand-700 hover:bg-brand-100">×</button>
                </span>)}
              </div> : <p className="text-xs text-slate-500">Select store categories or add your own. Products matching any selected category will be included.</p>}
            </div>
            <Input label="Exclude categories (optional)" value={settings.excludeCategories} onChange={(event) => updateSettings({ excludeCategories: event.target.value })} placeholder="e.g. Add-ons, Gift cards" />
            <Input label="High-price threshold (USD)" type="number" min="0" step="0.01" value={settings.thresholdUsd} onChange={(event) => updateSettings({ thresholdUsd: event.target.value })} />
            <Input label="Products per newsletter" type="number" min="1" max="100" value={settings.quantity} onChange={(event) => updateSettings({ quantity: event.target.value })} />
            <label className="flex items-center gap-2 self-end rounded-lg border border-slate-200 px-3 py-2.5 text-sm text-slate-700">
              <input type="checkbox" checked={settings.discountedOnly} onChange={(event) => updateSettings({ discountedOnly: event.target.checked })} className="h-4 w-4 accent-brand-600" />
              International products must be discounted
            </label>
            <p className="self-end rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs text-emerald-800">No-repeat is on in this browser: generated products are skipped until new eligible products run out.</p>
          </div>
          <div className="border-t border-slate-100 px-5 py-4">
            <div className="flex flex-wrap items-center gap-3">
              <Button onClick={() => void generate()} disabled={loading || exporting || !settings.internationalUrl || !settings.localUrl}>
                {loading ? "Finding products…" : "Generate Now"}
              </Button>
              <span className="text-xs text-slate-500">Only live products returned by the two Shopify stores are used. No product details are invented.</span>
            </div>
            {error ? <p role="alert" className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p> : null}
            {status ? <p role="status" className="mt-3 rounded-lg bg-brand-50 px-3 py-2 text-sm text-brand-800">{status}</p> : null}
          </div>
        </Card>

        <AddProducts candidates={candidates.filter((pair) => pair.approved && !allSelectedIds.has(pair.id))} onAdd={addPair} disabled={loading || exporting} />

        {hasGenerated ? (
          <>
            {reviewedPairs.length ? <Card>
              <CardHeader title={`2 · Review uncertain matches · ${reviewedPairs.length}`} description="Similarity matches are not silently paired. Check the actual titles and approve only when they are the same product." />
              <div className="divide-y divide-slate-100">
                {reviewedPairs.slice(0, 40).map((pair) => <div key={pair.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div className="min-w-0"><div className="text-sm font-medium text-slate-800">{pair.international.title} <span className="text-slate-400">↔</span> {pair.local.title}</div><div className="mt-1 text-xs text-slate-500">Similarity {Math.round(pair.confidence * 100)}% · {pair.international.sku || "No intl SKU"} / {pair.local.sku || "No local SKU"}</div></div>
                  <Button variant="secondary" onClick={() => approveUncertain(pair)}>Approve this pair</Button>
                </div>)}
              </div>
            </Card> : null}
            <NewsletterList title="3 · International · High price" subtitle={`International price ≥ ${money(Number(settings.thresholdUsd), "USD")} · local counterpart is synced in the Excel export`} pairs={high} segment="high" onUpdate={setHigh} replacementOptions={replacementOptions} onReplace={replacePair} />
            <NewsletterList title="4 · International · Low price" subtitle={`International price < ${money(Number(settings.thresholdUsd), "USD")} · local counterpart is synced in the Excel export`} pairs={low} segment="low" onUpdate={setLow} replacementOptions={replacementOptions} onReplace={replacePair} />
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand-200 bg-brand-50 p-4">
              <div><div className="text-sm font-semibold text-brand-950">Review the two international price lists</div><div className="mt-1 text-xs text-brand-800">Local product matches stay synchronized and are included in the Excel export.</div>{approved ? <Badge tone="green">Approved & exported</Badge> : null}</div>
              <div className="flex flex-wrap items-end gap-2">
                <label className="block"><span className="mb-1 block text-xs font-medium text-brand-900">Download format</span><select value={settings.exportFormat ?? "xlsx"} onChange={(event) => updateSettings({ exportFormat: event.target.value as NewsletterExportFormat })} disabled={exporting} className="rounded-lg border border-brand-200 bg-white px-3 py-2 text-sm text-slate-700"><option value="xlsx">Excel (.xlsx)</option><option value="pdf">PDF (.pdf)</option><option value="docx">Word (.docx)</option></select></label>
                <Button variant="secondary" onClick={() => void generate()} disabled={loading || exporting}>{loading ? "Regenerating…" : "Regenerate"}</Button>
                <Button onClick={() => void approveAndExport()} disabled={loading || exporting || (!high.length && !low.length)}>{exporting ? "Preparing file…" : `Approve & download ${settings.exportFormat === "pdf" ? "PDF" : settings.exportFormat === "docx" ? "Word" : "Excel"}`}</Button>
              </div>
            </div>
          </>
        ) : null}

        <Card>
          <CardHeader title={`Newsletter history · ${history.length}`} description="History is saved in this browser only. Deleting history does not reset the no-repeat product list." action={history.length ? <Button variant="danger" onClick={clearHistory}>Clear history</Button> : undefined} />
          {history.length ? <div className="divide-y divide-slate-100">{history.map((entry) => <div key={entry.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3"><div><div className="text-sm font-medium text-slate-800">{entry.newsletterDate} · {entry.theme || "Unthemed campaign"}</div><div className="mt-0.5 text-xs text-slate-500">{entry.high.length} high · {entry.low.length} low · ${entry.thresholdUsd} threshold · {new Date(entry.createdAt).toLocaleString()}</div><div className="mt-0.5 text-[11px] text-slate-400">{entry.exportName}</div></div><HistoryDownload entry={entry} onDownload={downloadHistoryEntry} onDelete={deleteHistoryEntry} /></div>)}</div> : <p className="px-5 py-5 text-sm text-slate-500">No saved newsletters in history. New generations are still tracked separately to prevent repeats.</p>}
        </Card>
      </div>
    </>
  );
}

function HistoryDownload({ entry, onDownload, onDelete }: {
  entry: NewsletterHistory;
  onDownload: (entry: NewsletterHistory, format: NewsletterExportFormat) => Promise<void>;
  onDelete: (id: string) => void;
}) {
  const [format, setFormat] = useState<NewsletterExportFormat>(entry.exportFormat ?? "xlsx");
  const [busy, setBusy] = useState(false);
  const download = async () => {
    setBusy(true);
    try { await onDownload(entry, format); } finally { setBusy(false); }
  };
  return <div className="flex flex-wrap items-end gap-2">
    <label className="text-xs font-medium text-slate-600">Download format
      <select aria-label={`Download format for ${entry.newsletterDate} ${entry.theme || "newsletter"}`} value={format} onChange={(event) => setFormat(event.target.value as NewsletterExportFormat)} disabled={busy} className="mt-1 block rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700">
        <option value="pdf">PDF (.pdf)</option><option value="xlsx">Excel (.xlsx)</option><option value="docx">Word (.docx)</option>
      </select>
    </label>
    <Button variant="secondary" disabled={busy} onClick={() => void download()}>{busy ? "Preparing…" : "Download again"}</Button>
    <Button variant="danger" disabled={busy} onClick={() => onDelete(entry.id)}>Delete</Button>
  </div>;
}

function NewsletterList({ title, subtitle, pairs, segment, onUpdate, replacementOptions, onReplace }: {
  title: string;
  subtitle: string;
  pairs: ProductPair[];
  segment: "high" | "low";
  onUpdate: (updater: (items: ProductPair[]) => ProductPair[]) => void;
  replacementOptions: (segment: "high" | "low", currentId: string) => ProductPair[];
  onReplace: (segment: "high" | "low", index: number) => void;
}) {
  return (
    <Card>
      <CardHeader title={title} description={`${subtitle} · ${pairs.length} products`} />
      {pairs.length ? (
        <div className="divide-y divide-slate-100">
          {pairs.map((pair, index) => (
            <ProductCard
              key={pair.id}
              pair={pair}
              side={segment}
              first={index === 0}
              last={index === pairs.length - 1}
              replacementCount={replacementOptions(segment, pair.id).length}
              onRemove={() => onUpdate((items) => items.filter((_, itemIndex) => itemIndex !== index))}
              onReplace={() => onReplace(segment, index)}
              onMove={(step) => onUpdate((items) => moveItem(items, index, step))}
            />
          ))}
        </div>
      ) : <p className="px-5 py-5 text-sm text-slate-500">No products in this segment yet. Regenerate with broader filters or approve a reviewed match.</p>}
    </Card>
  );
}


function AddProducts({ candidates, onAdd, disabled }: { candidates: ProductPair[]; onAdd: (pair: ProductPair) => string | null; disabled: boolean }) {
  const [selected, setSelected] = useState("");
  const [search, setSearch] = useState("");
  const [internationalLink, setInternationalLink] = useState("");
  const [localLink, setLocalLink] = useState("");
  const [preview, setPreview] = useState<ProductPair | null>(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  const searchTerms = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const filteredCandidates = candidates.filter((pair) => {
    const text = [pair.international.title, pair.local.title, pair.international.sku, pair.local.sku, pair.international.handle, pair.local.handle].join(" ").toLowerCase();
    return searchTerms.every((term) => text.includes(term));
  });

  async function loadLinks() {
    setMessage(""); setPreview(null); setLoading(true);
    try {
      const response = await fetch("/api/newsletter-automation/manual-product", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ internationalLink, localLink }),
      });
      const result = await response.json() as { pair?: ProductPair; error?: string };
      if (!response.ok || !result.pair) throw new Error(result.error || "Could not load the product links.");
      setPreview(result.pair);
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not load the product links."); }
    finally { setLoading(false); }
  }
  function add(pair: ProductPair) {
    const error = onAdd(pair);
    setMessage(error ?? `Added ${pair.international.title} to its price list.`);
    if (!error) { setPreview(null); setSelected(""); }
  }
  return <Card>
    <CardHeader title="Add products" description="Add an available matched product, or paste both store links to add a product manually. Products go into the high or low list based on their USD price." />
    <div className="space-y-4 p-5">
      <div>
        <Input label="Search matched products" type="search" value={search} disabled={disabled || loading} onChange={(event) => { setSearch(event.target.value); setSelected(""); }} placeholder="Search by product name, SKU or handle" />
        <p className="mt-1 text-xs text-slate-500">Searches available approved matches from the latest generation, not the full store catalog.</p>
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <label className="block min-w-0 flex-1"><span className="mb-1 block text-xs font-medium text-slate-600">Available matched products</span>
          <select value={selected} onChange={(event) => setSelected(event.target.value)} disabled={disabled || loading} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
            <option value="">{!candidates.length ? "No available matched products — generate first" : !filteredCandidates.length ? "No matching products found" : "Choose a product"}</option>
            {filteredCandidates.map((pair) => <option key={pair.id} value={pair.id}>{pair.international.title} · {money(pair.international.price, "USD")} ↔ {pair.local.title}</option>)}
          </select>
        </label>
        <Button variant="secondary" disabled={disabled || loading || !filteredCandidates.some((pair) => pair.id === selected)} onClick={() => { const pair = filteredCandidates.find((item) => item.id === selected); if (pair) add(pair); }}>Add product</Button>
      </div>
      <div className="border-t border-slate-100 pt-4">
        <div className="mb-2 text-sm font-semibold text-slate-800">Add using product links</div>
        <p className="mb-3 text-xs text-slate-500">Paste the matching international (USD) and local (PKR) product page links. Review both products before adding; manual additions bypass discovery filters and no-repeat history.</p>
        <div className="grid gap-3 md:grid-cols-2">
          <Input label="International product link (USD)" type="url" value={internationalLink} disabled={disabled || loading} onChange={(event) => { setInternationalLink(event.target.value); setPreview(null); }} placeholder="https://int.sentimentsexpress.com/products/..." />
          <Input label="Local product link (PKR)" type="url" value={localLink} disabled={disabled || loading} onChange={(event) => { setLocalLink(event.target.value); setPreview(null); }} placeholder="https://sentimentsexpress.com/products/..." />
        </div>
        <div className="mt-3"><Button variant="secondary" disabled={disabled || loading || !internationalLink.trim() || !localLink.trim()} onClick={() => void loadLinks()}>{loading ? "Loading products…" : "Review links"}</Button></div>
        {preview ? <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-slate-800"><p>Confirm these are the same product:</p><p className="mt-1">International: {preview.international.title} · {money(preview.international.price, "USD")}</p><p>Local: {preview.local.title} · {money(preview.local.price, "PKR")}</p><div className="mt-2"><Button disabled={disabled} onClick={() => add(preview)}>Confirm &amp; add product</Button></div></div> : null}
      </div>
      {message ? <p role="status" className="text-sm text-slate-700">{message}</p> : null}
    </div>
  </Card>;
}
