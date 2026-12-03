export interface Product {
  id: string;
  name: string;
  /** Kept as a string so "$68", "68.00 PKR" etc. survive untouched. */
  price: string;
  imageUrl: string;
  link: string;
  /** Include in the body banner sequence. */
  inBody: boolean;
  /** Include in the hero collage. */
  inHero: boolean;
  /** Optional individual body-banner image position. */
  bodyImageSide?: "left" | "right";
  /** Where this row came from — "high"/"low" when loaded from a campaign sheet. */
  source?: "high" | "low" | "manual";
  /** Shown under the name when a link could not be resolved. */
  note?: string;
}

/**
 * One row of the campaign planning sheet: a single newsletter issue with its
 * headline, section copy and the product links split into "high" (gets a body
 * banner) and "low" (spare pool).
 */
export interface CampaignIssue {
  id: string;
  date: string;
  day: string;
  heading: string;
  /** Section header copy, e.g. ["A Sweet Surprise…", "Flowers to Save the Day!"]. */
  steps: string[];
  highLinks: string[];
  lowLinks: string[];
}

export type HeroTextSide = "left" | "right";
export type BodyImageSide = "left" | "right" | "alternate";

export interface ResolvedProduct {
  url: string;
  ok: boolean;
  product?: Product;
  error?: string;
}

export interface BannerTheme {
  id: string;
  name: string;
  /** Body panel background. */
  background: string;
  /** Hero background (used in collage mode). */
  heroBackground: string;
  /** Badge / accent colour. */
  primary: string;
  /** Colour used for the price text on the badge. */
  onPrimary: string;
  /** Body text colour. */
  text: string;
  /** Border colour for the "bordered" card style. */
  border: string;
  /** "bordered" = TCS signature card, "plain" = Blush half-panel. */
  cardStyle: "bordered" | "plain";
  textAlign: "center" | "left" | "right";
  /** Which side the product image sits on in body banners. */
  bodyImageSide: BodyImageSide;
  /** Serif used for headlines. */
  headlineFont: string;
  /** Sans used for product names / badges. */
  bodyFont: string;
  /** Hero CTA pill fill. */
  ctaFill: string;
  /** Hero CTA text colour. */
  ctaText: string;
  swatch: string;
}

export type BannerThemeOverrides = Partial<Pick<BannerTheme, "background" | "heroBackground" | "primary" | "text" | "headlineFont" | "bodyFont" | "cardStyle" | "textAlign" | "bodyImageSide">>;

export type HeroMode = "collage" | "photo";

export const HERO_WIDTH = 1600;
export const HERO_HEIGHT = 883;
export const BODY_WIDTH = 1600;
export const BODY_HEIGHT = 729;

export const DEFAULT_HERO = {
  headline: "She Said Yes!",
  subheadline: "",
  cta: "Gift Now",
};

export const DEFAULT_SECTION = {
  text: "Make the Bride-To-Be Feel Special!",
};
