import { Badge, PageHeader, StatCard } from "@/components/ui";
import { SEED_SUBSCRIBERS, subscriberStats } from "@/lib/sample-data";
import type { SubscriberStatus } from "@/lib/types";

export const metadata = { title: "Subscribers" };

const TONE: Record<SubscriberStatus, string> = {
  active: "green",
  unsubscribed: "slate",
  bounced: "rose",
};

const LABEL: Record<SubscriberStatus, string> = {
  active: "Active",
  unsubscribed: "Unsubscribed",
  bounced: "Bounced",
};

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export default function SubscribersPage() {
  const stats = subscriberStats(SEED_SUBSCRIBERS);

  return (
    <>
      <PageHeader
        title="Subscribers"
        description="Your audience list. Filter by segment, watch bounces, keep the list clean."
      />

      <div className="space-y-6 px-8 py-6">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard label="Total" value={String(stats.total)} hint="All records" />
          <StatCard label="Active" value={String(stats.active)} hint="Receiving mail" />
          <StatCard
            label="Unsubscribed"
            value={String(stats.unsubscribed)}
            hint="Suppressed automatically"
          />
          <StatCard label="Bounced" value={String(stats.bounced)} hint="Needs cleanup" />
        </div>

        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/60 text-left text-xs uppercase tracking-wide text-slate-500">
                  <th className="px-5 py-3 font-medium">Subscriber</th>
                  <th className="px-5 py-3 font-medium">Segment</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium">Subscribed</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {SEED_SUBSCRIBERS.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-3">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-50 text-xs font-semibold text-brand-700">
                          {s.name
                            .split(" ")
                            .map((p) => p[0])
                            .slice(0, 2)
                            .join("")}
                        </span>
                        <div className="min-w-0">
                          <div className="font-medium text-slate-900">{s.name}</div>
                          <div className="truncate text-xs text-slate-500">{s.email}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3 text-slate-600">{s.segment}</td>
                    <td className="px-5 py-3">
                      <Badge tone={TONE[s.status]}>{LABEL[s.status]}</Badge>
                    </td>
                    <td className="px-5 py-3 text-slate-600">{formatDate(s.subscribedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <p className="text-xs text-slate-500">
          Add subscribers with{" "}
          <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[11px] text-slate-700">
            POST /api/subscribers
          </code>{" "}
          — it validates the address before accepting.
        </p>
      </div>
    </>
  );
}
