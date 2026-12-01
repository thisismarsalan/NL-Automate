import { NextResponse } from "next/server";

import { discoverNewsletterProducts } from "@/lib/newsletter-automation";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }

  const internationalUrl = typeof body.internationalUrl === "string" ? body.internationalUrl : "";
  const localUrl = typeof body.localUrl === "string" ? body.localUrl : "";
  const theme = typeof body.theme === "string" ? body.theme.slice(0, 300) : "";
  const categories = Array.isArray(body.categories) ? body.categories.filter((value): value is string => typeof value === "string").slice(0, 30) : [];
  const excludeCategories = Array.isArray(body.excludeCategories) ? body.excludeCategories.filter((value): value is string => typeof value === "string").slice(0, 30) : [];
  const thresholdUsd = Number(body.thresholdUsd ?? 40);
  const quantity = Number(body.quantity ?? 10);
  const discountedOnly = body.discountedOnly === true;
  const excludedPairIds = Array.isArray(body.excludedPairIds)
    ? body.excludedPairIds.filter((value): value is string => typeof value === "string").slice(0, 1000)
    : [];

  if (!internationalUrl || !localUrl) {
    return NextResponse.json({ error: "Both international and local Shopify store URLs are required." }, { status: 422 });
  }
  if (!Number.isFinite(thresholdUsd) || thresholdUsd < 0 || thresholdUsd > 1_000_000) {
    return NextResponse.json({ error: "Price threshold must be a non-negative USD amount." }, { status: 422 });
  }
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100) {
    return NextResponse.json({ error: "Products per newsletter must be between 1 and 100." }, { status: 422 });
  }

  try {
    const result = await discoverNewsletterProducts({
      internationalUrl,
      localUrl,
      theme,
      categories,
      excludeCategories,
      thresholdUsd,
      quantity,
      discountedOnly,
      excludedPairIds,
    });
    return NextResponse.json(result, {
      headers: { "Cache-Control": "no-store, max-age=0" },
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not discover products from the stores." },
      { status: 502 }
    );
  }
}
