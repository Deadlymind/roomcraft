// The room itself as triangles: floor, walls with their openings, frames, sills and doors.
import { leavesOf, lengthOf, wallLine } from "@/room/openings";
import { type Opening, type Shell, type Side, sides, wallDepth } from "@/room/plan";
import type { Vec } from "./mat";
import { Builder, type Mesh, mix, type Paint, type Rgb, rgb, surface } from "./shapes";

/** The number under which a wall sinks when one looks over it. */
const wallNumber = (side: Side): number => sides.indexOf(side) + 1;
const slab = 18;
const frameWidth = 5;
/** Ceiling and walls run a little way into each other. Between edges that only touch, dots of whatever is behind shine through. */
const lap = 0.4;
/** The left and the right wall run this far into the other two. In the corner line itself their dark ends would shine through. */
const tuck = 4;

type Frame = {
  /** A point `far` along the wall, `out` from its inner face to the outside, `z` above the floor. */
  at: (far: number, out: number, z: number) => Vec;
  along: Vec;
  outward: Vec;
  wall: number;
};

function frameOf(room: Shell, side: Side): Frame {
  const { start, along, inward } = wallLine(room, side);
  return {
    at: (far, out, z) => [start[0] + along[0] * far - inward[0] * out, start[1] + along[1] * far - inward[1] * out, z],
    along: [along[0], along[1], 0],
    outward: [-inward[0], -inward[1], 0],
    wall: wallNumber(side),
  };
}

const flip = (v: Vec): Vec => [-v[0], -v[1], -v[2]];

/** A block in the coordinates of a wall. */
function wallBlock(builder: Builder, frame: Frame, far: [number, number], out: [number, number], z: [number, number], color: Rgb, wall = frame.wall): void {
  const paint: Paint = { color, kind: surface.plain, wall, base: z[0] };
  const p = (i: 0 | 1, j: 0 | 1, k: 0 | 1) => frame.at(far[i], out[j], z[k]);
  builder.quad(p(0, 0, 0), p(1, 0, 0), p(1, 0, 1), p(0, 0, 1), flip(frame.outward), paint);
  builder.quad(p(0, 1, 0), p(1, 1, 0), p(1, 1, 1), p(0, 1, 1), frame.outward, paint);
  builder.quad(p(0, 0, 0), p(0, 1, 0), p(0, 1, 1), p(0, 0, 1), flip(frame.along), paint);
  builder.quad(p(1, 0, 0), p(1, 1, 0), p(1, 1, 1), p(1, 0, 1), frame.along, paint);
  builder.quad(p(0, 0, 1), p(1, 0, 1), p(1, 1, 1), p(0, 1, 1), [0, 0, 1], paint);
  builder.quad(p(0, 0, 0), p(1, 0, 0), p(1, 1, 0), p(0, 1, 0), [0, 0, -1], paint);
}

/** A face between two upright edges, each with corners of its own from the bottom to the top. */
function strip(builder: Builder, left: readonly Vec[], right: readonly Vec[], normal: Vec, paint: Paint): void {
  const [a, b] = [left, right].map((edge) => edge.map((point) => builder.corner(point, normal, paint)));
  let [i, j] = [0, 0];
  while (i + 1 < a.length || j + 1 < b.length) {
    if (j + 1 === b.length || (i + 1 < a.length && left[i + 1][2] <= right[j + 1][2])) {
      builder.triangle(a[i], b[j], a[i + 1]);
      i += 1;
    } else {
      builder.triangle(a[i], b[j], b[j + 1]);
      j += 1;
    }
  }
}

export type ShellColors = { cut: Rgb; frame: Rgb; trim: Rgb };

function wall(builder: Builder, room: Shell, side: Side, colors: ShellColors, inside: boolean): void {
  const frame = frameOf(room, side);
  const long = lengthOf(room, side);
  const own = rgb(room.wall);
  // The upper and the lower wall own the corners.
  const past = side === "top" || side === "bottom" ? wallDepth : tuck;
  const openings = room.openings.filter((one) => one.side === side).sort((a, b) => a.at - b.at);

  const p = frame.at;
  const paintFrom = (base: number): [inner: Paint, cut: Paint] => {
    const inner: Paint = { color: own, kind: surface.wall, wall: frame.wall, base };
    return [inner, inside ? inner : { color: colors.cut, kind: surface.cut, wall: frame.wall, base }];
  };

  /** Walls begin a little below the floor. */
  const footOf = (low: number) => (low === 0 ? -1 : low);
  /** What is outside, on top and below a stretch of wall between two heights. */
  const back = (from: number, to: number, low: number, high: number) => {
    const [inner, cut] = paintFrom(low);
    const foot = footOf(low);
    builder.quad(p(from, wallDepth, foot), p(to, wallDepth, foot), p(to, wallDepth, high), p(from, wallDepth, high), frame.outward, cut);
    builder.quad(p(from, 0, high), p(to, 0, high), p(to, wallDepth, high), p(from, wallDepth, high), [0, 0, 1], high === room.h ? cut : inner);
    if (low > 0) builder.quad(p(from, 0, low), p(to, 0, low), p(to, wallDepth, low), p(from, wallDepth, low), [0, 0, -1], inner);
  };
  /** The wall above or below an opening. */
  const stretch = (from: number, to: number, low: number, high: number) => {
    if (high - low < 0.01) return;
    const foot = footOf(low);
    builder.quad(p(from, 0, foot), p(to, 0, foot), p(to, 0, high), p(from, 0, high), flip(frame.outward), paintFrom(low)[0]);
    back(from, to, low, high);
  };
  /**
   * The wall between two openings or beside one, as high as the room. Its face has a corner wherever
   * that of its neighbour has one: only faces with the same corners leave no gaps between them.
   */
  const post = (from: number, to: number, before: Opening | null, after: Opening | null) => {
    if (to - from < 0.01) return;
    const edge = (far: number, beside: Opening | null) => [...new Set([-1, ...(beside ? [beside.sill, beside.sill + beside.h] : []), room.h])].map((z) => p(far, 0, z));
    strip(builder, edge(Math.max(from, -tuck), before), edge(Math.min(to, long + tuck), after), flip(frame.outward), paintFrom(0)[0]);
    back(from, to, 0, room.h);
  };

  const [, cutEnd] = paintFrom(0);
  for (const [end, inside, way] of [
    [-past, -tuck, flip(frame.along)],
    [long + past, long + tuck, frame.along],
  ] as const) {
    builder.quad(p(end, 0, 0), p(end, wallDepth, 0), p(end, wallDepth, room.h), p(end, 0, room.h), way, cutEnd);
    // Behind the next wall the paint ends. It shows when that wall sinks.
    if (past > tuck) builder.quad(p(end, 0, 0), p(inside, 0, 0), p(inside, 0, room.h), p(end, 0, room.h), flip(frame.outward), cutEnd);
  }

  let last: Opening | null = null;
  const reached = () => (last ? last.at + last.w : -past);
  for (const one of openings) {
    const [left, right, top] = [one.at, one.at + one.w, one.sill + one.h];
    post(reached(), left, last, one);
    stretch(left, right, 0, one.sill);
    stretch(left, right, top, room.h);
    // The reveal on both sides of the opening
    const [reveal] = paintFrom(one.sill);
    builder.quad(p(left, 0, one.sill), p(left, wallDepth, one.sill), p(left, wallDepth, top), p(left, 0, top), frame.along, reveal);
    builder.quad(p(right, 0, one.sill), p(right, wallDepth, one.sill), p(right, wallDepth, top), p(right, 0, top), flip(frame.along), reveal);
    last = one;
    opening(builder, frame, one, room, colors);
  }
  post(reached(), long + past, last, null);

  // Skirting boards stop at doors.
  let from = 0;
  for (const one of [...openings.filter((opening) => opening.sill < 8), null]) {
    const to = one ? one.at : long;
    if (to - from > 1) wallBlock(builder, frame, [from, to], [-1.3, 0], [0, 7], mix(own, colors.trim, 0.55));
    if (one) from = one.at + one.w;
  }
}

/** Where the two panels of a door begin and end. */
const panels = (top: number): [low: number, high: number][] => [
  [16, Math.min(88, top * 0.42)],
  [Math.min(112, top * 0.54), top - 15],
];
/** The four strips of a rectangular moulding. */
function outline(left: number, right: number, low: number, high: number): [far: [number, number], z: [number, number]][] {
  if (right - left < 8 || high - low < 8) return [];
  const thin = 1.3;
  return [
    [[left, right], [low, low + thin]],
    [[left, right], [high - thin, high]],
    [[left, left + thin], [low, high]],
    [[right - thin, right], [low, high]],
  ];
}

function opening(builder: Builder, frame: Frame, one: Opening, room: Shell, colors: ShellColors): void {
  const { at, w, h, sill, kind } = one;
  const p = frame.at;
  const top = sill + h;
  const own = rgb(room.wall);
  const bar = (far: [number, number], z: [number, number], out: [number, number] = [5, 10]) => wallBlock(builder, frame, far, out, z, colors.frame);

  if (sill < 1) builder.quad(p(at, 0, 0.05), p(at + w, 0, 0.05), p(at + w, wallDepth, 0.05), p(at, wallDepth, 0.05), [0, 0, 1], { color: rgb(room.floor), kind: surface.plain, wall: 0 });

  if (kind === "Window" || kind === "Glass door") {
    const pane: Paint = { color: [255, 255, 255], kind: surface.sky, wall: frame.wall, base: sill };
    builder.quad(p(at, 9, sill), p(at + w, 9, sill), p(at + w, 9, top), p(at, 9, top), flip(frame.outward), pane);
    bar([at, at + frameWidth], [sill, top]);
    bar([at + w - frameWidth, at + w], [sill, top]);
    bar([at, at + w], [top - frameWidth, top]);
    bar([at, at + w], [sill, sill + (kind === "Window" ? frameWidth : 9)]);
    const panes = leavesOf(one);
    for (let i = 1; i < panes; i += 1) bar([at + (i * w) / panes - frameWidth / 2, at + (i * w) / panes + frameWidth / 2], [sill, top]);
    if (sill > 12) wallBlock(builder, frame, [at - 5, at + w + 5], [-5, 5], [sill - 3, sill], colors.trim);
    return;
  }
  // What one sees through a doorway: the next room, in the shade.
  builder.quad(p(at, wallDepth, 0), p(at + w, wallDepth, 0), p(at + w, wallDepth, top), p(at, wallDepth, top), flip(frame.outward), { color: mix(own, colors.cut, 0.42), kind: surface.plain, wall: frame.wall });
  const trim = 6;
  for (const far of [
    [at - trim, at],
    [at + w, at + w + trim],
  ] as [number, number][])
    wallBlock(builder, frame, far, [-1.6, 0], [0, top + trim], colors.trim);
  wallBlock(builder, frame, [at, at + w], [-1.6, 0], [top, top + trim], colors.trim);
  const leafColor = mix(colors.trim, own, 0.3);
  const lineColor = mix(leafColor, colors.cut, 0.2);
  if (kind === "Doorway" || one.swing !== "in") {
    if (kind === "Door") {
      wallBlock(builder, frame, [at, at + w], [6, 10], [0.5, top], leafColor);
      for (const [low, high] of panels(top)) for (const [far, z] of outline(12, w - 12, low, high)) wallBlock(builder, frame, [at + far[0], at + far[1]], [5.6, 6], z, lineColor);
    }
    return;
  }
  // The leaf stands ajar: one sees that it opens inwards, and it hides nothing.
  const count = leavesOf(one);
  const wide = w / count;
  for (let i = 0; i < count; i += 1) {
    const start = count === 1 ? one.hinge === "start" : i < count / 2;
    const hinge = start ? at + i * wide : at + (i + 1) * wide;
    const angle = (24 * Math.PI) / 180;
    const way = start ? 1 : -1;
    const spot = (far: number, thick: number, z: number): Vec => p(hinge + way * (Math.cos(angle) * far + Math.sin(angle) * thick), -(Math.sin(angle) * far - Math.cos(angle) * thick), z);
    const turn = (alongLeaf: number, across: number): Vec => {
      const [a, b] = [way * (Math.cos(angle) * alongLeaf + Math.sin(angle) * across), -(Math.sin(angle) * alongLeaf - Math.cos(angle) * across)];
      return [frame.along[0] * a + frame.outward[0] * b, frame.along[1] * a + frame.outward[1] * b, 0];
    };
    const paint = { color: leafColor, kind: surface.plain, wall: frame.wall };
    const [low, high] = [0.6, top - 0.5];
    // Two panels on either side, drawn as fine mouldings.
    for (const [thick, out] of [
      [-0.3, -1],
      [4.3, 1],
    ])
      for (const [from, to] of panels(top)) for (const [far, z] of outline(12, wide - 12, from, to)) builder.quad(spot(far[0], thick, z[0]), spot(far[1], thick, z[0]), spot(far[1], thick, z[1]), spot(far[0], thick, z[1]), turn(0, out), { color: lineColor, kind: surface.plain, wall: frame.wall, base: z[0] });
    builder.quad(spot(0, 0, low), spot(wide, 0, low), spot(wide, 0, high), spot(0, 0, high), turn(0, -1), paint);
    builder.quad(spot(0, 4, low), spot(wide, 4, low), spot(wide, 4, high), spot(0, 4, high), turn(0, 1), paint);
    builder.quad(spot(wide, 0, low), spot(wide, 4, low), spot(wide, 4, high), spot(wide, 0, high), turn(1, 0), paint);
    builder.quad(spot(0, 0, high), spot(wide, 0, high), spot(wide, 4, high), spot(0, 4, high), [0, 0, 1], paint);
    for (const [thick, out] of [
      [-3.4, -1],
      [4, 1],
    ]) {
      const knob: Paint = { color: colors.cut, kind: surface.plain, wall: frame.wall, base: 101 };
      builder.quad(spot(wide - 14, thick, 101), spot(wide - 5, thick, 101), spot(wide - 5, thick, 103.4), spot(wide - 14, thick, 103.4), turn(0, out), knob);
      builder.quad(spot(wide - 14, thick, 103.4), spot(wide - 5, thick, 103.4), spot(wide - 5, thick + 3.4, 103.4), spot(wide - 14, thick + 3.4, 103.4), [0, 0, 1], knob);
    }
  }
}

/** Floor and walls. Whoever stands inside sees no wall cut open, so there the cuts have the colour of the wall and can't shine through the corners. */
export function buildShell(room: Shell, colors: ShellColors, inside = false): Mesh {
  const builder = new Builder();
  const { w, d } = room;
  const under = 1;
  builder.quad([-under, -under, 0], [w + under, -under, 0], [w + under, d + under, 0], [-under, d + under, 0], [0, 0, 1], { color: rgb(room.floor), kind: surface.floor });
  // The floor is a slab, so the room stands on something.
  const paint = { color: colors.cut, kind: surface.cut };
  const [a, b, c, e] = [-wallDepth, -wallDepth, w + wallDepth, d + wallDepth];
  builder.quad([a, e, -slab], [c, e, -slab], [c, e, 0], [a, e, 0], [0, 1, 0], paint);
  builder.quad([a, b, -slab], [c, b, -slab], [c, b, 0], [a, b, 0], [0, -1, 0], paint);
  builder.quad([a, b, -slab], [a, e, -slab], [a, e, 0], [a, b, 0], [-1, 0, 0], paint);
  builder.quad([c, b, -slab], [c, e, -slab], [c, e, 0], [c, b, 0], [1, 0, 0], paint);
  for (const side of sides) wall(builder, room, side, colors, inside);
  return builder.done();
}

export function buildCeiling(room: Shell): Mesh {
  const builder = new Builder();
  const { w, d } = room;
  const [past, h] = [1, room.h - lap];
  builder.quad([-past, -past, h], [w + past, -past, h], [w + past, d + past, h], [-past, d + past, h], [0, 0, -1], { color: mix(rgb(room.wall), [255, 255, 255], 0.35), kind: surface.wall });
  return builder.done();
}

/** Marks lying on the floor, such as a way that is too narrow. */
export function buildMarks(areas: readonly (readonly (readonly [number, number])[])[], color: Rgb): Mesh {
  const builder = new Builder();
  const z = 2.6;
  for (const area of areas) {
    const ids = area.map(([x, y]) => builder.corner([x, y, z], [0, 0, 1], { color, kind: surface.mark }));
    for (let i = 1; i + 1 < ids.length; i += 1) builder.triangle(ids[0], ids[i], ids[i + 1]);
  }
  return builder.done();
}
