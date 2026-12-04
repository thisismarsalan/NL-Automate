export type StoreKey = "international" | "local";

export interface StoreProduct {
  id: string;
  handle: string;
  title: string;
  productType: string;
  tags: string[];
  attributes: string[];
  sku: string;
  price: number;
  regularPrice: number;
  discountPercent: number;
  currency: "USD" | "PKR";
  url: string;
  imageUrl: string;
  available: boolean;
  stockStatus: "In stock" | "Out of stock";
  updatedAt: string;
}

export interface ProductPair {
  id: string;
  international: StoreProduct;
  local: StoreProduct;
  matchMethod: "sku" | "handle" | "title" | "similarity" | "manual";
  confidence: number;
  needsReview: boolean;
  approved: boolean;
  relevance: number;
}

export interface DiscoveryOptions {
  internationalUrl: string;
  localUrl: string;
  theme: string;
  categories: string[];
  excludeCategories: string[];
  thresholdUsd: number;
  quantity: number;
  discountedOnly: boolean;
  excludedPairIds: string[];
}

interface ShopifyVariant {
  id?: number | string;
  title?: string;
  sku?: string;
  price?: string | number;
  compare_at_price?: string | number | null;
  available?: boolean;
  inventory_quantity?: number;
}

interface ShopifyProductJson {
  id?: number | string;
  handle?: string;
  title?: string;
  product_type?: string;
  tags?: string[] | string;
  options?: Array<{ name?: string; values?: unknown[] }>;
  available?: boolean;
  variants?: ShopifyVariant[];
  images?: Array<string | { src?: string }>;
  image?: string | { src?: string } | null;
  updated_at?: string;
}

const ALLOWED_STORES = {
  international: new Set(["int.sentimentsexpress.com"]),
  local: new Set(["sentimentsexpress.com", "www.sentimentsexpress.com"]),
};
const PAGE_SIZE = 250;
const MAX_PAGES = 12;
const FETCH_TIMEOUT_MS = 12_000;

function normalizeStoreOrigin(value: string, store: StoreKey): URL {
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    throw new Error(`Enter a valid ${store} website URL, including https://.`);
  }
  if (url.protocol !== "https:" || !ALLOWED_STORES[store].has(url.hostname.toLowerCase())) {
    throw new Error(
      `${store === "international" ? "International" : "Local"} store must use the verified Sentiments Express domain.`
    );
  }
  if (url.username || url.password || url.port) throw new Error("Store URL must not contain credentials or a custom port.");
  return new URL(url.origin);
}

function toNumber(value: unknown): number {
  const number = typeof value === "number" ? value : Number(String(value ?? "").replace(/[^\d.-]/g, ""));
  return Number.isFinite(number) && number >= 0 ? number : 0;
}

function getImage(product: ShopifyProductJson): string {
  const firstImage = Array.isArray(product.images) ? product.images[0] : undefined;
  const image = typeof firstImage === "string" ? firstImage : firstImage?.src;
  const fallback = typeof product.image === "string" ? product.image : product.image?.src;
  const url = image || fallback || "";
  if (url.startsWith("//")) return `https:${url}`;
  return url;
}

function normalizeProduct(raw: ShopifyProductJson, origin: URL, currency: StoreProduct["currency"]): StoreProduct | null {
  if (typeof raw.handle !== "string" || typeof raw.title !== "string" || !raw.handle || !raw.title) return null;
  const availableVariants = (raw.variants ?? []).filter((variant) => variant.available !== false);
  const variants = availableVariants.length ? availableVariants : raw.variants ?? [];
  const selected = [...variants].sort((a, b) => toNumber(a.price) - toNumber(b.price))[0];
  if (!selected) return null;

  const price = toNumber(selected.price);
  const compareAt = toNumber(selected.compare_at_price);
  const regularPrice = compareAt > price ? compareAt : price;
  const tags = Array.isArray(raw.tags)
    ? raw.tags.map((tag) => String(tag).trim()).filter(Boolean)
    : typeof raw.tags === "string"
      ? raw.tags.split(",").map((tag) => tag.trim()).filter(Boolean)
      : [];
  const available = raw.available !== false && availableVariants.length > 0;
  const imageUrl = getImage(raw);
  const attributes = (raw.options ?? []).flatMap((option) => [
    ...(option.name ? [option.name] : []),
    ...(Array.isArray(option.values) ? option.values.map(String) : []),
  ]).filter(Boolean);

  return {
    id: String(raw.id ?? raw.handle),
    handle: raw.handle,
    title: raw.title.trim(),
    productType: String(raw.product_type ?? "").trim(),
    tags,
    attributes,
    sku: String(selected.sku ?? "").trim(),
    price,
    regularPrice,
    discountPercent: regularPrice > price ? Math.round((1 - price / regularPrice) * 100) : 0,
    currency,
    url: new URL(`/products/${encodeURIComponent(raw.handle)}`, origin).toString(),
    imageUrl,
    available,
    stockStatus: available ? "In stock" : "Out of stock",
    updatedAt: String(raw.updated_at ?? ""),
  };
}

async function fetchCatalog(origin: URL, currency: StoreProduct["currency"]): Promise<StoreProduct[]> {
  const catalog: StoreProduct[] = [];
  for (let page = 1; page <= MAX_PAGES; page += 1) {
    const endpoint = new URL("/products.json", origin);
    endpoint.searchParams.set("limit", String(PAGE_SIZE));
    endpoint.searchParams.set("page", String(page));
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    let response: Response;
    try {
      response = await fetch(endpoint, {
        signal: controller.signal,
        redirect: "error",
        headers: { Accept: "application/json", "User-Agent": "NL-Automate-Newsletter-Design/1.0" },
        cache: "no-store",
      });
    } catch (error) {
      const timedOut = error instanceof Error && error.name === "AbortError";
      throw new Error(timedOut ? `Timed out loading ${origin.hostname}.` : `Could not reach ${origin.hostname}; confirm its Shopify product feed is publicly accessible.`);
    } finally {
      clearTimeout(timeout);
    }
    if (response.status === 404 || response.status === 401 || response.status === 403) {
      throw new Error(`${origin.hostname} does not expose a public Shopify products.json feed (HTTP ${response.status}).`);
    }
    if (!response.ok) throw new Error(`${origin.hostname} returned HTTP ${response.status} while loading its catalog.`);

    let body: { products?: unknown };
    try {
      body = (await response.json()) as { products?: unknown };
    } catch {
      throw new Error(`${origin.hostname} returned an invalid product catalog response.`);
    }
    if (!Array.isArray(body.products)) throw new Error(`${origin.hostname} did not return a Shopify products list.`);

    const pageProducts = body.products
      .map((item) => normalizeProduct(item as ShopifyProductJson, origin, currency))
      .filter((product): product is StoreProduct => Boolean(product));
    catalog.push(...pageProducts);
    if (body.products.length < PAGE_SIZE) break;
  }
  return catalog;
}

function normalizedText(value: string): string {
  return value.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim().replace(/\s+/g, " ");
}

function tokens(value: string): Set<string> {
  return new Set(normalizedText(value).split(" ").filter((token) => token.length > 2));
}

function productText(product: StoreProduct): string {
  return [product.title, product.productType, ...product.tags, ...product.attributes].join(" ");
}

function similarity(a: StoreProduct, b: StoreProduct, left = tokens(productText(a)), right = tokens(productText(b))): number {
  if (!left.size || !right.size) return 0;
  let intersection = 0;
  for (const token of left) if (right.has(token)) intersection += 1;
  const jaccard = intersection / (left.size + right.size - intersection);
  const titleExact = normalizedText(a.title) === normalizedText(b.title) ? 1 : 0;
  const sharedType = normalizedText(a.productType) && normalizedText(a.productType) === normalizedText(b.productType) ? 0.08 : 0;
  return Math.min(0.99, Math.max(jaccard, titleExact) + sharedType);
}

function matchCatalogs(international: StoreProduct[], local: StoreProduct[]): ProductPair[] {
  const usedLocal = new Set<string>();
  const pairs: ProductPair[] = [];
  const localBySku = new Map<string, StoreProduct[]>();
  const localByHandle = new Map<string, StoreProduct[]>();
  const localByTitle = new Map<string, StoreProduct[]>();
  const localTokens = new Map<string, Set<string>>();
  const localByToken = new Map<string, StoreProduct[]>();
  const add = (map: Map<string, StoreProduct[]>, key: string, product: StoreProduct) => {
    if (!key) return;
    map.set(key, [...(map.get(key) ?? []), product]);
  };
  for (const product of local) {
    if (product.sku) add(localBySku, product.sku.toLowerCase(), product);
    add(localByHandle, product.handle.toLowerCase(), product);
    add(localByTitle, normalizedText(product.title), product);
    const productTokens = tokens(productText(product));
    localTokens.set(product.id, productTokens);
    for (const token of productTokens) add(localByToken, token, product);
  }

  for (const intl of international) {
    let candidate: StoreProduct | undefined;
    let method: ProductPair["matchMethod"] = "similarity";
    let confidence = 0;
    const available = (choices: StoreProduct[] | undefined) => choices?.find((item) => item.available && !usedLocal.has(item.id));

    candidate = intl.sku ? available(localBySku.get(intl.sku.toLowerCase())) : undefined;
    if (candidate) { method = "sku"; confidence = 1; }
    if (!candidate) {
      candidate = available(localByHandle.get(intl.handle.toLowerCase()));
      if (candidate) { method = "handle"; confidence = 0.99; }
    }
    if (!candidate) {
      candidate = available(localByTitle.get(normalizedText(intl.title)));
      if (candidate) { method = "title"; confidence = 0.96; }
    }
    if (!candidate) {
      let bestScore = 0;
      const intlTokens = tokens(productText(intl));
      const shortlist = new Map<string, StoreProduct>();
      for (const token of intlTokens) {
        for (const item of localByToken.get(token) ?? []) shortlist.set(item.id, item);
      }
      for (const localProduct of shortlist.values()) {
        if (!localProduct.available || usedLocal.has(localProduct.id)) continue;
        const score = similarity(intl, localProduct, intlTokens, localTokens.get(localProduct.id));
        if (score > bestScore) { bestScore = score; candidate = localProduct; }
      }
      confidence = bestScore;
      method = "similarity";
      if (bestScore < 0.38) candidate = undefined;
    }
    if (!candidate) continue;

    usedLocal.add(candidate.id);
    pairs.push({
      id: `${intl.handle}::${candidate.handle}`,
      international: intl,
      local: candidate,
      matchMethod: method,
      confidence,
      needsReview: method === "similarity" || confidence < 0.9,
      approved: method !== "similarity" && confidence >= 0.9,
      relevance: 0,
    });
  }
  return pairs;
}

function categoryMatches(product: StoreProduct, requested: string[]): boolean {
  if (!requested.length) return true;
  const haystack = normalizedText([product.productType, ...product.tags].join(" "));
  return requested.some((category) => haystack.includes(normalizedText(category)));
}

const CAMPAIGN_KEYWORDS: Record<string, string[]> = {
  birthday: ["birthday", "birthdays", "bday", "birthday gift", "birthday gifts"],
  eid: ["eid", "eid ul fitr", "eid ul adha", "ramadan"],
  wedding: ["wedding", "bridal", "engagement"],
  anniversary: ["anniversary", "anniversaries"],
  "valentines day": ["valentine", "valentines day", "valentine's day"],
  "mothers day": ["mothers day", "mother's day", "mothers", "mom"],
  "fathers day": ["fathers day", "father's day", "fathers", "dad"],
  congratulations: ["congratulations", "congrats", "well done"],
  "get well soon": ["get well", "get well soon", "recovery"],
  "new baby": ["new baby", "baby shower", "newborn"],
  graduation: ["graduation", "graduate", "graduating"],
};

function relevanceScore(product: StoreProduct, theme: string): number {
  const query = normalizedText(theme);
  if (!query) return 1;
  const body = normalizedText(productText(product));
  const campaignTerms = CAMPAIGN_KEYWORDS[query];
  if (campaignTerms) {
    const matches = campaignTerms.filter((term) => body.includes(normalizedText(term)));
    if (!matches.length) return 0;
    return 1 + (body.includes(query) ? 2 : 0) + matches.length / campaignTerms.length;
  }
  const queryTokens = [...tokens(query)];
  const matched = queryTokens.filter((token) => body.includes(token)).length;
  const phraseBonus = body.includes(query) ? 2 : 0;
  return queryTokens.length ? matched / queryTokens.length + phraseBonus : (body.includes(query) ? 1 : 0);
}

function balanceAndSelect(pairs: ProductPair[], quantity: number): ProductPair[] {
  const sorted = [...pairs].sort((a, b) => b.relevance - a.relevance || a.international.title.localeCompare(b.international.title));
  const categoryCounts = new Map<string, number>();
  const remaining = [...sorted];
  const chosen: ProductPair[] = [];
  while (remaining.length && chosen.length < quantity) {
    remaining.sort((a, b) => {
      const categoryA = a.international.productType || "Other";
      const categoryB = b.international.productType || "Other";
      return (categoryCounts.get(categoryA) ?? 0) - (categoryCounts.get(categoryB) ?? 0) || b.relevance - a.relevance;
    });
    const next = remaining.shift()!;
    chosen.push(next);
    const category = next.international.productType || "Other";
    categoryCounts.set(category, (categoryCounts.get(category) ?? 0) + 1);
  }
  return chosen;
}

export interface DiscoveryResult {
  pairCount: number;
  internationalCount: number;
  localCount: number;
  pairs: ProductPair[];
  high: ProductPair[];
  low: ProductPair[];
  warnings: string[];
}

export async function discoverNewsletterProducts(options: DiscoveryOptions): Promise<DiscoveryResult> {
  const internationalOrigin = normalizeStoreOrigin(options.internationalUrl, "international");
  const localOrigin = normalizeStoreOrigin(options.localUrl, "local");
  const [internationalCatalog, localCatalog] = await Promise.all([
    fetchCatalog(internationalOrigin, "USD"),
    fetchCatalog(localOrigin, "PKR"),
  ]);
  if (!internationalCatalog.length || !localCatalog.length) {
    throw new Error("One of the storefronts returned no products. Check that both stores have a public Shopify product catalog.");
  }

  const pairs = matchCatalogs(internationalCatalog, localCatalog);
  const excluded = new Set(options.excludedPairIds);
  const includedCategories = options.categories.map(normalizedText).filter(Boolean);
  const excludedCategories = options.excludeCategories.map(normalizedText).filter(Boolean);
  const eligible = pairs.flatMap((pair) => {
    if (
      excluded.has(pair.id) ||
      excluded.has(`international:${pair.international.handle}`) ||
      excluded.has(`local:${pair.local.handle}`) ||
      !pair.international.available ||
      !pair.local.available
    ) return [];
    // The international catalog is the source of truth for categories and selection.
    if (!categoryMatches(pair.international, includedCategories)) return [];
    if (excludedCategories.some((category) => normalizedText(`${pair.international.productType} ${pair.international.tags.join(" ")} ${pair.local.productType} ${pair.local.tags.join(" ")}`).includes(category))) return [];
    if (options.discountedOnly && pair.international.discountPercent <= 0) return [];
    const relevance = relevanceScore(pair.international, options.theme);
    if (options.theme.trim() && relevance <= 0) return [];
    return [{ ...pair, relevance }];
  });

  const threshold = Number.isFinite(options.thresholdUsd) && options.thresholdUsd >= 0 ? options.thresholdUsd : 40;
  const automaticallySelectable = eligible.filter((pair) => !pair.needsReview || pair.approved);
  const high = balanceAndSelect(automaticallySelectable.filter((pair) => pair.international.price >= threshold), options.quantity);
  const low = balanceAndSelect(automaticallySelectable.filter((pair) => pair.international.price < threshold), options.quantity);
  const uncertain = eligible.filter((pair) => pair.needsReview && !pair.approved).length;
  return {
    pairCount: pairs.length,
    internationalCount: internationalCatalog.length,
    localCount: localCatalog.length,
    pairs: eligible,
    high,
    low,
    warnings: [
      `Loaded ${internationalCatalog.length} international and ${localCatalog.length} local live products.`,
      `${pairs.length} cross-store product pairs found; ${uncertain} uncertain match(es) require manual approval.`,
      `Up to ${MAX_PAGES * PAGE_SIZE} products per store are scanned per run.`,
    ],
  };
}

export function discoverStoreOrigin(value: string, store: StoreKey): string {
  return normalizeStoreOrigin(value, store).origin;
}

/** Resolve an explicitly supplied pair without permitting arbitrary server-side fetches. */
export async function resolveManualProductPair(internationalLink: string, localLink: string): Promise<ProductPair> {
  async function resolve(link: string, store: StoreKey): Promise<StoreProduct> {
    let url: URL;
    try { url = new URL(link.trim()); } catch { throw new Error(`Enter a valid ${store} product link.`); }
    const origin = normalizeStoreOrigin(url.origin, store);
    if (url.username || url.password || url.port) throw new Error("Product links cannot contain credentials or a custom port.");
    const match = url.pathname.match(/^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?products\/([a-z0-9][a-z0-9-]*)\/?$/i);
    if (!match) throw new Error(`Enter a valid ${store} Shopify product page link.`);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
      const response = await fetch(new URL(`/products/${match[1]}.js`, origin), {
        signal: controller.signal, redirect: "error", cache: "no-store", headers: { Accept: "application/json" },
      });
      if (!response.ok) throw new Error(`Could not load the ${store} product (HTTP ${response.status}).`);
      const raw = await response.json() as ShopifyProductJson;
      // Shopify's Ajax product endpoint returns integer minor currency units.
      const converted = { ...raw, variants: raw.variants?.map((variant) => ({
        ...variant,
        price: toNumber(variant.price) / 100,
        compare_at_price: toNumber(variant.compare_at_price) / 100,
      })) };
      const product = normalizeProduct(converted, origin, store === "international" ? "USD" : "PKR");
      if (!product || product.handle.toLowerCase() !== match[1].toLowerCase()) throw new Error(`Invalid ${store} product data.`);
      if (!product.available) throw new Error(`The ${store} product is out of stock.`);
      return product;
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") throw new Error(`Timed out loading the ${store} product.`);
      throw error;
    } finally { clearTimeout(timer); }
  }
  const [international, local] = await Promise.all([resolve(internationalLink, "international"), resolve(localLink, "local")]);
  return { id: `${international.handle}::${local.handle}`, international, local, matchMethod: "manual", confidence: 1, needsReview: false, approved: true, relevance: 0 };
}
