import type { BannerTheme } from "./types";

/**
 * Theme presets. The first two are transcribed from the designer's own
 * newsletters (TCS "She Said Yes!" and the Blush Bloom flower campaign) so the
 * generated banners match the existing brand without any manual colour picking.
 */
export const THEMES: BannerTheme[] = [
  {
    id: "tcs-signature",
    name: "TCS Signature",
    background: "#F7EDE3",
    heroBackground: "#F7EDE3",
    primary: "#8E1F2B",
    onPrimary: "#FFFFFF",
    text: "#2A1A18",
    border: "#8E1F2B",
    cardStyle: "bordered",
    textAlign: "center",
    headlineFont: "'Playfair Display', Georgia, 'Times New Roman', serif",
    bodyFont: "Poppins, 'Segoe UI', Helvetica, Arial, sans-serif",
    ctaFill: "#FDF8F3",
    ctaText: "#8E1F2B",
    swatch: "from-[#F7EDE3] to-[#8E1F2B]",
  },
  {
    id: "blush-bloom",
    name: "Blush Bloom",
    background: "#FDF0EE",
    heroBackground: "#FBEFEA",
    primary: "#E24C7A",
    onPrimary: "#FFFFFF",
    text: "#3A2A2E",
    border: "#E24C7A",
    cardStyle: "plain",
    textAlign: "left",
    headlineFont: "'Playfair Display', Georgia, 'Times New Roman', serif",
    bodyFont: "Poppins, 'Segoe UI', Helvetica, Arial, sans-serif",
    ctaFill: "#E24C7A",
    ctaText: "#FFFFFF",
    swatch: "from-[#FDF0EE] to-[#E24C7A]",
  },
  {
    id: "emerald-luxe",
    name: "Emerald Luxe",
    background: "#F3F5F1",
    heroBackground: "#EDEFE9",
    primary: "#1F5E4B",
    onPrimary: "#FFFFFF",
    text: "#16241F",
    border: "#1F5E4B",
    cardStyle: "bordered",
    textAlign: "center",
    headlineFont: "'Playfair Display', Georgia, 'Times New Roman', serif",
    bodyFont: "Poppins, 'Segoe UI', Helvetica, Arial, sans-serif",
    ctaFill: "#F7FAF6",
    ctaText: "#1F5E4B",
    swatch: "from-[#F3F5F1] to-[#1F5E4B]",
  },
  {
    id: "midnight-gold",
    name: "Midnight Gold",
    background: "#101425",
    heroBackground: "#0B0E1A",
    primary: "#C9A227",
    onPrimary: "#101425",
    text: "#F5F1E6",
    border: "#C9A227",
    cardStyle: "plain",
    textAlign: "left",
    headlineFont: "'Playfair Display', Georgia, 'Times New Roman', serif",
    bodyFont: "Poppins, 'Segoe UI', Helvetica, Arial, sans-serif",
    ctaFill: "#C9A227",
    ctaText: "#101425",
    swatch: "from-[#101425] to-[#C9A227]",
  },
];

export function getTheme(id: string): BannerTheme {
  return THEMES.find((t) => t.id === id) ?? THEMES[0];
}
