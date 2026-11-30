import type { Block, BlockProps, BlockType } from "./types";

export interface BlockDefinition {
  type: BlockType;
  label: string;
  description: string;
  icon: string;
  defaults: BlockProps;
}

let seq = 0;

/** Deterministic-enough unique id generator for client-side use. */
export function nextBlockId(): string {
  seq += 1;
  return `blk-${Date.now().toString(36)}-${seq.toString(36)}`;
}

export const BLOCK_DEFINITIONS: BlockDefinition[] = [
  {
    type: "header",
    label: "Header",
    description: "Brand bar with logo text",
    icon: "▮",
    defaults: {
      heading: "Your Brand",
      bg: "#111827",
      color: "#ffffff",
      align: "left",
      paddingTop: "22px",
      paddingBottom: "22px",
    },
  },
  {
    type: "heading",
    label: "Heading",
    description: "Section title",
    icon: "H",
    defaults: {
      heading: "Big idea goes here",
      color: "#0f172a",
      height: "md",
      align: "left",
    },
  },
  {
    type: "text",
    label: "Text",
    description: "Body paragraph",
    icon: "¶",
    defaults: {
      text: "Write your message here. Keep it short, clear and scannable — most readers skim on mobile.",
      color: "#475569",
      align: "left",
    },
  },
  {
    type: "image",
    label: "Image",
    description: "Full-width hero or inline image",
    icon: "🖼",
    defaults: {
      src: "https://placehold.co/536x280/eef2ff/406eec/png?text=Hero+image",
      alt: "Hero image",
      radius: "10px",
    },
  },
  {
    type: "button",
    label: "Button",
    description: "Call to action",
    icon: "⬒",
    defaults: {
      text: "Read the story",
      href: "https://example.com",
      bg: "#406eec",
      color: "#ffffff",
      align: "center",
    },
  },
  {
    type: "columns",
    label: "Two columns",
    description: "Side-by-side feature pair",
    icon: "▥",
    defaults: {
      heading: "Feature one",
      text: "Short supporting copy that explains the benefit in one or two lines.",
      heading2: "Feature two",
      text2: "Short supporting copy that explains the benefit in one or two lines.",
    },
  },
  {
    type: "divider",
    label: "Divider",
    description: "Horizontal rule",
    icon: "—",
    defaults: { bg: "#e2e8f0" },
  },
  {
    type: "spacer",
    label: "Spacer",
    description: "Vertical breathing room",
    icon: "⇳",
    defaults: { height: "20" },
  },
  {
    type: "footer",
    label: "Footer",
    description: "Unsubscribe + legal",
    icon: "▬",
    defaults: {
      text: "You received this email because you subscribed to our newsletter.\n{{unsubscribe_url}} · {{preferences_url}}",
      bg: "#f8fafc",
      color: "#94a3b8",
      align: "center",
    },
  },
];

export function createBlock(type: BlockType): Block {
  const def = BLOCK_DEFINITIONS.find((d) => d.type === type);
  return {
    id: nextBlockId(),
    type,
    props: { ...(def?.defaults ?? {}) },
  };
}

/** Fields shown in the inspector for a given block type. */
export const INSPECTOR_FIELDS: Record<
  BlockType,
  Array<{ key: keyof BlockProps; label: string; kind: "text" | "textarea" | "color" | "select" | "number"; options?: string[] }>
> = {
  header: [
    { key: "heading", label: "Brand name", kind: "text" },
    { key: "bg", label: "Background", kind: "color" },
    { key: "color", label: "Text colour", kind: "color" },
    { key: "align", label: "Alignment", kind: "select", options: ["left", "center", "right"] },
  ],
  heading: [
    { key: "heading", label: "Heading text", kind: "text" },
    { key: "color", label: "Text colour", kind: "color" },
    { key: "height", label: "Size", kind: "select", options: ["sm", "md", "lg"] },
    { key: "align", label: "Alignment", kind: "select", options: ["left", "center", "right"] },
  ],
  text: [
    { key: "text", label: "Body text", kind: "textarea" },
    { key: "color", label: "Text colour", kind: "color" },
    { key: "align", label: "Alignment", kind: "select", options: ["left", "center", "right"] },
  ],
  image: [
    { key: "src", label: "Image URL", kind: "text" },
    { key: "alt", label: "Alt text", kind: "text" },
    { key: "radius", label: "Corner radius", kind: "text" },
  ],
  button: [
    { key: "text", label: "Button label", kind: "text" },
    { key: "href", label: "Link URL", kind: "text" },
    { key: "bg", label: "Background", kind: "color" },
    { key: "color", label: "Text colour", kind: "color" },
    { key: "align", label: "Alignment", kind: "select", options: ["left", "center", "right"] },
  ],
  columns: [
    { key: "heading", label: "Left heading", kind: "text" },
    { key: "text", label: "Left text", kind: "textarea" },
    { key: "heading2", label: "Right heading", kind: "text" },
    { key: "text2", label: "Right text", kind: "textarea" },
  ],
  divider: [{ key: "bg", label: "Line colour", kind: "color" }],
  spacer: [{ key: "height", label: "Height (px)", kind: "number" }],
  footer: [
    { key: "text", label: "Footer text", kind: "textarea" },
    { key: "bg", label: "Background", kind: "color" },
    { key: "color", label: "Text colour", kind: "color" },
    { key: "align", label: "Alignment", kind: "select", options: ["left", "center", "right"] },
  ],
};
