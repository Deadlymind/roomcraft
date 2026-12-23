"use client";
// What every page has around it: the ceiling with the pages on it, and the ground below.
import { Menu, Moon, Sun } from "lucide-react";
import { usePathname } from "next/navigation";
import { ThemeProvider, useTheme } from "next-themes";
import { useRef } from "react";
import { DesignSwitch } from "@/design/DesignSwitch";
import { Kit, LoadoutButton } from "@/kit";
import { LanguageMenu } from "./language";
import { pages, site } from "./meta";

const menuId = "pages-menu";

function Links({ all, onFollow }: { all?: boolean; onFollow?: () => void }) {
  const here = usePathname().replace(/\/?$/, "/");
  return pages.slice(all ? 0 : 1).map(({ href, title }) => (
    <a key={href} href={href} aria-current={here === href ? "page" : undefined} onClick={onFollow}>
      {title}
    </a>
  ));
}

function ThemeButton() {
  const { resolvedTheme, setTheme } = useTheme();
  return (
    <button type="button" className="icon-button theme-button" aria-label="Toggle theme" title="Toggle theme" onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}>
      <Sun size={21} strokeWidth={1.75} className="sun" aria-hidden="true" />
      <Moon size={21} strokeWidth={1.75} className="moon" aria-hidden="true" />
    </button>
  );
}

function Frame({ children }: { children: React.ReactNode }) {
  const menu = useRef<HTMLElement>(null);
  const editing = usePathname().startsWith("/editor");
  return (
    <>
      <a href="#content" className="skip">
        Skip to the content
      </a>
      <header className={editing ? "head slim" : "head"}>
        <a href="/" className="mark" translate="no">
          <img src={`/kit/icons/${site.id}.svg`} alt="" width={34} height={34} />
          {site.name}
        </a>
        <nav aria-label="Main">
          <Links />
        </nav>
        <DesignSwitch here="new" />
        <LanguageMenu />
        <ThemeButton />
        <button type="button" className="icon-button menu-button" aria-label="Menu" popoverTarget={menuId}>
          <Menu size={22} strokeWidth={1.75} aria-hidden="true" />
        </button>
        <LoadoutButton />
        <nav ref={menu} id={menuId} popover="auto" className="menu" aria-label="Pages">
          <Links all onFollow={() => menu.current?.hidePopover()} />
          <DesignSwitch here="new" row className="menu-design" />
        </nav>
      </header>
      <main id="content" tabIndex={-1}>
        {children}
      </main>
      <footer className="foot">
        <p>Files stay on your device</p>
        <a href="/privacy/">Privacy</a>
        <a href="/faq/">FAQ</a>
        <a href={site.source}>View source</a>
        <a href="https://deadlymind.com/en/loadout" translate="no">
          Loadout
        </a>
      </footer>
    </>
  );
}

export function Shell({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="system" disableTransitionOnChange>
      <Frame>{children}</Frame>
      <Kit app={site.id} pages={pages} />
    </ThemeProvider>
  );
}
