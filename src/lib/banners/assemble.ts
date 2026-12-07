import type { HeroContent, HeroPhotoStyle } from "./svg";
import {
  bodyBannerSvg,
  heroCollageSvg,
  heroPhotoSvg,
  sectionBannerSvg,
  slugify,
} from "./svg";
import { getTheme } from "./themes";
import type { BannerThemeOverrides, HeroMode, HeroTextSide, Product } from "./types";
import {
  BODY_HEIGHT,
  BODY_WIDTH,
  HERO_HEIGHT,
  HERO_WIDTH,
} from "./types";

/**
 * Single source of truth for "products → ordered banner set". Used by the
 * Banner Studio UI (live preview) and POST /api/banners (headless) so the two
 * can never drift.
 */

export interface BannerSpec {
  id: string;
  kind: "hero" | "section" | "body";
  label: string;
  width: number;
  height: number;
  svg: string;
  fileBase: string;
  /** Product this body banner was generated from (body banners only). */
  productId?: string;
  /** Whether the product image sits on the left in this banner (body only). */
  imageLeft?: boolean;
  hasImageSideOverride?: boolean;
}

export interface BannerRequest {
  products: Product[];
  themeId: string;
  themeOverrides?: BannerThemeOverrides;
  heroMode: HeroMode;
  hero: HeroContent;
  heroImage?: string;
  /** Which side the headline sits on in photo mode. Defaults to "right". */
  heroTextSide?: HeroTextSide;
  heroPhotoStyle?: Partial<HeroPhotoStyle>;
  /**
   * Section header copy, in order. Headers are spread evenly across the body
   * sequence (3 headers over 6 products → before #1, #3, #5) so the finished
   * newsletter reads header · product · product · header · …
   */
  sections?: string[];
}

const pad = (n: number) => String(n).padStart(2, "0");

export function buildBannerSet(request: BannerRequest): BannerSpec[] {
  const baseTheme = getTheme(request.themeId);
  const overrides = request.themeOverrides ?? {};
  const accent = overrides.primary ?? baseTheme.primary;
  const luminance = (hex: string) => {
    const value = hex.replace("#", "");
    if (!/^[0-9a-f]{6}$/i.test(value)) return 0;
    const channels = [0, 2, 4].map((index) => parseInt(value.slice(index, index + 2), 16) / 255).map((channel) => channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
    return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
  };
  const hasCustomAccent = Boolean(overrides.primary);
  const contrastingText = luminance(accent) > 0.42 ? "#172033" : "#FFFFFF";
  const theme = {
    ...baseTheme,
    ...overrides,
    primary: accent,
    border: hasCustomAccent ? accent : baseTheme.border,
    onPrimary: hasCustomAccent ? contrastingText : baseTheme.onPrimary,
    ctaFill: hasCustomAccent ? accent : baseTheme.ctaFill,
    ctaText: hasCustomAccent ? contrastingText : baseTheme.ctaText,
  };
  const body = request.products.filter((p) => p && p.inBody);
  const heroProducts = request.products.filter((p) => p && p.inHero);
  const sections = (request.sections ?? [])
    .map((s) => (s ?? "").trim())
    .filter(Boolean);

  const list: BannerSpec[] = [];

  list.push({
    id: "hero",
    kind: "hero",
    label: `Hero · ${HERO_WIDTH}×${HERO_HEIGHT}`,
    width: HERO_WIDTH,
    height: HERO_HEIGHT,
    svg:
      request.heroMode === "photo"
        ? heroPhotoSvg(
            request.heroImage || heroProducts[0]?.imageUrl || "",
            theme,
            request.hero,
            request.heroTextSide ?? "right",
            request.heroPhotoStyle
          )
        : heroCollageSvg(heroProducts, theme, request.hero),
    fileBase: "01-hero-1600x883",
  });

  let index = 2;
  const slotOf = (sectionIndex: number, bodyCount: number) =>
    Math.floor((sectionIndex * bodyCount) / Math.max(1, sections.length));

  const pushSection = (text: string, sectionIndex: number) => {
    list.push({
      id: `section-${sectionIndex}`,
      kind: "section",
      label: `Section header · ${BODY_WIDTH}×${BODY_HEIGHT}`,
      width: BODY_WIDTH,
      height: BODY_HEIGHT,
      svg: sectionBannerSvg(text, theme),
      fileBase: `${pad(index)}-section-${slugify(text)}-1600x729`,
    });
    index += 1;
  };

  body.forEach((product, i) => {
    if (sections.length > 0) {
      sections.forEach((text, s) => {
        if (slotOf(s, body.length) === i) pushSection(text, s);
      });
    }
    const side = product.bodyImageSide ?? theme.bodyImageSide;
    const imageLeft = side === "left" || (side !== "right" && i % 2 === 0);
    list.push({
      id: `body-${product.id ?? i}`,
      kind: "body",
      label: `${product.name} · ${BODY_WIDTH}×${BODY_HEIGHT}`,
      width: BODY_WIDTH,
      height: BODY_HEIGHT,
      svg: bodyBannerSvg(product, theme, imageLeft),
      productId: product.id,
      imageLeft,
      hasImageSideOverride: !!product.bodyImageSide,
      fileBase: `${pad(index)}-${slugify(product.name)}-1600x729`,
    });
    index += 1;
  });

  // More headers than products: the remainder goes after the last product.
  if (sections.length > 0) {
    sections.forEach((text, s) => {
      if (slotOf(s, body.length) >= body.length) pushSection(text, s);
    });
  }

  return list;
}
