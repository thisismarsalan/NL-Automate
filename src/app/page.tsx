import Link from "next/link";

import { ButtonLink, Card, CardHeader, PageHeader } from "@/components/ui";
import { WorkspaceBackup } from "@/components/WorkspaceBackup";

export const metadata = { title: "Design Studio" };

const WORKSPACES = [
  {
    href: "/banners",
    number: "01",
    title: "Banner Studio",
    description:
      "Turn a campaign spreadsheet or product list into polished hero and product banners. Preview, refine, and export production-size files.",
    detail: "Excel · Shopify product links · PNG/SVG export",
    action: "Create banners",
    featured: true,
  },
  {
    href: "/editor",
    number: "02",
    title: "Email design editor",
    description:
      "Build an email layout with editable content blocks, adjust the styling, preview it, and export email-safe HTML.",
    detail: "Drag-and-drop blocks · Live preview · HTML export",
    action: "Open editor",
    featured: false,
  },
  {
    href: "/templates",
    number: "03",
    title: "Design templates",
    description:
      "Browse ready-made layouts and use one as a starting point for your next email design.",
    detail: "Curated starting points · Editable layouts",
    action: "Browse templates",
    featured: false,
  },
  {
    href: "/newsletter-automation",
    number: "04",
    title: "Newsletter Automation",
    description:
      "Discover live products, pair international and local listings, review four price-segmented lists, and export one Excel workbook.",
    detail: "USD + actual PKR · Shopify matching · Four Excel lists",
    action: "Select newsletter products",
    featured: true,
  },
];

export default function HomePage() {
  return (
    <>
      <PageHeader
        title="Design Studio"
        description="A focused workspace for creating campaign banners and email designs."
        action={<ButtonLink href="/banners">Start designing</ButtonLink>}
      />

      <div className="space-y-6 px-8 py-6">
        <Card className="overflow-hidden border-brand-100 bg-gradient-to-br from-brand-50 via-white to-white">
          <div className="grid gap-6 p-6 md:grid-cols-[1fr_auto] md:items-center md:p-8">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-700">
                Design, preview, export
              </p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl">
                Make campaign-ready creative from one workspace.
              </h2>
              <p className="mt-3 max-w-xl text-sm leading-6 text-slate-600">
                Start with a spreadsheet, a template, or a blank email layout. Refine the
                design and export files for your existing workflow.
              </p>
            </div>
            <ButtonLink href="/banners" className="justify-center">
              Open Banner Studio →
            </ButtonLink>
          </div>
        </Card>

        <section aria-labelledby="workspaces-title">
          <div className="mb-4">
            <h2 id="workspaces-title" className="text-lg font-semibold text-slate-900">
              Design tools
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Choose the workspace that fits what you want to create.
            </p>
          </div>
          <div className="grid gap-4 xl:grid-cols-2 2xl:grid-cols-4">
            {WORKSPACES.map((workspace) => (
              <Card
                key={workspace.href}
                className={`flex h-full flex-col ${workspace.featured ? "border-brand-200" : ""}`}
              >
                <CardHeader
                  title={workspace.title}
                  description={workspace.detail}
                  action={
                    <span className="rounded-md bg-slate-100 px-2 py-1 font-mono text-[11px] text-slate-500">
                      {workspace.number}
                    </span>
                  }
                />
                <div className="flex flex-1 flex-col px-5 py-4">
                  <p className="flex-1 text-sm leading-6 text-slate-600">
                    {workspace.description}
                  </p>
                  <Link
                    href={workspace.href}
                    className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-brand-700 hover:text-brand-800"
                  >
                    {workspace.action} <span aria-hidden>→</span>
                  </Link>
                </div>
              </Card>
            ))}
          </div>
        </section>

        <WorkspaceBackup />
      </div>
    </>
  );
}
