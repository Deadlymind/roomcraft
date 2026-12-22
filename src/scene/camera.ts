// Where one looks from. Every camera knows how to put a point of the room on the canvas and back.
import { isGlass } from "@/room/openings";
import { type Plan, rectOf, type Shell, type Side, sides } from "@/room/plan";
import { add, invert, lookAt, type Mat4, multiply, perspective, transform, unit, type Vec } from "./mat";

export type Camera = {
  /** From the room to clip space. */
  matrix: Mat4;
  eye: Vec;
  /** Up to which height the upper, right, lower and left wall stand. */
  cuts: [number, number, number, number];
  ceiling: boolean;
  width: number;
  height: number;
};

/** A point on the canvas in CSS pixels, and how far away it is. */
export function project(camera: Camera, point: Vec): [x: number, y: number, far: number] {
  const [x, y, , w] = transform(camera.matrix, point);
  return [((x / w + 1) / 2) * camera.width, ((1 - y / w) / 2) * camera.height, w];
}

/** The point of a level plane under a point of the canvas, or null when it lies behind the horizon. */
export function onLevel(camera: Camera, x: number, y: number, z = 0): readonly [number, number] | null {
  const back = invert(camera.matrix);
  const [px, py, pz, pw] = transform(back, [(x / camera.width) * 2 - 1, 1 - (y / camera.height) * 2, 0.5]);
  const through: Vec = [px / pw, py / pw, pz / pw];
  const { eye } = camera;
  const drop = through[2] - eye[2];
  if (Math.abs(drop) < 1e-6) return null;
  const t = (z - eye[2]) / drop;
  return t > 0 ? [eye[0] + (through[0] - eye[0]) * t, eye[1] + (through[1] - eye[1]) * t] : null;
}

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const outward: Record<Side, readonly [number, number]> = { top: [0, -1], right: [1, 0], bottom: [0, 1], left: [-1, 0] };
/** What is left of a wall that one looks over. */
export const stub = 11;

export type Orbit = { /** Degrees that the viewer walked round the room, from its lower wall to the right. */ yaw: number; /** Degrees above the floor. */ pitch: number; zoom: number };

/**
 * The view that greets one: the upper wall behind the room as on the plan, and of the two side walls
 * the one that has more to show. That is the one with more glass in it and more tall furniture along it.
 */
export function startOrbit(plan: Plan): Orbit {
  const worth = (side: "left" | "right"): number => {
    const glass = plan.openings.filter((one) => one.side === side && isGlass(one.kind)).reduce((sum, one) => sum + one.w * one.h, 0);
    const tall = plan.items
      .filter((one) => one.h >= 125)
      .map((one) => ({ ...rectOf(one), h: one.h }))
      .filter((one) => (side === "left" ? one.x : plan.w - one.x - one.w) < 30)
      .reduce((sum, one) => sum + one.d * one.h, 0);
    return glass + tall * 0.6;
  };
  return { yaw: worth("left") > worth("right") ? 25 : -25, pitch: 30, zoom: 1 };
}

/** Pixels on each side of a picture that the room leaves free, because something else is there. */
export type Free = { top: number; right: number; bottom: number; left: number };
export const nowhere: Free = { top: 0, right: 0, bottom: 0, left: 0 };

/** Looks at the whole room from outside. Walls in the way sink into the floor. */
export function orbitCamera(room: Pick<Shell, "w" | "d" | "h">, { yaw, pitch, zoom }: Orbit, width: number, height: number, space = 0.06, free: Free = nowhere): Camera {
  const fov = 0.42;
  // The part of the picture that the room is to fill
  const [wide, tall] = [Math.max(40, width - free.left - free.right), Math.max(40, height - free.top - free.bottom)];
  const [ya, pa] = [(yaw * Math.PI) / 180, (pitch * Math.PI) / 180];
  const way: Vec = [Math.sin(ya) * Math.cos(pa), Math.cos(ya) * Math.cos(pa), Math.sin(pa)];
  // Walls behind the furniture stand, walls in front of it sink.
  const cuts = sides.map((side) => {
    const facing = outward[side][0] * way[0] + outward[side][1] * way[1];
    return stub + (room.h - stub) * (1 - smooth(-0.12, 0.1, facing));
  }) as Camera["cuts"];
  const corners: Vec[] = [];
  for (const x of [-14, room.w + 14]) for (const y of [-14, room.d + 14]) corners.push([x, y, -18]);
  sides.forEach((side, i) => {
    const [ox, oy] = outward[side];
    for (const s of [-1, 1]) corners.push([room.w / 2 + ox * (room.w / 2 + 14) + oy * s * (room.w / 2 + 14), room.d / 2 + oy * (room.d / 2 + 14) + ox * s * (room.d / 2 + 14), cuts[i]]);
  });
  const middle: Vec = [room.w / 2, room.d / 2, 0];
  const aspect = wide / tall;
  const make = (far: number, target: Vec) => {
    const eye = add(target, way, far);
    return { eye, matrix: multiply(perspective(fov, aspect, far * 0.05, far * 4), lookAt(eye, target, [0, 0, 1])) };
  };
  // Move back and sideways until everything fits: a few rounds are enough.
  let target = middle;
  let far = Math.hypot(room.w, room.d, room.h) * 2.4;
  for (let round = 0; round < 6; round += 1) {
    const { matrix } = make(far, target);
    const seen = corners.map((corner) => transform(matrix, corner)).map(([x, y, , w]) => [x / w, y / w]);
    const [left, right] = [Math.min(...seen.map(([x]) => x)), Math.max(...seen.map(([x]) => x))];
    const [low, high] = [Math.min(...seen.map(([, y]) => y)), Math.max(...seen.map(([, y]) => y))];
    const size = Math.max((right - left) / 2, (high - low) / 2) / (1 - space);
    // Shift the target by what the picture is off centre, measured in the plane of the screen.
    const half = Math.tan(fov / 2) * far;
    const side: Vec = unit([Math.cos(ya), -Math.sin(ya), 0]);
    const up: Vec = [-Math.sin(ya) * Math.sin(pa), -Math.cos(ya) * Math.sin(pa), Math.cos(pa)];
    target = add(add(target, side, ((left + right) / 2) * half * aspect), up, ((low + high) / 2) * half);
    far *= size;
  }
  const { eye, matrix } = make(far / zoom, target);
  // From the free part to the whole picture
  const [sx, sy] = [wide / width, tall / height];
  const [cx, cy] = [((free.left + wide / 2) / width) * 2 - 1, 1 - ((free.top + tall / 2) / height) * 2];
  const onto = new Float32Array([sx, 0, 0, 0, 0, sy, 0, 0, 0, 0, 1, 0, cx, cy, 0, 1]);
  return { eye, matrix: multiply(onto, matrix), cuts, ceiling: false, width, height };
}

/** Looks straight at the upper wall like a section drawing: the wall stays a rectangle and the floor opens towards the viewer. */
export function sectionCamera(room: Pick<Shell, "w" | "d" | "h">, view: { width: number; height: number; /** Pixels for one centimetre on the wall. */ scale: number; /** Where the lower edge of the wall is, in pixels from the top. */ base: number; /** The middle of the wall in pixels from the left. */ middle?: number; /** Height of the eye and its distance from the cut. */ eye: number; away: number }): Camera {
  const { width, height, scale, base, middle = width / 2, eye: z, away } = view;
  const far = away + room.d;
  const f = scale * far;
  const eye: Vec = [room.w / 2, room.d + away, z];
  const horizon = base - scale * z;
  // The picture plane is shifted, not tilted, so upright lines stay upright.
  const [sx, sy] = [(2 * middle) / width - 1, 1 - (2 * horizon) / height];
  const [near, end] = [away * 0.2, far * 3];
  const [za, zb] = [(end + near) / (end - near), (-2 * end * near) / (end - near)];
  // The distance from the eye is eye.y - y.
  const matrix = new Float32Array([(2 * f) / width, 0, 0, 0, -sx, -sy, -za, -1, 0, (2 * f) / height, 0, 0, (-2 * f * eye[0]) / width + sx * eye[1], (-2 * f * z) / height + sy * eye[1], za * eye[1] + zb, eye[1]]);
  return { matrix, eye, cuts: [room.h, room.h, 0, room.h], ceiling: z < room.h, width, height };
}

export type Stand = { x: number; y: number; /** Degrees clockwise from the upper wall. */ turn: number; /** Degrees up. */ tilt: number };
export const eyeHeight = 160;

/** Stands in the room at eye level. */
export function insideCamera(room: Pick<Shell, "h">, { x, y, turn, tilt }: Stand, width: number, height: number): Camera {
  const [a, b] = [(turn * Math.PI) / 180, (tilt * Math.PI) / 180];
  const eye: Vec = [x, y, Math.min(eyeHeight, room.h - 30)];
  const way: Vec = [Math.sin(a) * Math.cos(b), -Math.cos(a) * Math.cos(b), Math.sin(b)];
  const aspect = width / Math.max(1, height);
  // About 80 degrees across on a wide screen, less on a tall one.
  const fov = Math.min(1.25, 2 * Math.atan(Math.tan(0.74) / Math.max(0.75, aspect)));
  return { matrix: multiply(perspective(fov, aspect, 8, 4000), lookAt(eye, add(eye, way), [0, 0, 1])), eye, cuts: [room.h, room.h, room.h, room.h], ceiling: true, width, height };
}
