import type { Metadata } from "next";

export const site = {
  id: "roomcraft",
  name: "RoomCraft",
  url: "https://roomcraft.deadlymind.com",
  source: "https://github.com/Deadlymind/roomcraft",
  headline: "Plan a room and watch the sun cross it",
  about: "Draw a room to scale, place doors, windows and furniture, and see where the sun falls at any hour of the year. Free, without an account.",
} as const;

export const pages = [
  { href: "/", title: "Home" },
  { href: "/editor/", title: "Editor" },
  { href: "/guide/", title: "How it works" },
  { href: "/faq/", title: "FAQ" },
  { href: "/privacy/", title: "Privacy" },
] as const;

const card = { url: "/social/en.png", width: 1200, height: 630, alt: site.headline };

export function metaOf(path: string, label?: string, description: string = site.about): Metadata {
  const title = label ? `${label} · ${site.name}` : `${site.name}: ${site.headline.replace("Plan", "plan")}`;
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { title: label ? title : site.name, description: label ? description : site.headline, url: path, siteName: site.name, type: "website", images: [card] },
    twitter: { card: "summary_large_image", images: [card] },
  };
}
