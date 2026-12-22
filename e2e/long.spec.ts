// For one run: every page with words that are 40 % longer, and from right to left, to look at.
import { readFileSync } from "node:fs";
import { test } from "@playwright/test";
import { overflow, report, settle, shoot } from "./site";

test.use({ serviceWorkers: "block" });
const words = JSON.parse(readFileSync("e2e/long.json", "utf8"));

for (const lang of ["de", "ar"])
  for (const [size, width, height] of [["desktop", 1440, 900], ["laptop", 1024, 700], ["phone", 390, 844]] as const)
    test(`looks at ${lang} on a ${size}`, async ({ page }) => {
      test.setTimeout(200_000);
      const wide: string[] = [];
      if (lang === "de") await page.route("**/locales/de.json*", (route) => route.fulfill({ json: words }));
      await page.setViewportSize({ width, height });
      const look = async (name: string, whole = false) => {
        await page.waitForTimeout(900);
        await shoot(page, `long-${lang}-${size}-${name}`, whole);
        for (const found of await overflow(page)) wide.push(`${lang} ${size} ${name}: ${found}`);
      };
      for (const name of ["home", "guide", "faq", "privacy"]) {
        await page.goto(`/${name === "home" ? "" : `${name}/`}?lang=${lang}`);
        await page.waitForFunction((wanted) => document.documentElement.lang === wanted, lang);
        await settle(page, 1500);
        await look(name);
        await look(`${name}-whole`, true);
      }
      await page.goto(`/editor/?lang=${lang}`);
      await page.waitForFunction((wanted) => document.documentElement.lang === wanted, lang);
      await settle(page, 1500);
      await look("editor");
      for (const tab of size === "phone" ? ["add", "room", "sun", "list"] : ["room", "sun", "list"]) {
        await page.locator(`#tab-${tab}`).click();
        await look(`tab-${tab}`);
      }
      await page.locator("#tab-piece").click();
      await page.locator('.stage [data-piece="opening 3"]').focus();
      await look("door");
      await page.locator('.stage [data-piece="item 4"]').focus();
      await page.locator("#panel").evaluate((one) => one.scrollTo(0, 9999));
      await look("piece-end");
      await page.locator("body").press("v");
      await look("plan");
      await page.locator(".downloads > [popovertarget]").click();
      await look("menu");
      await page.keyboard.press("Escape");
      await page.locator(".rooms-button").click();
      await look("rooms");
      await page.keyboard.press("Escape");
      if (size !== "phone") {
        await page.locator(".bar .btn.quiet").nth(1).click();
        await page.locator(".bar button[aria-pressed]").click();
        await look("compare");
      }
      report(`long-${lang}-${size}`, wide);
    });
