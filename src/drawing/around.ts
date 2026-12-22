// The space around the walls of a plan: doors that open outwards need some of it, and so do the dimension lines.
import { leavesOf } from "@/room/openings";
import { type Shell, type Side, sides, wallDepth } from "@/room/plan";

/**
 * Which dimension lines a drawing has.
 *   all     the whole room above and on the left, the selected piece below and on the right
 *   some    only below and on the right: the selected piece, or the whole room while nothing is selected
 *   none    no lines
 */
export type Measures = "all" | "some" | "none";

/** For each wall, pixels from its outside to the dimension line, and to the edge of the drawing. */
export type Around = Record<Side, { line: number; margin: number }>;

/** How far leaves that open outwards reach past the outside of each wall, in centimetres. */
export function reachOut(room: Pick<Shell, "openings">): Record<Side, number> {
  const out: Record<Side, number> = { top: 0, right: 0, bottom: 0, left: 0 };
  for (const one of room.openings) {
    const leaves = one.swing === "out" ? leavesOf(one) : 0;
    if (leaves) out[one.side] = Math.max(out[one.side], one.w / leaves - wallDepth);
  }
  return out;
}

/** What a drawing at `scale` pixels for a centimetre needs around it, and never less than `least` pixels. */
export function around(room: Pick<Shell, "openings">, scale: number, measures: Measures, least = 0): Around {
  const reach = reachOut(room);
  const one = (side: Side) => {
    const leaf = reach[side] * scale;
    // Above and on the left the numbers stand outside of their line, on the other two sides between the line and the wall.
    const outside = side === "top" || side === "left";
    if (measures === "none" || (measures === "some" && outside)) return { line: 0, margin: Math.max(least, leaf ? leaf + 3 : 0) };
    const line = outside ? Math.max(24, leaf + 10) : Math.max(27, leaf + 24);
    return { line, margin: line + (outside ? 21 : 8) };
  };
  return Object.fromEntries(sides.map((side) => [side, one(side)])) as Around;
}

/** The largest scale at which the plan and everything around it fit into a frame. */
export function scaleFor(room: Pick<Shell, "w" | "d" | "openings">, width: number, height: number, measures: Measures, least = 0): number {
  let [low, high] = [0.02, 20];
  for (let round = 0; round < 40; round += 1) {
    const middle = (low + high) / 2;
    const { top, right, bottom, left } = around(room, middle, measures, least);
    const wide = (room.w + 2 * wallDepth) * middle + left.margin + right.margin;
    const tall = (room.d + 2 * wallDepth) * middle + top.margin + bottom.margin;
    if (wide <= width && tall <= height) low = middle;
    else high = middle;
  }
  return low;
}
