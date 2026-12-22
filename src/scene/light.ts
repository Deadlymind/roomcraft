// What colour the light has when the sun stands at a certain height, and what that does to the room.
import { centreOf } from "@/room/geometry";
import { isGlass, leavesOf, onWall, wallLine } from "@/room/openings";
import { type Plan, rectOf } from "@/room/plan";
import { patchesOf, type Sun } from "@/room/sun";
import type { Vec } from "./mat";
import { mostBulbs, mostPatches, mostWindows } from "./shaders";

type Color = Vec;
const between = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const blend = (a: Color, b: Color, part: number): Color => [a[0] + (b[0] - a[0]) * part, a[1] + (b[1] - a[1]) * part, a[2] + (b[2] - a[2]) * part];
const times = (a: Color, by: number): Color => [a[0] * by, a[1] * by, a[2] * by];

export type Light = {
  /** 0 at night, 1 by day. */
  day: number;
  sun: Color;
  ambient: Color;
  sky: Color;
  skyLow: Color;
  skyTop: Color;
  /** How far the lamps are turned up. */
  lamps: number;
};

/** All colours are linear. The night is green, as if seen through a bottle. */
export function lightAt(altitude: number, lamps: boolean): Light {
  const day = between(-9, 7, altitude);
  const high = between(0, 22, altitude);
  return {
    day,
    sun: times(blend([1.25, 0.5, 0.16], [1, 0.86, 0.6], between(0, 28, altitude)), between(-0.5, 7, altitude) * 1.6),
    ambient: blend([0.017, 0.046, 0.037], blend([0.86, 0.68, 0.62], [0.94, 0.89, 0.86], between(2, 20, altitude)), day),
    sky: times(blend([1, 0.72, 0.6], [0.93, 1, 1.02], between(0, 20, altitude)), day * 1.5),
    skyLow: blend([0.03, 0.09, 0.085], blend([1, 0.5, 0.28], [1, 0.93, 0.78], high), day),
    skyTop: blend([0.006, 0.026, 0.03], blend([0.6, 0.58, 0.58], [0.6, 0.83, 0.9], high), day),
    lamps: lamps ? 1 - between(-3, 7, altitude) : 0,
  };
}

/** How bright a wall in the back of the room is, from 0 to 1. Lettering on it changes sides by this. */
export function wallBrightness(altitude: number): number {
  const { ambient } = lightAt(altitude, false);
  return Math.min(1, ambient[1] * 0.78);
}

/** The openings, sunny patches and lamps of a plan, packed for the shader. */
export function packLight(plan: Plan, sun: Sun) {
  const windows = plan.openings.filter((one) => isGlass(one.kind)).slice(0, mostWindows);
  const a: number[] = [];
  const b: number[] = [];
  const c: number[] = [];
  for (const one of windows) {
    const [x, y] = onWall(plan, one.side, one.at, 0);
    const { along, inward } = wallLine(plan, one.side);
    a.push(x, y, one.sill, one.w);
    b.push(along[0], along[1], -inward[0], -inward[1]);
    c.push(one.h, leavesOf(one), one.kind === "Window" ? 5 : 9, 0);
  }
  const patches = patchesOf(plan, sun.toward)
    .sort((one, two) => two.area - one.area)
    .slice(0, mostPatches);
  const lamps = plan.items.filter((one) => one.kind === "Floor lamp" || one.kind === "Hanging lamp").slice(0, mostBulbs);
  // A room without a lamp of its own has a plain light on the ceiling, or it would be black at night.
  const plain = !lamps.length;
  return {
    windows: windows.length,
    a: new Float32Array(a),
    b: new Float32Array(b),
    c: new Float32Array(c),
    patches: patches.length,
    patch: new Float32Array(patches.flatMap((one) => [...centreOf(one.points), one.area])),
    bulbs: plain ? 1 : lamps.length,
    bulbA: new Float32Array(
      plain ? [plan.w / 2, plan.d / 2, plan.h - 14, 1000] : lamps.flatMap((one) => {
        const r = rectOf(one);
        const hangs = one.kind === "Hanging lamp";
        return [r.x + r.w / 2, r.y + r.d / 2, hangs ? Math.max(20, plan.h - one.h) + 12 : one.h - 15, one.w / 2];
      }),
    ),
    bulbB: new Float32Array(plain ? [0, 15] : lamps.flatMap((one) => (one.kind === "Hanging lamp" ? [1, 14] : [0, 15]))),
  };
}
