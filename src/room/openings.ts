// Doors and windows: where they are on the walls, how they swing and the floor they need.
import { clamp, common, distance, type Foot, type Point, type Rect, shares } from "./geometry";
import { type Grid, hair, metric, near, tidy } from "./measure";
import { freeId, limits, type Opening, type OpeningKind, type Shell, type Side, sides } from "./plan";

export const openingSize: Record<OpeningKind, { w: number; h: number; sill: number; swing: Opening["swing"] }> = {
  Window: { w: 120, h: 125, sill: 90, swing: "in" },
  Door: { w: 85, h: 205, sill: 0, swing: "in" },
  "Glass door": { w: 160, h: 215, sill: 0, swing: "out" },
  Doorway: { w: 100, h: 210, sill: 0, swing: "none" },
};
/** How large a new one is. Whoever measures in inches gets whole ones. */
export function newSize(kind: OpeningKind, { step }: Grid): Pick<Opening, "w" | "h" | "sill"> {
  const { w, h, sill } = openingSize[kind];
  return { w: near(w, step), h: near(h, step), sill: near(sill, step) };
}
export const isGlass = (kind: OpeningKind): boolean => kind === "Window" || kind === "Glass door";
/** Something people walk through. */
export const isWay = (kind: OpeningKind): boolean => kind !== "Window";

export const lengthOf = (room: Pick<Shell, "w" | "d">, side: Side): number => (side === "top" || side === "bottom" ? room.w : room.d);

/** The wall as a line: where it starts, which way it runs and which way is into the room. */
export function wallLine(room: Pick<Shell, "w" | "d">, side: Side): { start: Point; along: Point; inward: Point } {
  if (side === "top") return { start: [0, 0], along: [1, 0], inward: [0, 1] };
  if (side === "bottom") return { start: [0, room.d], along: [1, 0], inward: [0, -1] };
  return side === "left" ? { start: [0, 0], along: [0, 1], inward: [1, 0] } : { start: [room.w, 0], along: [0, 1], inward: [-1, 0] };
}

/** A point `far` along the wall and `deep` into the room. Negative depths are inside the wall. */
export function onWall(room: Pick<Shell, "w" | "d">, side: Side, far: number, deep: number): Point {
  const { start, along, inward } = wallLine(room, side);
  return [start[0] + along[0] * far + inward[0] * deep, start[1] + along[1] * far + inward[1] * deep];
}

/** How many leaves or panes an opening of this size has. */
export function leavesOf({ kind, w }: Pick<Opening, "kind" | "w">): number {
  if (kind === "Doorway") return 0;
  if (kind === "Window") return Math.max(1, Math.round(w / 72));
  return w > 115 ? 2 : 1;
}

type Swing = { hinge: Point; radius: number; /** The end of the leaf when closed and when open. */ closed: Point; open: Point; /** The square the quarter circle fills. */ box: Rect };

/** The quarter circles that the leaves need inside the room. Leaves that open outwards need none. */
export function swingsOf(opening: Opening, room: Pick<Shell, "w" | "d">): Swing[] {
  return leavesSwing(opening, room, opening.swing === "in" ? 1 : 0).filter(() => opening.swing === "in");
}

/** The leaves as drawn, inside (1) or outside (-1) the room. */
export function leavesSwing(opening: Opening, room: Pick<Shell, "w" | "d">, way: number): Swing[] {
  const count = leavesOf(opening);
  if (!count || !way) return [];
  const radius = opening.w / count;
  return Array.from({ length: count }, (_, index) => {
    const atStart = count === 1 ? opening.hinge === "start" : index < count / 2;
    const from = opening.at + index * radius;
    const at = atStart ? from : from + radius;
    const other = atStart ? from + radius : from;
    const hinge = onWall(room, opening.side, at, 0);
    const closed = onWall(room, opening.side, other, 0);
    const open = onWall(room, opening.side, at, radius * way);
    const corner = onWall(room, opening.side, other, radius * way);
    const x = Math.min(hinge[0], corner[0]);
    const y = Math.min(hinge[1], corner[1]);
    return { hinge, radius, closed, open, box: { x, y, w: Math.abs(corner[0] - hinge[0]), d: Math.abs(corner[1] - hinge[1]) } };
  });
}

/** Whether something standing on this floor stops the leaf. */
export function hits(swing: Swing, r: Foot): boolean {
  if (r.round) return shares(swing.box, r) && distance(swing.hinge, r) < swing.radius - 0.5;
  const shared = common(swing.box, r);
  return shared !== null && distance(swing.hinge, shared) < swing.radius - 0.5;
}

/** The floor inside the room in front of an opening. */
export function zoneOf(opening: Opening, room: Pick<Shell, "w" | "d">, deep = 60): Rect {
  const a = onWall(room, opening.side, opening.at, 0);
  const b = onWall(room, opening.side, opening.at + opening.w, deep);
  return { x: Math.min(a[0], b[0]), y: Math.min(a[1], b[1]), w: Math.abs(a[0] - b[0]), d: Math.abs(a[1] - b[1]) };
}

/** Floor that new furniture keeps clear: in front of everything one walks through. */
export const keepFree = (room: Shell): Rect[] => room.openings.filter((one) => isWay(one.kind)).map((one) => zoneOf(one, room, one.swing === "in" ? Math.max(60, one.w / Math.max(1, leavesOf(one))) : 60));

const between = 5;
const clash = (a: Opening, b: Opening) => a.id !== b.id && a.side === b.side && a.at < b.at + b.w + between - hair && a.at + a.w + between > b.at + hair;

/** Keeps an opening on its wall and under the ceiling. */
export function fitOpening(opening: Opening, room: Pick<Shell, "w" | "d" | "h">): Opening {
  const w = tidy(clamp(opening.w, 40, lengthOf(room, opening.side)));
  const h = tidy(clamp(opening.h, 30, room.h));
  return { ...opening, w, h, sill: tidy(clamp(opening.sill, 0, room.h - h)), at: tidy(clamp(opening.at, 0, lengthOf(room, opening.side) - w)) };
}

/** The spot nearest to the wanted one where the opening does not run into another, or null when its wall is full. */
export function freeOpening(opening: Opening, room: Shell): Opening | null {
  const wanted = fitOpening(opening, room);
  const others = room.openings.filter((one) => one.id !== wanted.id && one.side === wanted.side);
  const spots = [wanted.at, 0, lengthOf(room, wanted.side) - wanted.w, ...others.flatMap((one) => [one.at - wanted.w - between, one.at + one.w + between])];
  return (
    spots
      .map((at) => ({ ...wanted, at: tidy(at) }))
      .filter((one) => one.at >= 0 && one.at + one.w <= lengthOf(room, one.side) + hair && !others.some((other) => clash(one, other)))
      .sort((a, b) => Math.abs(a.at - wanted.at) - Math.abs(b.at - wanted.at))[0] ?? null
  );
}

/** A new opening on the first wall that has space: windows start at the top, doors at the bottom. */
export function placeOpening(room: Shell, kind: OpeningKind, grid: Grid = metric): Opening | null {
  if (room.openings.length >= limits.openings) return null;
  const order: Side[] = isWay(kind) ? ["bottom", "right", "left", "top"] : ["top", "right", "left", "bottom"];
  const size = newSize(kind, grid);
  for (const side of order) {
    const long = lengthOf(room, side);
    const w = Math.min(size.w, long);
    const found = freeOpening({ id: freeId(room.openings), kind, side, w, h: Math.min(size.h, room.h), sill: size.sill, hinge: "start", swing: openingSize[kind].swing, at: near((long - w) / 2, grid.fine) }, room);
    if (found) return found;
  }
  return null;
}

/** Moves an opening to the wall nearest to a point on the plan. */
export function dragOpening(opening: Opening, room: Shell, [x, y]: Point, grip: number, grid: Grid = metric): Opening {
  const far: Record<Side, number> = { top: Math.abs(y), bottom: Math.abs(room.d - y), left: Math.abs(x), right: Math.abs(room.w - x) };
  // The wall it is on holds it a little, so it does not flip in a corner.
  far[opening.side] -= 18;
  const side = sides.reduce((best, one) => (far[one] < far[best] ? one : best), opening.side);
  const along = side === "top" || side === "bottom" ? x : y;
  return freeOpening({ ...opening, side, at: near(along - grip, grid.pull) }, room) ?? opening;
}
