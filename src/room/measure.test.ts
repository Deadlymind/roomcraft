import { describe, expect, it } from "vitest";
import { beyond, halved, imperial, inch, metric, near, tidy } from "./measure";

describe("lengths", () => {
  it("keep whole centimetres whole and typed inches exact", () => {
    // Seventy-four inches are 187.96 cm, and four pieces of 25 inches fill a wall of 100.
    expect(tidy(74 * inch)).toBe(187.96);
    expect([1, 2, 3, 4].reduce((sum) => tidy(sum + tidy(25 * inch)), 0)).toBe(tidy(100 * inch));
    expect(tidy(180)).toBe(180);
    expect(Object.is(tidy(-0.001), 0)).toBe(true);
  });

  it("go to the nearest line of a ruler", () => {
    expect(near(212.3, 5)).toBe(210);
    // 85 cm are 33.46 inches.
    expect(near(85, inch)).toBe(83.82);
    expect(near(100, imperial.pull)).toBe(101.6);
  });

  it("go on to the next line, also when they stand between two", () => {
    expect(beyond(180, metric.step, 1)).toBe(181);
    expect(beyond(180.4, metric.step, 1)).toBe(181);
    expect(beyond(180.4, metric.step, -1)).toBe(180);
    // From 74 inches to 75 and to 73, and from 180 cm, which are 70.87 inches, to 71 and to 70.
    expect([1, -1].map((way) => beyond(187.96, inch, way))).toEqual([190.5, 185.42]);
    expect([1, -1].map((way) => beyond(180, inch, way))).toEqual([180.34, 177.8]);
  });

  it("are halved so that both halves make the whole again", () => {
    for (const long of [5, -5, 4, 0, 2.54, -7.63, 0.01]) expect(tidy(halved(long, true) + halved(long, false)), String(long)).toBe(long);
    expect(halved(5, true)).toBe(3);
    expect(halved(-5, true)).toBe(-2);
    expect(halved(2.54, true)).toBe(1.27);
  });
});
