import { NextResponse } from "next/server";

import { SEED_CAMPAIGNS } from "@/lib/sample-data";
import type { Campaign } from "@/lib/types";

export const runtime = "nodejs";

/** GET /api/campaigns — list campaigns. */
export async function GET() {
  return NextResponse.json({ campaigns: SEED_CAMPAIGNS });
}

/**
 * POST /api/campaigns — create a campaign.
 * Body: Partial<Campaign> with at least `name` and `templateId`.
 */
export async function POST(request: Request) {
  let body: Partial<Campaign>;

  try {
    body = (await request.json()) as Partial<Campaign>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (!body.name?.trim()) {
    return NextResponse.json({ error: "`name` is required" }, { status: 422 });
  }
  if (!body.templateId?.trim()) {
    return NextResponse.json(
      { error: "`templateId` is required" },
      { status: 422 }
    );
  }

  const campaign: Campaign = {
    id: `cmp-${Date.now().toString(36)}`,
    name: body.name.trim(),
    subject: body.subject?.trim() || body.name.trim(),
    preheader: body.preheader?.trim() || "",
    templateId: body.templateId.trim(),
    status: "draft",
    scheduledAt: null,
    sentAt: null,
    recipients: 0,
    openRate: null,
    clickRate: null,
  };

  return NextResponse.json({ campaign }, { status: 201 });
}
