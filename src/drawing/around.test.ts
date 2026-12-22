import { describe, expect, it } from "vitest";
import { type Opening, type Shell, wallDepth } from "@/room/plan";
import { around, reachOut, scaleFor } from "./around";

const door: Opening = { id: 1, kind: "Door", side: "right", at: 40, w: 90, h: 205, sill: 0, hinge: "start", swing: "out" };
const shell = (openings: Opening[]): Shell => ({ w: 500, d: 300, h: 260, floor: "#d9a878", pattern: "boards", wall: "#ffffff", openings });

describe("the space around a plan", () => {
  it("leaves room for leaves that open outwards, and only for those", () => {
    expect(reachOut(shell([door]))).toEqual({ top: 0, right: 90 - wallDepth, bottom: 0, left: 0 });
    expect(reachOut(shell([{ ...door, swing: "in" }])).right).toBe(0);
    // Two leaves are half as wide each.
    expect(reachOut(shell([{ ...door, kind: "Glass door", w: 160 }])).right).toBe(80 - wallDepth);
    expect(reachOut(shell([{ ...door, kind: "Doorway" }])).right).toBe(0);
  });

  it("keeps the dimension line clear of an open leaf at every scale", () => {
    const room = shell([door]);
    for (const scale of [0.2, 0.6, 1, 2.5])
      for (const measures of ["all", "some"] as const) {
        const { right } = around(room, scale, measures);
        expect(right.line).toBeGreaterThan(reachOut(room).right * scale + 18);
        expect(right.margin).toBeGreaterThan(right.line);
      }
  });

  it("has lines on all four sides, on two, or on none", () => {
    const lines = (measures: "all" | "some" | "none") => Object.values(around(shell([]), 1, measures)).filter(({ line }) => line > 0).length;
    expect([lines("all"), lines("some"), lines("none")]).toEqual([4, 2, 0]);
    expect(around(shell([]), 1, "none", 9).top.margin).toBe(9);
  });

  it("gives the largest scale that still fits", () => {
    for (const room of [shell([]), shell([door])])
      for (const [width, height] of [
        [400, 300],
        [300, 700],
        [1400, 380],
      ] as const) {
        const scale = scaleFor(room, width, height, "all");
        const size = (at: number) => {
          const { top, right, bottom, left } = around(room, at, "all");
          return [(room.w + 2 * wallDepth) * at + left.margin + right.margin, (room.d + 2 * wallDepth) * at + top.margin + bottom.margin];
        };
        const [wide, tall] = size(scale);
        expect(wide).toBeLessThanOrEqual(width + 0.01);
        expect(tall).toBeLessThanOrEqual(height + 0.01);
        const [wider, taller] = size(scale * 1.01);
        expect(wider > width || taller > height).toBe(true);
      }
  });
});
