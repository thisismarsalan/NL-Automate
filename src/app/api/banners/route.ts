import { NextResponse } from "next/server";

import { buildBannerSet } from "@/lib/banners/assemble";
import type { HeroContent, HeroPhotoStyle } from "@/lib/banners/svg";
import type { BannerThemeOverrides, HeroMode, HeroTextSide, Product } from "@/lib/banners/types";

export const runtime = "nodejs";

export interface BannerPayload {
  products?: Product[];
  themeId?: string;
  /** Optional body banner layout. */
  bodyLayout?: Pick<BannerThemeOverrides, "bodyImageSide" | "cardStyle" | "textAlign">;
  heroMode?: HeroMode;
  hero?: { headline?: string; subheadline?: string; cta?: string };
  heroImage?: string;
  heroTextSide?: HeroTextSide;
  heroPhotoStyle?: Partial<HeroPhotoStyle>;
  /** Section header copy in order; spread evenly across the body sequence. */
  sections?: string[];
  /** Legacy single-header form — still accepted. */
  includeSection?: boolean;
  sectionText?: string;
}

/**
 * POST /api/banners
 *
 * Turns a product list into the full banner set. This is the headless
 * equivalent of the Banner Studio UI — call it from a script or a Zap to
 * generate a week's banners without opening the browser.
 *
 * Returns { banners: [{ id, kind, label, width, height, svg, fileBase }] }
 */
export async function POST(request: Request) {
  let payload: BannerPayload;

  try {
    payload = (await request.json()) as BannerPayload;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const products = Array.isArray(payload.products) ? payload.products : [];
  const bodyProducts = products.filter((p) => p && p.inBody);

  if (bodyProducts.length === 0) {
    return NextResponse.json(
      { error: "At least one product with `inBody: true` is required" },
      { status: 422 }
    );
  }

  for (const product of bodyProducts) {
    if (typeof product.name !== "string") {
      return NextResponse.json(
        { error: "Every product needs a string `name`" },
        { status: 422 }
      );
    }
  }

  const heroContent: HeroContent = {
    headline: payload.hero?.headline?.trim() ?? "She Said Yes!",
    subheadline: payload.hero?.subheadline ?? "",
    cta: payload.hero?.cta?.trim() ?? "Gift Now",
  };

  let sections = Array.isArray(payload.sections)
    ? payload.sections.filter((s): s is string => typeof s === "string")
    : [];
  if (sections.length === 0 && payload.includeSection && payload.sectionText?.trim()) {
    sections = [payload.sectionText];
  }

  const banners = buildBannerSet({
    products,
    themeId: payload.themeId ?? "tcs-signature",
    themeOverrides: {
      ...(["left", "right", "alternate"].includes(payload.bodyLayout?.bodyImageSide ?? "") ? { bodyImageSide: payload.bodyLayout!.bodyImageSide } : {}),
      ...(["bordered", "plain"].includes(payload.bodyLayout?.cardStyle ?? "") ? { cardStyle: payload.bodyLayout!.cardStyle } : {}),
      ...(["left", "right", "center"].includes(payload.bodyLayout?.textAlign ?? "") ? { textAlign: payload.bodyLayout!.textAlign } : {}),
    },
    heroMode: payload.heroMode === "photo" ? "photo" : "collage",
    hero: heroContent,
    heroImage: payload.heroImage,
    heroTextSide: payload.heroTextSide === "left" ? "left" : "right",
    heroPhotoStyle: payload.heroPhotoStyle,
    sections,
  });

  return NextResponse.json({
    theme: payload.themeId ?? "tcs-signature",
    count: banners.length,
    banners,
  });
}
