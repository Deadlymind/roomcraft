import type { MetadataRoute } from "next";
import { pages, site } from "./meta";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  return pages.map(({ href }) => ({ url: site.url + href }));
}
