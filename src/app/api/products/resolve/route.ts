import { NextResponse } from "next/server";

import { resolveProducts } from "@/lib/banners/shopify";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_LINKS_PER_REQUEST = 40;

/**
 * POST /api/products/resolve
 *
 * Body: { urls: string[] } — product page links from the planning sheet.
 * Returns one entry per link, in order:
 *   { url, ok, product: { id, name, price, imageUrl, link, … }, error? }
 *
 * The browser cannot read the store's `.js` endpoint directly (CORS), so the
 * fetch happens here. Hosts are allow-listed inside `shopify.ts`.
 */
export async function POST(request: Request) {
  let body: { urls?: unknown };

  try {
    body = (await request.json()) as { urls?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const urls = Array.isArray(body.urls)
    ? body.urls
        .filter((u): u is string => typeof u === "string")
        .map((u) => u.trim())
        .filter(Boolean)
    : [];

  if (urls.length === 0) {
    return NextResponse.json(
      { error: "`urls` must be a non-empty array of product links" },
      { status: 422 }
    );
  }

  if (urls.length > MAX_LINKS_PER_REQUEST) {
    return NextResponse.json(
      { error: `Resolve at most ${MAX_LINKS_PER_REQUEST} links per request` },
      { status: 422 }
    );
  }

  const resolved = await resolveProducts(urls);
  const ok = resolved.filter((r) => r.ok).length;

  return NextResponse.json({
    count: urls.length,
    ok,
    failed: urls.length - ok,
    resolved,
  });
}
