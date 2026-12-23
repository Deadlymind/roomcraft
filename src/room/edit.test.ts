import { describe, expect, it } from "vitest";
import { addItem, addLayout, addOpening, changeItem, changeOpening, copyItem, keepLayout, removeItem, removeOpening, resizeItem, resizeOn, resizeRoom, withItems } from "./edit";
import { inch } from "./measure";
import { type Doc, limits, overlaps, piece, planOf, rectOf } from "./plan";
import { sample } from "./samples";

const lounge = sample("Lounge");
const items = (doc: Doc) => planOf(doc).items;

describe("editing a room", () => {
  it("never changes what it is given", () => {
    const before = JSON.stringify(lounge);
    addItem(lounge, "Plant");
    copyItem(lounge, 2);
    removeItem(lounge, 2);
    resizeRoom(lounge, { w: 500 });
    addOpening(lounge, "Window");
    changeOpening(lounge, 1, (one) => ({ ...one, at: 10 }));
    addLayout(lounge);
    expect(JSON.stringify(lounge)).toBe(before);
  });

  it("adds a piece where it is in nobody's way", () => {
    const made = addItem(lounge, "Side table", { name: "Record player" });
    const added = made && items(made.doc).find((one) => one.id === made.id);
    expect(added).toMatchObject({ kind: "Side table", name: "Record player" });
    expect(items(lounge).some((one) => added && overlaps(one, added))).toBe(false);
  });

  it("stops at 80 pieces", () => {
    const full = withItems(lounge, Array.from({ length: limits.items }, (_, i) => piece("Chair", i + 1, 0, 0)));
    expect(addItem(full, "Chair")).toBeNull();
    expect(copyItem(full, 1)).toBeNull();
  });

  it("gives back the same room when nothing changed", () => {
    expect(changeItem(lounge, 2, (one) => one)).toBe(lounge);
    expect(changeItem(lounge, 999, (one) => ({ ...one, x: 1 }))).toBe(lounge);
    expect(changeOpening(lounge, 999, (one) => one)).toBe(lounge);
  });

  it("keeps a piece at its wall when its size changes", () => {
    const plan = planOf(lounge);
    const corner = piece("Wardrobe", 50, 0, 0);
    expect(resizeItem(corner, plan, { w: 200 })).toMatchObject({ x: 0, y: 0, w: 200 });
    const right = piece("Wardrobe", 50, plan.w - 150, 100);
    expect(resizeItem(right, plan, { w: 200 }).x).toBe(plan.w - 200);
    const free = piece("Table", 50, 300, 200);
    expect(resizeItem(free, plan, { w: 125 }).x).toBe(290);
  });

  it("moves furniture along with the walls it stands at", () => {
    const start = withItems(sample("Empty"), [piece("Wardrobe", 1, 250, 0), { ...piece("Chair", 2, 0, 298) }, piece("Table", 3, 100, 100)]);
    const next = resizeRoom(start, { w: 460, d: 300 });
    const [wardrobe, chair, table] = items(next);
    expect(rectOf(wardrobe).x + wardrobe.w).toBe(460);
    expect(chair).toMatchObject({ x: 0, y: 248 });
    expect(table).toMatchObject({ x: 100, y: 100 });
  });

  it("fills a wall to the end with pieces in inches", () => {
    // Four of 25 inches along a wall of 100, and the last one stays at its corner when the wall grows.
    const wide = 25 * inch;
    const row = [0, 1, 2, 3].map((index) => ({ ...piece("Shelf", index + 1, Number((index * wide).toFixed(2)), 0), w: wide }));
    const doc = resizeRoom(sample("Empty"), { w: 100 * inch });
    expect(doc.shell.w).toBe(254);
    const full = withItems({ ...doc, shell: { ...doc.shell, openings: [] } }, row);
    for (const a of row) for (const b of row) expect(overlaps(a, b), `${a.id} and ${b.id}`).toBe(false);
    expect(items(resizeRoom(full, { w: 120 * inch }))[3].x).toBe(Number((95 * inch).toFixed(2)));
  });

  it("keeps rooms within their limits and furniture inside", () => {
    const tiny = resizeRoom(lounge, { w: 1, d: 1, h: 1 });
    expect(tiny.shell).toMatchObject({ w: 150, d: 150, h: 200 });
    for (const one of items(tiny)) {
      const r = rectOf(one);
      expect(r.x + r.w).toBeLessThanOrEqual(150);
      expect(r.y + r.d).toBeLessThanOrEqual(150);
      expect(one.h).toBeLessThanOrEqual(200);
    }
    for (const one of tiny.shell.openings) expect(one.sill + one.h).toBeLessThanOrEqual(200);
  });

  it("gives everything back when a room that was made smaller grows again", () => {
    // With a second window in its upper wall, which a narrow room has no space for.
    const start = addOpening(lounge, "Window")?.doc ?? lounge;
    const small = resizeOn(null, start, { w: 160 });
    expect(small.after.shell.openings.length).toBeLessThan(start.shell.openings.length);
    const lower = resizeOn(small, small.after, { h: 210 });
    const wide = resizeOn(lower, lower.after, { w: 720 });
    expect(resizeOn(wide, wide.after, { h: 280 }).after).toEqual(start);
    // Whatever happens in between counts: from there on a new resizing begins.
    const without = removeItem(small.after, 2);
    expect(items(resizeOn(small, without, { w: 720 }).after).some((one) => one.id === 2)).toBe(false);
    expect(resizeOn(null, start, { w: 720 }).after).toBe(start);
  });

  it("moves a window only where there is space for it", () => {
    const twice = addOpening(sample("Empty"), "Window");
    expect(twice).not.toBeNull();
    if (!twice) return;
    const moved = changeOpening(twice.doc, twice.id, (one) => ({ ...one, side: "top", at: 150 }));
    const [first, , second] = moved.shell.openings;
    expect(second.side).toBe("top");
    expect(second.at + second.w <= first.at || second.at >= first.at + first.w).toBe(true);
    expect(removeOpening(moved, twice.id).shell.openings).toHaveLength(2);
  });

  it("tries things in a second layout without touching the first", () => {
    const two = addLayout(lounge);
    expect(two.active).toBe(1);
    const changed = removeItem(two, 2);
    expect(changed.layouts[0]).toHaveLength(lounge.layouts[0].length);
    expect(changed.layouts[1]).toHaveLength(lounge.layouts[0].length - 1);
    expect(addLayout(changed)).toBe(changed);
    expect(keepLayout(changed, 1)).toMatchObject({ active: 0, layouts: [changed.layouts[1]] });
    expect(keepLayout(lounge, 0)).toBe(lounge);
  });
});
