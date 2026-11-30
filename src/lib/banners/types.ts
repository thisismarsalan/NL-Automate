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
  textAlign: "center" | "left";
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
