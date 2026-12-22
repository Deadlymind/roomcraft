import { appManifest } from "@/kit/manifest";
import { site } from "./meta";

export const dynamic = "force-static";

export default function manifest() {
  return appManifest(site.id, { description: site.about, themeColor: "#eed2c7", backgroundColor: "#eed2c7" });
}
