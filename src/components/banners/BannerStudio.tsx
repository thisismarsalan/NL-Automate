"use client";

import { useCallback, useMemo, useRef, useState } from "react";

import {
  BODY_HEIGHT,
  BODY_WIDTH,
  DEFAULT_HERO,
  DEFAULT_SECTION,
  HERO_HEIGHT,
  HERO_WIDTH,
} from "@/lib/banners/types";
import type { BannerTheme, HeroMode, Product } from "@/lib/banners/types";
import { getTheme, THEMES } from "@/lib/banners/themes";
import {
  bodyBannerSvg,
  heroCollageSvg,
  heroPhotoSvg,
  sectionBannerSvg,
  slugify,
} from "@/lib/banners/svg";
import {
  guessColumns,
  isSupportedSpreadsheet,
  parseSpreadsheet,
  toProducts,
} from "@/lib/banners/excel";
import type { ColumnMap, ParsedSheet } from "@/lib/banners/excel";
import { SAMPLE_PRODUCTS } from "@/lib/banners/sample";
import {
  buildZip,
  downloadBlob,
  downloadText,
  inlineSvgAssets,
  svgToPngBlob,
} from "@/lib/banners/export";
import { Badge, Button, Card, CardHeader } from "@/components/ui";

interface BannerItem {
  id: string;
  kind: "hero" | "section" | "body";
  label: string;
  width: number;
  height: number;
  svg: string;
  fileBase: string;
}

export function BannerStudio() {
  const fileRef = useRef<HTMLInputElement>(null);

  const [sheet, setSheet] = useState<ParsedSheet | null>(null);
  const [headers, setHeaders] = useState<string[]>([]);
  const [rows, setRows] = useState<ParsedSheet["rows"]>([]);
  const [map, setMap] = useState<ColumnMap>({
    name: "",
    price: "",
    image: "",
    link: "",
  });
  const [products, setProducts] = useState<Product[]>([]);
  const [parseError, setParseError] = useState<string | null>(null);

  const [themeId, setThemeId] = useState<string>(THEMES[0].id);
  const [heroMode, setHeroMode] = useState<HeroMode>("collage");
  const [hero, setHero] = useState({ ...DEFAULT_HERO });
  const [heroImage, setHeroImage] = useState("");
  const [includeSection, setIncludeSection] = useState(false);
  const [sectionText, setSectionText] = useState(DEFAULT_SECTION.text);

  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const theme: BannerTheme = getTheme(themeId);

  const flash = useCallback((message: string) => {
    setNotice(message);
    window.setTimeout(() => setNotice(null), 4000);
  }, []);

  const onFile = useCallback(
    async (file: File | undefined | null) => {
      if (!file) return;
      setParseError(null);

      if (!isSupportedSpreadsheet(file.name)) {
        setParseError(
          `"${file.name}" is not a spreadsheet. Upload .xlsx, .xls, .csv or .ods.`
        );
        return;
      }

      try {
        const parsed = await parseSpreadsheet(file);
        if (parsed.rows.length === 0) {
          setParseError("That sheet has no data rows.");
          return;
        }
        setSheet(parsed);
        setHeaders(parsed.headers);
        setRows(parsed.rows);
        setMap(guessColumns(parsed.headers));
        setProducts([]);
      } catch (error) {
        setParseError(
          error instanceof Error ? error.message : "Could not read that file."
        );
      }
    },
    []
  );

  const applyMapping = useCallback(() => {
    const next = toProducts(rows, map);
    if (next.length === 0) {
      setParseError("No usable rows — check the name and image columns.");
      return;
    }
    setParseError(null);
    setProducts(next);
    flash(`Loaded ${next.length} products from “${sheet?.sheetName ?? "sheet"}”`);
  }, [rows, map, sheet, flash]);

  const patchProduct = useCallback(
    (id: string, patch: Partial<Product>) => {
      setProducts((prev) =>
        prev.map((p) => (p.id === id ? { ...p, ...patch } : p))
      );
    },
    []
  );

  const bodyProducts = useMemo(
    () => products.filter((p) => p.inBody),
    [products]
  );
  const heroProducts = useMemo(
    () => products.filter((p) => p.inHero),
    [products]
  );

  const banners = useMemo<BannerItem[]>(() => {
    const list: BannerItem[] = [];

    const heroSvg =
      heroMode === "photo"
        ? heroPhotoSvg(heroImage || heroProducts[0]?.imageUrl || "", theme, hero)
        : heroCollageSvg(heroProducts, theme, hero);

    list.push({
      id: "hero",
      kind: "hero",
      label: `Hero · ${HERO_WIDTH}×${HERO_HEIGHT}`,
      width: HERO_WIDTH,
      height: HERO_HEIGHT,
      svg: heroSvg,
      fileBase: "01-hero-1600x883",
    });

    let index = 2;
    if (includeSection && sectionText.trim()) {
      list.push({
        id: "section",
        kind: "section",
        label: `Section header · ${BODY_WIDTH}×${BODY_HEIGHT}`,
        width: BODY_WIDTH,
        height: BODY_HEIGHT,
        svg: sectionBannerSvg(sectionText, theme),
        fileBase: `${String(index).padStart(2, "0")}-section-1600x729`,
      });
      index += 1;
    }

    bodyProducts.forEach((product, i) => {
      list.push({
        id: `body-${product.id}`,
        kind: "body",
        label: `${product.name} · ${BODY_WIDTH}×${BODY_HEIGHT}`,
        width: BODY_WIDTH,
        height: BODY_HEIGHT,
        svg: bodyBannerSvg(product, theme, i % 2 === 0),
        fileBase: `${String(index).padStart(2, "0")}-${slugify(product.name)}-1600x729`,
      });
      index += 1;
    });

    return list;
  }, [
    bodyProducts,
    heroImage,
    heroMode,
    heroProducts,
    hero,
    includeSection,
    sectionText,
    theme,
  ]);

  const exportSvg = useCallback(
    (item: BannerItem) => {
      downloadText(
        item.svg,
        `${item.fileBase}.svg`,
        "image/svg+xml;charset=utf-8"
      );
    },
    []
  );

  const exportPng = useCallback(
    async (item: BannerItem) => {
      setBusy(item.id);
      try {
        const inlined = await inlineSvgAssets(item.svg);
        const blob = await svgToPngBlob(inlined, item.width, item.height);
        downloadBlob(blob, `${item.fileBase}.png`);
        flash(`Saved ${item.fileBase}.png at ${item.width}×${item.height}`);
      } catch (error) {
        flash(
          error instanceof Error
            ? error.message
            : "PNG export failed for this banner."
        );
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
              blob: new Blob([item.svg], {
                type: "image/svg+xml;charset=utf-8",
              }),
            });
          } else {
            const inlined = await inlineSvgAssets(item.svg);
            entries.push({
              name: `${item.fileBase}.png`,
              blob: await svgToPngBlob(inlined, item.width, item.height),
            });
          }
        }
        downloadBlob(
          await buildZip(entries),
          `nl-automate-banners-${format}.zip`
        );
        flash(`Zipped ${entries.length} ${format.toUpperCase()} files`);
      } catch (error) {
        flash(error instanceof Error ? error.message : "Bulk export failed.");
      } finally {
        setBusy(null);
      }
    },
    [banners, flash]
  );

  return (
    <div className="space-y-6 px-8 py-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Banner Studio</h1>
          <p className="mt-1 text-sm text-slate-500">
            Excel → hero banner (1600×883) + body banners (1600×729). Export as
            SVG for Figma / Canva, or PNG at exact size.
          </p>
        </div>
        <div className="flex gap-2">
          {notice ? (
            <span className="self-center text-xs font-medium text-emerald-600">
              {notice}
            </span>
          ) : null}
          <Button
            variant="secondary"
            onClick={() => exportAll("svg")}
            disabled={banners.length === 0 || busy !== null}
          >
            {busy === "all" ? "Working…" : "All SVG (.zip)"}
          </Button>
          <Button
            onClick={() => exportAll("png")}
            disabled={banners.length === 0 || busy !== null}
          >
            All PNG (.zip)
          </Button>
        </div>
      </header>

      {/* Step 1 — upload */}
      <Card>
        <CardHeader
          title="1 · Upload your sheet"
          description="Accepts .xlsx, .xls, .xlsm, .csv, .tsv and .ods. Parsed in your browser — nothing is uploaded to a server."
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
              Drop your Excel file here, or click to browse
            </div>
            <div className="mt-1 text-xs text-slate-500">
              First sheet is read. Header row is required.
            </div>
            <input
              ref={fileRef}
              type="file"
              accept=".xlsx,.xls,.xlsm,.csv,.tsv,.ods"
              className="hidden"
              onChange={(e) => void onFile(e.target.files?.[0])}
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
              onClick={() => {
                setProducts(SAMPLE_PRODUCTS);
                setSheet(null);
                setRows([]);
                setHeaders([]);
                setParseError(null);
                setHeroImage("");
                flash("Loaded 4 sample products");
              }}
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
                onClick={() => {
                  setSheet(null);
                  setRows([]);
                  setHeaders([]);
                  setProducts([]);
                }}
              >
                Remove file
              </button>
            </div>
          ) : null}
        </div>
      </Card>

      {/* Step 2 — column mapping */}
      {sheet ? (
        <Card>
          <CardHeader
            title="2 · Map your columns"
            description="Auto-detected from your headers. Fix anything that looks wrong, then load the products."
          />
          <div className="grid gap-4 px-5 py-4 sm:grid-cols-2 xl:grid-cols-4">
            <ColumnSelect
              label="Product name"
              value={map.name}
              headers={headers}
              onChange={(v) => setMap((m) => ({ ...m, name: v }))}
            />
            <ColumnSelect
              label="Price"
              value={map.price}
              headers={headers}
              onChange={(v) => setMap((m) => ({ ...m, price: v }))}
            />
            <ColumnSelect
              label="Image URL"
              value={map.image}
              headers={headers}
              onChange={(v) => setMap((m) => ({ ...m, image: v }))}
              hint="Direct .jpg/.png/.webp link works best"
            />
            <ColumnSelect
              label="Product link (optional)"
              value={map.link}
              headers={headers}
              onChange={(v) => setMap((m) => ({ ...m, link: v }))}
            />
          </div>
          <div className="border-t border-slate-200 px-5 py-3">
            <Button onClick={applyMapping}>Load products</Button>
          </div>
        </Card>
      ) : null}

      {/* Step 3 — products */}
      {products.length > 0 ? (
        <Card>
          <CardHeader
            title="3 · Pick products"
            description="Tick “body” to include a banner. Tick “hero” to place the product in the hero collage."
            action={
              <Badge tone="blue">
                {bodyProducts.length} body · {heroProducts.length} hero
              </Badge>
            }
          />
          <div className="scroll-slim max-h-96 overflow-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-white">
                <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
                  <th className="px-4 py-2.5 font-medium">Image</th>
                  <th className="px-4 py-2.5 font-medium">Name</th>
                  <th className="px-4 py-2.5 font-medium">Price</th>
                  <th className="px-4 py-2.5 text-center font-medium">Body</th>
                  <th className="px-4 py-2.5 text-center font-medium">Hero</th>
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
                              (e.currentTarget as HTMLImageElement).style.opacity =
                                "0.25";
                            }}
                          />
                        ) : null}
                      </div>
                    </td>
                    <td className="px-4 py-2">
                      <input
                        value={p.name}
                        onChange={(e) =>
                          patchProduct(p.id, { name: e.target.value })
                        }
                        className="w-full min-w-40 rounded-md border border-transparent bg-transparent px-1.5 py-1 text-slate-800 hover:border-slate-300 focus:border-brand-500 focus:outline-none"
                      />
                      <input
                        value={p.imageUrl}
                        placeholder="image URL"
                        onChange={(e) =>
                          patchProduct(p.id, { imageUrl: e.target.value })
                        }
                        className="mt-0.5 w-full min-w-40 rounded-md border border-transparent bg-transparent px-1.5 py-0.5 font-mono text-[10px] text-slate-400 hover:border-slate-300 focus:border-brand-500 focus:outline-none"
                      />
                    </td>
                    <td className="px-4 py-2">
                      <input
                        value={p.price}
                        onChange={(e) =>
                          patchProduct(p.id, { price: e.target.value })
                        }
                        className="w-24 rounded-md border border-slate-300 px-2 py-1 text-slate-800 focus:border-brand-500 focus:outline-none"
                      />
                    </td>
                    <td className="px-4 py-2 text-center">
                      <input
                        type="checkbox"
                        checked={p.inBody}
                        onChange={(e) =>
                          patchProduct(p.id, { inBody: e.target.checked })
                        }
                        className="h-4 w-4 accent-brand-600"
                        aria-label={`Include ${p.name} in body banners`}
                      />
                    </td>
                    <td className="px-4 py-2 text-center">
                      <input
                        type="checkbox"
                        checked={p.inHero}
                        onChange={(e) =>
                          patchProduct(p.id, { inHero: e.target.checked })
                        }
                        className="h-4 w-4 accent-brand-600"
                        aria-label={`Include ${p.name} in hero collage`}
                      />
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
            description="Themes are transcribed from your existing newsletters."
          />

          <div className="grid gap-5 px-5 py-4 lg:grid-cols-2">
            <div>
              <div className="mb-2 text-xs font-medium text-slate-600">Theme</div>
              <div className="grid grid-cols-2 gap-2">
                {THEMES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setThemeId(t.id)}
                    className={`flex items-center gap-2.5 rounded-lg border px-3 py-2 text-left text-sm transition ${
                      themeId === t.id
                        ? "border-brand-500 bg-brand-50 ring-1 ring-brand-200"
                        : "border-slate-200 hover:border-slate-300"
                    }`}
                  >
                    <span
                      className={`h-7 w-7 shrink-0 rounded-md bg-gradient-to-br ${t.swatch} ring-1 ring-black/10`}
                    />
                    <span className="font-medium text-slate-800">{t.name}</span>
                  </button>
                ))}
              </div>

              <div className="mt-4 mb-2 text-xs font-medium text-slate-600">
                Hero layout
              </div>
              <div className="flex gap-2">
                {(
                  [
                    { id: "collage", label: "Collage (products right)" },
                    { id: "photo", label: "Photo (full bleed)" },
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
                <label className="mt-3 block">
                  <span className="mb-1 block text-xs font-medium text-slate-600">
                    Hero photo URL
                  </span>
                  <input
                    value={heroImage}
                    onChange={(e) => setHeroImage(e.target.value)}
                    placeholder="https://…/hero.jpg  (blank = first hero product)"
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-brand-500 focus:outline-none"
                  />
                </label>
              ) : (
                <p className="mt-3 text-xs text-slate-500">
                  Uses the {heroProducts.length} product(s) ticked “hero”.{" "}
                  {heroProducts.length === 0
                    ? "Tick at least one in step 3 — otherwise the hero has no imagery."
                    : ""}
                </p>
              )}
            </div>

            <div className="space-y-3">
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-slate-600">
                  Hero headline
                </span>
                <input
                  value={hero.headline}
                  onChange={(e) => setHero((h) => ({ ...h, headline: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-brand-500 focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-slate-600">
                  Sub-headline
                </span>
                <input
                  value={hero.subheadline}
                  onChange={(e) =>
                    setHero((h) => ({ ...h, subheadline: e.target.value }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-brand-500 focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-slate-600">
                  CTA label
                </span>
                <input
                  value={hero.cta}
                  onChange={(e) => setHero((h) => ({ ...h, cta: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-brand-500 focus:outline-none"
                />
              </label>

              <div className="rounded-lg border border-slate-200 p-3">
                <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={includeSection}
                    onChange={(e) => setIncludeSection(e.target.checked)}
                    className="h-4 w-4 accent-brand-600"
                  />
                  Add a section header banner
                </label>
                {includeSection ? (
                  <input
                    value={sectionText}
                    onChange={(e) => setSectionText(e.target.value)}
                    className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-brand-500 focus:outline-none"
                    placeholder="Make the Bride-To-Be Feel Special!"
                  />
                ) : null}
              </div>
            </div>
          </div>
        </Card>
      ) : null}

      {/* Step 5 — output */}
      {products.length > 0 ? (
        <div>
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="text-sm font-semibold tracking-tight text-slate-900">
              5 · Output
            </h2>
            <span className="text-xs text-slate-500">
              {banners.length} banner{banners.length === 1 ? "" : "s"} · click SVG
              for Figma / Canva, PNG for exact-size pixels
            </span>
          </div>

          <div className="space-y-5">
            {banners.map((item) => (
              <Card key={item.id} className="overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-2.5">
                  <div className="flex items-center gap-2">
                    <Badge tone={item.kind === "hero" ? "violet" : item.kind === "section" ? "amber" : "blue"}>
                      {item.kind}
                    </Badge>
                    <span className="text-xs text-slate-600">{item.label}</span>
                  </div>
                  <div className="flex gap-2">
                    <Button variant="secondary" onClick={() => exportSvg(item)}>
                      SVG
                    </Button>
                    <Button
                      onClick={() => void exportPng(item)}
                      disabled={busy !== null}
                    >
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
      <span className="mb-1.5 block text-xs font-medium text-slate-600">
        {label}
      </span>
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
