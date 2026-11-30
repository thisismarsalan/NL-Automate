import type { Align, Block, BlockProps, NewsletterMeta } from "./types";

/**
 * Renders a newsletter document into a standalone, email-client-safe HTML
 * document: table-based layout, inline styles only, 600px content width.
 *
 * This is the "automation" core of the app — the output can be pasted
 * directly into Mailchimp, Brevo, Resend, SendGrid, or any other ESP.
 */

const CONTENT_WIDTH = 600;

const FONT_STACK =
  "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Paragraph-safe escaping: preserves line breaks as <br />. */
function rich(value: string): string {
  return escapeHtml(value).replace(/\n/g, "<br />");
}

function alignOf(p: BlockProps): Align {
  return p.align ?? "left";
}

function pad(p: BlockProps, fallback = "16px"): string {
  return `padding-top:${p.paddingTop ?? fallback};padding-bottom:${
    p.paddingBottom ?? fallback
  };`;
}

function openTable(style: string): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="${style}">`;
}

function row(content: string, style = ""): string {
  return `<tr><td align="left" style="${style}">${content}</td></tr>`;
}

function headingTag(text: string, level: 1 | 2, style: string): string {
  const tag = level === 1 ? "h1" : "h2";
  return `<${tag} style="margin:0;${style}">${rich(text)}</${tag}>`;
}

function renderHeader(b: Block): string {
  const p = b.props;
  const bg = p.bg ?? "#111827";
  const color = p.color ?? "#ffffff";
  return openTable(
    `width:100%;border-collapse:collapse;background:${bg};`
  ).concat(
    row(
      `<div style="font-size:20px;font-weight:700;letter-spacing:-0.01em;color:${color};font-family:${FONT_STACK};">${rich(
        p.heading ?? "Your Brand"
      )}</div>`,
      `padding:22px 32px;text-align:${alignOf(p)};`
    ),
    "</table>"
  );
}

function renderHeading(b: Block): string {
  const p = b.props;
  const size = p.height === "lg" ? "34px" : p.height === "sm" ? "20px" : "26px";
  return openTable("width:100%;border-collapse:collapse;").concat(
    row(
      headingTag(
        p.heading ?? "Heading",
        2,
        `font-size:${size};line-height:1.2;font-weight:700;color:${
          p.color ?? "#0f172a"
        };font-family:${FONT_STACK};`
      ),
      `${pad(p, "8px")}padding-left:32px;padding-right:32px;text-align:${alignOf(
        p
      )};`
    ),
    "</table>"
  );
}

function renderText(b: Block): string {
  const p = b.props;
  return openTable("width:100%;border-collapse:collapse;").concat(
    row(
      `<div style="font-size:15px;line-height:1.7;color:${
        p.color ?? "#475569"
      };font-family:${FONT_STACK};">${rich(p.text ?? "")}</div>`,
      `${pad(p, "8px")}padding-left:32px;padding-right:32px;text-align:${alignOf(
        p
      )};`
    ),
    "</table>"
  );
}

function renderImage(b: Block): string {
  const p = b.props;
  const radius = p.radius ?? "10px";
  return openTable("width:100%;border-collapse:collapse;").concat(
    row(
      `<img src="${escapeHtml(
        p.src ?? ""
      )}" alt="${escapeHtml(p.alt ?? "")}" width="${CONTENT_WIDTH - 64}" style="display:block;width:100%;max-width:${
        CONTENT_WIDTH - 64
      }px;height:auto;border-radius:${radius};border:0;outline:none;" />`,
      `${pad(p, "12px")}padding-left:32px;padding-right:32px;`
    ),
    "</table>"
  );
}

function renderButton(b: Block): string {
  const p = b.props;
  const bg = p.bg ?? "#406eec";
  return openTable("width:100%;border-collapse:collapse;").concat(
    `<tr><td align="${alignOf(p) === "right" ? "right" : "center"}" style="${pad(
      p,
      "18px"
    )}">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0">
          <tr>
            <td bgcolor="${bg}" style="border-radius:8px;">
              <a href="${escapeHtml(
                p.href ?? "#"
              )}" target="_blank" style="display:inline-block;padding:13px 26px;font-family:${FONT_STACK};font-size:15px;font-weight:600;color:${
                p.color ?? "#ffffff"
              };text-decoration:none;border-radius:8px;">${rich(
                p.text ?? "Call to action"
              )}</a>
            </td>
          </tr>
        </table>
      </td></tr>`,
    "</table>"
  );
}

function renderDivider(b: Block): string {
  const p = b.props;
  const color = p.bg ?? "#e2e8f0";
  return openTable("width:100%;border-collapse:collapse;").concat(
    `<tr><td style="${pad(p, "14px")}padding-left:32px;padding-right:32px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="height:1px;">
          <tr><td height="1" style="height:1px;line-height:1px;font-size:0;background:${color};">&nbsp;</td></tr>
        </table>
      </td></tr>`,
    "</table>"
  );
}

function renderSpacer(b: Block): string {
  const h = parseInt(b.props.height ?? "20", 10) || 20;
  return openTable("width:100%;border-collapse:collapse;").concat(
    `<tr><td style="height:${h}px;line-height:${h}px;font-size:0;">&nbsp;</td></tr>`,
    "</table>"
  );
}

function renderColumns(b: Block): string {
  const p = b.props;
  const cell = (heading?: string, text?: string) => `
    <td width="50%" valign="top" style="padding:6px 14px;font-family:${FONT_STACK};">
      <div style="font-size:16px;font-weight:700;color:#0f172a;margin-bottom:6px;">${rich(
        heading ?? ""
      )}</div>
      <div style="font-size:14px;line-height:1.65;color:#64748b;">${rich(
        text ?? ""
      )}</div>
    </td>`;
  return openTable("width:100%;border-collapse:collapse;").concat(
    `<tr><td style="${pad(p, "8px")}padding-left:18px;padding-right:18px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">
          <tr>${cell(p.heading, p.text)}${cell(p.heading2, p.text2)}</tr>
        </table>
      </td></tr>`,
    "</table>"
  );
}

function renderFooter(b: Block): string {
  const p = b.props;
  const bg = p.bg ?? "#f8fafc";
  return openTable(
    `width:100%;border-collapse:collapse;background:${bg};`
  ).concat(
    row(
      `<div style="font-size:12px;line-height:1.7;color:${
        p.color ?? "#94a3b8"
      };font-family:${FONT_STACK};">${rich(
        p.text ??
          "You received this email because you subscribed to our newsletter.\n{{unsubscribe_url}} · {{preferences_url}}"
      )}</div>`,
      `${pad(p, "20px")}padding-left:32px;padding-right:32px;text-align:${alignOf(
        p
      )};`
    ),
    "</table>"
  );
}

export function renderBlock(b: Block): string {
  switch (b.type) {
    case "header":
      return renderHeader(b);
    case "heading":
      return renderHeading(b);
    case "text":
      return renderText(b);
    case "image":
      return renderImage(b);
    case "button":
      return renderButton(b);
    case "divider":
      return renderDivider(b);
    case "spacer":
      return renderSpacer(b);
    case "columns":
      return renderColumns(b);
    case "footer":
      return renderFooter(b);
    default:
      return "";
  }
}

export interface RenderInput {
  meta: NewsletterMeta;
  blocks: Block[];
}

/** Renders the full standalone HTML document for an email. */
export function renderNewsletter({ meta, blocks }: RenderInput): string {
  const body = blocks.map(renderBlock).join("\n");

  return `<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta http-equiv="X-UA-Compatible" content="IE=edge" />
  <meta name="x-apple-disable-message-reformatting" />
  <title>${escapeHtml(meta.subject)}</title>
  <!--[if mso]>
  <noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch><o:AllowPNG/></o:OfficeDocumentSettings></xml></noscript>
  <style>table,td{font-family:${FONT_STACK} !important;}</style>
  <![endif]-->
</head>
<body style="margin:0;padding:0;background:#eef1f6;-webkit-text-size-adjust:100%;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">
    ${escapeHtml(meta.preheader ?? "")}
  </div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#eef1f6;">
    <tr>
      <td align="center" style="padding:28px 12px;">
        <table role="presentation" width="${CONTENT_WIDTH}" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:${CONTENT_WIDTH}px;background:#ffffff;border-radius:14px;overflow:hidden;box-shadow:0 1px 2px rgba(15,23,42,0.06);">
          ${body}
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

/** Rough size estimate in KB — used by the editor's export panel. */
export function estimateSize(html: string): number {
  return Math.round((new Blob([html]).size / 1024) * 10) / 10;
}
