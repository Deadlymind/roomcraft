import { describe, expect, it } from "vitest";
import { areaOf, centreOf, common, cornersOf, cut, distance, hull, leftover, meets, type Point } from "./geometry";

const square: Point[] = cornersOf({ x: 0, y: 0, w: 10, d: 10 });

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
