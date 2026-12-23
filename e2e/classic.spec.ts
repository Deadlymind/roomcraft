// A room that goes from the classic design to the new one and back, and the links that only the new one can read.
// Runs with both designs behind the real web server.
import { expect, type Page, test } from "@playwright/test";
import { cookie, home, listen, open, press, shows, stored } from "./both/steps";

/** What the classic design has saved, letter by letter. It keeps its room as long as the tab is open. */
const draft = async (page: Page) => (await stored(page))["session roomcraft.draft.v1"];
const offer = (page: Page) => page.getByText("You also changed this in the classic design.");
/** The plan of the new design. Its name says how large the room is. */
const plan = (page: Page, size: string) => page.getByLabel(`Floor plan, ${size}`, { exact: true });
const inRoom = (page: Page, name: string) => page.locator(`.stage [aria-label^="${name}"]`);
const kept = (page: Page) => expect(page.locator(".kept")).toContainText("Saved on this device");
const type = async (page: Page, field: string, text: string) => {
  await page.getByLabel(field, { exact: true }).fill(text);
  await page.getByLabel(field, { exact: true }).press("Enter");
};
const shoot = (page: Page, name: string) => page.screenshot({ path: `../.shots/classic-${name}.jpg`, type: "jpeg", quality: 82 });

test("a room goes on in the other design, and each design keeps its own", async ({ page }) => {
  const faults = listen(page);
  // The classic design keeps its first room at once. Nobody has made it, so the new design begins with a room of its own.
  await page.goto("/editor/");
  await shows(page, "classic");
  await expect.poll(() => draft(page)).toContain('"w":540');
  await press(page, "classic");
  await expect(plan(page, "720 × 440 cm")).toBeAttached();
  await page.waitForTimeout(1200);
  await expect(plan(page, "720 × 440 cm")).toBeAttached();
  await expect(offer(page)).toHaveCount(0);
  await press(page, "new");

  // Made in the classic design: a wider room with a bed that is a little longer than the usual one.
  await type(page, "Width (cm)", "600");
  await page.getByRole("button", { name: "Add Bed" }).click();
  await type(page, "Depth", "210");
  await expect.poll(() => draft(page)).toContain('"d":210');
  await shoot(page, "1-made");
  const first = await draft(page);
  const made = JSON.parse(first);
  expect(made).toMatchObject({ w: 600, d: 410 });
  expect(made.items).toHaveLength(10);

  // The button takes it along: in the new design it is there at once, with everything that is in it.
  await press(page, "classic");
  await expect(plan(page, "600 × 410 cm")).toBeAttached();
  await expect(inRoom(page, "Bed, 155 × 210 cm")).toHaveCount(1);
  await expect(page.locator('.stage [data-piece^="item"]')).toHaveCount(10);
  await expect(inRoom(page, "Sofa, 215 × 92 cm")).toHaveCount(1);
  await kept(page);
  await shoot(page, "2-opened");
  await inRoom(page, "Bed, 155 × 210 cm").focus();
  await type(page, "Width", "140");
  await expect(inRoom(page, "Bed, 140 × 210 cm")).toHaveCount(1);
  await kept(page);
  expect(await draft(page), "the classic design keeps its own").toBe(first);

  // Back in the classic design nothing has changed. Looking at it there makes no news here.
  await press(page, "new");
  await expect(page.getByLabel("Width (cm)")).toHaveValue("600");
  await expect(page.getByLabel("Selected piece").locator("option")).toHaveCount(11);
  await page.waitForTimeout(600);
  // It writes the same room again, with the parts of its last piece in another order.
  expect(JSON.parse(await draft(page))).toEqual(made);
  await press(page, "classic");
  await expect(inRoom(page, "Bed, 140 × 210 cm")).toHaveCount(1);
  await page.waitForTimeout(1200);
  await expect(offer(page)).toHaveCount(0);

  // Changed there once more: it is offered here, and what is open here goes to the shelf.
  await press(page, "new");
  await type(page, "Depth (cm)", "450");
  await expect.poll(() => draft(page)).toContain('"d":450');
  const second = await draft(page);
  await press(page, "classic");
  await expect(plan(page, "600 × 410 cm")).toBeAttached();
  await expect(offer(page)).toBeVisible();
  await shoot(page, "3-offered");
  await page.getByRole("button", { name: "Open that version" }).click();
  await expect(plan(page, "600 × 450 cm")).toBeAttached();
  await expect(inRoom(page, "Bed, 155 × 210 cm")).toHaveCount(1);
  await kept(page);
  await page.getByRole("button", { name: "Rooms", exact: true }).click();
  const shelf = page.getByRole("dialog", { name: "Rooms" }).locator('[aria-labelledby="rooms-kept"] li');
  await expect(shelf).toHaveCount(1);
  await shoot(page, "4-shelf");
  await page.keyboard.press("Escape");

  // It was offered once, and nothing came twice.
  await page.reload();
  await expect(plan(page, "600 × 450 cm")).toBeAttached();
  await page.waitForTimeout(1200);
  await expect(offer(page)).toHaveCount(0);
  expect(await draft(page)).toBe(second);
  expect(faults).toEqual([]);
});

test("a room that somebody works on here is not pushed aside by the one of the classic design", async ({ page }) => {
  const faults = listen(page);
  await open(page, "/editor/", "new");
  await expect(plan(page, "720 × 440 cm")).toBeAttached();
  await page.locator('.stage [data-piece="item 4"]').focus();
  await type(page, "Width", "95");
  await kept(page);
  await open(page, "/editor/", "classic");
  await type(page, "Width (cm)", "480");
  await expect.poll(() => draft(page)).toContain('"w":480');
  await open(page, "/editor/", "new");
  await expect(plan(page, "720 × 440 cm")).toBeAttached();
  await expect(offer(page)).toBeVisible();
  await expect(inRoom(page, "Armchair, 95 × 86 cm")).toHaveCount(1);
  await page.getByRole("button", { name: "Open that version" }).click();
  await expect(plan(page, "480 × 410 cm")).toBeAttached();
  expect(faults).toEqual([]);
});

test("a shared room opens in the new design, also from the classic one", async ({ page, context, browser }) => {
  const faults = listen(page);
  await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: home });
  await open(page, "/editor/", "new");
  await page.getByRole("textbox", { name: "Name of the room" }).fill("Attic with a view");
  await page.locator('.stage [data-piece="item 4"]').focus();
  await type(page, "Width", "101");
  await page.getByRole("button", { name: "Copy link" }).first().click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toMatch(/\/editor\/\?look=new#room=1[\w-]+$/);
  const link = await page.evaluate(() => navigator.clipboard.readText());

  // Somebody who has never been here, with the link as it is made now and as it was made before there were two designs.
  const friend = await browser.newContext({ baseURL: home });
  for (const address of [link, link.replace("?look=new", "")]) {
    const there = await friend.newPage();
    const seen = listen(there);
    await there.goto(address);
    await shows(there, "new");
    await expect(there.getByRole("textbox", { name: "Name of the room" })).toHaveValue("Attic with a view");
    await expect(inRoom(there, "Armchair, 101 × 86 cm")).toHaveCount(1);
    await expect(there).toHaveURL(`${home}/editor/`);
    // Only for this visit. The next one begins with the classic design again.
    expect(await cookie(friend)).toMatchObject([{ value: "new-visit", expires: -1 }]);
    expect(seen).toEqual([]);
    await there.close();
    await friend.clearCookies();
  }

  // The buttons on the home page lead to a room by its name.
  const start = await friend.newPage();
  await start.goto("/editor/#start=Kitchen");
  await shows(start, "new");
  await expect(start.getByRole("textbox", { name: "Name of the room" })).toHaveValue("Kitchen");
  await start.close();
  await friend.clearCookies();

  // Whatever else stands after # stays in the classic design.
  const beside = await friend.newPage();
  await beside.goto("/editor/#workspace");
  await shows(beside, "classic");
  await beside.waitForTimeout(400);
  await shows(beside, "classic");

  // Pasted where the classic editor is open already, only the part after # changes, and no page is loaded.
  await beside.evaluate((hash) => {
    location.hash = hash;
  }, new URL(link).hash);
  await shows(beside, "new");
  await expect(beside.getByRole("textbox", { name: "Name of the room" })).toHaveValue("Attic with a view");
  await expect(inRoom(beside, "Armchair, 101 × 86 cm")).toHaveCount(1);
  await friend.close();
  expect(faults).toEqual([]);
});

test("the names on the furniture buttons of the classic design are in one piece", async ({ page }) => {
  await open(page, "/editor/", "classic");
  const names = page.locator(".inventory button");
  await expect(names).toHaveCount(16);
  for (const width of [1470, 1440, 1300, 1024, 820, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    const torn = await names.evaluateAll((all) =>
      all.flatMap((one) => {
        const word = document.createRange();
        word.selectNodeContents([...one.childNodes].find((part) => part.nodeType === Node.TEXT_NODE) ?? one);
        return new Set([...word.getClientRects()].map((box) => Math.round(box.top))).size > 1 ? [one.textContent] : [];
      }),
    );
    expect(torn, `at ${width}`).toEqual([]);
  }
});

test("only the button that promises it deletes the room of the classic design", async ({ page }) => {
  const faults = listen(page);
  await open(page, "/editor/", "classic");
  await type(page, "Width (cm)", "480");
  await expect.poll(() => draft(page)).toContain('"w":480');
  const first = await draft(page);
  await open(page, "/editor/", "new");
  await expect(plan(page, "480 × 410 cm")).toBeAttached();
  await kept(page);

  await page.goto("/privacy/");
  await expect(page.locator(".saved li")).toHaveCount(2);
  await expect(page.getByText("In the classic design, until you close this tab")).toBeVisible();
  await page.getByRole("button", { name: "Clear saved work" }).click();
  await expect(page.getByText("In the classic design, until you close this tab")).toHaveCount(0);
  expect(await draft(page)).toBeUndefined();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByText("In the classic design, until you close this tab")).toBeVisible();
  expect(await draft(page)).toBe(first);
  await page.getByRole("button", { name: "Clear saved work" }).click();
  await expect.poll(() => draft(page)).toBeUndefined();
  await open(page, "/editor/", "classic");
  await expect(page.getByLabel("Width (cm)")).toHaveValue("540");
  await open(page, "/editor/", "new");
  await expect(plan(page, "720 × 440 cm")).toBeAttached();
  expect(faults).toEqual([]);
});
