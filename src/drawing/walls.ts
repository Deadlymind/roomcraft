// The walls, doors and windows of a plan and its dimension lines as paths, in centimetres.
// The drawing on the screen, the picture and the PDF all use these.
import type { Point } from "@/room/geometry";
import { isGlass, leavesOf, leavesSwing, lengthOf, onWall } from "@/room/openings";
import { type Opening, type Shell, sides, wallDepth as T } from "@/room/plan";

export const outline = (points: readonly Point[]): string => `M${points.map(([x, y]) => `${x} ${y}`).join("L")}z`;
const line = (a: Point, b: Point): string => `M${a[0]} ${a[1]}L${b[0]} ${b[1]}`;

/** Everything that is cut: the walls without their openings. */
export function wallPath(room: Shell): string {
  return sides
    .map((side) => {
      // The upper and the lower wall own the corners.
      const past = side === "top" || side === "bottom" ? T : 0;
      const cuts = room.openings.filter((one) => one.side === side).sort((a, b) => a.at - b.at);
      const out: string[] = [];
      let from = -past;
      for (const next of [...cuts, null]) {
        const to = next ? next.at : lengthOf(room, side) + past;
        if (to > from) out.push(outline([onWall(room, side, from, 0), onWall(room, side, to, 0), onWall(room, side, to, -T), onWall(room, side, from, -T)]));
        if (next) from = next.at + next.w;
      }
      return out.join("");
    })
    .join("");
}

export type OpeningPaths = {
  /** The hole in the wall. */
  gap: string;
  lines: string;
  /** The way each leaf turns, and the leaf itself when it stands open. */
  leaves: { key: string; arc: string; leaf: string }[];
};

export function openingPaths(opening: Opening, room: Shell): OpeningPaths {
  const { side, at, w, kind, swing } = opening;
  const p = (far: number, deep: number) => onWall(room, side, far, deep);
  const count = leavesOf(opening);
  return {
    gap: outline([p(at, 0), p(at + w, 0), p(at + w, -T), p(at, -T)]),
    lines: isGlass(kind)
      ? `${line(p(at, -T * 0.35), p(at + w, -T * 0.35))}${line(p(at, -T * 0.65), p(at + w, -T * 0.65))}${Array.from({ length: count + 1 }, (_, i) => line(p(at + (i * w) / count, 0), p(at + (i * w) / count, -T))).join("")}`
      : `${line(p(at, 0), p(at + w, 0))}${line(p(at, -T), p(at + w, -T))}`,
    leaves: leavesSwing(opening, room, swing === "in" ? 1 : swing === "out" ? -1 : 0).map(({ hinge, radius, closed, open }) => {
      // The sweep of the arc depends on which way round the leaf turns.
      const sweep = (closed[0] - hinge[0]) * (open[1] - hinge[1]) - (closed[1] - hinge[1]) * (open[0] - hinge[0]) > 0 ? 1 : 0;
      return { key: `${hinge[0]} ${hinge[1]}`, arc: `M${closed[0]} ${closed[1]}A${radius} ${radius} 0 0 ${sweep} ${open[0]} ${open[1]}`, leaf: line(hinge, open) };
    }),
  };
}

export type Measure = { d: string; /** Where the number stands, how it is turned and how large it is. */ x: number; y: number; turn: number; size: number };

/** A dimension line as architects draw it: a thin line, slashes at its ends and the number along it. */
export function measure(from: Point, to: Point, text: string, unit: number, away: 1 | -1 = 1): Measure | null {
  const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
  const long = Math.hypot(dx, dy);
  if (long < 0.5) return null;
  let turn = (Math.atan2(dy, dx) * 180) / Math.PI;
  // Numbers are read from below or from the right, never upside down.
  if (turn >= 90) turn -= 180;
  else if (turn < -90) turn += 180;
  const [wx, wy] = [(dx / long) * 4 * unit, (dy / long) * 4 * unit];
  const slash = ([x, y]: Point) => `M${x - wx + wy} ${y - wy - wx}L${x + wx - wy} ${y + wy + wx}`;
  // A number that is longer than its line moves off it.
  const tight = long / unit < text.length * 8 + 6;
  const lift = (tight ? 15 : 5) * unit;
  const down = away > 0 ? -lift : lift + 9 * unit;
  const angle = (turn * Math.PI) / 180;
  return { d: `M${from[0]} ${from[1]}L${to[0]} ${to[1]}${slash(from)}${slash(to)}`, x: (from[0] + to[0]) / 2 - Math.sin(angle) * down, y: (from[1] + to[1]) / 2 + Math.cos(angle) * down, turn, size: 13 * unit };
}
