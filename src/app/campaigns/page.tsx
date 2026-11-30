import { Badge, ButtonLink, PageHeader } from "@/components/ui";
import { SEED_CAMPAIGNS } from "@/lib/sample-data";
import { getTemplate } from "@/lib/templates";
import type { CampaignStatus } from "@/lib/types";

export const metadata = { title: "Campaigns" };

const TONE: Record<CampaignStatus, string> = {
  sent: "green",
  scheduled: "blue",
  sending: "amber",
  draft: "slate",
  failed: "rose",
};

const LABEL: Record<CampaignStatus, string> = {
  sent: "Sent",
  scheduled: "Scheduled",
  sending: "Sending",
  draft: "Draft",
  failed: "Failed",
};

function formatDateTime(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function CampaignsPage() {
  const ordered = [...SEED_CAMPAIGNS].sort((a, b) => {
    const order: CampaignStatus[] = ["sending", "scheduled", "draft", "sent", "failed"];
    return order.indexOf(a.status) - order.indexOf(b.status);
  });

  return (
    <>
      <PageHeader
        title="Campaigns"
        description="Create, schedule and track sends. Metrics land here once a campaign goes out."
        action={
          <ButtonLink href="/editor?template=tpl-product-launch">
            New campaign
          </ButtonLink>
        }
      />

      <div className="px-8 py-6">
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/60 text-left text-xs uppercase tracking-wide text-slate-500">
                  <th className="px-5 py-3 font-medium">Campaign</th>
                  <th className="px-5 py-3 font-medium">Template</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium">Schedule / sent</th>
                  <th className="px-5 py-3 text-right font-medium">Recipients</th>
                  <th className="px-5 py-3 text-right font-medium">Open</th>
                  <th className="px-5 py-3 text-right font-medium">Click</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {ordered.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5">
                      <div className="font-medium text-slate-900">{c.name}</div>
                      <div className="mt-0.5 max-w-xs truncate text-xs text-slate-500">
                        {c.subject}
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-slate-600">
                      {getTemplate(c.templateId)?.name ?? c.templateId}
                    </td>
                    <td className="px-5 py-3.5">
                      <Badge tone={TONE[c.status]}>{LABEL[c.status]}</Badge>
                    </td>
                    <td className="px-5 py-3.5 text-slate-600">
                      {formatDateTime(c.sentAt ?? c.scheduledAt)}
                    </td>
                    <td className="px-5 py-3.5 text-right tabular-nums text-slate-700">
                      {c.recipients ? c.recipients.toLocaleString() : "—"}
                    </td>
                    <td className="px-5 py-3.5 text-right tabular-nums text-slate-700">
                      {c.openRate !== null ? `${c.openRate}%` : "—"}
                    </td>
                    <td className="px-5 py-3.5 text-right tabular-nums text-slate-700">
                      {c.clickRate !== null ? `${c.clickRate}%` : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <p className="mt-4 text-xs text-slate-500">
          Creating a campaign calls{" "}
          <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[11px] text-slate-700">
            POST /api/campaigns
          </code>
          . Persist to a database in{" "}
          <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[11px] text-slate-700">
            src/lib/sample-data.ts
          </code>{" "}
          when you are ready for real storage.
        </p>
      </div>
    </>
  );
}
