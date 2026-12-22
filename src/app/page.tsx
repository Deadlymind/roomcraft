import { Home } from "@/home/Home";
import { site } from "./meta";

const about = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: site.name,
  url: site.url,
  description: site.about,
  applicationCategory: "DesignApplication",
  operatingSystem: "Any",
  offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
};

export default function Page() {
  return (
    <>
      <script type="application/ld+json">{JSON.stringify(about)}</script>
      <Home />
    </>
  );
}
