// The walls, doors and windows of a plan and its dimension lines as paths, in centimetres.
// The drawing on the screen, the picture and the PDF all use these.
import { meets, type Point, type Rect } from "@/room/geometry";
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

type OpeningPaths = {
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

/** The room that a number needs on a line, with a little space around it. Signs take half as much as digits. */
export const widthOf = (text: string, unit: number): number => unit * [...text].reduce((sum, char) => sum + (/[\p{L}\p{N}]/u.test(char) ? 8 : /[\u2066\u2069]/.test(char) ? 0 : 4), 6);
/** Whether a number is longer than its line. Then it moves off it. */
export const isTight = (long: number, text: string, unit: number): boolean => long < widthOf(text, unit);

/**
 * The measures from wall to piece, of the piece, and from piece to wall, as the four points where they meet.
 * Where the number of the piece and the one beside it are both longer than their lines, that of the piece steps
 * aside. Says how far.
 */
export function stepAside(stops: readonly [number, number, number, number], textOf: (long: number) => string, unit: number): number {
  const [before, own, after] = stops.slice(1).map((to, index) => {
    const long = to - stops[index];
    return { middle: to - long / 2, need: widthOf(textOf(long), unit), tight: long > 0.5 && isTight(long, textOf(long), unit) };
  });
  if (!own.tight) return 0;
  const missing = (one: typeof own) => Math.max(0, (one.need + own.need) / 2 - Math.abs(one.middle - own.middle));
  return before.tight ? missing(before) : after.tight ? -missing(after) : 0;
}

export type Measure = { d: string; /** Where the number stands, how it is turned and how large it is. */ x: number; y: number; turn: number; size: number };

/** A dimension line as architects draw it: a thin line, slashes at its ends and the number along it. A `tight` number is a row further away from the line. */
export function measure(from: Point, to: Point, text: string, unit: number, away: 1 | -1 = 1, tight?: boolean): Measure | null {
  const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
  const long = Math.hypot(dx, dy);
  if (long < 0.5) return null;
  let turn = (Math.atan2(dy, dx) * 180) / Math.PI;
  // Numbers are read from below or from the right, never upside down.
  if (turn >= 90) turn -= 180;
  else if (turn < -90) turn += 180;
  const [wx, wy] = [(dx / long) * 4 * unit, (dy / long) * 4 * unit];
  const slash = ([x, y]: Point) => `M${x - wx + wy} ${y - wy - wx}L${x + wx - wy} ${y + wy + wx}`;
  const lift = ((tight ?? isTight(long, text, unit)) ? 15 : 5) * unit;
  const down = away > 0 ? -lift : lift + 9 * unit;
  const angle = (turn * Math.PI) / 180;
  return { d: `M${from[0]} ${from[1]}L${to[0]} ${to[1]}${slash(from)}${slash(to)}`, x: (from[0] + to[0]) / 2 - Math.sin(angle) * down, y: (from[1] + to[1]) / 2 + Math.cos(angle) * down, turn, size: 13 * unit };
}

/**
 * Where the numbers of ways stand that lie close together, from the narrowest way to the widest. The first of two keeps its
 * place, the other goes to the far side of its line or along it. Null when there is no room for it, unless it has to `stay`.
 * `away` and `aside` are those of a dimension line.
 */
export function apart(lines: readonly { from: Point; to: Point; text: string; stay?: boolean }[], unit: number): ({ away: 1 | -1; aside: Point } | null)[] {
  const taken: Rect[] = [];
  return lines.map(({ from, to, text, stay }) => {
    let first: Rect | null = null;
    for (const part of [0, 0.2, -0.2, 0.33, -0.33])
      for (const away of [1, -1] as const) {
        const number = measure(from, to, text, unit, away);
        if (!number) return null;
        const aside: Point = [(to[0] - from[0]) * part, (to[1] - from[1]) * part];
        // The box around the digits, which stand on a line that is turned
        const angle = (number.turn * Math.PI) / 180;
        const [sin, cos] = [Math.abs(Math.sin(angle)), Math.abs(Math.cos(angle))];
        const [long, high] = [widthOf(text, unit) - 3 * unit, number.size * 0.8];
        const [w, d] = [cos * long + sin * high, sin * long + cos * high];
        const rise = number.size * 0.36;
        const box = { x: number.x + aside[0] + Math.sin(angle) * rise - w / 2, y: number.y + aside[1] - Math.cos(angle) * rise - d / 2, w, d };
        first ??= box;
        if (taken.some((one) => meets(one, box))) continue;
        taken.push(box);
        return { away, aside };
      }
    if (!stay || !first) return null;
    taken.push(first);
    return { away: 1, aside: [0, 0] };
  });
}
