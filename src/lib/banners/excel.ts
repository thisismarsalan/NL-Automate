import type { Product } from "./types";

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
  const XLSX = await import("xlsx");

  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: "array", cellDates: false });
  const sheetName = workbook.SheetNames[0];

  if (!sheetName) {
    throw new Error("This workbook has no sheets.");
  }

  const sheet = workbook.Sheets[sheetName];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: "",
    raw: false,
  }) as Array<Record<string, unknown>>;

  const normalised: RawRow[] = rows.map((row) => {
    const out: RawRow = {};
    for (const [key, value] of Object.entries(row)) {
      out[key.trim()] = value === null || value === undefined ? "" : String(value).trim();
    }
    return out;
  });

  const headers = Object.keys(normalised[0] ?? {});

  return { rows: normalised, headers, sheetName };
}

export interface ColumnMap {
  name: string;
  price: string;
  image: string;
  link: string;
}

/** Guesses which columns hold what, based on common header names. */
export function guessColumns(headers: string[]): ColumnMap {
  const find = (patterns: RegExp[], fallback: string) =>
    headers.find((h) => patterns.some((re) => re.test(h))) ?? fallback;

  return {
    name: find([/^(product\s*)?name/i, /title/i, /^item/i], headers[0] ?? ""),
    price: find([/price/i, /amount/i, /cost/i, /rate/i], headers[1] ?? ""),
    image: find([/image/i, /img/i, /photo/i, /picture/i, /media/i, /thumbnail/i], ""),
    link: find([/link/i, /url/i, /href/i, /^website/i, /page/i], ""),
  };
}

export function toProducts(rows: RawRow[], map: ColumnMap): Product[] {
  const result: Product[] = [];

  rows.forEach((row, index) => {
    const name = (row[map.name] ?? "").toString().trim();
    const price = (row[map.price] ?? "").toString().trim();
    const imageUrl = (row[map.image] ?? "").toString().trim();
    const link = (row[map.link] ?? "").toString().trim();

    if (!name && !imageUrl) return;

    result.push({
      id: `prod-${index}-${Math.abs(hashCode(name + imageUrl))}`,
      name: name || "Untitled product",
      price: price.replace(/^[$\s]+/, ""),
      imageUrl,
      link,
      inBody: true,
      inHero: false,
    });
  });

  return result;
}

function hashCode(value: string): number {
  let h = 0;
  for (let i = 0; i < value.length; i += 1) {
    h = (h << 5) - h + value.charCodeAt(i);
    h |= 0;
  }
  return h;
}
