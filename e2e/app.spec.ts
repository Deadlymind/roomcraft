// The journeys through RoomCraft: arranging the room on the home page, furnishing one in the
// editor, taking it along as a file or a link, and finding it again later.
import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, type Locator, type Page, test } from "@playwright/test";
import { PDFDocument, PDFName, PDFRawStream } from "pdf-lib";
import { overflow, settle, shoot, sizes, watch } from "./site";

type Spot = readonly [x: number, y: number];

const stage = (page: Page) => page.getByRole("region", { name: "Your room" });
const panel = (page: Page) => page.getByRole("tabpanel");
const number = (page: Page, name: string) => panel(page).getByRole("spinbutton", { name, exact: true });
/** A piece in the large 3D view, by its number. In the lounge 4 is the armchair, 6 the shelf and 2 the sofa. */
const inRoom = (page: Page, id: number) => page.locator(`.stage [data-piece="item ${id}"]`);
const onPlan = (page: Page, id: number) => page.locator(`.stage [data-grip="item ${id}"]`);
const nameOf = (page: Page) => page.getByRole("textbox", { name: "Name of the room" });
const openTab = (page: Page, name: string) => page.getByRole("tab", { name }).click();
const message = (page: Page, text: string | RegExp) => page.getByRole("status").or(page.getByRole("alert")).filter({ hasText: text });
/** The plan of a room, by the size in its name. */
const planOf = (page: Page, size: string) => page.getByLabel(`Floor plan, ${size}`, { exact: true });
/** What the panel says once a room has been opened. Before that, the first piece of the sample is selected. */
const nothingChosen = (page: Page) => panel(page).getByRole("heading", { name: "Nothing is selected" });

/** Takes a picture as soon as every room on the screen has been painted sharp and stands still. */
async function snap(page: Page, name: string): Promise<void> {
  const painted = () => page.evaluate(() => [...document.querySelectorAll<HTMLElement>("canvas[data-painted]")].map((one) => one.dataset.painted).join());
  let before = "";
  for (let now = await painted(); now !== before; now = await painted()) {
    before = now;
    await page.waitForTimeout(500);
  }
  await shoot(page, name);
}

/** Opens the editor and waits for its first picture. */
async function openEditor(page: Page, address = "/editor/"): Promise<void> {
  await page.goto(address);
  await settle(page);
  await expect(page.locator(".stage canvas[data-painted]").first()).toBeAttached();
}

async function middle(of: Locator): Promise<Spot> {
  const box = await of.boundingBox();
  if (!box) throw new Error("It is not on the page");
  return [box.x + box.width / 2, box.y + box.height / 2];
}

async function carry(page: Page, from: Spot, to: Spot): Promise<void> {
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.mouse.move((from[0] + to[0]) / 2, (from[1] + to[1]) / 2, { steps: 4 });
  await page.mouse.move(...to, { steps: 4 });
}
async function drag(page: Page, from: Spot, by: Spot): Promise<void> {
  await carry(page, from, [from[0] + by[0], from[1] + by[1]]);
  await page.mouse.up();
}

/** Goes on with the Tab key until something has the focus. */
async function tabTo(page: Page, target: Locator): Promise<void> {
  for (let i = 0; i < 80; i += 1) {
    await page.keyboard.press("Tab");
    if (await target.evaluate((element) => element === document.activeElement)) return;
  }
  throw new Error("The Tab key never gets there");
}
async function press(page: Page, key: string, times: number): Promise<void> {
  for (let i = 0; i < times; i += 1) await page.keyboard.press(key);
}

async function download(page: Page, start: () => Promise<unknown>): Promise<{ name: string; bytes: Buffer }> {
  const [file] = await Promise.all([page.waitForEvent("download"), start()]);
  return { name: file.suggestedFilename(), bytes: readFileSync(await file.path()) };
}
/** Saves the room in one of the forms from the menu beside the PDF button. */
async function saveAs(page: Page, form: string): Promise<{ name: string; bytes: Buffer }> {
  await page.getByRole("button", { name: "More ways to save this room" }).click();
  return download(page, () => page.locator(".menu-sheet").getByRole("button", { name: form }).click());
}

async function barriers(page: Page): Promise<string[]> {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  return violations
    .filter(({ impact }) => impact === "serious" || impact === "critical")
    .map(({ id, nodes }) => `${id}: ${nodes.slice(0, 3).map((node) => `${node.target.join(" ")} ${node.any[0]?.message ?? ""}`).join(" | ")}`);
}

test.describe("on the home page", () => {
  // These run first, when all four browsers start at once and paint the largest rooms.
  test.describe.configure({ timeout: 150_000 });

  const open = (page: Page) => page.getByRole("link", { name: "Open this room in the editor" });
  /** The page lets the sun move once when it opens. After that it stands still. */
  async function arrive(page: Page): Promise<void> {
    await page.goto("/");
    await settle(page, 1800);
    // The first page of a run waits for the browser to get going.
    await expect(open(page)).toHaveAttribute("href", /#room=1/, { timeout: 30_000 });
  }

  test("furniture can be moved, and the editor opens the room as it was left", async ({ page }) => {
    const problems = watch(page);
    await page.setViewportSize(sizes.desktop);
    await arrive(page);
    const before = (await open(page).getAttribute("href")) ?? "";
    await drag(page, await middle(page.locator('.hero-stage [data-piece="item 4"]')), [70, 60]);
    const left = page.locator(".measured-plan .chain text").first();
    await expect(left).not.toHaveText("296");
    const moved = (await left.textContent()) ?? "";
    await expect(open(page)).not.toHaveAttribute("href", before);
    await snap(page, "app-home-moved");
    await open(page).click();
    await expect(page).toHaveURL(/\/editor\/$/);
    await expect(nothingChosen(page)).toBeVisible();
    await inRoom(page, 4).focus();
    await expect(number(page, "To the left wall")).toHaveValue(moved);
    expect(problems).toEqual([]);
  });

  test("the keyboard alone moves a chair into the way, and out of it again", async ({ page }) => {
    await page.setViewportSize(sizes.desktop);
    await arrive(page);
    await tabTo(page, page.locator('.hero-stage [data-piece="item 4"]'));
    await press(page, "ArrowLeft", 4);
    await expect(page.locator("#hero-help")).toHaveText("Only 54 cm to walk through there. A person needs 60 cm.");
    await expect(page.locator(".hero-stage .mark-label")).toHaveText("54 cm");
    await snap(page, "app-home-narrow");
    await press(page, "ArrowRight", 4);
    await expect(page.locator("#hero-help")).toHaveText("Every way is wide enough. The narrowest is 63 cm.");
  });

  test("the sun on the sill moves the light on the floor", async ({ page }) => {
    await arrive(page);
    const light = page.locator(".measured-plan .plan-light");
    const before = (await light.first().getAttribute("d")) ?? "";
    await page.locator(".hero-stage").getByRole("slider", { name: "Time of day" }).focus();
    await press(page, "ArrowLeft", 12);
    await expect(page.locator(".sun-rail output")).toHaveText("14:50");
    await expect(light.first()).not.toHaveAttribute("d", before);
    await page.keyboard.press("End");
    await expect(page.locator(".sun-rail output")).toHaveText("22:00");
    await expect(light).toHaveCount(0);
    await snap(page, "app-home-evening");
  });
});

test.describe("in the editor", () => {
  // Four browsers paint their rooms at the same time here, and none of them has a graphics card.
  test.describe.configure({ timeout: 100_000 });

  test("a piece is moved with the mouse, the step taken back and done again", async ({ page }) => {
    const problems = watch(page);
    await page.setViewportSize(sizes.desktop);
    await openEditor(page);
    const [left, upper] = [number(page, "To the left wall"), number(page, "To the upper wall")];
    await expect(left).toHaveValue("296");
    await expect(page.locator(".sill-key")).toHaveText("In the sun");
    await snap(page, "app-editor");
    await drag(page, await middle(inRoom(page, 4)), [-60, 50]);
    await expect(left).not.toHaveValue("296");
    const moved = [await left.inputValue(), await upper.inputValue()];
    await snap(page, "app-moved");
    const bar = page.locator(".bar");
    await bar.getByRole("button", { name: "Undo" }).click();
    await expect(left).toHaveValue("296");
    await expect(upper).toHaveValue("156");
    await bar.getByRole("button", { name: "Redo" }).click();
    await expect(left).toHaveValue(moved[0]);
    await expect(upper).toHaveValue(moved[1]);
    expect(problems).toEqual([]);
  });

  test("the whole way works without a mouse", async ({ page }) => {
    await openEditor(page);
    await tabTo(page, inRoom(page, 4));
    await press(page, "ArrowRight", 3);
    await page.keyboard.press("Shift+ArrowDown");
    await expect(number(page, "To the left wall")).toHaveValue("299");
    await expect(number(page, "To the upper wall")).toHaveValue("166");
    const outline = (await inRoom(page, 4).getAttribute("points")) ?? "";
    await page.keyboard.press("r");
    await expect(inRoom(page, 4)).not.toHaveAttribute("points", outline);
    await page.keyboard.press("Delete");
    await expect(inRoom(page, 4)).toHaveCount(0);
    await expect(panel(page).getByRole("heading", { name: "Nothing is selected" })).toBeVisible();
    await page.keyboard.press("ControlOrMeta+z");
    await expect(inRoom(page, 4)).toHaveCount(1);
    // The same for the time of day, the view and the way out.
    await page.getByRole("slider", { name: "Time of day" }).focus();
    await press(page, "ArrowRight", 2);
    await expect(page.locator(".sill-time")).toHaveValue("16:00");
    await page.locator("body").press("v");
    await expect(page.getByRole("radio", { name: "Plan" })).toBeChecked();
    const file = await download(page, () => page.keyboard.press("ControlOrMeta+s"));
    expect(file.name).toBe("Lounge.pdf");
  });

  test("typed sizes count when the typing stops, and stay possible", async ({ page }) => {
    await openEditor(page);
    const width = number(page, "Width");
    await width.press("ControlOrMeta+a");
    await width.pressSequentially("120");
    await expect(inRoom(page, 4)).toHaveAccessibleName(/120 × 86 cm/);
    await expect(width).toHaveValue("120");
    // One step back, not three.
    await page.locator(".bar").getByRole("button", { name: "Undo" }).click();
    await expect(width).toHaveValue("85");
    await width.fill("5");
    await width.press("Enter");
    await expect(width).toHaveValue("10");
    await width.fill("99999");
    await width.press("Enter");
    // The chair is turned, so its width runs along the depth of the room. It is not made smaller without a word.
    await expect(width).toHaveValue("440");
    await expect(message(page, "Width: from 10 cm to 440 cm is possible here.")).toBeVisible();
  });

  test("a length can be typed the way people write it", async ({ page }) => {
    await openEditor(page);
    const width = number(page, "Width");
    for (const [text, shown] of [
      ["1,80", "180"],
      ["150 cm", "150"],
      ["1.2 m", "120"],
      // 74 inches are 187.96 cm.
      ["6' 2\"", "188"],
      ["1.8", "180"],
      ["92,5", "92.5"],
    ]) {
      await width.fill(text);
      await width.press("Enter");
      await expect(width, text).toHaveValue(shown);
    }
    // The arrow keys go on to whole centimetres.
    await width.press("ArrowUp");
    await expect(width).toHaveValue("93");
    await width.press("Shift+ArrowDown");
    await expect(width).toHaveValue("83");
    // What is no length changes nothing, and says so.
    await width.fill("very wide");
    await width.press("Enter");
    await expect(message(page, "“very wide” isn’t a length. Write it like 188 cm, 1.88 m or 6' 2\".")).toBeVisible();
    await expect(width).toHaveValue("83");
    await expect(inRoom(page, 4)).toHaveAccessibleName(/83 × 86 cm/);
  });

  test("a number that was just typed counts, even when the next press picks another piece", async ({ page }) => {
    await page.setViewportSize(sizes.desktop);
    await openEditor(page);
    await page.getByRole("button", { name: "Show the plan large" }).click();
    await number(page, "Height").fill("999");
    await onPlan(page, 2).click();
    await expect(panel(page).getByRole("heading", { name: "Sofa" })).toBeVisible();
    await onPlan(page, 4).focus();
    await expect(number(page, "Height")).toHaveValue("280");
  });

  test("furniture comes from the row below, with a click or by carrying it in", async ({ page }) => {
    await page.setViewportSize(sizes.desktop);
    await openEditor(page);
    const row = page.getByRole("toolbar", { name: "Pieces to add" });
    await row.getByRole("button", { name: "Side table" }).click();
    await expect(panel(page).getByRole("heading", { name: "Side table" })).toBeVisible();
    await expect(page.locator(".stage [data-piece^=item]")).toHaveCount(12);

    const plant = row.locator('[data-kind="Plant"]');
    await plant.scrollIntoViewIfNeeded();
    await carry(page, await middle(plant), await middle(stage(page)));
    await expect(page.locator(".stage [data-piece^=item]")).toHaveCount(13);
    await snap(page, "app-carry");
    await page.mouse.up();
    await expect(panel(page).getByRole("heading", { name: "Plant" })).toBeVisible();
    await page.locator(".bar").getByRole("button", { name: "Undo" }).click();
    await expect(page.locator(".stage [data-piece^=item]")).toHaveCount(12);

    // Let go outside the room, it stays in the shop.
    await carry(page, await middle(plant), await middle(page.locator(".bar-title")));
    await expect(page.locator(".ghost")).toBeVisible();
    await page.mouse.up();
    await expect(page.locator(".ghost")).toBeHidden();
    await expect(page.locator(".stage [data-piece^=item]")).toHaveCount(12);
  });

  test("a piece of one's own has a name, a size and a colour", async ({ page }) => {
    await openEditor(page);
    await page.getByRole("button", { name: "Your own piece" }).click();
    const name = panel(page).getByRole("textbox", { name: "Name" });
    await expect(name).toBeFocused();
    await page.keyboard.type("Aquarium");
    await number(page, "Width").fill("90");
    await number(page, "Height").fill("140");
    await panel(page).getByRole("radio").nth(2).check();
    await openTab(page, "List");
    await expect(panel(page).getByRole("listitem").filter({ hasText: "Aquarium" })).toContainText("90 × 60 × 140 cm");
  });

  test("doors turn, and say who stands in their way", async ({ page }) => {
    await page.setViewportSize(sizes.desktop);
    await openEditor(page);
    const note = page.locator(".note");
    await expect(note).toContainText("Nothing is in the way. The narrowest way is 63 cm wide.");
    await openTab(page, "Room");
    await snap(page, "app-room-tab");
    // The panel goes on to the door that was picked.
    await panel(page).getByRole("button", { name: /^Door/ }).click();
    await expect(number(page, "To the upper wall")).toHaveValue("335");
    await snap(page, "app-door");
    await inRoom(page, 6).focus();
    await number(page, "To the upper wall").fill("320");
    await expect(note).toContainText("Shelf stands in the way of a door.");
    await snap(page, "app-blocked");
    // The wall with the door sank, because one looks over it. The door can still be taken hold of there.
    const door = page.locator('.stage [data-piece="opening 3"]');
    await drag(page, await middle(door), [6, 40]);
    await expect(panel(page).getByRole("heading", { name: "Door" })).toBeVisible();
    expect(Number(await number(page, "To the upper wall").inputValue())).toBeGreaterThan(335);
    await snap(page, "app-door-dragged");
  });

  test("a door that opens outwards leaves its floor to the furniture", async ({ page }) => {
    await openEditor(page);
    const note = page.locator(".note");
    await inRoom(page, 4).focus();
    await number(page, "To the left wall").fill("66");
    await number(page, "To the upper wall").fill("340");
    await expect(note).toContainText("Armchair stands in the way of a door.");
    await page.locator('.stage [data-piece="opening 3"]').focus();
    await panel(page).getByRole("radio", { name: "Outwards" }).check();
    await expect(note).not.toContainText("in the way of a door");
  });

  test("a room can be measured in feet and inches, and that stays so", async ({ page }) => {
    await page.setViewportSize(sizes.desktop);
    await openEditor(page);
    await expect(planOf(page, "720 × 440 cm")).toBeAttached();
    await openTab(page, "Room");
    await panel(page).getByRole("radio", { name: "Feet and inches" }).check();
    // 720 × 440 cm come to 283 × 173 inches, because nobody has changed this room yet.
    await expect(planOf(page, "23' 7\" × 14' 5\"")).toBeAttached();
    await expect(number(page, "Width")).toHaveValue("23' 7\"");
    await number(page, "Width").fill("20' 6\"");
    await number(page, "Width").press("Enter");
    await expect(planOf(page, "20' 6\" × 14' 5\"")).toBeAttached();
    await snap(page, "app-feet-room");
    await openTab(page, "Piece");
    await inRoom(page, 2).focus();
    await expect(number(page, "Width")).toHaveValue("85\"");
    await number(page, "Width").fill("7' 2 1/2\"");
    await number(page, "Width").press("Enter");
    await expect(number(page, "Width")).toHaveValue("86½\"");
    await number(page, "Width").press("ArrowUp");
    await expect(number(page, "Width")).toHaveValue("87\"");
    await page.getByRole("button", { name: "Show the plan large" }).click();
    await snap(page, "app-feet-plan");
    const list = await saveAs(page, "Shopping list");
    expect(list.bytes.toString("utf8").split("\r\n")[0]).toBe("\uFEFFPiece,Count,Width (inches),Depth (inches),Height (inches),Colour,Already there");
    expect(list.bytes.toString("utf8")).toMatch(/\r\nSofa,1,87,36,31,/);
    await expect(page.locator(".kept")).toContainText("Saved on this device");
    await page.reload();
    await expect(planOf(page, "20' 6\" × 14' 5\"")).toBeAttached();
    // Back in centimetres the room keeps the size that was typed: 246 inches are 624.84 cm.
    await openTab(page, "Room");
    await panel(page).getByRole("radio", { name: "Centimetres" }).check();
    await expect(number(page, "Width")).toHaveValue("624.8");
  });

  test("a room can shrink and grow again without losing anything", async ({ page }) => {
    await page.setViewportSize(sizes.desktop);
    await openEditor(page);
    await page.getByRole("toolbar", { name: "Pieces to add" }).getByRole("button", { name: "Window" }).click();
    const openings = page.locator('.stage [data-piece^="opening"]');
    await expect(openings).toHaveCount(4);
    await openTab(page, "Room");
    const width = panel(page).getByRole("slider", { name: "Width" });
    await width.fill("160");
    await expect(openings).toHaveCount(3);
    await expect(message(page, "A door or a window no longer fits and was left out.")).toBeVisible();
    await width.fill("720");
    await expect(openings).toHaveCount(4);
    await openTab(page, "Piece");
    await inRoom(page, 2).focus();
    await expect(number(page, "To the left wall")).toHaveValue("46");
    await expect(inRoom(page, 2)).toHaveAccessibleName(/215 × 92 cm/);

    // Two windows share the upper wall now, so none of them can take all of it.
    await page.locator('.stage [data-piece="opening 1"]').focus();
    const wide = await number(page, "Width").inputValue();
    await number(page, "Width").fill("720");
    await expect(message(page, "There is no space for that on this wall.")).toBeVisible();
    await number(page, "Width").press("Enter");
    await expect(number(page, "Width")).toHaveValue(wide);
  });

  test("on the plan a door slides along its wall and a tape measures the floor", async ({ page }) => {
    await page.setViewportSize(sizes.desktop);
    await openEditor(page);
    // The tape lies on the floor of the room as well, and listens to the arrow keys there.
    const tool = stage(page).getByRole("button", { name: "Measure a distance on the floor" });
    await tool.click();
    await expect(page.locator(".floor-tape")).toContainText("288 cm");
    await stage(page).getByRole("button", { name: "End of the measuring tape" }).focus();
    await page.keyboard.press("Shift+ArrowRight");
    await expect(page.locator(".floor-tape")).toContainText("298 cm");
    await tool.click();
    await expect(page.locator(".floor-tape")).toHaveCount(0);

    await page.getByRole("button", { name: "Show the plan large" }).click();
    await expect(stage(page).getByRole("group", { name: "Floor plan, 720 × 440 cm" })).toBeVisible();
    await onPlan(page, 4).focus();
    await snap(page, "app-plan");
    await drag(page, await middle(page.locator('.stage [data-grip="opening 3"] .plan-hit')), [0, -40]);
    const at = Number(await number(page, "To the upper wall").inputValue());
    expect(at).toBeGreaterThan(270);
    expect(at).toBeLessThan(320);

    await tool.click();
    await expect(page.locator(".tape")).toContainText("288 cm");
    await stage(page).getByRole("button", { name: "End of the measuring tape" }).focus();
    await page.keyboard.press("Shift+ArrowRight");
    await expect(page.locator(".tape")).toContainText("298 cm");
    await stage(page).getByRole("button", { name: /^Walkways/ }).click();
    await expect(page.locator(".stage .dimension.wide").first()).toBeVisible();
    await snap(page, "app-plan-measured");
    await drag(page, await middle(stage(page).getByRole("button", { name: "Start of the measuring tape" })), [60, 60]);
    await expect(page.locator(".tape")).not.toContainText("298 cm");
  });

  test("no width of a way covers another one", async ({ page }) => {
    await page.setViewportSize(sizes.desktop);
    await openEditor(page, "/editor/#start=Kitchen");
    // The link leads into the room. From there one never sees all of it.
    await page.getByRole("radio", { name: "Room", exact: true }).check();
    await stage(page).getByRole("button", { name: /^Walkways/ }).click();
    const signs = page.locator(".stage .mark-label");
    await expect(signs.first()).toBeVisible();
    expect(new Set(await signs.allTextContents())).toEqual(new Set(["64 cm", "96 cm", "102 cm", "106 cm", "120 cm"]));
    const covered = await signs.evaluateAll((all) => {
      const boxes = all.map((one) => ({ text: one.textContent, box: one.getBoundingClientRect() }));
      return boxes.flatMap((a, i) => boxes.slice(i + 1).flatMap((b) => (a.box.left < b.box.right && b.box.left < a.box.right && a.box.top < b.box.bottom && b.box.top < a.box.bottom ? [`${a.text} and ${b.text}`] : [])));
    });
    expect(covered).toEqual([]);
    await snap(page, "app-ways");
  });

  test("one can walk through the room", async ({ page }) => {
    await page.setViewportSize(sizes.desktop);
    await openEditor(page, "/editor/#start=Kitchen");
    await expect(page).toHaveURL(/\/editor\/$/);
    await expect(nameOf(page)).toHaveValue("Kitchen");
    await expect(page.getByRole("radio", { name: "Walk in" })).toBeChecked();
    await snap(page, "app-inside");
    const place = page.locator(".second .stand");
    const stood = async () => (await place.getAttribute("transform")) ?? "";
    let before = await stood();
    await page.getByRole("button", { name: "Step forwards" }).click();
    await expect(place).not.toHaveAttribute("transform", before);
    before = await stood();
    await page.getByRole("button", { name: "Turn left" }).click();
    await expect(place).not.toHaveAttribute("transform", before);
    before = await stood();
    // A tap on the floor in front of one's feet.
    const box = await stage(page).boundingBox();
    if (!box) throw new Error("No stage");
    await page.mouse.click(box.x + box.width * 0.4, box.y + box.height * 0.97 - 60);
    await expect(place).not.toHaveAttribute("transform", before);
    // The walls come nearer, and nobody is left outside of them.
    await openTab(page, "Room");
    for (const side of ["Width", "Depth"]) {
      await number(page, side).fill("150");
      await number(page, side).press("Enter");
    }
    await expect
      .poll(async () => {
        const [x, y] = ((await stood()).match(/[\d.]+/g) ?? []).map(Number);
        return x > 20 && x < 130 && y > 20 && y < 130;
      })
      .toBe(true);
  });

  test("the sun follows the day, the city and the way the room faces", async ({ page }) => {
    await page.setViewportSize(sizes.desktop);
    await openEditor(page);
    await openTab(page, "Sun");
    await snap(page, "app-sun-tab");
    const city = panel(page).getByRole("combobox", { name: "Nearest city" });
    // At noon in December the sun stands 15 degrees higher in Miami than in New York, although their clocks agree.
    await city.selectOption({ label: "Miami" });
    await panel(page).getByRole("button", { name: "Shortest day" }).click();
    await expect(panel(page).getByRole("heading", { level: 2 })).toHaveText(/^Sun from 7:0\d to 17:3\d$/);
    await city.selectOption({ label: "Oslo" });
    await panel(page).getByRole("button", { name: "Longest day" }).click();
    await expect(panel(page).getByRole("heading", { level: 2 })).toHaveText(/^Sun from 3:5\d to 22:4\d$/);
    await expect(page.locator(".sill-date")).toHaveText("21 June");
    await expect(number(page, "Day of the month")).toHaveValue("21");
    await number(page, "Day of the month").fill("5");
    await expect(page.locator(".sill-date")).toHaveText("5 June");
    await expect(panel(page).getByText("The upper wall faces south.")).toBeVisible();
    await number(page, "North, clockwise from the top of the plan").fill("0");
    await expect(panel(page).getByText("The upper wall faces north.")).toBeVisible();
    // The clock runs by itself until somebody stops it.
    const time = page.locator(".sill-time");
    const before = await time.inputValue();
    await page.getByRole("button", { name: "Play the day" }).click();
    await expect(time).not.toHaveValue(before);
    await page.getByRole("button", { name: "Stop the day" }).click();
    const stopped = await time.inputValue();
    await page.waitForTimeout(300);
    await expect(time).toHaveValue(stopped);
    // Whoever moves the sun by hand takes over from the clock.
    await page.getByRole("button", { name: "Play the day" }).click();
    await page.locator(".sill").getByRole("slider", { name: "Time of day" }).fill("600");
    await expect(page.getByRole("button", { name: "Play the day" })).toBeVisible();
    await expect(time).toHaveValue("10:00");
    // A time can be typed the way people write it. What is no time changes nothing.
    await time.fill("6.45 pm");
    await time.press("Enter");
    await expect(time).toHaveValue("18:45");
    await time.fill("tea time");
    await time.press("Enter");
    await expect(time).toHaveValue("18:45");
    await time.press("Shift+ArrowUp");
    await expect(time).toHaveValue("19:45");
  });

  test("two layouts of one room can be compared, and one of them kept", async ({ page }) => {
    await page.setViewportSize(sizes.desktop);
    await openEditor(page);
    await page.getByRole("button", { name: "Try a second layout" }).click();
    await expect(page.getByRole("radio", { name: "Layout B" })).toBeChecked();
    await inRoom(page, 2).focus();
    await page.keyboard.press("Delete");
    await page.getByRole("button", { name: "Compare" }).click();
    const [a, b] = ["A", "B"].map((letter) => page.getByRole("region", { name: `Layout ${letter}` }));
    await expect(a).toContainText("11");
    await expect(b).toContainText("10");
    await expect(b.locator("canvas[data-painted]")).toBeAttached();
    await snap(page, "app-compare");
    await b.getByRole("button", { name: "Keep only layout B" }).click();
    await expect(message(page, "Kept layout B")).toBeVisible();
    await expect(page.locator(".stage [data-piece^=item]")).toHaveCount(10);
    await message(page, "Kept layout B").getByRole("button", { name: "Undo" }).click();
    await expect(page.getByRole("radio", { name: "Layout A" })).toBeVisible();
  });

  test("the work is there again after a reload", async ({ page }) => {
    await openEditor(page);
    // Whoever only moves the sun has not made anything yet.
    await page.locator(".sill").getByRole("slider", { name: "Time of day" }).fill("600");
    await page.waitForTimeout(1500);
    await expect(page.locator(".kept").filter({ hasText: "Saved on this device" })).toHaveCount(0);
    await number(page, "To the left wall").fill("320");
    await expect(page.locator(".kept")).toContainText("Saved on this device");
    await page.reload();
    await expect(nothingChosen(page)).toBeVisible();
    await inRoom(page, 4).focus();
    await expect(number(page, "To the left wall")).toHaveValue("320");
  });

  test("two tabs with the same room keep both versions", async ({ page, context }) => {
    await openEditor(page);
    const other = await context.newPage();
    await openEditor(other);
    // What changes in the first second comes from the app, not from a person.
    await other.waitForTimeout(1200);
    for (const [tab, left] of [[page, "320"], [other, "340"]] as const) {
      await number(tab, "To the left wall").fill(left);
      await expect(tab.locator(".kept")).toContainText("Saved on this device");
    }
    await other.close();
    await page.reload();
    const offer = message(page, "You also changed this in another tab. Here is the newer version.");
    await expect(offer).toBeVisible();
    await inRoom(page, 4).focus();
    await expect(number(page, "To the left wall")).toHaveValue("340");
    await offer.getByRole("button", { name: "Show the other one" }).click();
    await expect(nothingChosen(page)).toBeVisible();
    await inRoom(page, 4).focus();
    await expect(number(page, "To the left wall")).toHaveValue("320");
  });

  test("a link opens its room, and the work from before goes on the shelf", async ({ page }) => {
    const saved = page.locator(".kept").filter({ hasText: "Saved on this device" });
    await openEditor(page);
    await nameOf(page).fill("Boathouse");
    await expect(saved).toBeVisible();
    await page.goto("about:blank");
    await openEditor(page, "/editor/#start=Kitchen");
    await expect(nameOf(page)).toHaveValue("Kitchen");
    await expect(message(page, "Your last room is kept under “Rooms”.")).toBeVisible();
    await expect(saved).toBeVisible();
    // A damaged link brings nothing, so the work goes on where it was.
    await page.goto("about:blank");
    await openEditor(page, "/editor/#room=1damaged");
    await expect(message(page, "The room in this link can’t be opened")).toBeVisible();
    await expect(nameOf(page)).toHaveValue("Kitchen");
  });

  test("another room is opened, and the one before stays on the shelf", async ({ page }) => {
    await page.setViewportSize(sizes.desktop);
    await openEditor(page);
    await nameOf(page).fill("Grandma’s lounge");
    const rooms = page.getByRole("dialog", { name: "Rooms" });
    const button = page.getByRole("button", { name: "Rooms", exact: true });
    await button.click();
    await expect(rooms.getByText("No other rooms yet.")).toBeVisible();
    await snap(page, "app-rooms");
    // A room to start from that nobody has changed takes no place on the shelf.
    await rooms.getByRole("button", { name: /Office/ }).click();
    await expect(nameOf(page)).toHaveValue("Office");
    await button.click();
    await expect(rooms.getByRole("button", { name: /Floor plan.*Grandma’s lounge/ })).toHaveCount(1);
    await rooms.getByRole("button", { name: /Bathroom/ }).click();
    await expect(rooms).toBeHidden();
    await expect(nameOf(page)).toHaveValue("Bathroom");
    await button.click();
    const kept = rooms.getByRole("button", { name: /Floor plan.*Grandma’s lounge/ });
    await expect(rooms.getByRole("button", { name: /Remove .* from this device/ })).toHaveCount(1);
    await rooms.getByRole("button", { name: "Remove Grandma’s lounge from this device" }).click();
    await expect(kept).toHaveCount(0);
    await snap(page, "app-rooms-removed");
    await message(page, "Removed Grandma’s lounge").getByRole("button", { name: "Undo" }).click();
    await kept.click();
    await expect(nameOf(page)).toHaveValue("Grandma’s lounge");
  });
});

test.describe("what leaves the editor", () => {
  test("a PDF with the plan to scale, the list and a view", async ({ page }) => {
    const problems = watch(page);
    await openEditor(page);
    const { name, bytes } = await download(page, () => page.getByRole("button", { name: "Download PDF" }).click());
    expect(name).toBe("Lounge.pdf");
    expect(bytes.subarray(0, 5).toString()).toBe("%PDF-");
    const pdf = await PDFDocument.load(new Uint8Array(bytes));
    expect(pdf.getTitle()).toBe("Lounge");
    expect(pdf.getPageCount()).toBe(2);
    const { width, height } = pdf.getPage(0).getSize();
    // A4 on its side
    expect([Math.round(width), Math.round(height)]).toEqual([842, 595]);
    const pictures = pdf.context.enumerateIndirectObjects().flatMap(([, one]) => (one instanceof PDFRawStream && one.dict.get(PDFName.of("Subtype")) === PDFName.of("Image") ? [String(one.dict.get(PDFName.of("Width")))] : []));
    expect(pictures).toEqual(["1920"]);
    await expect(message(page, "Saved Lounge.pdf")).toBeVisible();
    expect(problems).toEqual([]);
  });

  test("a PDF on US Letter, for whoever prints on that", async ({ page }) => {
    const paperOf = async () => {
      const { bytes } = await download(page, () => page.getByRole("button", { name: "Download PDF" }).click());
      const sheets = (await PDFDocument.load(new Uint8Array(bytes))).getPages().map((one) => one.getSize());
      return sheets.map(({ width, height }) => `${Math.round(width)} × ${Math.round(height)}`);
    };
    // 11 × 8½ inches of 72 points. The sheet is narrower than A4, so the list of pieces stands below the plan and still on the first page.
    const letter = ["792 × 612", "792 × 612"];
    await openEditor(page);
    await page.getByRole("button", { name: "More ways to save this room" }).click();
    await page.locator(".menu-sheet").getByRole("radio", { name: "US Letter" }).check();
    await expect(page.locator(".menu-sheet").getByRole("radio", { name: "US Letter" })).toBeChecked();
    await page.keyboard.press("Escape");
    expect(await paperOf()).toEqual(letter);
    await page.reload();
    await settle(page);
    expect(await paperOf()).toEqual(letter);
  });

  test("a picture, a 3D model and a shopping list", async ({ page }) => {
    await page.setViewportSize(sizes.desktop);
    await openEditor(page);
    await page.getByRole("button", { name: "More ways to save this room" }).click();
    await snap(page, "app-save-menu");
    // Escape closes the menu and leaves the armchair selected.
    await page.keyboard.press("Escape");
    await expect(page.locator(".menu-sheet")).toBeHidden();
    await expect(panel(page).getByRole("heading", { name: "Armchair" })).toBeVisible();

    const picture = await saveAs(page, "Picture");
    expect(picture.name).toBe("Lounge.png");
    expect(picture.bytes.subarray(1, 4).toString()).toBe("PNG");
    expect([picture.bytes.readUInt32BE(16), picture.bytes.readUInt32BE(20)]).toEqual([2400, 1500]);
    // An empty picture would be a few kilobytes.
    expect(picture.bytes.length).toBeGreaterThan(200_000);

    const model = await saveAs(page, "3D model");
    expect(model.name).toBe("Lounge.glb");
    expect(model.bytes.subarray(0, 4).toString()).toBe("glTF");
    expect(model.bytes.readUInt32LE(8)).toBe(model.bytes.length);
    expect(model.bytes.toString("utf8", 20, 20 + model.bytes.readUInt32LE(12))).toContain('"Armchair"');

    const list = await saveAs(page, "Shopping list");
    expect(list.name).toBe("Lounge.csv");
    const lines = list.bytes.toString("utf8").replace("\uFEFF", "").trim().split("\r\n");
    expect(lines[0]).toBe("Piece,Count,Width (cm),Depth (cm),Height (cm),Colour,Already there");
    expect(lines).toHaveLength(10);
    expect(lines.some((line) => /^Sofa,1,215,92,80,.+,no$/.test(line))).toBe(true);
    expect(lines.some((line) => line.startsWith("Chair,3,"))).toBe(true);
  });

  test("a room file that opens again", async ({ page }) => {
    await openEditor(page);
    const file = await saveAs(page, "Room file");
    expect(file.name).toBe("Lounge.room.json");
    expect(JSON.parse(file.bytes.toString("utf8"))).toMatchObject({ format: "roomcraft", title: "Lounge" });
    await inRoom(page, 2).focus();
    await page.keyboard.press("Delete");
    await expect(inRoom(page, 2)).toHaveCount(0);
    await page.locator('input[type="file"]').setInputFiles({ name: file.name, mimeType: "application/json", buffer: file.bytes });
    await expect(inRoom(page, 2)).toHaveCount(1);
  });

  test("a link that carries the room to somebody else", async ({ page, browser }) => {
    await openEditor(page);
    await nameOf(page).fill("Attic");
    await number(page, "To the left wall").fill("310");
    await page.getByRole("button", { name: "Copy link" }).click();
    await expect(message(page, "Copied the link")).toBeVisible();
    const address = await page.evaluate(() => navigator.clipboard.readText());
    // It names this design, because the classic one can't read what it carries.
    expect(address).toMatch(/\/editor\/\?look=new#room=1[\w-]+$/);
    const elsewhere = await browser.newContext();
    const friend = await elsewhere.newPage();
    await openEditor(friend, address);
    await expect(nameOf(friend)).toHaveValue("Attic");
    await expect(friend).toHaveURL(/\/editor\/$/);
    await expect(nothingChosen(friend)).toBeVisible();
    await inRoom(friend, 4).focus();
    await expect(number(friend, "To the left wall")).toHaveValue("310");
    await elsewhere.close();
  });
});

test.describe("when something goes wrong", () => {
  test("a file or a link that can't be opened says why, and the room stays", async ({ page }) => {
    await page.setViewportSize(sizes.desktop);
    await openEditor(page);
    await page.locator('input[type="file"]').setInputFiles({ name: "notes.json", mimeType: "application/json", buffer: Buffer.from('{"title":"Shopping"}') });
    await expect(message(page, "notes.json can’t be opened")).toBeVisible();
    await snap(page, "app-error");
    await expect(inRoom(page, 2)).toHaveCount(1);
    // From the dialog as well, and there the message stands in front of it.
    await page.getByRole("button", { name: "Rooms", exact: true }).click();
    const rooms = page.getByRole("dialog", { name: "Rooms" });
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), rooms.getByRole("button", { name: "Open a room file" }).click()]);
    await chooser.setFiles({ name: "cat.json", mimeType: "application/json", buffer: Buffer.from("meow") });
    await expect(rooms.getByText("cat.json can’t be opened")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(rooms).toBeHidden();
    await page.goto("/editor/#room=1damaged");
    await expect(message(page, "The room in this link can’t be opened")).toBeVisible();
    await expect(nameOf(page)).toHaveValue("Lounge");
  });

  test("a browser that keeps nothing says so, and everything else works", async ({ page }) => {
    await page.setViewportSize(sizes.desktop);
    await page.addInitScript(() => {
      const refuse = () => {
        throw new DOMException("Refused", "SecurityError");
      };
      for (const name of ["localStorage", "sessionStorage", "indexedDB"]) Object.defineProperty(window, name, { configurable: true, get: refuse });
    });
    await openEditor(page);
    await expect(panel(page).getByText("This browser doesn’t keep drafts. Download the room file before you leave.")).toBeVisible();
    await page.getByRole("button", { name: "Rooms", exact: true }).click();
    const rooms = page.getByRole("dialog", { name: "Rooms" });
    await expect(rooms.getByText("This browser doesn’t allow storing anything here.")).toBeVisible();
    await expect(rooms.getByText("No other rooms yet.")).toHaveCount(0);
    await rooms.getByRole("button", { name: /Office/ }).click();
    await expect(nameOf(page)).toHaveValue("Office");
  });

  test("the room is painted again after the graphics card was reset", async ({ page }) => {
    await page.addInitScript(() => {
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, options?: unknown) {
        const context = get.call(this, type as "2d", options as CanvasRenderingContext2DSettings) as unknown;
        if (context instanceof WebGL2RenderingContext) Object.assign(window, { card: context.getExtension("WEBGL_lose_context") });
        return context;
      } as typeof get;
    });
    const card = (step: "loseContext" | "restoreContext") => page.evaluate((name) => (window as unknown as { card: WEBGL_lose_context }).card[name](), step);
    await openEditor(page);
    const canvas = page.locator(".stage canvas").first();
    await card("loseContext");
    await number(page, "To the left wall").fill("200");
    await expect(inRoom(page, 4)).toHaveAttribute("points", /./);
    await page.waitForTimeout(1000);
    const before = (await canvas.getAttribute("data-painted")) ?? "";
    await card("restoreContext");
    await expect(canvas).not.toHaveAttribute("data-painted", before);
    const covered = await canvas.evaluate((one: HTMLCanvasElement) => {
      const data = one.getContext("2d")?.getImageData(0, 0, one.width, one.height).data ?? [];
      let count = 0;
      for (let i = 3; i < data.length; i += 4) if (data[i] > 0) count += 1;
      return (count * 4) / data.length;
    });
    expect(covered).toBeGreaterThan(0.2);
  });

  test("the plan and the PDF work in a browser without 3D", async ({ page }) => {
    await page.setViewportSize(sizes.desktop);
    await page.addInitScript(() => {
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, options?: unknown) {
        return type === "webgl2" ? null : get.call(this, type as "2d", options as CanvasRenderingContext2DSettings);
      } as typeof get;
    });
    await page.goto("/");
    await expect(page.locator("#hero-help")).toHaveText("Further down is the plan of this room, where every piece can be dragged.");
    await settle(page, 1500);
    await shoot(page, "app-no-3d-home");
    await page.goto("/editor/");
    await expect(page.getByText("This browser can’t draw in 3D.")).toBeVisible();
    await expect(page.getByRole("radio", { name: "Plan" })).toBeChecked();
    await settle(page);
    await shoot(page, "app-no-3d");
    await onPlan(page, 4).focus();
    await page.keyboard.press("ArrowRight");
    await expect(number(page, "To the left wall")).toHaveValue("297");
    const { bytes } = await download(page, () => page.getByRole("button", { name: "Download PDF" }).click());
    expect((await PDFDocument.load(new Uint8Array(bytes))).getPageCount()).toBe(1);
    // Two layouts are then compared as plans.
    await page.getByRole("button", { name: "Try a second layout" }).click();
    await page.getByRole("button", { name: "Compare" }).click();
    await expect(page.locator(".half-view .plan")).toHaveCount(2);
    await shoot(page, "app-no-3d-compare");
    await page.goto("/guide/");
    await page.locator(".morning-hours").scrollIntoViewIfNeeded();
    await expect(page.locator(".morning-room .guide-plan").first()).toBeVisible();
  });
});

test.describe("on a phone", () => {
  test.use({ viewport: sizes.phone, hasTouch: true, isMobile: true });

  /** A finger that goes from one place to another. */
  async function swipe(page: Page, from: Spot, by: Spot): Promise<void> {
    const hand = await page.context().newCDPSession(page);
    const touch = (type: "touchStart" | "touchMove" | "touchEnd", at?: Spot) => hand.send("Input.dispatchTouchEvent", { type, touchPoints: at ? [{ x: at[0], y: at[1] }] : [] });
    await touch("touchStart", from);
    for (let i = 1; i <= 8; i += 1) await touch("touchMove", [from[0] + (by[0] * i) / 8, from[1] + (by[1] * i) / 8]);
    await touch("touchEnd");
    await hand.detach();
  }

  test("a finger moves furniture on the home page and still scrolls it", async ({ page }) => {
    await page.goto("/");
    await settle(page, 1800);
    const left = page.locator(".measured-plan .chain text").first();
    const chair = page.locator('.hero-stage [data-piece="item 4"]');
    await chair.scrollIntoViewIfNeeded();
    await swipe(page, await middle(chair), [40, 30]);
    await expect(left).not.toHaveText("296");
    await snap(page, "app-phone-home-moved");
    const top = await page.evaluate(() => window.scrollY);
    const box = await page.locator(".hero-stage").boundingBox();
    if (!box) throw new Error("No room");
    // Beside the furniture the finger scrolls.
    await swipe(page, [box.x + box.width * 0.5, box.y + 130], [0, -110]);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(top + 40);
  });

  test("a room is furnished, taken along and found again", async ({ page }) => {
    const problems = watch(page);
    await openEditor(page);
    expect(await overflow(page)).toEqual([]);
    await openTab(page, "Add");
    await snap(page, "app-phone-add");
    await page.getByRole("toolbar", { name: "Pieces to add" }).getByRole("button", { name: "Side table" }).tap();
    await expect(page.locator(".stage [data-piece^=item]")).toHaveCount(12);
    await page.locator(".bar").getByRole("button", { name: "Undo" }).tap();
    await expect(page.locator(".stage [data-piece^=item]")).toHaveCount(11);

    await openTab(page, "Piece");
    await swipe(page, await middle(inRoom(page, 4)), [30, 20]);
    await expect(number(page, "To the left wall")).not.toHaveValue("296");
    const moved = await number(page, "To the left wall").inputValue();
    await snap(page, "app-phone-piece");
    for (const name of ["Room", "Sun", "List"]) {
      await openTab(page, name);
      await snap(page, `app-phone-${name.toLowerCase()}`);
    }
    const file = await download(page, () => page.getByRole("button", { name: "Download PDF" }).tap());
    expect(file.bytes.subarray(0, 5).toString()).toBe("%PDF-");
    await expect(page.locator(".kept")).toContainText("Saved on this device");
    await page.reload();
    await expect(nothingChosen(page)).toBeVisible();
    await inRoom(page, 4).focus();
    await expect(number(page, "To the left wall")).toHaveValue(moved);
    expect(problems).toEqual([]);
  });

  for (const [width, height] of [
    [390, 844],
    [390, 664],
    [360, 640],
    [844, 390],
    [667, 375],
  ] as const)
    test(`no piece of furniture is cut off on a screen of ${width} × ${height}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await openEditor(page);
      await openTab(page, "Add");
      const sheet = page.getByRole("region", { name: "Furniture" });
      await expect(sheet.locator('[data-kind="Sofa"]')).toBeVisible();
      // On a piece the finger only scrolls sideways, so nobody gets to what is further down.
      const cut = () =>
        sheet.evaluate((one) => {
          const { bottom } = one.getBoundingClientRect();
          return [...one.querySelectorAll("button")].filter((button) => button.getBoundingClientRect().bottom > bottom + 1).map((button) => button.textContent);
        });
      expect(await cut()).toEqual([]);
      await snap(page, `app-add-${width}x${height}`);
    });

  test("one tap leads to the plan, into the room and out again", async ({ page }) => {
    await openEditor(page);
    const view = (name: string) => stage(page).getByRole("radio", { name });
    await view("Plan").tap();
    await expect(stage(page).getByRole("group", { name: "Floor plan, 720 × 440 cm" })).toBeVisible();
    await snap(page, "app-phone-plan");
    await view("Walk in").tap();
    await expect(page.getByRole("button", { name: "Step forwards" })).toBeVisible();
    await snap(page, "app-phone-inside");
    await view("Room").tap();
    await expect(inRoom(page, 4)).toBeAttached();
    await inRoom(page, 4).focus();
    await stage(page).getByRole("button", { name: "Turn by 90°" }).tap();
    await expect(inRoom(page, 4)).toHaveAccessibleName(/Armchair/);
    await stage(page).getByRole("button", { name: "Remove piece" }).tap();
    await expect(inRoom(page, 4)).toHaveCount(0);
  });

  for (const [lang, width, height] of [
    ["ar", 390, 844],
    ["en", 667, 375],
    ["hi", 844, 390],
  ] as const)
    test(`a finger gets to every button of the large view, in ${lang} on ${width} × ${height}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await openEditor(page, `/editor/?lang=${lang}`);
      const views = page.locator(".views input");
      const buttons = page.locator(".views label, .stage-look > button, .tools:not([aria-hidden]) button, .steps button");
      const covered = () =>
        buttons.evaluateAll((all) =>
          all
            .filter((one) => {
              const { left, top, width, height } = one.getBoundingClientRect();
              return [6, height - 6].some((down) => !one.contains(document.elementFromPoint(left + width / 2, top + down)));
            })
            .map((one) => one.textContent || one.getAttribute("aria-label")),
        );
      // The room, the plan, and the room from inside, each with a piece selected
      for (const [at, count] of [9, 8, 13].entries()) {
        await views.nth(at).tap();
        await expect(buttons).toHaveCount(count);
        expect(await covered()).toEqual([]);
      }
      await snap(page, `app-inside-${lang}-${width}x${height}`);
    });

  test("two layouts stand side by side on a small screen as well", async ({ page }) => {
    await openEditor(page);
    await openTab(page, "Room");
    await panel(page).getByRole("button", { name: "Try a second layout" }).tap();
    await panel(page).getByRole("button", { name: "Compare" }).tap();
    await expect(page.getByRole("region", { name: "Layout B" }).locator("canvas[data-painted]")).toBeAttached();
    expect(await overflow(page)).toEqual([]);
    await snap(page, "app-phone-compare");
    // One below the other here, but held sideways beside each other, with enough height for the pictures.
    await page.setViewportSize({ width: 667, height: 375 });
    const [a, b] = await Promise.all([0, 1].map((at) => page.locator(".half-view").nth(at).boundingBox()));
    expect(b?.y).toBe(a?.y);
    expect(b?.height).toBeGreaterThan(220);
    expect(await overflow(page)).toEqual([]);
  });
});

test.describe("on the other pages", () => {
  test("the guide shows how a wardrobe narrows the way beside the bed", async ({ page }) => {
    await page.goto("/guide/");
    await settle(page);
    const found = page.locator(".step-found");
    await expect(found).toHaveText("45 cm are left beside the bed. A person needs 60 cm.");
    await page.getByRole("slider", { name: "Depth of the wardrobe" }).focus();
    await press(page, "ArrowLeft", 20);
    await expect(found).toHaveText("65 cm are left beside the bed. That is enough.");
    // Further down the light crosses the same room, and the plans below give way to the pictures.
    await page.locator(".morning-hours").scrollIntoViewIfNeeded();
    await expect(page.locator(".morning-room canvas[data-painted]")).toHaveCount(4);
    await expect(page.locator(".morning-room .guide-plan").first()).toBeHidden();
    await snap(page, "app-guide-morning");
  });

  test("an address that does not exist leads back to the editor", async ({ page }) => {
    await page.setViewportSize(sizes.desktop);
    await page.goto("/cellar/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Page not found");
    await settle(page);
    await shoot(page, "app-not-found");
    await page.getByRole("link", { name: "Open the editor" }).click();
    await expect(page).toHaveURL(/\/editor\/$/);
  });

  test("the privacy page lists the rooms of this browser and clears them", async ({ page }) => {
    await page.goto("/privacy/");
    const clear = page.getByRole("button", { name: "Clear saved work" });
    await expect(message(page, "No room is kept here at the moment.")).toBeVisible();
    await expect(clear).toBeDisabled();
    await openEditor(page);
    await nameOf(page).fill("Boathouse");
    await expect(page.locator(".kept")).toContainText("Saved on this device");
    await page.goto("/privacy/");
    const row = page.getByRole("listitem").filter({ hasText: "Boathouse" });
    await expect(row).toContainText("In the editor");
    await shoot(page, "app-privacy-kept");
    await clear.click();
    await expect(row).toHaveCount(0);
    await message(page, "Your rooms are gone from this browser.").getByRole("button", { name: "Undo" }).click();
    await expect(row).toHaveCount(1);
    await clear.click();
    await openEditor(page);
    await expect(nameOf(page)).toHaveValue("Lounge");
  });
});

test.describe("in the United States", () => {
  test.use({ timezoneId: "America/Chicago" });

  test("feet, inches and Letter are there from the start", async ({ page }) => {
    const problems = watch(page);
    await page.setViewportSize(sizes.desktop);
    await page.goto("/");
    await settle(page, 1800);
    // The lounge in whole inches: 117 of them are left of the armchair.
    await expect(page.locator(".measured-plan .chain text").first()).toHaveText("9' 9\"");
    await expect(page.getByRole("heading", { name: "The same room, to the inch" })).toBeAttached();
    await snap(page, "app-feet-home");
    await tabTo(page, page.locator('.hero-stage [data-piece="item 4"]'));
    // Four steps of two inches. 53.04 cm are 20.88 inches, which is no more than 20½.
    await press(page, "ArrowLeft", 4);
    await expect(page.locator("#hero-help")).toHaveText("Only 20½\" to walk through there. A person needs 24\".");
    await press(page, "ArrowRight", 4);
    await expect(page.locator("#hero-help")).toHaveText("Every way is wide enough. The narrowest is 24½\".");
    await openEditor(page);
    await expect(number(page, "Width")).toHaveValue("33\"");
    await expect(number(page, "To the left wall")).toHaveValue("9' 9\"");
    await number(page, "Width").fill("6 2");
    await number(page, "Width").press("Enter");
    await expect(number(page, "Width")).toHaveValue("74\"");
    await expect(inRoom(page, 4)).toHaveAccessibleName(/74" × 34"/);
    await number(page, "Width").fill("180 cm");
    await number(page, "Width").press("Enter");
    await expect(number(page, "Width")).toHaveValue("71\"");
    await openTab(page, "Sun");
    await expect(panel(page).getByRole("combobox", { name: "Nearest city" }).locator("option:checked")).toHaveText("Chicago");
    const { bytes } = await download(page, () => page.getByRole("button", { name: "Download PDF" }).click());
    const { width, height } = (await PDFDocument.load(new Uint8Array(bytes))).getPage(0).getSize();
    expect([Math.round(width), Math.round(height)]).toEqual([792, 612]);
    expect(problems).toEqual([]);
  });

  test("the guide counts in inches", async ({ page }) => {
    await page.goto("/guide/");
    await settle(page);
    const found = page.locator(".step-found");
    await expect(found).toHaveText('18" are left beside the bed. A person needs 24".');
    await page.getByRole("slider", { name: "Depth of the wardrobe" }).focus();
    await press(page, "ArrowLeft", 9);
    await expect(found).toHaveText('27" are left beside the bed. That is enough.');
  });
});

test.describe("work from the classic design", () => {
  const draft = "roomcraft.draft.v1";
  /** As the classic design writes it: a room of its own, in the storage of the tab. */
  const text = JSON.stringify({ w: 500, d: 380, floor: "#e8cba8", wall: "#fbf7ef", items: [{ kind: "Bed", id: 1, x: 20, y: 30, w: 160, d: 200, h: 55, color: "#557f70", angle: 0 }] });
  const stored = (page: Page) => page.evaluate((key) => sessionStorage.getItem(key), draft);

  test("opens here, and its own copy stays as it was", async ({ page }) => {
    await page.goto("/faq/");
    await page.evaluate(([key, value]) => sessionStorage.setItem(key, value), [draft, text]);
    await openEditor(page);
    await expect(planOf(page, "500 × 380 cm")).toBeAttached();
    // It has no name, and the words that ask for one are not cut off.
    const name = page.getByRole("textbox", { name: "Name of the room" });
    await expect(name).toHaveValue("");
    const { room, need } = await name.evaluate((field: HTMLInputElement) => {
      const words = Object.assign(document.createElement("span"), { textContent: field.placeholder });
      words.style.cssText = `position: absolute; white-space: nowrap; font: ${getComputedStyle(field).font}`;
      document.body.append(words);
      const need = words.getBoundingClientRect().width;
      words.remove();
      const { paddingLeft, paddingRight } = getComputedStyle(field);
      return { room: field.clientWidth - Number.parseFloat(paddingLeft) - Number.parseFloat(paddingRight), need };
    });
    expect(room).toBeGreaterThanOrEqual(need);
    await expect(inRoom(page, 1)).toHaveAccessibleName(/^Bed, 160 × 200 cm/);
    await inRoom(page, 1).focus();
    await number(page, "To the left wall").fill("60");
    await expect(inRoom(page, 1)).toHaveAccessibleName(/60 cm from the left wall/);
    await expect(page.locator(".kept")).toContainText("Saved on this device");
    expect(await stored(page)).toBe(text);
    // After a reload the classic design writes the same room with its parts in another order. That is no news.
    const turned = JSON.stringify(JSON.parse(text), (_, value) => (value && typeof value === "object" && !Array.isArray(value) ? Object.fromEntries(Object.entries(value).reverse()) : value));
    expect(turned).not.toBe(text);
    await page.evaluate(([key, value]) => sessionStorage.setItem(key, value), [draft, turned]);
    await page.reload();
    // A piece that gets the focus before the page is awake is not chosen.
    await settle(page);
    await expect(page.locator(".stage canvas[data-painted]").first()).toBeAttached();
    await inRoom(page, 1).focus();
    await expect(number(page, "To the left wall")).toHaveValue("60");
    await page.waitForTimeout(800);
    await expect(message(page, "You also changed this in the classic design.")).toHaveCount(0);
    expect(await stored(page)).toBe(turned);
    // The privacy page shows both, and clears both because it says so. Undo brings both back.
    await page.goto("/privacy/");
    await expect(page.getByRole("listitem").filter({ hasText: "In the classic design" })).toHaveCount(1);
    await page.getByRole("button", { name: "Clear saved work" }).click();
    await message(page, "Your rooms are gone from this browser.").getByRole("button", { name: "Undo" }).click();
    await expect(page.getByRole("listitem")).toHaveCount(2);
    expect(await stored(page)).toBe(turned);
  });
});

for (const theme of ["light", "dark"] as const)
  test(`every state of the editor is accessible in ${theme}`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize(sizes.desktop);
    await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
    await openEditor(page);
    const found: Record<string, string[]> = {};
    const look = async (state: string) => {
      if (theme === "dark") await snap(page, `app-dark-${state}`);
      else await settle(page, 350);
      const serious = await barriers(page);
      if (serious.length) found[state] = serious;
    };
    for (const name of ["Room", "Sun", "List"]) {
      await openTab(page, name);
      await look(`tab-${name.toLowerCase()}`);
    }
    // A shelf in front of the door and a chair on the table, so that there is something to complain about.
    await openTab(page, "Piece");
    await inRoom(page, 6).focus();
    await number(page, "To the upper wall").fill("320");
    await inRoom(page, 4).focus();
    await number(page, "To the left wall").fill("180");
    await page.locator(".note-more").click();
    await look("findings");
    await page.keyboard.press("Escape");
    await page.locator("body").press("v");
    await look("plan");
    await page.getByRole("radio", { name: "Walk in" }).check();
    await look("inside");
    await page.getByRole("button", { name: "Try a second layout" }).click();
    await page.getByRole("button", { name: "Compare" }).click();
    await look("compare");
    await page.getByRole("button", { name: "Rooms", exact: true }).click();
    await look("rooms");
    expect(found).toEqual({});
  });

for (const [name, width, height] of [
  ["narrow-phone", 320, 640],
  ["small-phone", 360, 740],
  ["small-tablet", 768, 1024],
  ["small-laptop", 1024, 700],
  ["short-window", 1280, 720],
  ["low-window", 1366, 650],
] as const)
  test(`fits a ${name.replace("-", " ")}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    for (const address of ["/", "/editor/"]) {
      await page.goto(address);
      await settle(page, 1500);
      expect(await overflow(page), address).toEqual([]);
      await snap(page, `app-${name}${address === "/" ? "-home" : "-editor"}`);
    }
    // Nothing in the panel is wider than the panel, whatever it shows.
    const beyond = () => page.locator("#panel").evaluate((one) => one.scrollWidth - one.clientWidth);
    for (const tab of await page.getByRole("tab").all()) {
      await tab.click();
      expect(await beyond(), (await tab.textContent()) ?? "").toBeLessThan(2);
    }
    await openTab(page, "Piece");
    await page.locator('.stage [data-piece="opening 3"]').focus();
    await expect(panel(page).getByRole("combobox", { name: "Wall" })).toBeVisible();
    expect(await beyond(), "a door").toBeLessThan(2);
  });

test("the print command of the browser brings the room and its plan onto one sheet, without the controls", async ({ page }) => {
  await openEditor(page);
  // The margins that a browser suggests
  const edge = "10mm";
  for (const format of ["A4", "Letter"]) {
    const sheets = (await page.pdf({ format, margin: { top: edge, right: edge, bottom: edge, left: edge } })).toString("latin1").match(/\/Type\s*\/Page\b/g);
    expect(sheets, format).toHaveLength(1);
  }
  await page.emulateMedia({ media: "print" });
  await expect(page.locator(".stage .room-picture")).toBeVisible();
  await expect(page.locator(".second .plan")).toBeVisible();
  await expect(page.locator(".bar-title")).toHaveValue("Lounge");
  for (const control of [".skip", ".head nav", ".stage-tools", ".sill", ".frieze", ".panel", ".foot"]) await expect(page.locator(control).first()).toBeHidden();
  // In the dark theme the letters would be pale on white paper, and the edge of the sheet black.
  await page.emulateMedia({ media: "print", colorScheme: "dark" });
  await expect(page.locator("html")).toHaveClass(/dark/);
  expect(await page.evaluate(() => [getComputedStyle(document.body).color, getComputedStyle(document.documentElement).colorScheme])).toEqual(["rgb(20, 57, 47)", "light"]);
});

test("in a contrast theme of the system one sees what is chosen and which colours there are", async ({ page }) => {
  await page.emulateMedia({ forcedColors: "active" });
  await openEditor(page);
  const behind = (all: Locator) => all.evaluateAll((list) => list.map((one) => getComputedStyle(one).backgroundColor));
  const [chosen, ...others] = await behind(page.locator(".views label > span"));
  expect(others).toHaveLength(2);
  expect(others).not.toContain(chosen);
  // Nine colours and one of your own
  expect(new Set(await behind(page.locator(".panel .chip"))).size).toBeGreaterThan(8);
  const [light, sun] = await behind(page.locator(".sill-light, .sill-sun"));
  expect(light).not.toBe(sun);
  await snap(page, "app-contrast");
});

test("on a slow computer the first picture is sharp before those further down are painted", async ({ page }) => {
  // How sharp the large picture is, in percent, whenever another one has been painted
  await page.addInitScript(() => {
    const sharp: number[] = [];
    Object.assign(window, { sharp });
    new MutationObserver((all) => {
      const first = document.querySelector<HTMLCanvasElement>(".hero-stage canvas");
      for (const { target } of all) if (first && target !== first) sharp.push(Math.round((100 * first.width) / (first.clientWidth * Math.min(2, window.devicePixelRatio))));
    }).observe(document, { subtree: true, attributes: true, attributeFilter: ["data-painted"] });
  });
  await page.goto("/");
  const seen = () => page.evaluate(() => (window as unknown as { sharp: number[] }).sharp);
  await expect.poll(async () => (await seen()).length, { timeout: 40_000 }).toBeGreaterThanOrEqual(5);
  expect(Math.min(...(await seen()))).toBeGreaterThanOrEqual(99);
});

// Languages with short names, and with the longest ones
for (const lang of ["en", "ru", "ar", "bn", "vi"])
  test(`the names of the months under a year of sun never touch in ${lang}`, async ({ page }) => {
    const row = () =>
      page.locator(".year-months").evaluate((months) => {
        const shown = [...months.children].filter((one) => getComputedStyle(one).visibility === "visible").map((one) => one.getBoundingClientRect());
        const gaps = shown.slice(1).map((one, i) => one.left - shown[i].right);
        return shown.length >= 3 && Math.min(...gaps) >= 5 && shown[shown.length - 1].right <= months.getBoundingClientRect().right + 1 ? "apart" : `${shown.length} names, gaps ${gaps.map(Math.round)}`;
      });
    await page.goto(`/?lang=${lang}`);
    await settle(page);
    for (const width of [1100, 900, 660, 320]) {
      await page.setViewportSize({ width, height: 800 });
      await expect.poll(row, { message: `${width} pixels` }).toBe("apart");
    }
    await page.setViewportSize({ width: 1000, height: 800 });
    await openEditor(page, `/editor/?lang=${lang}`);
    await page.locator("#tab-sun").click();
    await expect.poll(row, { message: "in the editor" }).toBe("apart");
  });

test("no name in the header is cut in two, in any language", async ({ page }) => {
  await page.goto("/faq/");
  await settle(page);
  const found: string[] = [];
  const pages = page.locator(".head > nav:not([popover])");
  const menu = page.locator(".head > .menu-button");
  for (const lang of ["en", "ar", "bn", "de", "es", "fr", "hi", "id", "it", "ja", "ko", "nl", "pl", "pt", "ru", "tr", "uk", "ur", "vi", "zh"]) {
    await page.evaluate((one) => window.dispatchEvent(new CustomEvent("loadout-select", { detail: one })), lang);
    await expect(page.locator("html")).toHaveAttribute("lang", lang);
    await page.waitForTimeout(120);
    for (const width of [1280, 1110, 1024, 1010, 960, 860, 390, 320]) {
      await page.setViewportSize({ width, height: 800 });
      const torn = await page.locator(".head > .mark, .head > nav:not([popover]) a").evaluateAll((all) =>
        (all as HTMLElement[]).flatMap((name) => {
          const words = document.createRange();
          words.selectNodeContents(name);
          const lines = [...words.getClientRects()].filter((box) => box.width > 2);
          // One line and the mark beside the name are less than 40 pixels high.
          return lines.length && Math.max(...lines.map((box) => box.bottom)) - Math.min(...lines.map((box) => box.top)) > 40 ? [name.innerText] : [];
        }),
      );
      const out = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (torn.length || out > 0) found.push(`${lang} ${width}: ${torn.join(", ")} ${out > 0 ? `${out} px too wide` : ""}`);
      // The pages are in the header, or behind its button.
      if ((await pages.isVisible()) === (await menu.isVisible())) found.push(`${lang} ${width}: pages and menu`);
    }
  }
  expect(found).toEqual([]);
  await page.setViewportSize({ width: 1010, height: 800 });
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("loadout-select", { detail: "ru" })));
  await expect(page.locator("html")).toHaveAttribute("lang", "ru");
  await menu.click();
  await expect(page.locator(".menu").getByRole("link", { name: "Редактор" })).toBeVisible();
});

test("two layouts stay large on a small laptop", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 700 });
  await openEditor(page);
  await page.getByRole("button", { name: "Try a second layout" }).click();
  await page.getByRole("button", { name: "Compare" }).click();
  await settle(page, 1500);
  for (const one of await page.locator(".half-view").all()) expect((await one.boundingBox())?.height).toBeGreaterThan(220);
  // Every word of the toolbar has room inside its button.
  expect(await page.locator(".bar .btn").evaluateAll((all) => all.filter((one) => one.scrollWidth > one.clientWidth + 1).map((one) => one.textContent))).toEqual([]);
  await snap(page, "app-small-laptop-compare");
});

for (const [lang, width, height, least] of [
  ["en", 1366, 650, 38],
  // Letters with marks above and below stand in lines of 1.25, not of 1.6. Before that they were 51 pixels large at 1440 × 900.
  ["ar", 1440, 900, 56],
  ["ar", 1366, 650, 27],
  ["ar", 1024, 700, 33],
  ["hi", 1440, 900, 56],
  ["ru", 1024, 700, 24],
  ["de", 1440, 900, 24],
] as const)
  test(`the headline finds room on the wall in ${lang} at ${width} × ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto(`/?lang=${lang}`);
    await page.waitForFunction((wanted) => document.documentElement.lang === wanted, lang);
    await settle(page);
    const above = async () => {
      const [words, sofa] = [await page.locator(".hero-words").boundingBox(), await page.locator('.hero-stage [data-piece="item 2"]').boundingBox()];
      return Boolean(words && sofa && words.y + words.height <= sofa.y + 2);
    };
    expect(await above(), "above the sofa").toBe(true);
    const headline = page.locator(".hero-words h1");
    expect(await headline.evaluate((one) => Number.parseFloat(getComputedStyle(one).fontSize)), "still a headline").toBeGreaterThan(least);
    // Lines that would touch are moved apart later, which makes the words taller.
    await headline.evaluate((one) => {
      one.style.setProperty("--whole-line", "1.7");
      one.dataset.wholeLine = "";
    });
    await expect.poll(above, { message: "above the sofa, with more air between the lines" }).toBe(true);
  });
