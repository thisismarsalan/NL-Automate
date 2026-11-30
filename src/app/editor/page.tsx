import { NewsletterEditor } from "@/components/editor/NewsletterEditor";
import { TEMPLATES } from "@/lib/templates";
import type { Block, NewsletterMeta } from "@/lib/types";

export const metadata = { title: "Editor" };

const DEFAULT_META: NewsletterMeta = {
  subject: "Your weekly update",
  preheader: "A short teaser that shows next to the subject line.",
  fromName: "NL-Automate",
};

export default async function EditorPage({
  searchParams,
}: {
  searchParams: Promise<{ template?: string }>;
}) {
  const { template } = await searchParams;

  const chosen = template ? TEMPLATES.find((t) => t.id === template) : undefined;

  const initialBlocks: Block[] = chosen
    ? chosen.blocks.map((b, i) => ({
        ...b,
        id: `${chosen.id}-${i}`,
        props: { ...b.props },
      }))
    : [];

  const initialMeta: NewsletterMeta = {
    ...DEFAULT_META,
    subject: chosen ? chosen.name : DEFAULT_META.subject,
  };

  return (
    <NewsletterEditor
      initialBlocks={initialBlocks}
      initialMeta={initialMeta}
      initialTemplateId={chosen?.id ?? null}
    />
  );
}
