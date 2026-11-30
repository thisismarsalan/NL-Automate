import { NextResponse } from "next/server";

import {
  bodyBannerSvg,
  heroCollageSvg,
  heroPhotoSvg,
  sectionBannerSvg,
  slugify,
} from "@/lib/banners/svg";
import { getTheme } from "@/lib/banners/themes";
import {
  BODY_HEIGHT,
  BODY_WIDTH,
  HERO_HEIGHT,
  HERO_WIDTH,
} from "@/lib/banners/types";
import type { HeroMode, Product } from "@/lib/banners/types";

export const runtime = "nodejs";

export interface BannerPayload {
  products?: Product[];
  themeId?: string;
  heroMode?: HeroMode;
  hero?: { headline?: string; subheadline?: string; cta?: string };
  heroImage?: string;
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

  const theme = getTheme(payload.themeId ?? "tcs-signature");
  const heroMode: HeroMode = payload.heroMode === "photo" ? "photo" : "collage";
  const heroProducts = products.filter((p) => p && p.inHero);

  const heroContent = {
    headline: payload.hero?.headline?.trim() || "She Said Yes!",
    subheadline: payload.hero?.subheadline ?? "",
    cta: payload.hero?.cta?.trim() || "Gift Now",
  };

  const banners: Array<{
    id: string;
    kind: string;
    label: string;
    width: number;
    height: number;
    svg: string;
    fileBase: string;
  }> = [];

  banners.push({
    id: "hero",
    kind: "hero",
    label: `Hero · ${HERO_WIDTH}×${HERO_HEIGHT}`,
    width: HERO_WIDTH,
    height: HERO_HEIGHT,
    svg:
      heroMode === "photo"
        ? heroPhotoSvg(
            payload.heroImage || heroProducts[0]?.imageUrl || "",
            theme,
            heroContent
          )
        : heroCollageSvg(heroProducts, theme, heroContent),
    fileBase: "01-hero-1600x883",
  });

  let index = 2;

  if (payload.includeSection && payload.sectionText?.trim()) {
    banners.push({
      id: "section",
      kind: "section",
      label: `Section header · ${BODY_WIDTH}×${BODY_HEIGHT}`,
      width: BODY_WIDTH,
      height: BODY_HEIGHT,
      svg: sectionBannerSvg(payload.sectionText, theme),
      fileBase: `${String(index).padStart(2, "0")}-section-1600x729`,
    });
    index += 1;
  }

  bodyProducts.forEach((product, i) => {
    banners.push({
      id: `body-${product.id ?? i}`,
      kind: "body",
      label: `${product.name} · ${BODY_WIDTH}×${BODY_HEIGHT}`,
      width: BODY_WIDTH,
      height: BODY_HEIGHT,
      svg: bodyBannerSvg(product, theme, i % 2 === 0),
      fileBase: `${String(index).padStart(2, "0")}-${slugify(product.name)}-1600x729`,
    });
    index += 1;
  });

  return NextResponse.json({ theme: theme.id, count: banners.length, banners });
}
