import type { Product } from "./types";

export interface NewsletterPdfPriceSets {
  highUsd: Product[];
  highPkr: Product[];
  lowUsd: Product[];
  lowPkr: Product[];
}

interface PdfTextItem {
  str: string;
  transform: number[];
  x: number;
  y: number;
}

interface PdfAnnotation {
  url?: string;
  rect?: number[];
  subtype?: string;
}

function normalizeText(value: string): string {
  return value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
}

function safeHttpUrl(value: string): string {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : "";
  } catch {
    return "";
  }
}

function normalizedPrice(items: PdfTextItem[], pattern: RegExp): string {
  const text = items.map((item) => item.str).join(" ").replace(/\u00a0/g, " ");
  return text.match(pattern)?.[0]?.replace(/\s+/g, " ").trim() ?? "";
}

/** Parses the link-enabled newsletter PDF export and splits rows by its High/Low sections. */
export async function parseNewsletterPdf(file: File): Promise<NewsletterPdfPriceSets> {
  if (file.size > 25 * 1024 * 1024) throw new Error("Please upload a newsletter PDF smaller than 25 MB.");
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    "pdfjs-dist/legacy/build/pdf.worker.min.mjs",
    import.meta.url
  ).toString();

  const loadingTask = pdfjs.getDocument({ data: await file.arrayBuffer() });
  const document = await loadingTask.promise;
  if (document.numPages > 30) {
    await loadingTask.destroy();
    throw new Error("This PDF is too large to process here. Please upload a newsletter PDF with 30 pages or fewer.");
  }

  const output: NewsletterPdfPriceSets = { highUsd: [], highPkr: [], lowUsd: [], lowPkr: [] };
  let currentSegment: "high" | "low" | null = null;
  let rowNumber = 0;

  try {
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
      const page = await document.getPage(pageNumber);
      const viewport = page.getViewport({ scale: 1 });
      const textContent = await page.getTextContent();
      const textItems: PdfTextItem[] = [];
      for (const item of textContent.items) {
        if (!("str" in item) || !("transform" in item) || !item.str.trim()) continue;
        const transform = item.transform as number[];
        const point = viewport.convertToViewportPoint(transform[4], transform[5]);
        textItems.push({ str: item.str.trim(), transform, x: point[0], y: point[1] });
      }
      const annotations = (await page.getAnnotations({ intent: "display" })) as PdfAnnotation[];
      const headings: Array<{ y: number; segment: "high" | "low" }> = [];
      for (const item of textItems) {
        const heading = normalizeText(item.str);
        if (heading === "high price products") headings.push({ y: item.y, segment: "high" });
        if (heading === "low price products") headings.push({ y: item.y, segment: "low" });
      }
      headings.sort((a, b) => a.y - b.y);
      const rowLinks = new Map<number, Array<{ url: string; left: number; top: number; bottom: number }>>();

      for (const annotation of annotations) {
        const url = annotation.url ? safeHttpUrl(annotation.url) : "";
        if (annotation.subtype !== "Link" || !url || !annotation.rect || annotation.rect.length < 4) continue;
        const rawRect = annotation.rect;
        const firstCorner = viewport.convertToViewportPoint(rawRect[0], rawRect[1]);
        const secondCorner = viewport.convertToViewportPoint(rawRect[2], rawRect[3]);
        const left = Math.min(firstCorner[0], secondCorner[0]);
        const top = Math.min(firstCorner[1], secondCorner[1]);
        const bottom = Math.max(firstCorner[1], secondCorner[1]);
        const center = Math.round(((top + bottom) / 2) * 10) / 10;
        const rows = rowLinks.get(center) ?? [];
        rows.push({ url, left, top, bottom });
        rowLinks.set(center, rows);
      }

      const sortedRows = [...rowLinks.entries()].sort(([a], [b]) => a - b);
      let headingIndex = 0;
      for (const [centerY, links] of sortedRows) {
        while (headingIndex < headings.length && headings[headingIndex].y <= centerY + 1) {
          currentSegment = headings[headingIndex].segment;
          headingIndex += 1;
        }
        if (!currentSegment) continue;

        const sortedLinks = links.sort((a, b) => a.left - b.left);
        const imageUrl = sortedLinks[0]?.url ?? "";
        const internationalUrl = sortedLinks[1]?.url ?? "";
        const localUrl = sortedLinks[2]?.url ?? "";
        const imageLeft = sortedLinks[0]?.left ?? Number.POSITIVE_INFINITY;
        const rowTop = Math.min(...sortedLinks.map((link) => link.top));
        const rowBottom = Math.max(...sortedLinks.map((link) => link.bottom));
        const rowItems = textItems.filter((item) => item.y >= rowTop - 3 && item.y <= rowBottom + 5);
        const name = rowItems.filter((item) => item.x < imageLeft - 8).sort((a, b) => a.x - b.x).map((item) => item.str).join(" ").replace(/\s+/g, " ").trim();
        const usdPrice = normalizedPrice(rowItems, /\$\s*[\d,]+(?:\.\d{1,2})?/);
        const pkrPrice = normalizedPrice(rowItems, /(?:Rs\.?|PKR)\s*[\d,]+(?:\.\d{1,2})?/i);
        if (!name || !internationalUrl || !localUrl || !usdPrice || !pkrPrice) continue;

        rowNumber += 1;
        const base = {
          id: `pdf-product-${rowNumber}-${internationalUrl.split("/").pop() ?? rowNumber}`,
          name,
          imageUrl,
          link: internationalUrl,
          inBody: true,
          inHero: Boolean(imageUrl),
          source: currentSegment,
        } satisfies Omit<Product, "price">;
        const usdProduct: Product = { ...base, price: usdPrice };
        const pkrProduct: Product = { ...base, id: `${base.id}-pkr`, price: pkrPrice, link: localUrl };
        if (currentSegment === "high") {
          output.highUsd.push(usdProduct);
          output.highPkr.push(pkrProduct);
        } else {
          output.lowUsd.push(usdProduct);
          output.lowPkr.push(pkrProduct);
        }
      }
    }
  } finally {
    await loadingTask.destroy();
  }

  if (!output.highUsd.length || !output.highPkr.length || !output.lowUsd.length || !output.lowPkr.length) {
    throw new Error("Could not find all four High/Low USD/PKR product groups. Upload the link-enabled PDF exported from Newsletter Automation.");
  }
  return output;
}
