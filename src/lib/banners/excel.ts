import type { CampaignIssue, Product } from "./types";

/**
 * Excel / CSV parsing. SheetJS is imported lazily so the ~400 KB parser only
 * downloads when the user actually drops a file.
 */

export interface RawRow {
  [header: string]: string;
}

export interface ParsedSheet {
  rows: RawRow[];
  headers: string[];
  sheetName: string;
}

const ACCEPTED = [
  ".xlsx",
  ".xlsm",
  ".xls",
  ".csv",
  ".tsv",
  ".ods",
];

export function isSupportedSpreadsheet(name: string): boolean {
  const lower = name.toLowerCase();
  return ACCEPTED.some((ext) => lower.endsWith(ext));
}

export async function parseSpreadsheet(
  file: File
): Promise<ParsedSheet> {
  if (file.size > 25 * 1024 * 1024) {
    throw new Error("Excel/CSV files must be 25 MB or smaller.");
  }

  const XLSX = await import("@e965/xlsx");

  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: "array", cellDates: false });
  const sheetName = workbook.SheetNames[0];

  if (!sheetName) {
    throw new Error("This workbook has no sheets.");
  }

  const sheet = workbook.Sheets[sheetName];
  const range = sheet["!ref"] ? XLSX.utils.decode_range(sheet["!ref"] as string) : null;
  if (range) {
    const rowCount = range.e.r - range.s.r + 1;
    const columnCount = range.e.c - range.s.c + 1;
    if (rowCount * columnCount > 250_000) {
      throw new Error("This worksheet is too large to process safely (maximum 250,000 cells).");
    }
  }
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: "",
    raw: false,
  });
  const headerValues = (matrix[0] ?? []).map((value) => String(value ?? "").trim());
  const headerCounts = new Map<string, number>();
  const headers = headerValues.map((header) => {
    if (!header) return "";
    const count = headerCounts.get(header) ?? 0;
    headerCounts.set(header, count + 1);
    return count ? `${header}_${count}` : header;
  });
  const firstDataRow = range ? range.s.r + 1 : 1;
  const firstColumn = range?.s.c ?? 0;

  const normalised: RawRow[] = matrix.slice(1).map((values, rowIndex) => {
    const out: RawRow = {};
    headers.forEach((header, columnIndex) => {
      if (!header) return;
      const address = XLSX.utils.encode_cell({ r: firstDataRow + rowIndex, c: firstColumn + columnIndex });
      const cell = sheet[address] as { l?: { Target?: string } } | undefined;
      // Excel cells often display friendly text while storing the actual
      // product URL as a hyperlink target. Use the true column address so
      // empty cells earlier in a row cannot shift hyperlink lookup.
      const value = values[columnIndex];
      const resolvedValue = cell?.l?.Target || value;
      out[header] = resolvedValue === null || resolvedValue === undefined ? "" : String(resolvedValue).trim();
    });
    return out;
  });

  return { rows: normalised, headers: headers.filter(Boolean), sheetName };
}

/* ------------------------------------------------------------------ */
/* Product list sheet — one row per product                            */
/* ------------------------------------------------------------------ */

export interface ColumnMap {
  name: string;
  price: string;
  image: string;
  link: string;
}

/** Guesses which columns hold what, based on common header names. */
export function guessColumns(headers: string[]): ColumnMap {
  const find = (patterns: RegExp[], fallback = "") =>
    headers.find((h) => patterns.some((re) => re.test(h))) ?? fallback;
  const nameFallback = headers.find(
    (header) => !/(price|amount|cost|rate|image|img|photo|picture|media|thumbnail|link|url|href|website|page)/i.test(header)
  ) ?? "";

  return {
    name: find([/^(product\s*)?name/i, /title/i, /^item/i], nameFallback),
    price: find([/price/i, /amount/i, /cost/i, /rate/i]),
    image: find([/image/i, /img/i, /photo/i, /picture/i, /media/i, /thumbnail/i]),
    link: find([/link/i, /url/i, /href/i, /^website/i, /page/i]),
  };
}

export function toProducts(rows: RawRow[], map: ColumnMap): Product[] {
  const result: Product[] = [];

  rows.forEach((row, index) => {
    const name = (row[map.name] ?? "").toString().trim();
    const price = (row[map.price] ?? "").toString().trim();
    const imageUrl = (row[map.image] ?? "").toString().trim();
    const link = (row[map.link] ?? "").toString().trim();

    // A product-page URL is enough to create a row: Banner Studio can resolve
    // its title, price, and image from the store after the column mapping.
    if (!name && !imageUrl && !link) return;

    result.push({
      id: `prod-${index}-${Math.abs(hashCode(name + imageUrl))}`,
      name: name || "Untitled product",
      price: price.replace(/^[$\s]+/, ""),
      imageUrl,
      link,
      inBody: true,
      inHero: false,
      source: "manual",
    });
  });

  return result;
}

/* ------------------------------------------------------------------ */
/* Campaign planning sheet — one row per newsletter issue              */
/* ------------------------------------------------------------------ */

export interface CampaignColumnMap {
  date: string;
  day: string;
  heading: string;
  content: string;
  high: string;
  low: string;
}

/**
 * Matches the planner's headers:
 * Date · Day · Main Heading · Newsletter Content · High Product Links · Low Product Links
 */
export function guessCampaignColumns(headers: string[]): CampaignColumnMap {
  const find = (patterns: RegExp[], fallback = "") =>
    headers.find((h) => patterns.some((re) => re.test(h))) ?? fallback;

  return {
    date: find([/^date$/i, /date/i]),
    day: find([/^day$/i, /^weekday$/i, /\bday\b/i]),
    heading: find([/main\s*heading/i, /heading/i, /subject/i, /headline/i]),
    content: find([/newsletter\s*content/i, /\bcontent\b/i, /sections?/i, /\bsteps?\b/i]),
    high: find([/high.*link/i, /^high\b/i, /primary.*link/i]),
    low: find([/low.*link/i, /^low\b/i, /secondary.*link/i, /spare/i, /backup/i]),
  };
}

export type SheetMode = "campaign" | "products";

/** A sheet is a campaign plan when it has both a heading column and a high-links column. */
export function detectSheetMode(headers: string[]): SheetMode {
  const columns = guessCampaignColumns(headers);
  return columns.heading && columns.high ? "campaign" : "products";
}

const URL_PATTERN = /https?:\/\/[^\s<>"'()]+/g;

/** Pulls every URL out of a multi-line cell, de-duplicated, trailing punctuation trimmed. */
export function splitLinks(cell: string): string[] {
  const links: string[] = [];
  for (const match of (cell ?? "").match(URL_PATTERN) ?? []) {
    const url = match.replace(/[),.;!?]+$/, "");
    if (url && !links.includes(url)) links.push(url);
  }
  return links;
}

const PRODUCT_LINK = /\/products\/[^/]+/i;

/** Only product pages can be resolved — collection/blog links in the cell are ignored. */
export function productLinks(cell: string): string[] {
  return splitLinks(cell).filter((url) => PRODUCT_LINK.test(url));
}

/** "Step 1: A Sweet Surprise…" → "A Sweet Surprise…". Empty lines are dropped. */
export function extractSteps(cell: string): string[] {
  return (cell ?? "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => line.replace(/^step\s*\d+\s*[:.)-]\s*/i, "").trim())
    .filter(Boolean);
}

export function toIssues(rows: RawRow[], map: CampaignColumnMap): CampaignIssue[] {
  const issues: CampaignIssue[] = [];

  rows.forEach((row, index) => {
    const heading = (row[map.heading] ?? "").toString().trim();
    const highLinks = productLinks(row[map.high] ?? "");
    const lowLinks = productLinks(row[map.low] ?? "");

    if (!heading && highLinks.length === 0) return;

    issues.push({
      id: `issue-${index}`,
      date: (row[map.date] ?? "").toString().trim(),
      day: (row[map.day] ?? "").toString().trim(),
      heading,
      steps: extractSteps(row[map.content] ?? ""),
      highLinks,
      lowLinks,
    });
  });

  return issues;
}

function hashCode(value: string): number {
  let h = 0;
  for (let i = 0; i < value.length; i += 1) {
    h = (h << 5) - h + value.charCodeAt(i);
    h |= 0;
  }
  return h;
}
