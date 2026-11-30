import type { Campaign, Subscriber } from "./types";

/**
 * Seed data. Deliberately in-memory: this base has no database attached yet.
 * Swap these exports for real data access (Postgres / Vercel KV / your ESP's
 * API) when you wire up persistence — the page components only depend on the
 * shapes in `types.ts`.
 */

export const SEED_CAMPAIGNS: Campaign[] = [
  {
    id: "cmp-001",
    name: "March product launch",
    subject: "It's here: the new automation engine",
    preheader: "Faster setup, cleaner exports, zero config.",
    templateId: "tpl-product-launch",
    status: "sent",
    scheduledAt: null,
    sentAt: "2026-03-02T09:00:00.000Z",
    recipients: 4820,
    openRate: 47.3,
    clickRate: 9.8,
  },
  {
    id: "cmp-002",
    name: "Weekly Signal #42",
    subject: "The week in five links",
    preheader: "Onboarding vs campaigns, a pricing teardown.",
    templateId: "tpl-weekly-digest",
    status: "sent",
    scheduledAt: null,
    sentAt: "2026-03-10T07:30:00.000Z",
    recipients: 4791,
    openRate: 52.1,
    clickRate: 14.2,
  },
  {
    id: "cmp-003",
    name: "Karachi design meetup",
    subject: "You're invited — Saturday 14 March",
    preheader: "Three talks, one workshop, limited seats.",
    templateId: "tpl-event-invite",
    status: "scheduled",
    scheduledAt: "2026-03-14T09:00:00.000Z",
    sentAt: null,
    recipients: 1260,
    openRate: null,
    clickRate: null,
  },
  {
    id: "cmp-004",
    name: "Welcome series — step 1",
    subject: "Thanks for joining",
    preheader: "What to expect from here.",
    templateId: "tpl-welcome",
    status: "sending",
    scheduledAt: null,
    sentAt: null,
    recipients: 318,
    openRate: null,
    clickRate: null,
  },
  {
    id: "cmp-005",
    name: "Spring promo (draft)",
    subject: "20% off, this week only",
    preheader: "Ending Sunday at midnight.",
    templateId: "tpl-product-launch",
    status: "draft",
    scheduledAt: null,
    sentAt: null,
    recipients: 0,
    openRate: null,
    clickRate: null,
  },
];

export const SEED_SUBSCRIBERS: Subscriber[] = [
  { id: "sub-001", email: "aisha.k@example.com", name: "Aisha Khan", segment: "Designers", status: "active", subscribedAt: "2026-01-14T10:12:00.000Z" },
  { id: "sub-002", email: "bilal.r@example.com", name: "Bilal Raza", segment: "Founders", status: "active", subscribedAt: "2026-01-19T16:40:00.000Z" },
  { id: "sub-003", email: "sana.m@example.com", name: "Sana Mirza", segment: "Designers", status: "active", subscribedAt: "2026-02-02T08:05:00.000Z" },
  { id: "sub-004", email: "omar.f@example.com", name: "Omar Farooq", segment: "Marketers", status: "active", subscribedAt: "2026-02-11T13:22:00.000Z" },
  { id: "sub-005", email: "hira.s@example.com", name: "Hira Sheikh", segment: "Founders", status: "active", subscribedAt: "2026-02-20T11:48:00.000Z" },
  { id: "sub-006", email: "danish.t@example.com", name: "Danish Tariq", segment: "Marketers", status: "unsubscribed", subscribedAt: "2026-01-05T09:15:00.000Z" },
  { id: "sub-007", email: "mahnoor.a@example.com", name: "Mahnoor Ali", segment: "Designers", status: "active", subscribedAt: "2026-03-01T17:30:00.000Z" },
  { id: "sub-008", email: "usman.g@example.com", name: "Usman Ghani", segment: "Founders", status: "bounced", subscribedAt: "2026-01-28T12:00:00.000Z" },
];

export function campaignStats(list: Campaign[]) {
  const sent = list.filter((c) => c.status === "sent");
  const totalRecipients = sent.reduce((sum, c) => sum + c.recipients, 0);
  const openRates = sent.map((c) => c.openRate).filter((v): v is number => v !== null);
  const clickRates = sent.map((c) => c.clickRate).filter((v): v is number => v !== null);

  const avg = (xs: number[]) =>
    xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : 0;

  return {
    total: list.length,
    sent: sent.length,
    scheduled: list.filter((c) => c.status === "scheduled").length,
    drafts: list.filter((c) => c.status === "draft").length,
    totalRecipients,
    avgOpenRate: avg(openRates),
    avgClickRate: avg(clickRates),
  };
}

export function subscriberStats(list: Subscriber[]) {
  const active = list.filter((s) => s.status === "active").length;
  const segments = Array.from(new Set(list.map((s) => s.segment)));
  return {
    total: list.length,
    active,
    unsubscribed: list.filter((s) => s.status === "unsubscribed").length,
    bounced: list.filter((s) => s.status === "bounced").length,
    segments,
  };
}
