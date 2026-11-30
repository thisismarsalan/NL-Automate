import type { Block, NewsletterTemplate } from "./types";

/** Curated starter templates. Ids are stable so campaigns can reference them. */
export const TEMPLATES: NewsletterTemplate[] = [
  {
    id: "tpl-product-launch",
    name: "Product Launch",
    description:
      "Announcement layout with a hero image, benefit columns and a single strong call to action.",
    category: "Marketing",
    swatch: "from-brand-500 to-cyan-400",
    blocks: [
      { id: "pl-1", type: "header", props: { heading: "Acme Inc.", bg: "#111827", color: "#ffffff" } },
      {
        id: "pl-2",
        type: "image",
        props: {
          src: "https://placehold.co/536x260/0f172a/ffffff/png?text=Launch+hero",
          alt: "Product launch hero",
          radius: "0px",
          paddingTop: "0px",
          paddingBottom: "0px",
        },
      },
      {
        id: "pl-3",
        type: "heading",
        props: { heading: "Meet the thing you've been waiting for", height: "lg" },
      },
      {
        id: "pl-4",
        type: "text",
        props: {
          text: "After months of building with early customers, it's here. Faster setup, cleaner exports, and no configuration required to get started.",
        },
      },
      { id: "pl-5", type: "spacer", props: { height: "8" } },
      {
        id: "pl-6",
        type: "columns",
        props: {
          heading: "Zero config",
          text: "Sensible defaults everywhere. Change only what you need to.",
          heading2: "Built to scale",
          text2: "Same workflow whether you send to 200 or 200,000 subscribers.",
        },
      },
      { id: "pl-7", type: "spacer", props: { height: "10" } },
      { id: "pl-8", type: "button", props: { text: "See what's new", href: "https://example.com" } },
      { id: "pl-9", type: "divider", props: {} },
      { id: "pl-10", type: "footer", props: { heading: "Acme Inc." } },
    ],
  },
  {
    id: "tpl-weekly-digest",
    name: "Weekly Digest",
    description:
      "Link-heavy roundup: short intro, numbered story list, and a closing note from the editor.",
    category: "Digest",
    swatch: "from-emerald-500 to-teal-400",
    blocks: [
      { id: "wd-1", type: "header", props: { heading: "The Weekly Signal", bg: "#0f766e", color: "#ffffff" } },
      {
        id: "wd-2",
        type: "heading",
        props: { heading: "Issue #42 — the week in five links", height: "md" },
      },
      {
        id: "wd-3",
        type: "text",
        props: {
          text: "This week: why onboarding emails quietly outperform campaigns, a pricing teardown, and the tooling shift nobody is talking about.",
        },
      },
      { id: "wd-4", type: "divider", props: { bg: "#e2e8f0" } },
      {
        id: "wd-5",
        type: "columns",
        props: {
          heading: "1 · Onboarding beats campaigns",
          text: "A 4-part lifecycle sequence drove 3× the revenue of the monthly blast.",
          heading2: "2 · Pricing teardown",
          text2: "What eight SaaS pricing pages do differently, with receipts.",
        },
      },
      { id: "wd-6", type: "divider", props: { bg: "#e2e8f0" } },
      {
        id: "wd-7",
        type: "text",
        props: { text: "That's the round-up. Hit reply — I read every response." },
      },
      { id: "wd-8", type: "spacer", props: { height: "8" } },
      { id: "wd-9", type: "footer", props: {} },
    ],
  },
  {
    id: "tpl-event-invite",
    name: "Event Invite",
    description:
      "Date-forward invite with details block, agenda columns and a registration button.",
    category: "Event",
    swatch: "from-violet-500 to-fuchsia-400",
    blocks: [
      { id: "ev-1", type: "header", props: { heading: "You're invited", bg: "#6d28d9", color: "#ffffff", align: "center" } },
      {
        id: "ev-2",
        type: "heading",
        props: { heading: "Design Systems Meetup — Karachi", height: "lg", align: "center" },
      },
      {
        id: "ev-3",
        type: "text",
        props: {
          text: "Saturday, 14 March · 5:00 PM – 8:00 PM\nThe Foundry, Clifton Block 5",
          align: "center",
        },
      },
      { id: "ev-4", type: "spacer", props: { height: "10" } },
      {
        id: "ev-5",
        type: "columns",
        props: {
          heading: "Talks",
          text: "Three 20-minute sessions on tokens, theming and accessible components.",
          heading2: "Workshop",
          text2: "Hands-on hour: build a button that survives a rebrand.",
        },
      },
      { id: "ev-6", type: "spacer", props: { height: "12" } },
      {
        id: "ev-7",
        type: "button",
        props: { text: "Reserve a seat", href: "https://example.com", bg: "#6d28d9" },
      },
      { id: "ev-8", type: "footer", props: {} },
    ],
  },
  {
    id: "tpl-welcome",
    name: "Welcome Series",
    description:
      "Warm, personal first-touch email. Plain text feel with one soft call to action.",
    category: "Transactional",
    swatch: "from-amber-500 to-orange-400",
    blocks: [
      { id: "wc-1", type: "header", props: { heading: "Acme Inc.", bg: "#ffffff", color: "#0f172a" } },
      { id: "wc-2", type: "divider", props: { bg: "#e2e8f0", paddingTop: "0px", paddingBottom: "0px" } },
      { id: "wc-3", type: "spacer", props: { height: "12" } },
      {
        id: "wc-4",
        type: "text",
        props: {
          text: "Hey {{first_name}},\n\nThanks for signing up. I'm glad you're here.\n\nEvery Tuesday I send one practical idea about building products people actually open. No filler, no funnels — just the thing that worked this week.",
        },
      },
      {
        id: "wc-5",
        type: "text",
        props: {
          text: "To make sure the emails are useful, reply and tell me what you're working on right now. I read all of them.",
        },
      },
      { id: "wc-6", type: "spacer", props: { height: "8" } },
      { id: "wc-7", type: "text", props: { text: "— Marsalan" } },
      { id: "wc-8", type: "spacer", props: { height: "16" } },
      { id: "wc-9", type: "divider", props: { bg: "#e2e8f0" } },
      { id: "wc-10", type: "footer", props: { bg: "#ffffff" } },
    ],
  },
];

export function getTemplate(id: string): NewsletterTemplate | undefined {
  return TEMPLATES.find((t) => t.id === id);
}

/** Deep-clones template blocks so edits never mutate the shared catalogue. */
export function instantiateTemplate(id: string): Block[] {
  const t = getTemplate(id);
  if (!t) return [];
  return t.blocks.map((b) => ({ ...b, props: { ...b.props } }));
}
