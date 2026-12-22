// Pieces as flat outlines on the canvas, for the pointer, the focus ring and screen readers.
import { roleOf } from "@/room/catalog";
import { hull, type Point } from "@/room/geometry";
import { type Item, type Plan, rectOf } from "@/room/plan";
import { type Camera, project } from "./camera";
import { invert, sub, transform, type Vec } from "./mat";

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

/** Where the line of sight through a point of the canvas meets a piece first. */
function touch(camera: Camera, x: number, y: number, item: Item, room: number): { far: number; at: Vec } | null {
  const [px, py, pz, pw] = transform(invert(camera.matrix), [(x / camera.width) * 2 - 1, 1 - (y / camera.height) * 2, 0.5]);
  const way = sub([px / pw, py / pw, pz / pw], camera.eye);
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

/** The piece under a point of the canvas and the spot where it is touched. What lies on the floor comes last. */
export function pick(plan: Plan, camera: Camera, x: number, y: number): { item: Item; at: Vec } | null {
  let best: { item: Item; at: Vec; far: number } | null = null;
  for (const item of plan.items) {
    const hit = touch(camera, x, y, item, plan.h);
    if (!hit) continue;
    const rank = hit.far + (roleOf(item.kind) === "flat" && item.kind !== "Hanging lamp" ? 1e6 : 0);
    if (!best || rank < best.far) best = { item, at: hit.at, far: rank };
  }
  return best;
}
