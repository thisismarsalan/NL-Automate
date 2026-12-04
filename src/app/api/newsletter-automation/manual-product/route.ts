import { NextResponse } from "next/server";
import { resolveManualProductPair } from "@/lib/newsletter-automation";

export const runtime = "nodejs";
export const maxDuration = 30;

export async function POST(request: Request) {
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 }); }
  if (!body || typeof body !== "object" || !("internationalLink" in body) || !("localLink" in body) || typeof body.internationalLink !== "string" || typeof body.localLink !== "string" || body.internationalLink.length > 2048 || body.localLink.length > 2048) {
    return NextResponse.json({ error: "Both international and local product links are required." }, { status: 422 });
  }
  try {
    const pair = await resolveManualProductPair(body.internationalLink, body.localLink);
    return NextResponse.json({ pair }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not load the product pair." }, { status: 422 });
  }
}
