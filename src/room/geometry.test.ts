import { describe, expect, it } from "vitest";
import { areaOf, centreOf, closest, common, cornersOf, cut, distance, type Foot, hull, leftover, meets, type Point, shares } from "./geometry";

const square: Point[] = cornersOf({ x: 0, y: 0, w: 10, d: 10 });
const far = (a: Foot, b: Foot): number => {
  const [[x1, y1], [x2, y2]] = closest(a, b);
  return Math.hypot(x2 - x1, y2 - y1);
};

describe("geometry on the floor", () => {
  it("does not count a shared edge as shared floor", () => {
    const a = { x: 0, y: 0, w: 10, d: 10 };
    expect(meets(a, { x: 10, y: 0, w: 5, d: 5 })).toBe(false);
    expect(meets(a, { x: 9, y: 9, w: 5, d: 5 })).toBe(true);
    expect(common(a, { x: 4, y: 6, w: 20, d: 20 })).toEqual({ x: 4, y: 6, w: 6, d: 4 });
    expect(common(a, { x: 10, y: 0, w: 5, d: 5 })).toBeNull();
  });

  it("measures from a point to the nearest edge", () => {
    const r = { x: 10, y: 10, w: 10, d: 10 };
    expect(distance([15, 15], r)).toBe(0);
    expect(distance([7, 6], r)).toBe(5);
    expect(distance([25, 12], r)).toBe(5);
  });

  it("measures from the edge of a round table, not from its corners", () => {
    const table: Foot = { x: 150, y: 150, w: 110, d: 110, round: true };
    // From the middle to the corner 90 √2, less half of the table.
    expect(far(table, { x: 295, y: 295, w: 100, d: 60 })).toBeCloseTo(90 * Math.SQRT2 - 55, 6);
    expect(far(table, { x: 300, y: 100, w: 50, d: 300 })).toBeCloseTo(40, 6);
    // Two round ones: 500 between their middles, less both halves.
    expect(far({ x: 0, y: 0, w: 100, d: 100, round: true }, { x: 325, y: 425, w: 50, d: 50, round: true })).toBeCloseTo(425, 6);
    expect(distance([205, 205], table)).toBe(0);
    expect(distance([205, 300], table)).toBeCloseTo(40, 6);
  });

  it("measures from an oval along its own slope", () => {
    // At 60° an oval of 160 × 80 has the point (40, 34.64), where it faces (0.2774, 0.9608). A corner 50 further that way is 50 away.
    const oval: Foot = { x: -80, y: -40, w: 160, d: 80, round: true };
    const corner = [40 + 50 * 0.2773501, 34.6410162 + 50 * 0.9607689] as const;
    expect(far(oval, { x: corner[0], y: corner[1], w: 90, d: 40 })).toBeCloseTo(50, 3);
    expect(distance(corner, oval)).toBeCloseTo(50, 3);
  });

  it("knows what stands in the corner that a round piece leaves free", () => {
    const table: Foot = { x: 0, y: 0, w: 100, d: 100, round: true };
    expect(meets(table, { x: 90, y: 90, w: 30, d: 30 })).toBe(true);
    expect(shares(table, { x: 90, y: 90, w: 30, d: 30 })).toBe(false);
    expect(shares(table, { x: 80, y: 80, w: 30, d: 30 })).toBe(true);
    expect(shares(table, { x: 40, y: 40, w: 10, d: 10 })).toBe(true);
    // Side by side they only touch.
    expect(shares(table, { x: 100, y: 0, w: 100, d: 100, round: true })).toBe(false);
  });

  it("cuts a shape with another, whichever way round either of them runs", () => {
    const shape: Point[] = [
      [5, -5],
      [20, 5],
      [5, 15],
    ];
    const once = cut(shape, square);
    expect(areaOf(once)).toBeCloseTo(areaOf(cut([...shape].reverse(), square)), 6);
    expect(areaOf(once)).toBeCloseTo(areaOf(cut(shape, [...square].reverse())), 6);
    for (const [x, y] of once) {
      expect(x).toBeGreaterThanOrEqual(-1e-9);
      expect(x).toBeLessThanOrEqual(10 + 1e-9);
      expect(y).toBeGreaterThanOrEqual(-1e-9);
      expect(y).toBeLessThanOrEqual(10 + 1e-9);
    }
    expect(cut(square, square)).toHaveLength(4);
    expect(cut([[20, 20], [30, 20], [30, 30]], square)).toEqual([]);
  });

  it("finds the middle of a shape and the outline around points", () => {
    expect(centreOf(square)).toEqual([5, 5]);
    expect(hull([...square, [5, 5], [5, 0], [2, 7]])).toHaveLength(4);
  });

  it("says what is left of a stretch when parts of it are taken", () => {
    expect(leftover(0, 100, [[20, 30], [25, 40], [90, 120]])).toEqual([
      [0, 20],
      [40, 90],
    ]);
    expect(leftover(0, 10, [[-5, 20]])).toEqual([]);
  });
});
