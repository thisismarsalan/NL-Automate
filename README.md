# NL-Automate

**Newsletter design automation** — design a newsletter from editable blocks, preview it live, and export email-client-safe HTML you can paste into any ESP (Mailchimp, Brevo, Resend, SendGrid).

Live: **https://tcs-nl-automate.vercel.app**

## Stack

| Layer | Choice |
| --- | --- |
| Framework | Next.js 16 (App Router, Turbopack) |
| Language | TypeScript (strict) |
| Styling | Tailwind CSS v4 |
| Runtime | Node.js (Vercel) |
| Database | **none yet** — seed data in `src/lib/sample-data.ts` |

## Features

- **Block-based editor** — header, heading, text, image, button, two-column, divider, spacer, footer. Add, reorder, duplicate, delete.
- **Live preview** — the canvas mirrors the emitted email markup, so WYSIWYG holds.
- **Inspector** — per-block fields (copy, colour pickers, alignment, spacing).
- **4 starter templates** — Product Launch, Weekly Digest, Event Invite, Welcome Series.
- **HTML export** — table-based layout, inline styles only, 600px content width, Outlook `<!--[if mso]>` head, hidden preheader. Download `.html` or copy to clipboard.
- **Campaign & subscriber views** — status, scheduling, open/click rates, segments.
- **Draft autosave** — editor state persists to `localStorage`.
- **Merge tags** — templates use `{{first_name}}`, `{{unsubscribe_url}}`, `{{preferences_url}}` for your ESP to fill.

## Banner Studio (`/banners`)

Turns the weekly planning sheet into a finished newsletter's imagery. Built around
the designer's real workflow.

**Flow:** upload sheet → pick the issue → products are fetched from the store →
review → theme + hero → export.

| Banner | Size | Notes |
| --- | --- | --- |
| Hero | **1600×883** | Generative image, full bleed, headline overlaid (left or right) |
| Body | **1600×729** | 50/50 split, image side **alternates** each row |
| Section header | 1600×729 | Optional centred serif italic divider; several are spread evenly over the body sequence |

### Two sheet layouts

The sheet type is detected from the headers and can be switched in the UI.

**Campaign plan** (one row per issue) — the planner's format:

| Column | Becomes |
| --- | --- |
| `Main Heading` | hero headline |
| `Newsletter Content` (`Step 1: …`) | section headers, one per line — **off by default**, toggle on |
| `High Product Links` | body banners, in order |
| `Low Product Links` | spare pool, one click to add as a body banner |

Only product *page* links are needed. Each is resolved through the store's public
Shopify Ajax endpoint (`<product url>.js`) on the server — name, price
(`price / 100` = the number on the badge, e.g. `1900` → `$19`) and the CDN image
(`&width=1600` for a crisp 800px panel at 2×). Dead links are listed in red and
never fail the batch. Hosts are allow-listed (`sentimentsexpress.com`), so the
endpoint cannot be used as an open proxy.

**Product list** (one row per product) — headers are auto-detected (`name` /
`price` / `image URL` / `link`) and correctable from dropdowns.

- **Spreadsheets:** `.xlsx`, `.xls`, `.xlsm`, `.csv`, `.tsv`, `.ods` — parsed
  in-browser with SheetJS. The file itself is never uploaded.
- **Hero image:** upload one you generated elsewhere, or generate in-app when
  `GEMINI_API_KEY` is set (see below). A starter prompt is written from the
  headline and theme, with the subject pushed to the side opposite the text.
- **Themes:** `TCS Signature` and `Blush Bloom` are transcribed from the
  existing newsletters (cream `#F7EDE3` + deep red `#8E1F2B`; blush `#FDF0EE` +
  fuchsia `#E24C7A`), plus `Emerald Luxe` and `Midnight Gold`.
- **Export:** SVG per banner or zipped, PNG at exact pixel size or zipped.
  Files are numbered in newsletter order: `01-hero-1600x883`,
  `02-section-…-1600x729`, `03-<product>-1600x729`, …

### Optional: in-app hero generation

Set `GEMINI_API_KEY` (Vercel → Project → Settings → Environment Variables) and
the **Generate hero** button activates — the image comes from Google Gemini
(`gemini-2.5-flash-image`, 16:9, returned as a data URL). Without the key the
button explains what to do and the **Copy prompt** path (Midjourney / DALL·E /
Canva → upload) works today. `GEMINI_IMAGE_MODEL` overrides the model. The key
is read only inside the server route.

### Why SVG is the interchange format

Figma has **no server-side API to create a design**, and Canva's Connect API
needs its own OAuth app. SVG solves both without credentials:

- Figma → import the `.svg` and every `<text>` stays **editable live text**,
  every `<image>` stays a replaceable image layer.
- Canva → upload the `.svg` to Brand/Uploads.
- PNG export inlines remote images *and* the web fonts into the SVG before
  rasterising, because an SVG drawn through `<img>`/canvas runs in an isolated
  context that cannot fetch external resources.

> **Font note:** the SVG references `Playfair Display` (italic) and `Poppins` by
> name. Install both (free on Google Fonts) before importing into Figma, or
> Figma will substitute.

### Banner APIs

```jsonc
// POST /api/products/resolve — product links → name / price / image
{ "urls": ["https://int.sentimentsexpress.com/en-pk/products/three-milk-cake-2-5-lbs"] }
// → { count, ok, failed, resolved: [{ url, ok, product: { id, name, price, imageUrl, link }, error? }] }
```

```jsonc
// POST /api/banners — products → the full ordered banner set
{
  "themeId": "blush-bloom",
  "heroMode": "photo",              // or "collage"
  "heroImage": "https://…/hero.jpg", // or a data: URL
  "heroTextSide": "right",          // headline side in photo mode
  "hero": { "headline": "No Occasion? Send the gift anyway", "subheadline": "", "cta": "Shop Now" },
  "sections": ["No reason needed to spread happiness.", "Surprise them just because."],
  "products": [
    { "id": "p1", "name": "Three Milk Cake - 2.5 LBS", "price": "19",
      "imageUrl": "https://…/a.jpg", "inBody": true, "inHero": false }
  ]
}
// → { theme, count, banners: [{ id, kind, label, width, height, svg, fileBase }] }
```

```jsonc
// GET  /api/hero-image → { configured: boolean }
// POST /api/hero-image { prompt } → { image, revisedPrompt, model }   // 501 without GEMINI_API_KEY
```

`/api/banners` returns `422` when no product has `inBody: true`, `400` on
malformed JSON. `includeSection` + `sectionText` are still accepted as the
single-header form of `sections`. These routes are the headless equivalent of
the UI — call them from a script to generate a week's banners without opening
the browser.

## Getting started

```bash
npm install
npm run dev      # http://localhost:3000
npm run build    # production build
npm start        # serve the production build
npm run lint     # eslint
```

## Project structure

```
src/
  app/
    page.tsx                  Dashboard
    banners/page.tsx          Banner Studio (Excel → banners)
    editor/page.tsx           Design editor
    templates/page.tsx        Template gallery
    campaigns/page.tsx        Campaign list
    subscribers/page.tsx      Audience list
    api/render/route.ts       POST blocks → email HTML
    api/banners/route.ts      POST products → ordered banner SVGs
    api/products/resolve/route.ts  POST product links → name/price/image (Shopify .js)
    api/hero-image/route.ts   GET configured? · POST prompt → generated hero image
    api/campaigns/route.ts    GET / POST campaigns
    api/subscribers/route.ts  GET / POST subscribers
  components/
    Sidebar.tsx               App navigation
    ui.tsx                    Button, Card, Badge, StatCard, Input, EmptyState
    NewsletterPreview.tsx     Live canvas renderer
    editor/NewsletterEditor.tsx  Editor state + toolbars + inspector
    banners/BannerStudio.tsx  Sheet → issue → resolve → design → export
  lib/
    types.ts                  Shared domain types
    blocks.ts                 Block registry + inspector field map
    templates.ts              Starter template catalogue
    render-html.ts            Blocks → email-safe HTML (the export core)
    sample-data.ts            Seed campaigns/subscribers
    banners/types.ts          Product, CampaignIssue, BannerTheme, canvas dimensions
    banners/themes.ts         Theme presets (transcribed from real designs)
    banners/svg.ts            Pure SVG generators — hero / body / section
    banners/assemble.ts       Products → ordered banner set (shared by UI + API)
    banners/excel.ts          SheetJS parsing, product-list + campaign-sheet detection
    banners/shopify.ts        Allow-listed Shopify .js resolver, price/image normalisation
    banners/hero-prompt.ts    Starter prompt for the generative hero
    banners/export.ts         PNG rasterisation, font/image inlining, ZIP
    banners/sample.ts         Demo catalogue
```

## API

### `POST /api/render`

Turns a newsletter document into send-ready HTML.

```jsonc
// request
{
  "meta": { "subject": "Hello", "preheader": "Short teaser", "fromName": "Acme" },
  "blocks": [{ "id": "b1", "type": "heading", "props": { "heading": "Hi there" } }]
}

// response
{ "html": "<!DOCTYPE html>…", "sizeKb": 4.2, "blocks": 1 }
```

Returns `422` when `blocks` is empty or a block has no `type`.

### `GET|POST /api/campaigns` · `GET|POST /api/subscribers`

Standard list/create endpoints. `POST /api/subscribers` validates the email address.

## Vercel settings (verified)

| Setting | Value |
| --- | --- |
| Framework preset | **Next.js** |
| Build Command | `next build` (default) |
| Output Directory | *(empty — Next.js Build Output API)* |
| Install Command | `npm install` (default) |
| Root Directory | *(empty — repo root)* |
| Node.js version | 22.x (project) |
| Production Branch | `main` |
| Environment Variables | **none required** |

## Roadmap / where to plug things in

1. **Persistence** — replace `src/lib/sample-data.ts` with Postgres (Vercel Postgres / Neon) or Vercel KV. The pages only depend on the shapes in `types.ts`.
2. **Sending** — wire `POST /api/campaigns` to Resend / SendGrid / SES. `/api/render` already produces the HTML body.
3. **Media uploads** — image blocks take a URL today; add Vercel Blob for uploads.
4. **Auth** — add middleware before exposing the editor publicly.

## Security notes

- No secrets are stored in the repo. `.env*` is git-ignored.
- All user-supplied strings are HTML-escaped by `render-html.ts` before being written into the email document.
