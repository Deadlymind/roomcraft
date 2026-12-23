// A plan as a list of marks on paper, in centimetres of the room. The picture and the PDF are both
// drawn from this list, so they can't differ from each other.
import { reachOut } from "@/drawing/around";
import { labelOf } from "@/drawing/labels";
import { isNamed, nameOf, stacked } from "@/drawing/names";
import { ellipse, planSymbol } from "@/drawing/symbols";
import { mark as numberOf, whole } from "@/drawing/units";
import { isTight, measure, openingPaths, outline, wallPath } from "@/drawing/walls";
import type { Kind } from "@/room/catalog";
import type { Point, Rect } from "@/room/geometry";
import { listOf } from "@/room/list";
import { lengthOf } from "@/room/openings";
import { footprint, type Item, type Plan, type Side, wallDepth as T } from "@/room/plan";
import type { Patch } from "@/room/sun";
import { mix, rgb, type Rgb, type Tone, toneOf } from "@/scene/shapes";

export type Mark =
  | { type: "path"; d: string; /** Where the path begins to count from, and its turn in degrees clockwise. */ at?: readonly [x: number, y: number, turn: number]; fill?: string; stroke?: string; width?: number; dash?: readonly number[] }
  | { type: "text"; text: string; x: number; y: number; size: number; turn?: number; bold?: boolean; color: string };

export type Sheet = { /** The drawing with its dimension lines. */ box: Rect; marks: Mark[] };

export const ink = "#14392f";
const paper = "#ffffff";
const light = "#fff3d6";
const fine = "#7f918a";
export const hex = ([r, g, b]: Rgb): string => `#${[r, g, b].map((one) => one.toString(16).padStart(2, "0")).join("")}`;
/** Pale enough to write on. */
const tinted = (tone: Tone, main: Rgb): string => (tone === "cut" ? ink : hex(mix([255, 255, 255], toneOf(tone, main), 0.46)));

type Options = {
  /** Centimetres of the room for one point (or pixel) of the paper. */
  unit: number;
  patches?: readonly Patch[];
  /** Writes the position of each piece on the list beside its name. */
  numbers?: boolean;
};

/** The position on the list that each piece has. Walls have none. */
export function positions(items: readonly Item[]): Map<number, number> {
  return new Map(listOf(items).flatMap((row, index) => row.ids.map((id) => [id, index + 1] as const)));
}

/** The table of the pieces on paper, in points: its head, its lines, how wide it is, and how far it stays from the drawing. */
export const table = { head: 14, line: 14.5, least: 200, most: 300, gap: 24 } as const;
type Column = { /** From the margin where a line of text begins. */ from: number; /** From the upper margin. */ down: number; w: number; lines: number };

/**
 * Where the list of pieces stands on the sheet with the plan: beside the drawing, or in columns below it when all of
 * it finds room there. Without either the list has no column here and gets a page of its own.
 */
export function listColumns(space: { w: number; h: number }, drawn: { w: number; h: number }, count: number): Column[] {
  const { head, line, least, most, gap } = table;
  const beside = space.w - drawn.w - gap;
  if (beside >= least) return [{ from: drawn.w + gap, down: 0, w: Math.min(beside, most), lines: Math.floor((space.h - head) / line) }];
  const down = drawn.h + gap;
  const room = Math.floor((space.h - down - head) / line);
  if (room < 1) return [];
  const many = Math.max(1, Math.ceil(count / room));
  const w = Math.min(most, (space.w - gap * (many - 1)) / many);
  return w < least ? [] : Array.from({ length: many }, (_, index) => ({ from: index * (w + gap), down, w, lines: Math.max(1, Math.ceil(count / many)) }));
}

/** Small pieces full of lines, on which a name is hard to read. */
const crowded: ReadonlySet<Kind> = new Set(["Plant", "Toilet", "Washbasin"]);

export function planSheet(plan: Plan, { unit, patches = [], numbers = false }: Options): Sheet {
  const marks: Mark[] = [];
  const path = (d: string, look: Omit<Extract<Mark, { type: "path" }>, "type" | "d">) => marks.push({ type: "path", d, ...look });
  const floor: Point[] = [
    [0, 0],
    [plan.w, 0],
    [plan.w, plan.d],
    [0, plan.d],
  ];
  path(outline(floor), { fill: paper });
  for (const { points } of patches) path(outline(points), { fill: light });
  path(wallPath(plan), { fill: ink });
  for (const opening of plan.openings) {
    const { gap, lines, leaves } = openingPaths(opening, plan);
    path(gap, { fill: paper });
    path(lines, { stroke: ink, width: 0.6 * unit, dash: opening.kind === "Doorway" ? [5 * unit, 4 * unit] : undefined });
    for (const { arc, leaf } of leaves) {
      path(arc, { stroke: fine, width: 0.5 * unit, dash: opening.kind === "Window" ? [2.4 * unit, 2.4 * unit] : undefined });
      path(leaf, { stroke: ink, width: (opening.kind === "Window" ? 0.8 : 1.8) * unit });
    }
  }

  const list = positions(plan.items);
  const pile = stacked(plan.items);
  for (const [index, item] of pile.entries()) {
    const { w, d } = footprint(item);
    const [mx, my] = [item.x + w / 2, item.y + d / 2];
    const angle = (item.angle * Math.PI) / 180;
    const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
    // The symbol is drawn from its own upper left corner, which turns around the middle of the piece.
    const at = [mx - (cos * item.w) / 2 + (sin * item.d) / 2, my - (sin * item.w) / 2 - (cos * item.d) / 2, item.angle] as const;
    const main = rgb(item.color);
    const lamp = item.kind === "Hanging lamp";
    for (const shape of planSymbol(item.kind, item.w, item.d, item.h))
      path(shape.d, lamp ? { at, stroke: ink, width: 0.7 * unit, dash: [3 * unit, 2.4 * unit] } : { at, fill: tinted(shape.tone, main), stroke: item.kind === "Rug" ? fine : ink, width: 0.45 * unit });

    const number = numbers ? list.get(item.id) : undefined;
    const write = (text: string, x: number, y: number, size: number, turn = 0) => {
      const a = (turn * Math.PI) / 180;
      // Written around its middle: capitals are about 0.72 of the size high.
      marks.push({ type: "text", text, x: x - Math.sin(a) * size * 0.34, y: y + Math.cos(a) * size * 0.34, size, turn, color: ink, bold: numbers });
    };
    if (lamp) {
      // Something usually stands under a lamp, so its number goes beside the circle.
      if (number) {
        const text = whole(number);
        write(text, mx + (w / 2 + 1.5 * unit) * Math.SQRT1_2 + text.length * 2.3 * unit, my - (d / 2 + 1.5 * unit) * Math.SQRT1_2 - 2.9 * unit, 8 * unit);
      }
      continue;
    }
    if ((numbers && !number) || item.kind === "Wall block") continue;
    const above = pile.slice(index + 1);
    const full = number ? `${whole(number)} ${nameOf(item)}` : nameOf(item);
    // With a list beside the drawing a number alone says enough, so no name has to cross a sink.
    const place = isNamed(item) && !(number && crowded.has(item.kind)) ? labelOf(full, item, above, 9 * unit, 5.4 * unit, Boolean(number)) : null;
    if (place) {
      write(full, place.x, place.y, place.size, place.turn);
      continue;
    }
    if (!number) continue;
    const spot = labelOf(whole(number), item, above, 9 * unit, 4 * unit) ?? { x: mx, y: my, size: Math.min(9 * unit, w * 0.8, d * 0.8) };
    // The leaves of a plant would cross its number.
    if (item.kind === "Plant") path(ellipse(spot.x, spot.y, spot.size * 0.8, spot.size * 0.8), { fill: paper });
    write(whole(number), spot.x, spot.y, spot.size);
  }

  const small = unit * 0.72;
  /** Where a number stands: on its line, off it by a row when it is longer than its stretch, or beyond the line when its neighbour is off already. */
  type Where = "on" | "off" | "beyond";
  const dimension = (from: Point, to: Point, where: Where) => {
    const text = numberOf(Math.hypot(to[0] - from[0], to[1] - from[1]));
    const line = measure(from, to, text, small, where === "beyond" ? -1 : 1, where === "off");
    if (!line) return;
    path(line.d, { stroke: ink, width: 0.5 * unit });
    marks.push({ type: "text", text, x: line.x, y: line.y, size: line.size, turn: line.turn, color: ink });
  };
  // Along each wall with an opening a chain of measures, and outside of it the whole length.
  // Both begin where an open leaf ends.
  const reach = reachOut(plan);
  const runsOf = (side: Side): { from: number; to: number; where: Where }[] => {
    const own = plan.openings.filter((one) => one.side === side);
    const stops = [0, ...own.flatMap((one) => [one.at, one.at + one.w]), lengthOf(plan, side)].sort((a, b) => a - b);
    let before: Where = "on";
    return !own.length ? [] : stops.slice(1).flatMap((to, index) => {
      const from = stops[index];
      if (to - from < 0.5) return [];
      const tight = isTight(to - from, numberOf(to - from), small);
      before = !tight ? "on" : before === "off" ? "beyond" : "off";
      return [{ from, to, where: before }];
    });
  };
  const runs: Record<Side, ReturnType<typeof runsOf>> = { top: runsOf("top"), right: runsOf("right"), bottom: runsOf("bottom"), left: runsOf("left") };
  /** The room that numbers need which don't stand on their line. */
  const extra = (side: Side, where: Where) => (runs[side].some((one) => one.where === where) ? 9 * unit : 0);
  // Above and on the left the numbers stand outside of their line, on the other two sides inside.
  const outside = (side: Side) => side === "top" || side === "left";
  const chain = (side: Side) => Math.max(16 * unit, reach[side] && reach[side] + 13 * unit) + (outside(side) ? 0 : extra(side, "off"));
  const outer = (side: Side) => chain(side) + 18 * unit + extra(side, "off");
  for (const side of ["top", "left", "right", "bottom"] as const) {
    const level = side === "top" || side === "bottom";
    const out = (far: number) => (outside(side) ? -T - far : (level ? plan.d : plan.w) + T + far);
    const point = (along: number, far: number): Point => (level ? [along, out(far)] : [out(far), along]);
    const run = (a: number, b: number, far: number, where: Where) => (level ? dimension(point(a, far), point(b, far), where) : dimension(point(b, far), point(a, far), where));
    for (const { from, to, where } of runs[side]) run(from, to, chain(side), where);
    if (outside(side)) run(0, lengthOf(plan, side), outer(side), "on");
  }
  const [left, top] = [T + outer("left") + 16 * unit, T + outer("top") + 16 * unit];
  const far = (side: Side) => T + chain(side) + 8 * unit + extra(side, "beyond");
  return { box: { x: -left, y: -top, w: left + plan.w + far("right"), d: top + plan.d + far("bottom") }, marks };
}
