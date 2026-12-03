import type { Metadata } from "next";

import { Sidebar } from "@/components/Sidebar";
import { SupabaseGate } from "@/components/auth/SupabaseGate";

import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "NL-Automate — Design Studio",
    template: "%s · NL-Automate",
  },
  description:
    "A focused design workspace for campaign banners and email layouts, with live previews and production-ready exports.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <head>
        {/* Playfair Display italic + Poppins — the pairing used by the banner
            themes. Loaded here (not via next/font) so the production build
            never depends on network access. `no-page-custom-font` is a Pages
            Router rule and does not apply to the App Router root layout. */}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link
          href="https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@1,600;1,700&family=Poppins:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen bg-canvas font-sans text-slate-900 antialiased">
        <SupabaseGate>
          <div className="flex min-h-screen">
            <Sidebar />
            <main className="min-w-0 flex-1">{children}</main>
          </div>
        </SupabaseGate>
      </body>
    </html>
  );
}
