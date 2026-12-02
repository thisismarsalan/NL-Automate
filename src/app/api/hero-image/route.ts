import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * Hero image generation via Google Gemini.
 *
 * GET  → { configured: boolean } so the UI can tell the user up front.
 * POST → { prompt } → { image, revisedPrompt, model }
 *
 * Needs `GEMINI_API_KEY` in the environment. Without it the route answers 501
 * and the UI falls back to "generate it in Midjourney / DALL·E and upload".
 * The key is only ever read here, on the server.
 */

const IMAGE_MODEL =
  process.env.GEMINI_IMAGE_MODEL || "gemini-2.5-flash-image";
/** Closest landscape ratio to the 1600×883 hero; the SVG cover-fits the rest. */
const IMAGE_ASPECT_RATIO = "16:9";
const MAX_PROMPT = 1500;
const MAX_REFERENCE_IMAGES = 3;
const MAX_IMAGE_BASE64_CHARS = 1_500_000;
const MAX_TOTAL_IMAGE_BASE64_CHARS = 3_500_000;
const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

function notConfigured() {
  return NextResponse.json(
    {
      error: "not-configured",
      message:
        "AI hero generation is off. Add GEMINI_API_KEY under Vercel → Project → Settings → Environment Variables, or upload an image generated elsewhere.",
    },
    { status: 501 }
  );
}

export async function GET() {
  return NextResponse.json({ configured: Boolean(process.env.GEMINI_API_KEY) });
}

export async function POST(request: Request) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return notConfigured();

  let body: { prompt?: unknown; images?: unknown };
  try {
    body = (await request.json()) as { prompt?: unknown; images?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
  if (prompt.length < 10) {
    return NextResponse.json(
      { error: "Describe the hero image in at least 10 characters" },
      { status: 422 }
    );
  }
  if (prompt.length > MAX_PROMPT) {
    return NextResponse.json(
      { error: `Prompt must be under ${MAX_PROMPT} characters` },
      { status: 422 }
    );
  }

  const rawImages = body.images ?? [];
  if (!Array.isArray(rawImages) || rawImages.length > MAX_REFERENCE_IMAGES) {
    return NextResponse.json(
      { error: `Attach no more than ${MAX_REFERENCE_IMAGES} reference images` },
      { status: 422 }
    );
  }
  const images: Array<{ mimeType: string; data: string }> = [];
  let totalImageChars = 0;
  for (const rawImage of rawImages) {
    if (!rawImage || typeof rawImage !== "object") {
      return NextResponse.json({ error: "Invalid reference image" }, { status: 422 });
    }
    const image = rawImage as { mimeType?: unknown; data?: unknown };
    if (
      typeof image.mimeType !== "string" ||
      !ALLOWED_IMAGE_TYPES.has(image.mimeType) ||
      typeof image.data !== "string" ||
      !/^[A-Za-z0-9+/]+={0,2}$/.test(image.data) ||
      image.data.length > MAX_IMAGE_BASE64_CHARS
    ) {
      return NextResponse.json({ error: "Reference images must be JPEG, PNG, or WebP and under 1 MB each" }, { status: 422 });
    }
    totalImageChars += image.data.length;
    images.push({ mimeType: image.mimeType, data: image.data });
  }
  if (totalImageChars > MAX_TOTAL_IMAGE_BASE64_CHARS) {
    return NextResponse.json({ error: "Reference images are too large; reduce the number or size of images" }, { status: 413 });
  }

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${IMAGE_MODEL}:generateContent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          contents: [{
            parts: [
              ...images.map((image) => ({ inlineData: { mimeType: image.mimeType, data: image.data } })),
              { text: prompt },
            ],
          }],
          generationConfig: {
            responseModalities: ["TEXT", "IMAGE"],
            imageConfig: { aspectRatio: IMAGE_ASPECT_RATIO },
          },
        }),
        signal: AbortSignal.timeout(50_000),
      }
    );

    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      let providerMessage = detail;
      try {
        const parsed = JSON.parse(detail) as { error?: { message?: string } };
        providerMessage = parsed.error?.message || detail;
      } catch { /* Keep a short raw response when the provider did not send JSON. */ }
      return NextResponse.json(
        {
          error: "upstream",
          message: `Gemini request failed (${response.status})${
            providerMessage ? `: ${providerMessage.slice(0, 500)}` : ". Check the Gemini API key and model configuration."
          }`,
        },
        { status: 502 }
      );
    }

    const json = (await response.json()) as {
      promptFeedback?: { blockReason?: string };
      candidates?: Array<{
        finishReason?: string;
        content?: {
          parts?: Array<{
            text?: string;
            inlineData?: { mimeType?: string; data?: string };
          }>;
        };
      }>;
    };
    const parts = json.candidates?.[0]?.content?.parts ?? [];
    const imagePart = parts.find((part) => part.inlineData?.data);
    const image = imagePart?.inlineData
      ? `data:${imagePart.inlineData.mimeType || "image/png"};base64,${
          imagePart.inlineData.data
        }`
      : undefined;
    const text = parts
      .map((part) => part.text)
      .filter(Boolean)
      .join(" ")
      .trim();

    if (!image) {
      const reason = json.candidates?.[0]?.finishReason;
      const blockReason = json.promptFeedback?.blockReason;
      return NextResponse.json(
        {
          error: "upstream",
          message: blockReason
            ? `Gemini blocked this prompt (${blockReason}). Try changing the prompt or removing a reference image.`
            : `Gemini returned no image${reason ? ` (${reason})` : ". Try a more specific prompt or fewer reference images."}`,
        },
        { status: 502 }
      );
    }

    return NextResponse.json({
      image,
      revisedPrompt: text || null,
      model: IMAGE_MODEL,
    });
  } catch (error) {
    const timedOut = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
    return NextResponse.json(
      {
        error: timedOut ? "timeout" : "network",
        message: timedOut
          ? "Gemini took too long to respond. Try again with fewer or smaller reference images."
          : "Could not reach the Gemini image API. Please try again.",
      },
      { status: timedOut ? 504 : 502 }
    );
  }
}
