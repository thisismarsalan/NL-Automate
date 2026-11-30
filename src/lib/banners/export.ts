/**
 * Client-only export helpers.
 *
 * Two things must be inlined into an SVG before it can be rasterised to PNG:
 *   1. Remote product images — an SVG drawn through <img>/canvas runs in an
 *      isolated context and is not allowed to fetch external resources.
 *   2. Web fonts — same reason, the isolated context has no document fonts.
 * Both are best-effort: if a fetch fails we fall back to the raw reference so
 * the SVG download still works.
 */

const FONT_CSS_URL =
  "https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@1,600;1,700&family=Poppins:wght@400;500;600;700&display=swap";

let fontCssPromise: Promise<string> | null = null;

async function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/** Fetches the Google Fonts CSS and rewrites every url() as a base64 data URL. */
export function getEmbeddedFontCss(): Promise<string> {
  if (!fontCssPromise) {
    fontCssPromise = (async () => {
      const cssResponse = await fetch(FONT_CSS_URL, {
        headers: { Accept: "text/css" },
      });
      if (!cssResponse.ok) throw new Error(`font css ${cssResponse.status}`);
      const css = await cssResponse.text();

      const urls = Array.from(css.matchAll(/url\((https:\/\/[^)]+)\)/g)).map(
        (m) => m[1]
      );
      const unique = Array.from(new Set(urls));

      const replacements = await Promise.all(
        unique.map(async (url) => {
          try {
            const response = await fetch(url);
            if (!response.ok) return null;
            const dataUrl = await blobToDataUrl(await response.blob());
            return [url, dataUrl] as const;
          } catch {
            return null;
          }
        })
      );

      let inlined = css;
      for (const pair of replacements) {
        if (!pair) continue;
        inlined = inlined.split(pair[0]).join(pair[1]);
      }
      // Drop any @font-face block whose url() could not be inlined.
      return inlined
        .split("@font-face")
        .filter((block) => !/url\((?!data:)/.test(block))
        .join("@font-face");
    })();

    fontCssPromise.catch(() => {
      fontCssPromise = null;
    });
  }
  return fontCssPromise;
}

const dataUrlCache = new Map<string, Promise<string>>();

/** Resolves a remote image to a base64 data URL (cached). Falls back to the URL. */
export function imageToDataUrl(url: string): Promise<string> {
  if (!url || url.startsWith("data:")) return Promise.resolve(url);

  let pending = dataUrlCache.get(url);
  if (!pending) {
    pending = (async () => {
      try {
        const response = await fetch(url, { mode: "cors" });
        if (!response.ok) throw new Error(String(response.status));
        return await blobToDataUrl(await response.blob());
      } catch {
        return url; // unreachable from the sandbox / blocked by CORS — keep the href
      }
    })();
    dataUrlCache.set(url, pending);
  }
  return pending;
}

export async function inlineSvgAssets(svg: string): Promise<string> {
  const urls = Array.from(svg.matchAll(/href="([^"]+)"/g))
    .map((m) => m[1])
    .filter((u) => /^https?:\/\//.test(u));

  let out = svg;
  for (const url of Array.from(new Set(urls))) {
    const dataUrl = await imageToDataUrl(url);
    if (dataUrl !== url) {
      out = out.split(`href="${url}"`).join(`href="${dataUrl}"`);
    }
  }

  try {
    const fontCss = await getEmbeddedFontCss();
    if (fontCss) {
      out = out.replace(
        "<defs>",
        `<defs><style><![CDATA[${fontCss}]]></style>`
      );
    }
  } catch {
    /* fonts unavailable — PNG falls back to system serif/sans */
  }

  return out;
}

export function svgToPngBlob(
  svg: string,
  width: number,
  height: number
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const source = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(source);
    const image = new Image();

    image.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("canvas 2d context unavailable");
        ctx.drawImage(image, 0, 0, width, height);
        URL.revokeObjectURL(url);
        canvas.toBlob(
          (blob) =>
            blob
              ? resolve(blob)
              : reject(new Error("PNG encoding failed")),
          "image/png"
        );
      } catch (error) {
        URL.revokeObjectURL(url);
        reject(error);
      }
    };

    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(
        new Error(
          "Could not rasterise this banner — a product image is blocking cross-origin access."
        )
      );
    };

    image.src = url;
  });
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function downloadText(text: string, filename: string, mime: string): void {
  downloadBlob(new Blob([text], { type: mime }), filename);
}

export interface ZipEntry {
  name: string;
  blob: Blob;
}

export async function buildZip(entries: ZipEntry[]): Promise<Blob> {
  const JSZip = (await import("jszip")).default;
  const zip = new JSZip();
  for (const entry of entries) {
    zip.file(entry.name, entry.blob);
  }
  return zip.generateAsync({ type: "blob" });
}
