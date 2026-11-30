"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const NAV = [
  { href: "/", label: "Dashboard", icon: "▦" },
  { href: "/banners", label: "Banner Studio", icon: "▣" },
  { href: "/editor", label: "Editor", icon: "✎" },
  { href: "/templates", label: "Templates", icon: "▤" },
  { href: "/campaigns", label: "Campaigns", icon: "➤" },
  { href: "/subscribers", label: "Subscribers", icon: "☰" },
] as const;

export function Sidebar() {
  const pathname = usePathname();

  return (
    <aside className="sticky top-0 flex h-screen w-60 shrink-0 flex-col border-r border-slate-200 bg-white">
      <div className="flex items-center gap-2.5 px-5 py-5">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-brand-500 to-cyan-400 text-sm font-bold text-white shadow-sm">
          N
        </span>
        <div className="leading-tight">
          <div className="text-sm font-semibold tracking-tight">NL-Automate</div>
          <div className="text-[11px] text-slate-500">Newsletter studio</div>
        </div>
      </div>

      <nav className="mt-2 flex-1 space-y-1 px-3">
        {NAV.map((item) => {
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                active
                  ? "bg-brand-50 text-brand-700"
                  : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
              }`}
            >
              <span
                className={`w-4 text-center text-[13px] ${
                  active ? "text-brand-600" : "text-slate-400"
                }`}
                aria-hidden
              >
                {item.icon}
              </span>
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-slate-200 p-4">
        <div className="rounded-lg bg-slate-50 p-3">
          <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
            Build
          </div>
          <div className="mt-1 text-xs text-slate-600">
            Next.js 16 · Tailwind v4
          </div>
          <div className="text-xs text-slate-500">No database attached yet</div>
        </div>
      </div>
    </aside>
  );
}
