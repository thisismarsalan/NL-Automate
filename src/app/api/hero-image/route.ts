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

  let body: { prompt?: unknown };
  try {
    body = (await request.json()) as { prompt?: unknown };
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
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            responseModalities: ["TEXT", "IMAGE"],
            imageConfig: { aspectRatio: IMAGE_ASPECT_RATIO },
          },
        }),
      }
    );

    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      return NextResponse.json(
        {
          error: "upstream",
          message: `Image API responded ${response.status}${
            detail ? ` — ${detail.slice(0, 200)}` : ""
          }`,
        },
        { status: 502 }
      );
    }

    const json = (await response.json()) as {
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
      return NextResponse.json(
        {
          error: "upstream",
          message: `Image API returned no image${
            reason ? ` (${reason})` : ""
          }`,
        },
        { status: 502 }
      );
    }

    return NextResponse.json({
      image,
      revisedPrompt: text || null,
      model: IMAGE_MODEL,
    });
  } catch {
    return NextResponse.json(
      { error: "network", message: "Could not reach the image API" },
      { status: 502 }
    );
  }
}
