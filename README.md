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
    editor/page.tsx           Design editor
    templates/page.tsx        Template gallery
    campaigns/page.tsx        Campaign list
    subscribers/page.tsx      Audience list
    api/render/route.ts       POST blocks → email HTML
    api/campaigns/route.ts    GET / POST campaigns
    api/subscribers/route.ts  GET / POST subscribers
  components/
    Sidebar.tsx               App navigation
    ui.tsx                    Button, Card, Badge, StatCard, Input, EmptyState
    NewsletterPreview.tsx     Live canvas renderer
    editor/NewsletterEditor.tsx  Editor state + toolbars + inspector
  lib/
    types.ts                  Shared domain types
    blocks.ts                 Block registry + inspector field map
    templates.ts              Starter template catalogue
    render-html.ts            Blocks → email-safe HTML (the export core)
    sample-data.ts            Seed campaigns/subscribers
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
