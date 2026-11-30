import Link from "next/link";

import { Badge, PageHeader } from "@/components/ui";
import { TEMPLATES } from "@/lib/templates";

export const metadata = { title: "Templates" };

export default function TemplatesPage() {
  return (
    <>
      <PageHeader
        title="Templates"
        description="Curated starting points. Open one in the editor and make it yours — every block is editable."
      />

      <div className="grid gap-5 px-8 py-6 md:grid-cols-2 xl:grid-cols-3">
        {TEMPLATES.map((t) => (
          <Link
            key={t.id}
            href={`/editor?template=${t.id}`}
            className="group flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-md"
          >
            <div
              className={`flex h-36 items-center justify-center bg-gradient-to-br ${t.swatch}`}
            >
              <div className="w-40 rounded-md bg-white/95 p-2.5 shadow-lg">
                <div className="h-1.5 w-12 rounded-full bg-slate-800" />
                <div className="mt-2 h-1.5 w-full rounded-full bg-slate-200" />
                <div className="mt-1 h-1.5 w-4/5 rounded-full bg-slate-200" />
                <div className="mt-2 h-6 w-full rounded bg-slate-100" />
                <div className="mx-auto mt-2 h-4 w-16 rounded bg-brand-500/90" />
              </div>
            </div>

            <div className="flex flex-1 flex-col p-4">
              <div className="flex items-start justify-between gap-2">
                <h2 className="text-sm font-semibold tracking-tight text-slate-900 group-hover:text-brand-700">
                  {t.name}
                </h2>
                <Badge tone="blue">{t.category}</Badge>
              </div>
              <p className="mt-1.5 flex-1 text-xs leading-relaxed text-slate-500">
                {t.description}
              </p>
              <div className="mt-3 flex items-center justify-between text-xs">
                <span className="text-slate-400">{t.blocks.length} blocks</span>
                <span className="font-medium text-brand-600">
                  Use template →
                </span>
              </div>
            </div>
          </Link>
        ))}
      </div>
    </>
  );
}
