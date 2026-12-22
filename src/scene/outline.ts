// Pieces as flat outlines on the canvas, for the pointer, the focus ring and screen readers.
import { roleOf } from "@/room/catalog";
import { hull, type Point } from "@/room/geometry";
import { onWall, wallLine } from "@/room/openings";
import { type Item, type Opening, type Plan, rectOf, type Shell, type Side, sides } from "@/room/plan";
import { type Camera, project } from "./camera";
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

/** Whether enough of a wall stands to see what is in it. */
const stands = (camera: Camera, opening: Opening): boolean => camera.cuts[sides.indexOf(opening.side)] > opening.sill + opening.h * 0.5;

/** The outline of a door or a window on its wall, or an empty list when it cannot be seen. */
export function outlineOfOpening(opening: Opening, room: Shell, camera: Camera): Point[] {
  if (!stands(camera, opening)) return [];
  const top = Math.min(opening.sill + opening.h, camera.cuts[sides.indexOf(opening.side)]);
  const points: Point[] = [];
  for (const [far, z] of [
    [opening.at, opening.sill],
    [opening.at + opening.w, opening.sill],
    [opening.at + opening.w, top],
    [opening.at, top],
  ]) {
    const [px, py, away] = project(camera, [...onWall(room, opening.side, far, 0), z]);
    if (away < 5) return [];
    points.push([px, py]);
  }
  return points;
}

/** How far along a wall and how high the line of sight through a point of the canvas meets it. */
export function onWallAt(camera: Camera, room: Shell, side: Side, x: number, y: number): { along: number; z: number; far: number } | null {
  const way = sight(camera, x, y);
  const { start, along, inward } = wallLine(room, side);
  const toward = way[0] * inward[0] + way[1] * inward[1];
  if (Math.abs(toward) < 1e-9) return null;
  const far = ((start[0] - camera.eye[0]) * inward[0] + (start[1] - camera.eye[1]) * inward[1]) / toward;
  if (far <= 0) return null;
  const [px, py] = [camera.eye[0] + way[0] * far, camera.eye[1] + way[1] * far];
  return { along: (px - start[0]) * along[0] + (py - start[1]) * along[1], z: camera.eye[2] + way[2] * far, far };
}

/** The door or window under a point of the canvas, unless something stands in front of it. */
export function pickOpening(plan: Plan, camera: Camera, x: number, y: number): { opening: Opening; along: number; far: number } | null {
  let best: { opening: Opening; along: number; far: number } | null = null;
  for (const opening of plan.openings) {
    if (!stands(camera, opening)) continue;
    const hit = onWallAt(camera, plan, opening.side, x, y);
    if (!hit || hit.along < opening.at || hit.along > opening.at + opening.w || hit.z < opening.sill || hit.z > opening.sill + opening.h) continue;
    if (!best || hit.far < best.far) best = { opening, along: hit.along, far: hit.far };
  }
  return best;
}
