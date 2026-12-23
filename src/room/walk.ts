// Walkways: how wide the ways between the furniture are, and whether one gets everywhere from the door.
//
// Widths are exact: they come from the edges of the pieces. A coarse grid only answers the question
// whether a gap leads anywhere, because the 30 cm behind a sofa in a corner is not a way to walk.
import { catalog, roleOf } from "./catalog";
import { closest, distance, type Foot, leftover, type Point, type Rect } from "./geometry";
import { tidy } from "./measure";
import { isWay, zoneOf } from "./openings";
import { footOf, footprint, type Item, type Plan, rectOf, type Side, sides } from "./plan";

/** What a person needs to walk without turning sideways. */
export const clearWidth = 60;
/** Closer than this, two pieces simply stand together. */
export const together = 25;
/** Enough for the legs between a sofa and the table in front of it. */
const legRoom = 30;

export type Passage = {
  key: string;
  a: Item;
  b: Item | Side;
  width: number;
  /** Where the width is measured, from edge to edge. */
  from: Point;
  to: Point;
  /** The floor between the two. */
  area: Point[];
  narrow: boolean;
};

const step = 5;
type Field = { across: number; down: number; /** Distance from the middle of each cell to the nearest thing, up to `far`. */ clear: Float32Array; at: (x: number, y: number) => number };

function fieldOf(room: Pick<Plan, "w" | "d">, feet: readonly Foot[]): Field {
  const far = 80;
  const across = Math.max(1, Math.floor(room.w / step));
  const down = Math.max(1, Math.floor(room.d / step));
  const clear = new Float32Array(across * down);
  for (let j = 0; j < down; j += 1)
    for (let i = 0; i < across; i += 1) {
      const x = (i + 0.5) * step;
      const y = (j + 0.5) * step;
      clear[j * across + i] = Math.min(far, x, y, room.w - x, room.d - y);
    }
  for (const r of feet) {
    const left = Math.max(0, Math.floor((r.x - far) / step));
    const right = Math.min(across - 1, Math.ceil((r.x + r.w + far) / step));
    const top = Math.max(0, Math.floor((r.y - far) / step));
    const bottom = Math.min(down - 1, Math.ceil((r.y + r.d + far) / step));
    for (let j = top; j <= bottom; j += 1)
      for (let i = left; i <= right; i += 1) {
        const k = j * across + i;
        clear[k] = Math.min(clear[k], distance([(i + 0.5) * step, (j + 0.5) * step], r));
      }
  }
  return {
    across,
    down,
    clear,
    at: (x, y) => {
      const i = Math.floor(x / step);
      const j = Math.floor(y / step);
      return i < 0 || j < 0 || i >= across || j >= down ? -1 : j * across + i;
    },
  };
}

/** Half a person, less what the grid can be off by. */
const standing = clearWidth / 2 - 2.6;

/** Marks every cell that can be reached from the given ones over cells that pass. */
function flood(field: Field, from: readonly number[], pass: (cell: number) => boolean, stop?: (cell: number) => boolean): Uint8Array | true {
  const seen = new Uint8Array(field.clear.length);
  const queue: number[] = [];
  const visit = (cell: number) => {
    if (cell < 0 || seen[cell] || !pass(cell)) return;
    seen[cell] = 1;
    queue.push(cell);
  };
  from.forEach(visit);
  for (let head = 0; head < queue.length; head += 1) {
    const cell = queue[head];
    if (stop?.(cell)) return true;
    const i = cell % field.across;
    if (i > 0) visit(cell - 1);
    if (i < field.across - 1) visit(cell + 1);
    visit(cell - field.across >= 0 ? cell - field.across : -1);
    visit(cell + field.across < field.clear.length ? cell + field.across : -1);
  }
  return seen;
}

/** Cells to stand on that belong to a floor worth walking to, not to a pocket behind an armchair. */
function openFloor(field: Field): { open: Uint8Array; largest: number[] } {
  const open = new Uint8Array(field.clear.length);
  const done = new Uint8Array(field.clear.length);
  let largest: number[] = [];
  for (let cell = 0; cell < field.clear.length; cell += 1) {
    if (done[cell] || field.clear[cell] < standing) continue;
    const part = flood(field, [cell], (one) => field.clear[one] >= standing) as Uint8Array;
    const cells: number[] = [];
    for (let k = 0; k < part.length; k += 1)
      if (part[k]) {
        done[k] = 1;
        cells.push(k);
      }
    if (cells.length >= 24) for (const one of cells) open[one] = 1;
    if (cells.length > largest.length) largest = cells;
  }
  return { open, largest };
}

/** Pairs that belong close together. */
function belongs(a: Item, b: Item, width: number): boolean {
  const roles = [roleOf(a.kind), roleOf(b.kind)];
  const has = (one: string, two: string) => (roles[0] === one && roles[1] === two) || (roles[0] === two && roles[1] === one);
  if (has("chair", "table") || has("beside", "seat") || has("beside", "table") || has("beside", "beside") || has("chair", "chair")) return true;
  if (has("seat", "table")) return width >= legRoom;
  return has("chair", "seat") && (a.kind === "Ottoman" || b.kind === "Ottoman");
}

type Gap = { a: Item; b: Item | Side; width: number; from: Point; to: Point; area: Point[]; /** A step from each end of the gap, and the way through. */ ends: [Point, Point]; way: Point };

const isRound = (item: Item): boolean => Boolean(catalog[item.kind].round);

/** Strips between straight edges that face each other, leaving out what stands in between. */
function strips(plan: Plan, solid: readonly Item[], reach: number): Gap[] {
  const out: Gap[] = [];
  const rects = solid.map(rectOf);
  const add = (a: Item, b: Item | Side, box: Rect, upright: boolean) => {
    // `upright`: the width is measured from left to right and one walks up and down.
    const [from, to] = upright ? [box.y, box.y + box.d] : [box.x, box.x + box.w];
    const taken = rects.flatMap((r, index): [number, number][] => {
      if (solid[index] === a || solid[index] === b) return [];
      const inside = upright ? r.x < box.x + box.w && r.x + r.w > box.x : r.y < box.y + box.d && r.y + r.d > box.y;
      return inside ? [upright ? [r.y, r.y + r.d] : [r.x, r.x + r.w]] : [];
    });
    for (const [low, high] of leftover(from, to, taken)) {
      const middle = (low + high) / 2;
      const r: Rect = upright ? { x: box.x, y: low, w: box.w, d: high - low } : { x: low, y: box.y, w: high - low, d: box.d };
      const across = upright ? box.x + box.w / 2 : box.y + box.d / 2;
      out.push({
        a,
        b,
        width: upright ? box.w : box.d,
        from: upright ? [box.x, middle] : [middle, box.y],
        to: upright ? [box.x + box.w, middle] : [middle, box.y + box.d],
        area: [
          [r.x, r.y],
          [r.x + r.w, r.y],
          [r.x + r.w, r.y + r.d],
          [r.x, r.y + r.d],
        ],
        ends: upright
          ? [
              [across, low],
              [across, high],
            ]
          : [
              [low, across],
              [high, across],
            ],
        way: upright ? [0, 1] : [1, 0],
      });
    }
  };
  solid.forEach((a, i) => {
    if (isRound(a)) return;
    const r = rects[i];
    const walls: [Side, Rect, boolean][] = [
      ["left", { x: 0, y: r.y, w: r.x, d: r.d }, true],
      ["right", { x: r.x + r.w, y: r.y, w: plan.w - r.x - r.w, d: r.d }, true],
      ["top", { x: r.x, y: 0, w: r.w, d: r.y }, false],
      ["bottom", { x: r.x, y: r.y + r.d, w: r.w, d: plan.d - r.y - r.d }, false],
    ];
    for (const [side, box, upright] of walls) {
      const width = upright ? box.w : box.d;
      if (width >= together && width <= reach) add(a, side, box, upright);
    }
    for (let k = i + 1; k < solid.length; k += 1) {
      if (isRound(solid[k])) continue;
      const s = rects[k];
      const y0 = Math.max(r.y, s.y);
      const y1 = Math.min(r.y + r.d, s.y + s.d);
      if (y1 > y0) {
        const [left, right] = r.x < s.x ? [r, s] : [s, r];
        const width = right.x - left.x - left.w;
        if (width >= together && width <= reach) add(a, solid[k], { x: left.x + left.w, y: y0, w: width, d: y1 - y0 }, true);
      }
      const x0 = Math.max(r.x, s.x);
      const x1 = Math.min(r.x + r.w, s.x + s.w);
      if (x1 > x0) {
        const [upper, lower] = r.y < s.y ? [r, s] : [s, r];
        const width = lower.y - upper.y - upper.d;
        if (width >= together && width <= reach) add(a, solid[k], { x: x0, y: upper.y + upper.d, w: x1 - x0, d: width }, false);
      }
    }
  });
  return out;
}

/** Gaps at one spot: from corner to corner, where two pieces miss each other diagonally, and on every side of round ones. */
function spots(plan: Plan, solid: readonly Item[], reach: number): Gap[] {
  const out: Gap[] = [];
  const feet = solid.map(footOf);
  const thick = 100;
  const walls: Record<Side, Rect> = { top: { x: 0, y: -thick, w: plan.w, d: thick }, right: { x: plan.w, y: 0, w: thick, d: plan.d }, bottom: { x: 0, y: plan.d, w: plan.w, d: thick }, left: { x: -thick, y: 0, w: thick, d: plan.d } };
  const pairs = solid.flatMap((a, i): [Item, Item | Side, Foot, Foot][] => [
    ...solid.slice(i + 1).map((b, index): [Item, Item, Foot, Foot] => [a, b, feet[i], feet[i + 1 + index]]),
    ...(isRound(a) ? sides.map((side): [Item, Side, Foot, Foot] => [a, side, feet[i], walls[side]]) : []),
  ]);
  for (const [a, b, r, s] of pairs) {
    const [dx, dy] = [Math.max(s.x - r.x - r.w, r.x - s.x - s.w), Math.max(s.y - r.y - r.d, r.y - s.y - s.d)];
    if (dx > reach || dy > reach) continue;
    const straight = !r.round && !s.round;
    // Straight edges that face each other have their strip already.
    if (straight && (dx < 0 || dy < 0)) continue;
    const [from, to] = closest(r, s);
    const width = Math.hypot(to[0] - from[0], to[1] - from[1]);
    if (width < together || width > (straight ? Math.min(reach, 90) : reach)) continue;
    const way: Point = [-(to[1] - from[1]) / width, (to[0] - from[0]) / width];
    const middle: Point = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
    // Something in between makes two gaps out of one.
    if (feet.some((one, index) => solid[index] !== a && solid[index] !== b && [0.25, 0.5, 0.75].some((part) => distance([from[0] + (to[0] - from[0]) * part, from[1] + (to[1] - from[1]) * part], one) === 0))) continue;
    const half = 7;
    out.push({
      a,
      b,
      width,
      from,
      to,
      area: [
        [from[0] - way[0] * half, from[1] - way[1] * half],
        [to[0] - way[0] * half, to[1] - way[1] * half],
        [to[0] + way[0] * half, to[1] + way[1] * half],
        [from[0] + way[0] * half, from[1] + way[1] * half],
      ],
      ends: [
        [middle[0] - way[0] * half, middle[1] - way[1] * half],
        [middle[0] + way[0] * half, middle[1] + way[1] * half],
      ],
      way,
    });
  }
  return out;
}

export type Walk = {
  passages: Passage[];
  /** Pieces that no way of 60 cm leads to from the door. */
  cutOff: Item[];
  /** Floor that nothing stands on, in square centimetres. */
  free: number;
};

const solidOf = (plan: Plan): Item[] => plan.items.filter((one) => roleOf(one.kind) !== "flat");

/** Into how many upright slices a round piece is cut to measure its floor. */
const slices = 60;

/** Floor that nothing stands on, in square centimetres. Pieces on top of each other count once. */
export function freeFloor(plan: Plan): number {
  const feet = solidOf(plan).map(footOf);
  const xs = [...new Set(feet.flatMap((r) => (r.round ? Array.from({ length: slices + 1 }, (_, i) => r.x + (r.w * i) / slices) : [r.x, r.x + r.w])))].sort((a, b) => a - b);
  let covered = 0;
  for (let i = 0; i + 1 < xs.length; i += 1) {
    const middle = (xs[i] + xs[i + 1]) / 2;
    const here = feet.filter((r) => r.x < middle && r.x + r.w > middle);
    const open = leftover(
      0,
      plan.d,
      here.map((r) => {
        const less = r.round ? (r.d / 2) * (1 - Math.sqrt(1 - ((middle - r.x - r.w / 2) / (r.w / 2)) ** 2)) : 0;
        return [r.y + less, r.y + r.d - less];
      }),
    ).reduce((sum, [a, b]) => sum + b - a, 0);
    covered += (xs[i + 1] - xs[i]) * (plan.d - open);
  }
  return plan.w * plan.d - covered;
}

/** Whether somebody standing on a reached cell can use the piece. */
function served(item: Item, reached: (x: number, y: number) => boolean): boolean {
  const r = rectOf(item);
  const { w, d } = footprint(item);
  const near = 50;
  const sides: Record<number, Rect> = {
    0: { x: r.x, y: r.y + d, w, d: near },
    90: { x: r.x - near, y: r.y, w: near, d },
    180: { x: r.x, y: r.y - near, w, d: near },
    270: { x: r.x + w, y: r.y, w: near, d },
  };
  const usable = catalog[item.kind].visit === "front" ? [sides[item.angle]] : Object.values(sides);
  return usable.some((side) => {
    for (let y = side.y + 2.5; y < side.y + side.d; y += step) for (let x = side.x + 2.5; x < side.x + side.w; x += step) if (reached(x, y)) return true;
    return false;
  });
}

/** All ways up to `reach` centimetres wide, and what cannot be reached. */
export function walk(plan: Plan, reach = 120): Walk {
  const solid = solidOf(plan);
  const field = fieldOf(plan, solid.map(footOf));
  const { open, largest } = openFloor(field);

  const leads = (gap: Gap, end: 0 | 1): boolean => {
    const sign = end ? 1 : -1;
    const need = Math.min(standing, gap.width / 2 - 2.6);
    const [ax, ay] = gap.ends[0];
    const [bx, by] = gap.ends[1];
    const [wx, wy] = gap.way;
    const low = Math.min(ax * wx + ay * wy, bx * wx + by * wy);
    const high = Math.max(ax * wx + ay * wy, bx * wx + by * wy);
    const side = ax * -wy + ay * wx;
    // Nobody walks back through the gap itself.
    const shut = (cell: number) => {
      const x = ((cell % field.across) + 0.5) * step;
      const y = (Math.floor(cell / field.across) + 0.5) * step;
      const along = x * wx + y * wy;
      return along > low && along < high && Math.abs(x * -wy + y * wx - side) <= gap.width / 2 + step;
    };
    const [ex, ey] = gap.ends[end];
    const start: number[] = [];
    for (const out of [2.5, 7.5, 12.5])
      for (let off = -gap.width / 2 + 2.5; off < gap.width / 2; off += step) {
        const cell = field.at(ex + wx * sign * out - wy * off, ey + wy * sign * out + wx * off);
        if (cell >= 0 && !shut(cell)) start.push(cell);
      }
    return (
      flood(
        field,
        start,
        (cell) => field.clear[cell] >= need && !shut(cell),
        (cell) => open[cell] === 1,
      ) === true
    );
  };

  const passages = [...strips(plan, solid, reach), ...spots(plan, solid, reach)]
    .map((gap) => ({ ...gap, width: tidy(gap.width) }))
    .filter((gap) => typeof gap.b === "string" || !belongs(gap.a, gap.b, gap.width))
    .filter((gap) => leads(gap, 0) && leads(gap, 1))
    .map(({ a, b, width, from, to, area }): Passage => ({
      key: `${a.id}-${typeof b === "string" ? b : b.id}-${Math.round(from[0])}-${Math.round(from[1])}`,
      a,
      b,
      width,
      from,
      to,
      area,
      narrow: width < clearWidth,
    }))
    .sort((one, two) => one.width - two.width);

  // From the doors; a room without one is judged from its largest free floor.
  const doors = plan.openings.filter((one) => isWay(one.kind)).map((one) => zoneOf(one, plan, 55));
  const entries: number[] = [];
  for (const zone of doors)
    for (let y = zone.y + 2.5; y < zone.y + zone.d; y += step)
      for (let x = zone.x + 2.5; x < zone.x + zone.w; x += step) {
        const cell = field.at(x, y);
        if (cell >= 0) entries.push(cell);
      }
  const reached = flood(field, doors.length ? entries : largest, (cell) => field.clear[cell] >= standing) as Uint8Array;
  const cutOff = plan.items.filter((one) => catalog[one.kind].visit && !served(one, (x, y) => reached[field.at(x, y)] === 1));
  return { passages, cutOff, free: freeFloor(plan) };
}
