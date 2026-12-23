import { describe, expect, it } from "vitest";
import { catalog, kinds } from "./catalog";
import { imperial, inch } from "./measure";
import { fit, footprint, fresh, type Item, limits, overlaps, piece, place, planOf, type Plan, rectOf, settle, turn } from "./plan";
import { sample, sampleNames } from "./samples";

const empty = (more: Partial<Plan> = {}): Plan => ({ ...planOf(sample("Empty")), ...more });

describe("the furniture", () => {
  it("has sizes that a room file accepts", () => {
    for (const kind of kinds) {
      const { size, color } = catalog[kind];
      for (const side of size.slice(0, 2)) {
        expect(side, kind).toBeGreaterThanOrEqual(limits.piece[0]);
        expect(side, kind).toBeLessThanOrEqual(limits.piece[1]);
      }
      expect(color, kind).toMatch(/^#[\da-f]{6}$/);
    }
  });
});

describe("the rooms to start from", () => {
  it.each(sampleNames)("%s keeps its furniture inside and apart", (name) => {
    const plan = planOf(sample(name));
    for (const item of plan.items) {
      const r = rectOf(item);
      expect(r.x, item.kind).toBeGreaterThanOrEqual(0);
      expect(r.y, item.kind).toBeGreaterThanOrEqual(0);
      expect(r.x + r.w, item.kind).toBeLessThanOrEqual(plan.w);
      expect(r.y + r.d, item.kind).toBeLessThanOrEqual(plan.d);
    }
    for (const a of plan.items) for (const b of plan.items) expect(overlaps(a, b), `${a.kind} and ${b.kind}`).toBe(false);
  });
});

describe("moving and turning", () => {
  it("turns around the middle and stays in the room", () => {
    const plan = planOf(sample("Lounge"));
    const sofa = plan.items[1];
    const turned = turn(sofa, plan);
    expect(footprint(turned)).toEqual({ w: sofa.d, d: sofa.w });
    expect(fit({ ...sofa, x: 3000 }, plan).x).toBe(plan.w - sofa.w);
  });

  it("is back in place after four turns, also with an odd size", () => {
    const sofa = piece("Sofa", 1, 120, 130);
    let now = sofa;
    for (let i = 0; i < 4; i += 1) now = turn(now, empty());
    expect(now).toEqual(sofa);
  });

  it("does not turn what is longer than the room is deep", () => {
    const room = empty({ w: 400, d: 160 });
    const sofa = piece("Sofa", 1, 10, 10);
    expect(turn(sofa, room)).toBe(sofa);
  });

  it("gives a wall block the height of the room", () => {
    expect(fit(piece("Wall block", 1, 0, 0), empty({ h: 300 })).h).toBe(300);
  });

  it("pulls a dragged piece to walls and neighbours, and otherwise steps by 5 cm", () => {
    const sofa = piece("Sofa", 1, 0, 0);
    const room = empty({ items: [sofa] });
    const lamp = piece("Floor lamp", 2, 200, 200);
    expect(settle(lamp, room, 4, 197, true)).toMatchObject({ x: 0, y: 195 });
    // Beside the sofa: its right edge is at 215.
    expect(settle(lamp, room, 218, 48, true).x).toBe(215);
    expect(settle(lamp, room, 218, 48, false)).toMatchObject({ x: 218, y: 48 });
  });

  it("steps by two inches where people measure in inches", () => {
    const lamp = piece("Floor lamp", 2, 200, 200);
    // 203 cm are 79.9 inches and 151 cm are 59.4, so it goes to 80 and to 60, or to the next half inch where nothing pulls.
    expect(settle(lamp, empty(), 203, 151, true, imperial)).toMatchObject({ x: 203.2, y: 152.4 });
    expect(settle(lamp, empty(), 203, 151, false, imperial)).toMatchObject({ x: 203.2, y: 151.13 });
    // A wall pulls as before.
    expect(settle(lamp, empty(), 3, 151, true, imperial).x).toBe(0);
  });

  it("lets things stand close to a round table, whose corners are not there", () => {
    const table = piece("Round table", 1, 100, 100, 0, { w: 100, d: 100 });
    const box = (x: number, y: number) => ({ ...piece("Box", 2, x, y), w: 30, d: 30 });
    // Its middle is at 150, its edge 50 away: the corner of the box is 56.6 away, then 42.4.
    expect(overlaps(table, box(190, 190))).toBe(false);
    expect(overlaps(table, box(180, 180))).toBe(true);
  });

  it("does not take two edges for a collision that only decimals keep apart", () => {
    const wardrobe = { ...piece("Wardrobe", 1, 0, 0), w: 25 * inch };
    expect(overlaps(wardrobe, { ...piece("Desk", 2, 63.5, 0) })).toBe(false);
    expect(overlaps(wardrobe, { ...piece("Desk", 2, 63.47, 0) })).toBe(false);
    expect(overlaps(wardrobe, { ...piece("Desk", 2, 63.4, 0) })).toBe(true);
  });

  it("lets chairs slide under a table until the back touches it", () => {
    const table = piece("Dining table", 1, 100, 100);
    const chair = piece("Chair", 2, 150, 62);
    expect(overlaps(table, chair)).toBe(false);
    expect(overlaps(table, { ...chair, y: 98 })).toBe(true);
    // Turned round it would have its back in the table.
    expect(overlaps(table, { ...chair, angle: 180 })).toBe(true);
    expect(overlaps(piece("Table", 1, 100, 100), chair)).toBe(true);
  });
});

describe("finding a free spot", () => {
  it("keeps away from everything that stands in the room", () => {
    const plan = planOf(sample("Lounge"));
    const table = place(plan, "Table");
    expect(plan.items.some((one) => overlaps(table, one))).toBe(false);
  });

  it("uses narrow spaces that don't start on a full step", () => {
    const room = empty({ w: 153, d: 150, items: [{ ...piece("Desk", 1, 0, 0), w: 107, d: 150 }] });
    const chair = place(room, "Chair");
    expect(chair.x).toBe(107);
    expect(overlaps(room.items[0], chair)).toBe(false);
  });

  it("turns a long piece rather than making it shorter", () => {
    expect(place(empty({ w: 150 }), "Sofa")).toMatchObject({ angle: 90, w: 215, d: 92 });
  });

  it("puts a copy beside the original with a new number", () => {
    const desk: Item = piece("Desk", 999_999, 0, 0);
    const copy = place(empty({ items: [desk] }), "Desk", { copy: desk });
    expect(copy.id).toBe(1);
    expect(overlaps(desk, copy)).toBe(false);
  });

  it("brings pieces in whole inches to whoever measures in them", () => {
    // 215 × 92 × 80 cm are 84.6 × 36.2 × 31.5 inches.
    const { w, d, h } = fresh("Sofa", 1, imperial);
    expect([w, d, h].map((side) => side / inch).map((one) => Number(one.toFixed(3)))).toEqual([85, 36, 31]);
    const sofa = place(empty(), "Sofa", { grid: imperial });
    expect(sofa).toMatchObject({ w: 215.9, d: 91.44 });
    // It stands on a half inch at least.
    for (const at of [sofa.x, sofa.y]) expect(Math.abs((at / inch) * 2 - Math.round((at / inch) * 2))).toBeLessThan(0.02);
  });
});
