# NL-Automate Design Studio

A focused creative workspace for campaign banners, email designs, and live product selection. Build from a spreadsheet, product list, template, or editable block layout; preview your work and export files for your existing workflow. This app is for **design and selection**—it does not send newsletters or manage subscribers.

Live: **https://tcs-nl-automate.vercel.app**

## Design workspaces

- **Banner Studio** (`/banners`) — turn a campaign-planning spreadsheet or product list into a set of hero, product, and optional section-header banners. Review product details, choose a theme, preview, and export SVG or PNG files.
- **Email editor** (`/editor`) — compose an email layout from editable blocks, adjust styling, preview, and export email-safe HTML.
- **Templates** (`/templates`) — browse starter layouts and open one in the editor.
- **Newsletter Automation** (`/newsletter-automation`) — read current public Shopify catalogs for `int.sentimentsexpress.com` and `sentimentsexpress.com`, pair products, preview synchronized USD/PKR price segments, and export four worksheets in one Excel workbook.

The home page (`/`) is a simple launchpad for these design tools.

## Banner Studio

### Spreadsheet formats

The first sheet is read. Put headers in the first row; use one row per campaign issue for a campaign plan.

**Campaign plan** — recommended when designing a full banner set:

| Header | Use |
| --- | --- |
| `Date` | Optional date shown while selecting an issue |
| `Day` | Optional day shown while selecting an issue |
| `Main Heading` | Hero headline |
| `Newsletter Content` | Optional section headings; put each on a new line, e.g. `Step 1: Gifts for every moment` |
| `High Product Links` | Product pages used as body banners, in order |
| `Low Product Links` | Optional spare product links |

The tool detects campaign mode when it finds a heading and a high-links column. Exact headers above are easiest for automatic matching; if needed, select the correct columns in the UI. Put direct product-page URLs in link cells, preferably one URL per line. The URL must contain `/products/<handle>`; collection and homepage links are ignored. Shopify product details (title, price, and image) are resolved from the store. Invalid or unavailable product links are reported so they can be corrected.

**Product list** — one product per row. Use headers such as `Name`, `Price`, `Image URL`, and `Product URL`. The tool detects common variations and lets you correct the column mapping in the UI. Product URLs are enough on their own: choose the URL column and click **Load products** to fetch missing title, price, and image details from the store. If a cell has friendly display text with an embedded Excel hyperlink, the parser uses the hyperlink destination. Existing name, price, or image cells are kept as manual overrides.

Supported file types: `.xlsx`, `.xls`, `.xlsm`, `.csv`, `.tsv`, `.ods`. Spreadsheet files up to 25 MB and worksheets up to 250,000 cells are parsed in the browser; the spreadsheet itself is not uploaded.

### Banner output

| Asset | Size | Design |
| --- | ---: | --- |
| Hero | 1600 × 883 | Full-bleed image with overlaid headline and optional subheadline/CTA |
| Product/body | 1600 × 729 | Split layout with product image, name, and price; image side alternates |
| Section header | 1600 × 729 | Optional visual divider between product groups; off by default |

Choose one or more preset banner styles (including signature, bloom, luxe, minimal, lavender, ocean, and citrus) to generate complete alternate banner sets for comparison. Customize product-panel, hero-background, accent, and text colors plus separate headline/body fonts. For photo heroes, edit headline, sub-headline and CTA text, fonts, colors, sizes, position, and gradient direction, color and opacity in the live preview; the same styling is included in exports. Text baked into an uploaded image cannot be edited. Change the body banner design with the Body banner layout controls (image side: alternate/left/right, card style: bordered/plain, text alignment: left/center/right), or flip a single banner's image side from its preview card. Upload a custom design image to save a reusable template in this browser's local template library; rename it, replace its image, edit its palette/fonts, or delete it. The uploaded artwork is used as the full-bleed hero background while headline, sub-headline, CTA, and product banners remain generated/editable separately; lettering baked into the uploaded raster image itself can only be changed by replacing that image. Export individual SVG/PNG files or a ZIP of all selected designs. SVG is useful for importing into design tools because text and image elements remain editable. PNG export rasterizes at the exact banner dimensions.

Banner Studio also accepts a link-enabled Newsletter Automation PDF. It reads its product names, image/product links, USD/PKR prices, and High/Low sections, then builds four separate banner sets: High USD, High PKR, Low USD, and Low PKR. Set-specific hero titles and filenames keep the four exports distinct; use the regular ZIP export to download all sets together, or choose PNG/SVG and click **4 folders (.zip)** to place each category in its own numbered folder. Scanned PDFs without selectable text and embedded product links are not supported.

Hero images can be uploaded or pasted from the clipboard (button or Ctrl+V/⌘+V outside text fields). The Gemini-style prompt composer accepts up to three uploaded, pasted, or drag-and-dropped reference images alongside the text prompt; references are resized client-side before sending. In-app image generation is optional and uses Google Gemini when `GEMINI_API_KEY` is configured in Vercel; without the key, the copy-prompt and upload workflow remains available. `GEMINI_IMAGE_MODEL` overrides the default model (`gemini-2.5-flash-image`). Never put API keys in source code or chat.

## Newsletter Automation

The module reads the actual Shopify public product feeds (`/products.json`, up to 3,000 products per storefront per run) on the server. It requires the two configured Sentiments Express stores to expose those public feeds. It does not invent fallback products: an unavailable feed, a dead catalog, or an empty catalog returns an error.

Selection uses the international storefront as the source of truth. It filters by availability, campaign keywords, requested/excluded category terms, discount status, and the editable USD threshold; it takes the local product's actual listed PKR price rather than converting USD. Campaign presets (including Birthday) filter recommendations using campaign terms in the live product title, type, tags, and options; custom theme text is supported too. Include categories can be selected as multiple removable capsules or typed as custom terms. Pairing priority is SKU → handle → exact normalized title → Shopify title/type/tag/option similarity. Fuzzy similarity matches are held for manual review and are not automatically recommended. If a pair does not have an available listing at both stores, it is not exported. Categories are balanced when selecting each price segment.

The preview shows the two international price lists alongside each matched local product's details. Search approved matches from the latest discovery results by name, SKU, or handle and add one, or provide both international and local product page links and confirm the pair before adding it. Manual additions bypass discovery filters and no-repeat history, but require in-stock products and cannot duplicate an existing selection. Remove, replace, or reorder a product and its local counterpart stays synchronized. Choose Excel (`.xlsx`), PDF (`.pdf`), or Word (`.docx`) before approving and downloading. Excel keeps four worksheets; each contains only `Product Name`, `Image Link`, `Product Link`, and its price column (`Dollar Price` on international sheets or `PKR Price` on local sheets). PDF and Word files contain High and Low sections with the paired USD/PKR prices, product names, and clickable image and store links. Newsletter history syncs to the signed-in workspace and is cached in this browser; each entry can be redownloaded as PDF, Excel, or Word regardless of its original format, deleted individually, or cleared. Export files themselves are downloaded to the user's device and are not stored by the app. Products picked in each successful generation, plus previously exported products, are tracked separately and skipped on later generations until the live catalog has no more eligible unseen matches. Clearing history does not clear this no-repeat tracking.

## Email design

The editor provides reusable content blocks (header, heading, text, image, button, columns, divider, spacer, and footer), a live preview, and a curated template gallery. Export produces email-client-friendly HTML; the app does not send the email or manage recipient lists.

## API routes

- `POST /api/banners` — build an ordered banner set from products and design settings.
- `POST /api/products/resolve` — resolve supported Shopify product-page URLs into names, prices, and images.
- `GET /api/hero-image` — reports whether Gemini generation is configured.
- `POST /api/hero-image` — generates a hero image with Gemini when configured.
- `POST /api/render` — render email-design blocks to email-safe HTML.
- `POST /api/newsletter-automation/discover` — fetch both live Shopify catalogs, match eligible products, and return price-segmented recommendations.

These routes support design and product selection; there are no newsletter-sending or subscriber-management endpoints.

## Direct access and data storage

The app opens directly without sign-in. Workspace content is saved in this browser's local storage: newsletter settings/history/no-repeat IDs, custom banner templates, and the email-editor draft. This is device/browser-specific and is not shared with other users or synced across devices. Use the **Workspace backup** card on the home page to download a JSON backup or restore it on another browser; restore replaces this browser's saved workspace data. Clearing browser site data can erase local records, so keep backups somewhere safe. Supabase tables and auth configuration may remain in the connected project, but the public app does not use authenticated cloud sync in direct-access mode. No Supabase credentials are required for the core workspace UI.

## Local development

```bash
npm install
npm run dev      # http://localhost:3000
npm run lint
npm run build
npm start        # serve the production build
```

## Tech stack

- Next.js App Router · React · TypeScript
- Tailwind CSS
- SheetJS for browser-side spreadsheet parsing and Excel exports
- jsPDF + AutoTable for PDF exports; `docx` for Word exports
- JSZip for batch exports

## Project structure

```text
src/
  app/
    page.tsx                         Design Studio home
    banners/page.tsx                 Banner Studio
    newsletter-automation/page.tsx   Product discovery and selection
    editor/page.tsx                  Email design editor
    templates/page.tsx               Template gallery
    api/newsletter-automation/discover/route.ts  Live Shopify catalog discovery
    api/banners/route.ts             Banner composition endpoint
    api/products/resolve/route.ts    Shopify product resolver
    api/hero-image/route.ts          Optional Gemini hero generation
    api/render/route.ts              Email HTML renderer
  components/
    Sidebar.tsx                      Design and automation navigation
    banners/BannerStudio.tsx         Spreadsheet-to-banner workflow
    newsletter-automation/           Product discovery, matching, preview, export
    editor/NewsletterEditor.tsx      Editable email design canvas
  lib/
    templates.ts                     Starter design templates
    blocks.ts                        Email design block definitions
    render-html.ts                   Email-safe HTML renderer
    newsletter-automation.ts         Shopify feed discovery, matching and segmentation
    banners/                         Themes, parsing, composition, SVG and export
```
