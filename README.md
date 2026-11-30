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

Turns a product spreadsheet into a finished newsletter's imagery. Built around the
designer's real weekly workflow.

**Flow:** upload Excel → map columns → pick products → choose theme → export.

| Banner | Size | Notes |
| --- | --- | --- |
| Hero | **1600×883** | Collage mode (products right) or full-bleed photo mode |
| Body | **1600×729** | 50/50 split, image side **alternates** each row |
| Section header | 1600×729 | Optional centred serif italic divider |

- **Spreadsheets:** `.xlsx`, `.xls`, `.xlsm`, `.csv`, `.tsv`, `.ods` — parsed
  in-browser with SheetJS. Nothing is uploaded anywhere.
- **Column mapper:** headers are auto-detected (`name` / `price` / `image URL` /
  `link`) and correctable from dropdowns, so any sheet layout works.
- **Themes:** `TCS Signature` and `Blush Bloom` are transcribed from the
  existing newsletters (cream `#F7EDE3` + deep red `#8E1F2B`; blush `#FDF0EE` +
  fuchsia `#E24C7A`), plus `Emerald Luxe` and `Midnight Gold`.
- **Export:** SVG per banner or zipped, PNG at exact pixel size or zipped.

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

### Banner API

```jsonc
// POST /api/banners
{
  "themeId": "tcs-signature",
  "heroMode": "collage",            // or "photo"
  "hero": { "headline": "She Said Yes!", "subheadline": "", "cta": "Gift Now" },
  "includeSection": true,
  "sectionText": "Make the Bride-To-Be Feel Special!",
  "products": [
    { "id": "p1", "name": "The Wedding Vows Basket", "price": "68",
      "imageUrl": "https://…/a.jpg", "inBody": true, "inHero": true }
  ]
}
// → { theme, count, banners: [{ id, kind, label, width, height, svg, fileBase }] }
```

Returns `422` when no product has `inBody: true`, `400` on malformed JSON.
This is the headless equivalent of the UI — call it from a script to generate a
week's banners without opening the browser.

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
    api/banners/route.ts      POST products → banner SVGs
    api/campaigns/route.ts    GET / POST campaigns
    api/subscribers/route.ts  GET / POST subscribers
  components/
    Sidebar.tsx               App navigation
    ui.tsx                    Button, Card, Badge, StatCard, Input, EmptyState
    NewsletterPreview.tsx     Live canvas renderer
    editor/NewsletterEditor.tsx  Editor state + toolbars + inspector
    banners/BannerStudio.tsx  Upload → map → design → export
  lib/
    types.ts                  Shared domain types
    blocks.ts                 Block registry + inspector field map
    templates.ts              Starter template catalogue
    render-html.ts            Blocks → email-safe HTML (the export core)
    sample-data.ts            Seed campaigns/subscribers
    banners/types.ts          Product, BannerTheme, canvas dimensions
    banners/themes.ts         Theme presets (transcribed from real designs)
    banners/svg.ts            Pure SVG generators — hero / body / section
    banners/excel.ts          SheetJS parsing + column auto-detection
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
