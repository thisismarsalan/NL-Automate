import type { Metadata } from "next";

import { NewsletterAutomation } from "@/components/newsletter-automation/NewsletterAutomation";

export const metadata: Metadata = {
  title: "Newsletter Automation",
};

export default function NewsletterAutomationPage() {
  return <NewsletterAutomation />;
}
