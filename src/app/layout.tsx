import type { Metadata, Viewport } from "next";
import { Jost } from "next/font/google";
import { DesignArrives } from "@/design/arrive";
import { Arrive } from "@/kit/Arrive";
import { LanguageRuntime } from "./language";
import { metaOf, site } from "./meta";
import { Shell } from "./shell";
import "./globals.css";

const jost = Jost({ subsets: ["latin", "latin-ext", "cyrillic"], display: "swap", variable: "--jost" });

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  ...metaOf("/"),
  applicationName: site.name,
  icons: { icon: [{ url: "/icon.svg", type: "image/svg+xml", sizes: "any" }], apple: "/icons/apple.png" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#eed2c7" },
    { media: "(prefers-color-scheme: dark)", color: "#14231f" },
  ],
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={jost.variable} suppressHydrationWarning>
      <head>
        <DesignArrives here="new" />
      </head>
      <body>
        <Arrive />
        <Shell>{children}</Shell>
        <LanguageRuntime />
      </body>
    </html>
  );
}
