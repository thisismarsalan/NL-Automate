import type { BannerTheme, HeroTextSide, Product } from "./types";
import { BODY_HEIGHT, BODY_WIDTH, HERO_HEIGHT, HERO_WIDTH } from "./types";

/**
 * Pure SVG generation — no DOM access, so it runs identically on the server
 * and in the browser. Every banner is emitted as a standalone SVG document,
 * which is what makes the Figma / Canva hand-off work.
 */

export function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/** Naive but effective word wrap based on an average glyph width. */
export function wrapText(text: string, maxWidth: number, fontSize: number): string[] {
  const cleaned = (text ?? "").replace(/\s+/g, " ").trim();
  if (!cleaned) return [];

  const avgChar = fontSize * 0.54;
  const maxChars = Math.max(8, Math.floor(maxWidth / avgChar));

  const words = cleaned.split(" ");
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxChars) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      // Very long single words get hard-split rather than overflowing.
      if (word.length > maxChars) {
        for (let i = 0; i < word.length; i += maxChars) {
          lines.push(word.slice(i, i + maxChars));
        }
        current = "";
      } else {
        current = word;
      }
    }
  }
  if (current) lines.push(current);
  return lines;
}

function doc(width: number, height: number, defs: string, body: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
<defs>${defs}</defs>
${body}
</svg>`;
}

function imageEl(
  href: string,
  x: number,
  y: number,
  width: number,
  height: number,
  clipId?: string
): string {
  const clip = clipId ? ` clip-path="url(#${clipId})"` : "";
  return `<image href="${escapeXml(href)}" x="${x}" y="${y}" width="${width}" height="${height}" preserveAspectRatio="xMidYMid slice"${clip}/>`;
}

function priceBadge(
  price: string,
  theme: BannerTheme,
  cx: number,
  y: number
): { svg: string; height: number; width: number } {
  const label = price && /^\d/.test(price.trim()) ? `$${price.trim()}` : price.trim();
  const fontSize = 30;
  const padX = 44;
  const width = Math.max(112, Math.round(label.length * fontSize * 0.58) + padX);
  const height = 60;

  return {
    height,
    width,
    svg: `<g>
  <rect x="${cx - width / 2}" y="${y}" width="${width}" height="${height}" rx="3" fill="${theme.primary}"/>
  <text x="${cx}" y="${y + height / 2 + fontSize * 0.35}" text-anchor="middle" font-family="${theme.bodyFont}" font-size="${fontSize}" font-weight="700" fill="${theme.onPrimary}">${escapeXml(label)}</text>
</g>`,
  };
}

/* ------------------------------------------------------------------ */
/* Body banner — 1600 × 729                                            */
/* ------------------------------------------------------------------ */

export function bodyBannerSvg(
  product: Product,
  theme: BannerTheme,
  imageLeft: boolean
): string {
  const panelX = imageLeft ? BODY_WIDTH / 2 : 0;
  const panelW = BODY_WIDTH / 2;
  const imageX = imageLeft ? 0 : BODY_WIDTH / 2;
  const centered = theme.textAlign === "center";
  const rightAligned = theme.textAlign === "right";
  const cx = panelX + panelW / 2;
  const textX = centered ? cx : rightAligned ? panelX + panelW - 130 : panelX + 130;
  const anchor = centered ? "middle" : rightAligned ? "end" : "start";

  const parts: string[] = [];

  parts.push(
    `<rect width="${BODY_WIDTH}" height="${BODY_HEIGHT}" fill="${theme.background}"/>`
  );

  if (product.imageUrl) {
    parts.push(imageEl(product.imageUrl, imageX, 0, panelW, BODY_HEIGHT));
  } else {
    parts.push(
      `<rect x="${imageX}" y="0" width="${panelW}" height="${BODY_HEIGHT}" fill="#E7E2DA"/>`
    );
    parts.push(
      `<text x="${imageX + panelW / 2}" y="${BODY_HEIGHT / 2}" text-anchor="middle" font-family="${theme.bodyFont}" font-size="26" fill="#9A928A">No image</text>`
    );
  }

  const innerW = theme.cardStyle === "bordered" ? panelW - 240 : panelW - 200;
  const nameSize = 36;
  const lines = wrapText(product.name, innerW, nameSize);
  const lineHeight = nameSize * 1.28;
  const blockH = lines.length * lineHeight;
  const badge = priceBadge(product.price, theme, textX, 0);

  const totalH = blockH + 34 + badge.height;
  const startY = (BODY_HEIGHT - totalH) / 2 + nameSize * 0.85;

  if (theme.cardStyle === "bordered") {
    parts.push(
      `<rect x="${panelX + 110}" y="${(BODY_HEIGHT - 470) / 2}" width="${panelW - 220}" height="470" fill="none" stroke="${theme.border}" stroke-width="2"/>`
    );
  }

  parts.push(
    `<text font-family="${theme.bodyFont}" font-size="${nameSize}" font-weight="500" fill="${theme.text}" text-anchor="${anchor}">`
  );
  lines.forEach((line, i) => {
    parts.push(
      `<tspan x="${textX}" y="${startY + i * lineHeight}">${escapeXml(line)}</tspan>`
    );
  });
  parts.push(`</text>`);

  const badgeCx = centered ? cx : rightAligned ? textX - badge.width / 2 : textX + badge.width / 2;
  parts.push(priceBadge(product.price, theme, badgeCx, startY + blockH + 6).svg);

  return doc(BODY_WIDTH, BODY_HEIGHT, "", parts.join("\n"));
}

/* ------------------------------------------------------------------ */
/* Section header banner — 1600 × 729                                  */
/* ------------------------------------------------------------------ */

export function sectionBannerSvg(text: string, theme: BannerTheme): string {
  const lines = wrapText(text, 1200, 48);
  const lineHeight = 48 * 1.3;
  const startY = (BODY_HEIGHT - lines.length * lineHeight) / 2 + 48 * 0.85;

  const parts = [
    `<rect width="${BODY_WIDTH}" height="${BODY_HEIGHT}" fill="${theme.background}"/>`,
    `<line x1="${BODY_WIDTH / 2 - 90}" y1="150" x2="${BODY_WIDTH / 2 + 90}" y2="150" stroke="${theme.primary}" stroke-width="2"/>`,
    `<text font-family="${theme.headlineFont}" font-style="italic" font-size="48" font-weight="600" fill="${theme.primary}" text-anchor="middle">`,
  ];

  lines.forEach((line, i) => {
    parts.push(
      `<tspan x="${BODY_WIDTH / 2}" y="${startY + i * lineHeight}">${escapeXml(line)}</tspan>`
    );
  });

  parts.push(`</text>`);
  parts.push(
    `<line x1="${BODY_WIDTH / 2 - 90}" y1="${BODY_HEIGHT - 150}" x2="${BODY_WIDTH / 2 + 90}" y2="${BODY_HEIGHT - 150}" stroke="${theme.primary}" stroke-width="2"/>`
  );

  return doc(BODY_WIDTH, BODY_HEIGHT, "", parts.join("\n"));
}

/* ------------------------------------------------------------------ */
/* Hero banner — 1600 × 883                                            */
/* ------------------------------------------------------------------ */

export interface HeroContent {
  headline: string;
  subheadline: string;
  cta: string;
}

export interface HeroPhotoStyle {
  textColor: string;
  headlineSize: number;
  subheadlineSize: number;
  headlineItalic: boolean;
  headlineBold: boolean;
  textX: number;
  textY: number;
  ctaFill: string;
  ctaText: string;
  overlayColor: string;
  overlayStart: number;
  overlayMiddle: number;
  overlayEnd: number;
  overlayDirection: "auto" | "left" | "right" | "up" | "down";
}

export const DEFAULT_HERO_PHOTO_STYLE: HeroPhotoStyle = {
  textColor: "#ffffff", headlineSize: 84, subheadlineSize: 30,
  headlineItalic: true, headlineBold: true, textX: 110, textY: 0,
  ctaFill: "#fdf8f3", ctaText: "", overlayColor: "#000000",
  overlayStart: 0, overlayMiddle: 30, overlayEnd: 72, overlayDirection: "auto",
};

/** Bound values before interpolating them into SVG, including for API callers. */
function photoStyle(input?: Partial<HeroPhotoStyle>): HeroPhotoStyle {
  const d = DEFAULT_HERO_PHOTO_STYLE;
  const number = (v: unknown, fallback: number, min: number, max: number) => typeof v === "number" && Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : fallback;
  const color = (v: unknown, fallback: string) => typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v) ? v : fallback;
  return {
    textColor: color(input?.textColor, d.textColor), headlineSize: number(input?.headlineSize, d.headlineSize, 20, 160),
    subheadlineSize: number(input?.subheadlineSize, d.subheadlineSize, 12, 80),
    headlineItalic: typeof input?.headlineItalic === "boolean" ? input.headlineItalic : d.headlineItalic,
    headlineBold: typeof input?.headlineBold === "boolean" ? input.headlineBold : d.headlineBold,
    textX: number(input?.textX, d.textX, 0, 500), textY: number(input?.textY, d.textY, -300, 300),
    ctaFill: color(input?.ctaFill, d.ctaFill), ctaText: color(input?.ctaText, d.ctaText),
    overlayColor: color(input?.overlayColor, d.overlayColor), overlayStart: number(input?.overlayStart, d.overlayStart, 0, 100),
    overlayMiddle: number(input?.overlayMiddle, d.overlayMiddle, 0, 100), overlayEnd: number(input?.overlayEnd, d.overlayEnd, 0, 100),
    overlayDirection: ["auto", "left", "right", "up", "down"].includes(input?.overlayDirection ?? "") ? input!.overlayDirection! : d.overlayDirection,
  };
}

export function heroCollageSvg(
  products: Product[],
  theme: BannerTheme,
  content: HeroContent
): string {
  const items = products.filter((p) => p.imageUrl).slice(0, 3);
  const defs = `
  <radialGradient id="heroGlow" cx="72%" cy="45%" r="60%">
    <stop offset="0%" stop-color="${theme.primary}" stop-opacity="0.14"/>
    <stop offset="100%" stop-color="${theme.primary}" stop-opacity="0"/>
  </radialGradient>`;

  const parts: string[] = [
    `<rect width="${HERO_WIDTH}" height="${HERO_HEIGHT}" fill="${theme.heroBackground}"/>`,
    `<rect width="${HERO_WIDTH}" height="${HERO_HEIGHT}" fill="url(#heroGlow)"/>`,
    `<ellipse cx="120" cy="${HERO_HEIGHT + 40}" rx="520" ry="230" fill="${theme.primary}" opacity="0.10"/>`,
  ];

  const size = items.length === 0 ? 0 : items.length === 1 ? 400 : items.length === 2 ? 300 : 226;
  const gap = items.length > 1 ? 42 : 0;
  const totalW = items.length * size + Math.max(0, items.length - 1) * gap;
  const startX = 830 + Math.max(0, (730 - totalW) / 2);
  const y = (HERO_HEIGHT - size) / 2;

  items.forEach((p, i) => {
    const x = startX + i * (size + gap);
    parts.push(
      `<ellipse cx="${x + size / 2}" cy="${y + size + 34}" rx="${size / 2}" ry="26" fill="${theme.primary}" opacity="0.16"/>`
    );
    parts.push(imageEl(p.imageUrl, x, y, size, size));
  });

  // Headline block, left aligned with a 110px margin.
  const headlineLines = wrapText(content.headline, 660, 78);
  const lineH = 78 * 1.12;
  let baseline = HERO_HEIGHT / 2 - (headlineLines.length * lineH) / 2 + 78 * 0.8;

  parts.push(
    `<text font-family="${theme.headlineFont}" font-style="italic" font-size="78" font-weight="700" fill="${theme.primary}">`
  );
  headlineLines.forEach((line) => {
    parts.push(`<tspan x="110" y="${baseline}">${escapeXml(line)}</tspan>`);
    baseline += lineH;
  });
  parts.push(`</text>`);

  if (content.subheadline) {
    const subLines = wrapText(content.subheadline, 620, 30);
    let subY = baseline + 6;
    parts.push(
      `<text font-family="${theme.bodyFont}" font-size="30" fill="${theme.text}" opacity="0.82">`
    );
    subLines.forEach((line) => {
      parts.push(`<tspan x="112" y="${subY}">${escapeXml(line)}</tspan>`);
      subY += 30 * 1.4;
    });
    parts.push(`</text>`);
    baseline = subY;
  }

  if (content.cta) {
    const ctaW = Math.max(170, content.cta.length * 19 + 84);
    const ctaY = Math.min(baseline + 34, HERO_HEIGHT - 150);
    parts.push(
      `<g>
  <rect x="110" y="${ctaY}" width="${ctaW}" height="66" rx="33" fill="${theme.ctaFill}"/>
  <text x="${110 + ctaW / 2}" y="${ctaY + 43}" text-anchor="middle" font-family="${theme.bodyFont}" font-size="26" font-weight="600" fill="${theme.ctaText}">${escapeXml(content.cta)}</text>
</g>`
    );
  }

  return doc(HERO_WIDTH, HERO_HEIGHT, defs, parts.join("\n"));
}

export function heroPhotoSvg(
  imageUrl: string,
  theme: BannerTheme,
  content: HeroContent,
  textSide: HeroTextSide = "right",
  options?: Partial<HeroPhotoStyle>
): string {
  const right = textSide === "right";
  const style = photoStyle(options);
  const direction = style.overlayDirection === "auto" ? (right ? "right" : "left") : style.overlayDirection;
  const coords = direction === "right" ? 'x1="0" y1="0" x2="1" y2="0"' : direction === "left" ? 'x1="1" y1="0" x2="0" y2="0"' : direction === "down" ? 'x1="0" y1="0" x2="0" y2="1"' : 'x1="0" y1="1" x2="0" y2="0"';
  // Shade darkens toward whichever side the headline sits on.
  const defs = `
  <linearGradient id="heroShade" ${coords}>
    <stop offset="0%" stop-color="${style.overlayColor}" stop-opacity="${style.overlayStart / 100}"/>
    <stop offset="45%" stop-color="${style.overlayColor}" stop-opacity="${style.overlayMiddle / 100}"/>
    <stop offset="100%" stop-color="${style.overlayColor}" stop-opacity="${style.overlayEnd / 100}"/>
  </linearGradient>`;

  const parts: string[] = [
    `<rect width="${HERO_WIDTH}" height="${HERO_HEIGHT}" fill="#1A1416"/>`,
  ];

  if (imageUrl) {
    parts.push(imageEl(imageUrl, 0, 0, HERO_WIDTH, HERO_HEIGHT));
  }
  parts.push(
    `<rect width="${HERO_WIDTH}" height="${HERO_HEIGHT}" fill="url(#heroShade)"/>`
  );

  const textX = right ? HERO_WIDTH - style.textX : style.textX;
  const anchor = right ? "end" : "start";

  const headlineLines = wrapText(content.headline, 620, style.headlineSize);
  const lineH = style.headlineSize * 1.1;
  const blockH =
    headlineLines.length * lineH +
    (content.subheadline ? wrapText(content.subheadline, 600, style.subheadlineSize).length * style.subheadlineSize * 1.4 : 0) +
    (content.cta ? 26 + 64 : 0);
  let baseline = HERO_HEIGHT / 2 - blockH / 2 + style.headlineSize * 0.8 + style.textY;

  parts.push(
    `<text font-family="${theme.headlineFont}" font-style="${style.headlineItalic ? "italic" : "normal"}" font-size="${style.headlineSize}" font-weight="${style.headlineBold ? 700 : 400}" fill="${style.textColor}" text-anchor="${anchor}">`
  );
  headlineLines.forEach((line) => {
    parts.push(`<tspan x="${textX}" y="${baseline}">${escapeXml(line)}</tspan>`);
    baseline += lineH;
  });
  parts.push(`</text>`);

  if (content.subheadline) {
    const subLines = wrapText(content.subheadline, 600, style.subheadlineSize);
    let subY = baseline + 6;
    parts.push(
      `<text font-family="${theme.bodyFont}" font-size="${style.subheadlineSize}" fill="${style.textColor}" opacity="0.9" text-anchor="${anchor}">`
    );
    subLines.forEach((line) => {
      parts.push(`<tspan x="${textX}" y="${subY}">${escapeXml(line)}</tspan>`);
      subY += style.subheadlineSize * 1.4;
    });
    parts.push(`</text>`);
    baseline = subY;
  }

  if (content.cta) {
    const ctaW = Math.max(170, content.cta.length * 19 + 84);
    const ctaY = Math.min(baseline + 26, HERO_HEIGHT - 110);
    const ctaX = right ? textX - ctaW : textX;
    parts.push(
      `<g>
  <rect x="${ctaX}" y="${ctaY}" width="${ctaW}" height="64" rx="32" fill="${style.ctaFill}" opacity="0.94"/>
  <text x="${ctaX + ctaW / 2}" y="${ctaY + 42}" text-anchor="middle" font-family="${theme.bodyFont}" font-size="25" font-weight="600" fill="${style.ctaText || theme.primary}">${escapeXml(content.cta)}</text>
</g>`
    );
  }

  return doc(HERO_WIDTH, HERO_HEIGHT, defs, parts.join("\n"));
}

/* ------------------------------------------------------------------ */
/* Filenames                                                           */
/* ------------------------------------------------------------------ */

export function slugify(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "")
      .slice(0, 48) || "banner"
  );
}
