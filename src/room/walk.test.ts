import { describe, expect, it } from "vitest";
import { inspect } from "./checks";
import { inch } from "./measure";
import { type Item, type Opening, piece, type Plan, planOf } from "./plan";
import { sample, sampleNames } from "./samples";
import { clearWidth, freeFloor, walk } from "./walk";

const door: Opening = { id: 1, kind: "Door", side: "bottom", at: 20, w: 85, h: 205, sill: 0, hinge: "start", swing: "out" };
const pane: Opening = { id: 2, kind: "Window", side: "top", at: 140, w: 120, h: 125, sill: 90, hinge: "start", swing: "in" };
const room = (items: Item[], more: Partial<Plan> = {}): Plan => ({ ...planOf(sample("Empty")), w: 400, d: 350, openings: [door], ...more, items });
/** A box of any size. */
const box = (id: number, x: number, y: number, w: number, d: number, h = 100): Item => ({ ...piece("Box", id, x, y), w, d, h });

describe("ways between the furniture", () => {
  it("are measured from edge to edge", () => {
    // Two rows of cupboards across the room with 50 cm between them, open at both ends.
    const plan = room([box(1, 80, 100, 240, 50), box(2, 80, 200, 240, 50)]);
    const way = walk(plan).passages.find((one) => typeof one.b !== "string");
    expect(way).toMatchObject({ width: 50, narrow: true });
    expect(way?.from).toEqual([200, 150]);
    expect(way?.to).toEqual([200, 200]);
  });

  it("are wide enough from 60 cm on", () => {
    const at = (gap: number) => walk(room([box(1, 80, 100, 240, 50), box(2, 80, 150 + gap, 240, 50)])).passages.find((one) => typeof one.b !== "string");
    expect(at(clearWidth)?.narrow).toBe(false);
    expect(at(clearWidth - 1)?.narrow).toBe(true);
    // So close together they are simply a pair, and nobody wants to walk there.
    expect(at(12)).toBeUndefined();
  });

  it("don't count behind a sofa in a corner, where nobody walks", () => {
    // 40 cm to the wall behind it, but closed at one end.
    const plan = room([box(1, 0, 40, 300, 90)], { openings: [door] });
    expect(walk(plan).passages.filter((one) => one.b === "top")).toEqual([]);
  });

  it("count along a wall when both ends are open", () => {
    const plan = room([box(1, 100, 45, 200, 100)]);
    expect(walk(plan).passages.find((one) => one.b === "top")).toMatchObject({ width: 45, narrow: true });
  });

  it("are split by what stands in them", () => {
    const plan = room([box(1, 0, 100, 400, 40), box(2, 0, 195, 400, 40), box(3, 180, 140, 40, 55)]);
    expect(walk(plan).passages.filter((one) => one.a.id === 1 && typeof one.b !== "string" && one.b.id === 2)).toEqual([]);
  });

  it("are found from corner to corner", () => {
    const plan = room([box(1, 0, 0, 180, 170), box(2, 210, 210, 190, 140)]);
    const way = walk(plan).passages.find((one) => typeof one.b !== "string");
    expect(way?.width).toBeCloseTo(50, 1);
    expect(way?.narrow).toBe(true);
  });

  it("are measured from the edge of a round table, not from corners that it doesn't have", () => {
    // From corner to corner 49 cm, which would be a warning. From its edge 90 √2 − 55, by hand.
    const plan = room([piece("Round table", 1, 150, 150, 0, { w: 110, d: 110 }), box(2, 295, 295, 105, 55, 200)]);
    const way = walk(plan).passages.find((one) => typeof one.b !== "string");
    expect(way?.width).toBeCloseTo(72.28, 2);
    expect(way?.narrow).toBe(false);
    expect(inspect(plan).checks).toEqual([]);
  });

  it("are wide enough from 24 inches on", () => {
    const at = (gap: number) => walk(room([box(1, 80, 100, 240, 50), box(2, 80, 150 + gap * inch, 240, 50)])).passages.find((one) => typeof one.b !== "string");
    expect(at(24)).toMatchObject({ width: 60.96, narrow: false });
    expect(at(23.5)).toMatchObject({ width: 59.69, narrow: true });
  });

  it("leave legs their room between a sofa and its table, and no more", () => {
    const sofa = piece("Sofa", 1, 90, 0);
    const near = room([sofa, piece("Table", 2, 145, 92 + 40)]);
    expect(walk(near).passages.filter((one) => one.a.id === 1 && typeof one.b !== "string")).toEqual([]);
    expect(inspect(near).checks).toEqual([]);
  });
});

describe("getting there from the door", () => {
  it("finds what is walled in", () => {
    // A row of cupboards from wall to wall with a gap of 40 cm; the bed is behind it.
    const plan = room([piece("Bed", 1, 120, 0), box(2, 40, 230, 360, 40, 200)]);
    const { cutOff } = walk(plan);
    expect(cutOff.map((one) => one.kind)).toEqual(["Bed"]);
    expect(inspect(plan).checks.map((one) => one.kind)).toContain("reach");
  });

  it("is judged from the open floor when there is no door", () => {
    const plan = room([piece("Bed", 1, 120, 0)], { openings: [] });
    expect(walk(plan).cutOff).toEqual([]);
  });

  it("needs the front of a wardrobe, not its back", () => {
    const facingWall = { ...piece("Wardrobe", 1, 100, 40), angle: 180 };
    expect(walk(room([facingWall])).cutOff).toHaveLength(1);
    expect(walk(room([{ ...facingWall, angle: 0 }])).cutOff).toEqual([]);
  });
});

describe("floor that is free", () => {
  it("counts covered floor once and ignores rugs", () => {
    expect(freeFloor(room([]))).toBe(400 * 350);
    expect(freeFloor(room([box(1, 0, 0, 100, 100), box(2, 50, 50, 100, 100), piece("Rug", 3, 150, 200)]))).toBe(400 * 350 - 17_500);
  });

  it("counts a round table as a circle, and as an oval when it is one", () => {
    const table = (w: number, d: number) => freeFloor(room([piece("Round table", 1, 100, 100, 0, { w, d })]));
    expect(Math.abs(400 * 350 - Math.PI * 55 ** 2 - table(110, 110))).toBeLessThan(15);
    expect(Math.abs(400 * 350 - Math.PI * 80 * 45 - table(160, 90))).toBeLessThan(15);
  });
});

describe("what is wrong with a room", () => {
  it.each(sampleNames)("%s has nothing in the way", (name) => {
    expect(inspect(planOf(sample(name))).checks).toEqual([]);
  });

  it("names two pieces in one place, a blocked door and a window that can't open", () => {
    const inward: Opening = { ...door, swing: "in" };
    const plan = room([box(1, 200, 100, 80, 80), box(2, 240, 140, 80, 80), box(3, 60, 300, 40, 40), piece("Wardrobe", 4, 140, 0)], { openings: [inward, pane] });
    const found = inspect(plan).checks;
    expect(found.filter((one) => one.kind === "overlap").map((one) => one.key)).toEqual(["overlap-1-2"]);
    expect(found.filter((one) => one.kind === "door").map((one) => one.a.id)).toEqual([3]);
    expect(found.filter((one) => one.kind === "window").map((one) => one.a.id)).toEqual([4]);
  });

  it("accepts low things under a window and rugs in front of a door", () => {
    const inward: Opening = { ...door, swing: "in" };
    const plan = room([piece("Bench", 1, 140, 0), { ...piece("Rug", 2, 0, 210) }], { openings: [inward, pane] });
    expect(inspect(plan).checks).toEqual([]);
  });

  it("has a key of its own for every finding", () => {
    const plan = room([box(1, 0, 0, 120, 300), box(2, 170, 0, 120, 300), box(3, 330, 0, 70, 120), box(4, 330, 170, 70, 120)]);
    const keys = inspect(plan).checks.map((one) => one.key);
    expect(new Set(keys).size).toBe(keys.length);
  });
});
