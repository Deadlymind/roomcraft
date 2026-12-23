// Pieces as flat outlines on the canvas, for the pointer, the focus ring and screen readers.
import { roleOf } from "@/room/catalog";
import { clamp, hull, type Point } from "@/room/geometry";
import { onWall, wallLine } from "@/room/openings";
import { type Item, type Opening, type Plan, rectOf, type Shell, type Side, sides, wallDepth } from "@/room/plan";
import type { Passage } from "@/room/walk";
import { type Camera, onLevel, project } from "./camera";
import { invert, sub, transform, type Vec } from "./mat";
import { solidity } from "./veil";

/** The heights between which a piece hangs or stands. */
function reach(item: Item, room: number): [number, number] {
  return item.kind === "Hanging lamp" ? [Math.max(20, room - item.h), Math.max(20, room - item.h) + 34] : [0, item.h];
}

/** The outline of a piece in pixels, or an empty list when it is behind the viewer. */
export function outlineOf(item: Item, camera: Camera, room: number): Point[] {
  const { x, y, w, d } = rectOf(item);
  const points: Point[] = [];
  for (const z of reach(item, room))
    for (const [a, b] of [
      [x, y],
      [x + w, y],
      [x + w, y + d],
      [x, y + d],
    ]) {
      const [px, py, far] = project(camera, [a, b, z]);
      if (far < 5) return [];
      points.push([px, py]);
    }
  return hull(points);
}

type Way = Pick<Passage, "from" | "to" | "area" | "narrow">;

/** Where the width of a way is written: in its middle, or below its red mark, which has to stay in sight. */
export function labelSpot({ from, to, area, narrow }: Way, camera: Camera): Point | null {
  const [a, b] = [from, to].map((end) => project(camera, [...end, 3]));
  let [x, y] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  if (a[2] < 5 || b[2] < 5 || x < 0 || y < 0 || x > camera.width || y > camera.height) return null;
  const corners = area.map((point) => project(camera, [...point, 3]));
  if (narrow && corners.every(([, , far]) => far > 5)) {
    // The edge of the mark that is nearest to the viewer
    const edges = corners.map((one, i) => [one, corners[(i + 1) % corners.length]]);
    const [p, q] = edges.reduce((best, one) => (one[0][1] + one[1][1] > best[0][1] + best[1][1] ? one : best));
    const slope = Math.abs(q[1] - p[1]) / Math.max(1, Math.abs(q[0] - p[0]));
    x = (p[0] + q[0]) / 2;
    y = (p[1] + q[1]) / 2 + 16 + Math.min(16, slope * 28);
  }
  return [clamp(x, 40, camera.width - 40), clamp(y, 16, camera.height - 16)];
}

/** What a width takes up on the screen. The letters are counted generously, because every language has its own. */
const lineHeight = 29;
const lineWidth = (text: string): number => text.length * 10 + 14;

/**
 * Where all widths are written. Ways cross each other, and then their middles lie close together. The narrowest one is what
 * people look for, so it keeps its place. A wider one moves along its way or by one line, and where that doesn't help either
 * it is left to the plan.
 */
export function labelSpots<T extends Way & { width: number }>(ways: readonly { way: T; text: string }[], camera: Camera): { way: T; text: string; spot: Point }[] {
  const placed: { way: T; text: string; spot: Point }[] = [];
  const over = (text: string, [x, y]: Point) => placed.filter((one) => Math.abs(one.spot[0] - x) < (lineWidth(one.text) + lineWidth(text)) / 2 && Math.abs(one.spot[1] - y) < lineHeight);
  for (const { way, text } of [...ways].sort((a, b) => a.way.width - b.way.width)) {
    const own = labelSpot(way, camera);
    if (!own) continue;
    const covers = over(text, own);
    if (!covers.length) {
      placed.push({ way, text, spot: own });
      continue;
    }
    // The same number stands there already.
    if (covers.some((one) => one.text === text)) continue;
    const [a, b] = [way.from, way.to].map((end) => project(camera, [...end, 3]));
    const along = way.narrow ? [] : [-0.2, 0.2].map((part): Point => [own[0] + (b[0] - a[0]) * part, own[1] + (b[1] - a[1]) * part]);
    const spot = [...along, [own[0], own[1] + lineHeight] as Point, [own[0], own[1] - lineHeight] as Point].find(([x, y]) => y > 15 && y < camera.height - 15 && !over(text, [x, y]).length);
    // A warning is never left out.
    if (spot || way.narrow) placed.push({ way, text, spot: spot ?? own });
  }
  return placed;
}

/** The line of sight through a point of the canvas. */
function sight(camera: Camera, x: number, y: number): Vec {
  const [px, py, pz, pw] = transform(invert(camera.matrix), [(x / camera.width) * 2 - 1, 1 - (y / camera.height) * 2, 0.5]);
  return sub([px / pw, py / pw, pz / pw], camera.eye);
}

/** Where a line of sight meets a piece first. */
function touch(camera: Camera, way: Vec, item: Item, room: number): { far: number; at: Vec } | null {
  const r = rectOf(item);
  const [low, high] = reach(item, room);
  let near = 0;
  let far = Number.POSITIVE_INFINITY;
  for (const [axis, from, to] of [
    [0, r.x, r.x + r.w],
    [1, r.y, r.y + r.d],
    [2, low, high],
  ] as const) {
    if (Math.abs(way[axis]) < 1e-9) {
      if (camera.eye[axis] < from || camera.eye[axis] > to) return null;
      continue;
    }
    const a = (from - camera.eye[axis]) / way[axis];
    const b = (to - camera.eye[axis]) / way[axis];
    near = Math.max(near, Math.min(a, b));
    far = Math.min(far, Math.max(a, b));
  }
  if (near >= far) return null;
  return { far: near, at: [camera.eye[0] + way[0] * near, camera.eye[1] + way[1] * near, camera.eye[2] + way[2] * near] };
}

/** The piece under a point of the canvas and the spot where it is touched. What one looks through comes after what is solid, and what lies on the floor comes last. */
export function pick(plan: Plan, camera: Camera, x: number, y: number, chosen?: number): { item: Item; at: Vec; far: number } | null {
  let best: { item: Item; at: Vec; far: number } | null = null;
  const way = sight(camera, x, y);
  for (const item of plan.items) {
    const hit = touch(camera, way, item, plan.h);
    if (!hit) continue;
    const flat = roleOf(item.kind) === "flat" && item.kind !== "Hanging lamp";
    const clear = item.id !== chosen && solidity(item, plan, camera) < 0.6;
    const rank = hit.far + (flat ? 1e6 : clear ? 1e5 : 0);
    if (!best || rank < best.far) best = { item, at: hit.at, far: rank };
  }
  return best;
}

/** How high the wall stands in which a door or a window is. */
const cutOf = (camera: Camera, opening: Opening): number => camera.cuts[sides.indexOf(opening.side)];
/** Whether enough of a wall stands to see what is in it. */
const stands = (camera: Camera, opening: Opening): boolean => cutOf(camera, opening) > opening.sill + opening.h * 0.5;
/** How far beside a gap in a low wall a pointer may be. */
const slack = 6;

/**
 * The outline of a door or a window on its wall, or an empty list when it cannot be seen. A door in a wall
 * that sank is a gap in what is left of the wall. Once it is chosen, its outline shows how high it is.
 */
export function outlineOfOpening(opening: Opening, room: Shell, camera: Camera, chosen = false): Point[] {
  const cut = cutOf(camera, opening);
  const { at, w, sill, h } = opening;
  const gap = !chosen && !stands(camera, opening);
  if (gap && sill >= cut) return [];
  const top = chosen ? sill + h : Math.min(sill + h, cut);
  const points: Point[] = [];
  for (const out of gap ? [0, -wallDepth] : [0])
    for (const [far, z] of [
      [at, sill],
      [at + w, sill],
      [at + w, top],
      [at, top],
    ]) {
      const [px, py, away] = project(camera, [...onWall(room, opening.side, far, out), z]);
      if (away < 5) return [];
      points.push([px, py]);
    }
  return gap ? hull(points) : points;
}

/** How far along a wall and how high the line of sight through a point of the canvas meets it. */
function onWallAt(camera: Camera, room: Shell, side: Side, x: number, y: number): { along: number; z: number; far: number } | null {
  const way = sight(camera, x, y);
  const { start, along, inward } = wallLine(room, side);
  const toward = way[0] * inward[0] + way[1] * inward[1];
  if (Math.abs(toward) < 1e-9) return null;
  const far = ((start[0] - camera.eye[0]) * inward[0] + (start[1] - camera.eye[1]) * inward[1]) / toward;
  if (far <= 0) return null;
  const [px, py] = [camera.eye[0] + way[0] * far, camera.eye[1] + way[1] * far];
  return { along: (px - start[0]) * along[0] + (py - start[1]) * along[1], z: camera.eye[2] + way[2] * far, far };
}

/** Where the floor under a point of the canvas is as seen from a wall: how far along it, and how far behind its inner face. */
function besideWall(camera: Camera, room: Shell, side: Side, x: number, y: number): { along: number; out: number; far: number } | null {
  const spot = onLevel(camera, x, y);
  if (!spot) return null;
  const { start, along, inward } = wallLine(room, side);
  const [dx, dy] = [spot[0] - start[0], spot[1] - start[1]];
  return { along: dx * along[0] + dy * along[1], out: -(dx * inward[0] + dy * inward[1]), far: Math.hypot(spot[0] - camera.eye[0], spot[1] - camera.eye[1], camera.eye[2]) / Math.hypot(...sight(camera, x, y)) };
}

/** The spot along its wall to which a point of the canvas moves a door or a window: on the wall itself, or on the floor beside it once the wall sank. */
export function alongAt(camera: Camera, room: Shell, opening: Opening, x: number, y: number): number | null {
  return (stands(camera, opening) ? onWallAt(camera, room, opening.side, x, y) : besideWall(camera, room, opening.side, x, y))?.along ?? null;
}

/** The door or window under a point of the canvas, unless something stands in front of it. The chosen one can be taken hold of at its whole outline, wherever nothing solid is behind it. */
export function pickOpening(plan: Plan, camera: Camera, x: number, y: number, chosen?: number): { opening: Opening; along: number; far: number } | null {
  let best: { opening: Opening; along: number; far: number } | null = null;
  for (const opening of plan.openings) {
    const { side, at, w, sill, h } = opening;
    const between = (along: number) => along >= at && along <= at + w;
    const hit = onWallAt(camera, plan, side, x, y);
    const onIt = hit && between(hit.along) && hit.z >= sill && hit.z <= sill + h ? hit.far : 0;
    let far = onIt;
    if (!stands(camera, opening)) {
      const floor = sill < cutOf(camera, opening) ? besideWall(camera, plan, side, x, y) : null;
      const inGap = floor && between(floor.along) && floor.out > -slack && floor.out < wallDepth + slack;
      far = inGap ? floor.far : onIt && opening.id === chosen ? onIt + 1e5 : 0;
    }
    if (far && (!best || far < best.far)) best = { opening, along: alongAt(camera, plan, opening, x, y) ?? at, far };
  }
  return best;
}
