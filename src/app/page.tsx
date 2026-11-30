import Link from "next/link";

import { Badge, ButtonLink, Card, CardHeader, PageHeader, StatCard } from "@/components/ui";
import { campaignStats, SEED_CAMPAIGNS, SEED_SUBSCRIBERS, subscriberStats } from "@/lib/sample-data";
import { getTemplate } from "@/lib/templates";
import type { CampaignStatus } from "@/lib/types";

export const metadata = { title: "Dashboard" };

const STATUS_TONE: Record<CampaignStatus, string> = {
  sent: "green",
  scheduled: "blue",
  sending: "amber",
  draft: "slate",
  failed: "rose",
};

const STATUS_LABEL: Record<CampaignStatus, string> = {
  sent: "Sent",
  scheduled: "Scheduled",
  sending: "Sending",
  draft: "Draft",
  failed: "Failed",
};

function formatDate(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export default function DashboardPage() {
  const campaigns = campaignStats(SEED_CAMPAIGNS);
  const subscribers = subscriberStats(SEED_SUBSCRIBERS);
  const recent = [...SEED_CAMPAIGNS]
    .sort((a, b) => {
      const ka = a.sentAt ?? a.scheduledAt ?? "";
      const kb = b.sentAt ?? b.scheduledAt ?? "";
      return kb.localeCompare(ka);
    })
    .slice(0, 5);

  return (
    <>
      <PageHeader
        title="Dashboard"
        description="Everything about your newsletter programme at a glance."
        action={
          <>
            <ButtonLink href="/editor" variant="secondary">
              Open editor
            </ButtonLink>
            <ButtonLink href="/editor?template=tpl-product-launch">
              New newsletter
            </ButtonLink>
          </>
        }
      />

      <div className="space-y-6 px-8 py-6">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Subscribers"
            value={subscribers.total.toLocaleString()}
            hint={`${subscribers.active} active · ${subscribers.segments.length} segments`}
          />
          <StatCard
            label="Avg. open rate"
            value={`${campaigns.avgOpenRate}%`}
            hint="Across all sent campaigns"
          />
          <StatCard
            label="Avg. click rate"
            value={`${campaigns.avgClickRate}%`}
            hint={`${campaigns.totalRecipients.toLocaleString()} emails delivered`}
          />
          <StatCard
            label="Campaigns"
            value={String(campaigns.total)}
            hint={`${campaigns.drafts} draft · ${campaigns.scheduled} scheduled`}
          />
        </div>

        <div className="grid gap-6 xl:grid-cols-3">
          <Card className="xl:col-span-2">
            <CardHeader
              title="Recent campaigns"
              description="Latest activity across your sends."
              action={
                <Link
                  href="/campaigns"
                  className="text-xs font-medium text-brand-600 hover:text-brand-700"
                >
                  View all
                </Link>
              }
            />
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
                    <th className="px-5 py-2.5 font-medium">Campaign</th>
                    <th className="px-5 py-2.5 font-medium">Template</th>
                    <th className="px-5 py-2.5 font-medium">Status</th>
                    <th className="px-5 py-2.5 text-right font-medium">Recipients</th>
                    <th className="px-5 py-2.5 text-right font-medium">Opened</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {recent.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3">
                        <div className="font-medium text-slate-900">{c.name}</div>
                        <div className="text-xs text-slate-500">
                          {formatDate(c.sentAt ?? c.scheduledAt)}
                        </div>
                      </td>
                      <td className="px-5 py-3 text-slate-600">
                        {getTemplate(c.templateId)?.name ?? c.templateId}
                      </td>
                      <td className="px-5 py-3">
                        <Badge tone={STATUS_TONE[c.status]}>
                          {STATUS_LABEL[c.status]}
                        </Badge>
                      </td>
                      <td className="px-5 py-3 text-right tabular-nums text-slate-700">
                        {c.recipients ? c.recipients.toLocaleString() : "—"}
                      </td>
                      <td className="px-5 py-3 text-right tabular-nums text-slate-700">
                        {c.openRate !== null ? `${c.openRate}%` : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <div className="space-y-6">
            <Card>
              <CardHeader title="Quick start" description="How the pipeline fits together." />
              <ol className="space-y-3 px-5 py-4 text-sm text-slate-600">
                {[
                  { n: 1, t: "Pick a template", d: "Start from a curated layout in Templates.", h: "/templates" },
                  { n: 2, t: "Design in the editor", d: "Add blocks, edit copy, tweak colours — live preview.", h: "/editor" },
                  { n: 3, t: "Export email HTML", d: "Table-based, inline styles, 600px — ESP ready.", h: "/editor" },
                  { n: 4, t: "Create a campaign", d: "Attach a subject line and audience, then schedule.", h: "/campaigns" },
                ].map((s) => (
                  <li key={s.n}>
                    <Link href={s.h} className="group flex gap-3 rounded-lg p-1.5 hover:bg-slate-50">
                      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-50 text-[11px] font-semibold text-brand-700">
                        {s.n}
                      </span>
                      <span>
                        <span className="block font-medium text-slate-900 group-hover:text-brand-700">
                          {s.t}
                        </span>
                        <span className="block text-xs text-slate-500">{s.d}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ol>
            </Card>

            <Card>
              <CardHeader title="Automation hooks" description="Endpoints ready to call." />
              <ul className="divide-y divide-slate-100 text-sm">
                {[
                  { m: "POST", p: "/api/render", d: "Blocks → email HTML" },
                  { m: "GET", p: "/api/campaigns", d: "List campaigns" },
                  { m: "POST", p: "/api/campaigns", d: "Create campaign" },
                  { m: "GET", p: "/api/subscribers", d: "List subscribers" },
                  { m: "POST", p: "/api/subscribers", d: "Subscribe" },
                ].map((e) => (
                  <li key={`${e.m}-${e.p}`} className="flex items-center gap-3 px-5 py-2.5">
                    <span className="w-11 shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-center text-[10px] font-semibold text-slate-600">
                      {e.m}
                    </span>
                    <code className="font-mono text-xs text-slate-800">{e.p}</code>
                    <span className="ml-auto text-xs text-slate-500">{e.d}</span>
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        </div>
      </div>
    </>
  );
}
