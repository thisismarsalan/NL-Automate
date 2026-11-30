import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * Hero image generation.
 *
 * GET  → { configured: boolean } so the UI can tell the user up front.
 * POST → { prompt } → { image, revisedPrompt, model }
 *
 * Needs `OPENAI_API_KEY` in the environment. Without it the route answers 501
 * and the UI falls back to "generate it in Midjourney / DALL·E and upload".
 * The key is only ever read here, on the server.
 */

const IMAGE_MODEL = process.env.HERO_IMAGE_MODEL || "gpt-image-1";
/** Closest landscape size to the 1600×883 hero; the SVG cover-fits the rest. */
const IMAGE_SIZE = "1536x1024";
const MAX_PROMPT = 1500;

function notConfigured() {
  return NextResponse.json(
    {
      error: "not-configured",
      message:
        "AI hero generation is off. Add OPENAI_API_KEY under Vercel → Project → Settings → Environment Variables, or upload an image generated elsewhere.",
    },
    { status: 501 }
  );
}

export async function GET() {
  return NextResponse.json({ configured: Boolean(process.env.OPENAI_API_KEY) });
}

export async function POST(request: Request) {
  const apiKey = process.env.OPENAI_API_KEY;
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
    const response = await fetch("https://api.openai.com/v1/images/generations", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: IMAGE_MODEL,
        prompt,
        n: 1,
        size: IMAGE_SIZE,
        quality: "medium",
      }),
    });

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
      data?: Array<{ b64_json?: string; url?: string; revised_prompt?: string }>;
    };
    const item = json.data?.[0];
    const image = item?.b64_json
      ? `data:image/png;base64,${item.b64_json}`
      : item?.url;

    if (!image) {
      return NextResponse.json(
        { error: "upstream", message: "Image API returned no image" },
        { status: 502 }
      );
    }

    return NextResponse.json({
      image,
      revisedPrompt: item?.revised_prompt ?? null,
      model: IMAGE_MODEL,
    });
  } catch {
    return NextResponse.json(
      { error: "network", message: "Could not reach the image API" },
      { status: 502 }
    );
  }
}
