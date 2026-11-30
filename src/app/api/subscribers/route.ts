import { NextResponse } from "next/server";

import { SEED_SUBSCRIBERS } from "@/lib/sample-data";
import type { Subscriber } from "@/lib/types";

export const runtime = "nodejs";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** GET /api/subscribers — list subscribers, optionally filtered by segment. */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const segment = searchParams.get("segment");

  const subscribers = segment
    ? SEED_SUBSCRIBERS.filter((s) => s.segment === segment)
    : SEED_SUBSCRIBERS;

  return NextResponse.json({ subscribers });
}

/**
 * POST /api/subscribers — subscribe someone.
 * Body: { email, name?, segment? }
 */
export async function POST(request: Request) {
  let body: Partial<Subscriber>;

  try {
    body = (await request.json()) as Partial<Subscriber>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const email = body.email?.trim().toLowerCase() ?? "";

  if (!EMAIL_RE.test(email)) {
    return NextResponse.json(
      { error: "A valid `email` is required" },
      { status: 422 }
    );
  }

  const subscriber: Subscriber = {
    id: `sub-${Date.now().toString(36)}`,
    email,
    name: body.name?.trim() || email.split("@")[0],
    segment: body.segment?.trim() || "General",
    status: "active",
    subscribedAt: new Date().toISOString(),
  };

  return NextResponse.json({ subscriber }, { status: 201 });
}
