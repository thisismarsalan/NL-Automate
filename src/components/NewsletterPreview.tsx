import type { CSSProperties } from "react";

import type { Block } from "@/lib/types";

/**
 * React preview of a newsletter. Mirrors the markup emitted by
 * `src/lib/render-html.ts` so what you see in the editor is what the ESP gets.
 */

const FONT =
  "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

function BlockView({ block }: { block: Block }) {
  const p = block.props;
  const align = p.align ?? "left";

  switch (block.type) {
    case "header":
      return (
        <div
          style={{
            background: p.bg ?? "#111827",
            color: p.color ?? "#ffffff",
            textAlign: align,
            padding: `${p.paddingTop ?? "22px"} 32px ${p.paddingBottom ?? "22px"}`,
            fontFamily: FONT,
            fontSize: 20,
            fontWeight: 700,
            letterSpacing: "-0.01em",
          }}
        >
          {p.heading ?? "Your Brand"}
        </div>
      );

    case "heading": {
      const size = p.height === "lg" ? 34 : p.height === "sm" ? 20 : 26;
      return (
        <div
          style={{
            textAlign: align,
            padding: `8px 32px`,
            fontFamily: FONT,
            fontSize: size,
            lineHeight: 1.2,
            fontWeight: 700,
            color: p.color ?? "#0f172a",
          }}
        >
          {p.heading ?? "Heading"}
        </div>
      );
    }

    case "text":
      return (
        <div
          style={{
            textAlign: align,
            padding: "8px 32px",
            fontFamily: FONT,
            fontSize: 15,
            lineHeight: 1.7,
            color: p.color ?? "#475569",
            whiteSpace: "pre-line",
          }}
        >
          {p.text ?? ""}
        </div>
      );

    case "image":
      return (
        <div style={{ padding: "12px 32px" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={p.src}
            alt={p.alt ?? ""}
            style={{
              display: "block",
              width: "100%",
              height: "auto",
              borderRadius: p.radius ?? "10px",
              border: 0,
            }}
          />
        </div>
      );

    case "button":
      return (
        <div style={{ textAlign: align === "right" ? "right" : "center", padding: "18px 32px" }}>
          <span
            style={{
              display: "inline-block",
              background: p.bg ?? "#406eec",
              color: p.color ?? "#ffffff",
              padding: "13px 26px",
              borderRadius: 8,
              fontFamily: FONT,
              fontSize: 15,
              fontWeight: 600,
              textDecoration: "none",
            }}
          >
            {p.text ?? "Call to action"}
          </span>
        </div>
      );

    case "divider":
      return (
        <div style={{ padding: "14px 32px" }}>
          <div style={{ height: 1, background: p.bg ?? "#e2e8f0" }} />
        </div>
      );

    case "spacer":
      return <div style={{ height: Number(p.height ?? 20) || 20 }} />;

    case "columns": {
      const cell: CSSProperties = {
        width: "50%",
        verticalAlign: "top",
        padding: "6px 14px",
        fontFamily: FONT,
      };
      return (
        <div style={{ padding: "8px 18px" }}>
          <table role="presentation" style={{ width: "100%", borderCollapse: "collapse" }}>
            <tbody>
              <tr>
                <td style={cell}>
                  <div style={{ fontSize: 16, fontWeight: 700, color: "#0f172a", marginBottom: 6 }}>
                    {p.heading}
                  </div>
                  <div style={{ fontSize: 14, lineHeight: 1.65, color: "#64748b", whiteSpace: "pre-line" }}>
                    {p.text}
                  </div>
                </td>
                <td style={cell}>
                  <div style={{ fontSize: 16, fontWeight: 700, color: "#0f172a", marginBottom: 6 }}>
                    {p.heading2}
                  </div>
                  <div style={{ fontSize: 14, lineHeight: 1.65, color: "#64748b", whiteSpace: "pre-line" }}>
                    {p.text2}
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      );
    }

    case "footer":
      return (
        <div
          style={{
            background: p.bg ?? "#f8fafc",
            textAlign: align,
            padding: `${p.paddingTop ?? "20px"} 32px ${p.paddingBottom ?? "20px"}`,
            fontFamily: FONT,
            fontSize: 12,
            lineHeight: 1.7,
            color: p.color ?? "#94a3b8",
            whiteSpace: "pre-line",
          }}
        >
          {p.text ?? ""}
        </div>
      );

    default:
      return null;
  }
}

export function NewsletterPreview({
  blocks,
  selectedId,
  onSelect,
  scale = 1,
}: {
  blocks: Block[];
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  scale?: number;
}) {
  return (
    <div
      className="origin-top"
      style={{
        width: 600 * scale,
        maxWidth: "100%",
      }}
    >
      <div
        className="mx-auto overflow-hidden rounded-xl bg-white shadow-lg ring-1 ring-slate-900/5"
        style={{ maxWidth: 600, transform: scale !== 1 ? `scale(${scale})` : undefined, transformOrigin: "top left" }}
      >
        {blocks.map((b) => {
          const selected = b.id === selectedId;
          const interactive = Boolean(onSelect);
          return (
            <div
              key={b.id}
              onClick={interactive ? () => onSelect?.(b.id) : undefined}
              className={interactive ? "cursor-pointer" : undefined}
              style={{
                outline: selected ? "2px solid #406eec" : "2px solid transparent",
                outlineOffset: -2,
                transition: "outline-color 120ms ease",
              }}
            >
              <BlockView block={b} />
            </div>
          );
        })}
      </div>
    </div>
  );
}
