import type { BannerTheme, HeroTextSide } from "./types";

/**
 * Starter prompt for the generative hero image. The subject is pushed to the
 * side opposite the headline so the text never lands on top of it; everything
 * else is a suggestion the designer is expected to edit.
 */
export function suggestHeroPrompt(
  headline: string,
  theme: BannerTheme,
  textSide: HeroTextSide
): string {
  const subjectSide = textSide === "right" ? "left" : "right";

  return [
    "Wide editorial product photograph for a premium gifting brand's newsletter hero.",
    headline.trim() ? `Mood: "${headline.trim()}".` : "",
    `Colour palette: cream and warm neutrals with ${theme.primary} accents.`,
    `Subject — a styled gift arrangement (hamper, fresh flowers, cake) — placed in the ${subjectSide} third of the frame; the ${textSide} third stays soft, uncluttered and slightly darker to leave room for a headline.`,
    "Soft natural daylight, shallow depth of field, linen surface, elegant and warm.",
    "No text, no letters, no logos, no watermark.",
  ]
    .filter(Boolean)
    .join(" ");
}
