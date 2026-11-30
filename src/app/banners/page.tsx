import type { Metadata } from "next";

import { BannerStudio } from "@/components/banners/BannerStudio";

export const metadata: Metadata = {
  title: "Banner Studio",
};

export default function BannersPage() {
  return <BannerStudio />;
}
