import { NextResponse } from "next/server";

import { renderNewsletter } from "@/lib/render-html";
import type { Block, NewsletterMeta } from "@/lib/types";

export const runtime = "nodejs";

interface RenderBody {
  meta?: Partial<NewsletterMeta>;
  blocks?: Block[];
}

/**
 * POST /api/render
 * Body: { meta: { subject, preheader, fromName }, blocks: Block[] }
 * Returns: { html, sizeKb }
 *
 * This is the endpoint an automation would call to turn a stored
 * newsletter document into send-ready HTML.
 */
export async function POST(request: Request) {
  let body: RenderBody;

  try {
    body = (await request.json()) as RenderBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const blocks = Array.isArray(body.blocks) ? body.blocks : [];

  if (blocks.length === 0) {
    return NextResponse.json(
      { error: "At least one block is required" },
      { status: 422 }
    );
  }

  for (const block of blocks) {
    if (!block || typeof block.type !== "string") {
      return NextResponse.json(
        { error: "Every block needs a `type`" },
        { status: 422 }
      );
    }
  }

  const meta: NewsletterMeta = {
    subject: body.meta?.subject?.trim() || "Untitled newsletter",
    preheader: body.meta?.preheader?.trim() || "",
    fromName: body.meta?.fromName?.trim() || "NL-Automate",
  };

  const html = renderNewsletter({ meta, blocks });
  const sizeKb = Math.round((new Blob([html]).size / 1024) * 10) / 10;

  return NextResponse.json({ html, sizeKb, blocks: blocks.length });
}
