import type { Product, ResolvedProduct } from "./types";

/**
 * Shopify product resolver.
 *
 * The planner's sheet only holds product *page* links — no name, price or
 * image. Every Shopify store exposes a public Ajax endpoint at
 * `<product url>.js` that returns the product as JSON, so we fetch that
 * instead of scraping HTML. No API key, no theme dependency.
 *
 * Verified against the designer's own banners: `.js` `price` is in cents and
 * `price / 100` is exactly the number on the price badge ($19, $27).
 */

/** Only these stores may be fetched — the endpoint is a proxy, so it must not become an open one. */
export const ALLOWED_STORE_HOSTS = ["sentimentsexpress.com"];

function hostAllowed(host: string): boolean {
  const h = host.toLowerCase();
  return ALLOWED_STORE_HOSTS.some(
    (allowed) => h === allowed || h.endsWith(`.${allowed}`)
  );
}

export interface ShopifyTarget {
  /** `<origin>/[<locale>/]products/<handle>.js` */
  jsonUrl: string;
  handle: string;
  /** Clean product URL without query string — used as the banner link. */
  canonicalUrl: string;
}

/**
 * Accepts `/products/<handle>`, `/en-pk/products/<handle>`, with or without a
 * query string or trailing slash. Returns null for anything that is not a
 * product URL on an allowed store.
 */
export function shopifyTarget(link: string): ShopifyTarget | null {
  let url: URL;
  try {
    url = new URL(link.trim());
  } catch {
    return null;
  }

  if (url.protocol !== "https:" || !hostAllowed(url.hostname)) return null;

  const segments = url.pathname
    .split("/")
    .filter(Boolean)
    .map((s) => s.replace(/\.js$/i, ""));

  const productsIndex = segments.indexOf("products");
  if (productsIndex === -1 || productsIndex + 1 >= segments.length) return null;

  const handle = segments[productsIndex + 1];
  if (!/^[a-z0-9][a-z0-9-]*$/i.test(handle)) return null;

  const locale = segments.slice(0, productsIndex);
  if (locale.length > 1) return null;

  const prefix = locale.length ? `${locale[0]}/` : "";
  const base = `${url.origin}/${prefix}products/${handle}`;

  return { jsonUrl: `${base}.js`, handle, canonicalUrl: base };
}

/** Shopify prices are integer cents. 1900 → "19", 1950 → "19.50". */
export function formatPrice(cents: number): string {
  const value = cents / 100;
  return Number.isInteger(value) ? String(value) : value.toFixed(2);
}

/** `//cdn.shopify.com/…` → `https://cdn.shopify.com/…&width=1600` for a crisp 800px panel at 2×. */
export function cdnImageUrl(raw: string | null | undefined): string {
  if (!raw) return "";
  let value = raw.trim();
  if (value.startsWith("//")) value = `https:${value}`;
  else if (value.startsWith("/")) value = `https://cdn.shopify.com${value}`;

  try {
    const parsed = new URL(value);
    if (
      parsed.hostname.endsWith("cdn.shopify.com") &&
      !parsed.searchParams.has("width")
    ) {
      parsed.searchParams.set("width", "1600");
    }
    return parsed.toString();
  } catch {
    return value;
  }
}

interface ShopifyProductJson {
  title?: unknown;
  price?: unknown;
  price_min?: unknown;
  price_varies?: unknown;
  featured_image?: unknown;
  images?: unknown;
  media?: unknown;
}

export function parseShopifyProduct(
  json: unknown,
  sourceLink: string
): Product | null {
  if (!json || typeof json !== "object") return null;
  const data = json as ShopifyProductJson;
  if (typeof data.title !== "string" || !data.title.trim()) return null;

  const price =
    typeof data.price === "number" ? data.price : 0;
  const minPrice =
    typeof data.price_min === "number" ? data.price_min : price;
  const cents = data.price_varies ? minPrice : price;

  const images = Array.isArray(data.images)
    ? (data.images as unknown[]).filter((i): i is string => typeof i === "string")
    : [];
  const mediaSrc = Array.isArray(data.media)
    ? (data.media as Array<{ src?: unknown }>).find(
        (m) => m && typeof m.src === "string"
      )?.src
    : undefined;
  const image =
    (typeof data.featured_image === "string" ? data.featured_image : "") ||
    images[0] ||
    (typeof mediaSrc === "string" ? mediaSrc : "") ||
    "";

  const target = shopifyTarget(sourceLink);

  return {
    id: target?.handle ?? sourceLink,
    name: data.title.trim(),
    price: cents ? formatPrice(cents) : "",
    imageUrl: cdnImageUrl(image),
    link: target?.canonicalUrl ?? sourceLink,
    inBody: true,
    inHero: false,
    source: "high",
  };
}

export interface ResolveOptions {
  fetchImpl?: typeof fetch;
  concurrency?: number;
  timeoutMs?: number;
}

async function resolveOne(
  link: string,
  fetchImpl: typeof fetch,
  timeoutMs: number
): Promise<ResolvedProduct> {
  const target = shopifyTarget(link);
  if (!target) {
    return {
      url: link,
      ok: false,
      error: "Not a product link on an allowed store",
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetchImpl(target.jsonUrl, {
      signal: controller.signal,
      headers: {
        Accept: "application/json",
        "User-Agent": "Mozilla/5.0 (compatible; NL-Automate/1.0)",
      },
    });

    if (response.status === 404) {
      return {
        url: link,
        ok: false,
        error: "Product not found — the link may be outdated",
      };
    }
    if (!response.ok) {
      return { url: link, ok: false, error: `Store responded ${response.status}` };
    }

    const product = parseShopifyProduct(await response.json(), link);
    if (!product) {
      return { url: link, ok: false, error: "Unexpected response from store" };
    }
    return { url: link, ok: true, product };
  } catch (error) {
    const aborted = error instanceof Error && error.name === "AbortError";
    return {
      url: link,
      ok: false,
      error: aborted ? "Timed out contacting the store" : "Could not reach the store",
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Resolves links with bounded concurrency. Every link yields a result — one
 * dead link never fails the batch.
 */
export async function resolveProducts(
  links: string[],
  options: ResolveOptions = {}
): Promise<ResolvedProduct[]> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const concurrency = Math.max(1, options.concurrency ?? 4);
  const timeoutMs = options.timeoutMs ?? 10000;

  const results: ResolvedProduct[] = new Array(links.length);
  let cursor = 0;

  const worker = async () => {
    while (cursor < links.length) {
      const index = cursor;
      cursor += 1;
      results[index] = await resolveOne(links[index], fetchImpl, timeoutMs);
    }
  };

  await Promise.all(
    Array.from({ length: Math.min(concurrency, links.length) }, () => worker())
  );
  return results;
}
