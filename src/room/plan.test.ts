import { describe, expect, it } from "vitest";
import { catalog, kinds } from "./catalog";
import { rectOf } from "./plan";
import { fit, footprint, type Item, limits, overlaps, piece, place, planOf, type Plan, settle, turn } from "./plan";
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
    const copy = place(empty({ items: [desk] }), "Desk", desk);
    expect(copy.id).toBe(1);
    expect(overlaps(desk, copy)).toBe(false);
  });
});
