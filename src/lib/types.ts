export type BlockType =
  | "header"
  | "heading"
  | "text"
  | "image"
  | "button"
  | "divider"
  | "spacer"
  | "columns"
  | "footer";

export type Align = "left" | "center" | "right";

export interface BlockProps {
  heading?: string;
  text?: string;
  heading2?: string;
  text2?: string;
  src?: string;
  alt?: string;
  href?: string;
  align?: Align;
  bg?: string;
  color?: string;
  height?: string;
  paddingTop?: string;
  paddingBottom?: string;
  radius?: string;
}

export interface Block {
  id: string;
  type: BlockType;
  props: BlockProps;
}

export interface NewsletterMeta {
  subject: string;
  preheader: string;
  fromName: string;
}

export interface NewsletterDoc {
  id: string;
  name: string;
  meta: NewsletterMeta;
  blocks: Block[];
  updatedAt: string;
}

export interface NewsletterTemplate {
  id: string;
  name: string;
  description: string;
  category: "Marketing" | "Digest" | "Event" | "Transactional";
  swatch: string;
  blocks: Block[];
}

export type CampaignStatus =
  | "draft"
  | "scheduled"
  | "sending"
  | "sent"
  | "failed";

export interface Campaign {
  id: string;
  name: string;
  subject: string;
  preheader: string;
  templateId: string;
  status: CampaignStatus;
  scheduledAt: string | null;
  sentAt: string | null;
  recipients: number;
  openRate: number | null;
  clickRate: number | null;
}

export type SubscriberStatus = "active" | "unsubscribed" | "bounced";

export interface Subscriber {
  id: string;
  email: string;
  name: string;
  segment: string;
  status: SubscriberStatus;
  subscribedAt: string;
}
