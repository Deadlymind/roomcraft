// A room: its shell, its openings and the pieces in it, and how pieces are moved, turned and placed.
import { catalog, type Kind, roleOf } from "./catalog";
import { clamp, type Foot, meets, type Rect, shares } from "./geometry";
import { type Grid, halved, metric, near, tidy } from "./measure";

export const sides = ["top", "right", "bottom", "left"] as const;
/** A wall, named after where it is on the plan. */
export type Side = (typeof sides)[number];

export const openingKinds = ["Window", "Door", "Glass door", "Doorway"] as const;
export type OpeningKind = (typeof openingKinds)[number];

export type Opening = {
  id: number;
  kind: OpeningKind;
  side: Side;
  /** From the left or upper corner of the wall to the opening. */
  at: number;
  w: number;
  h: number;
  /** Height of the lower edge above the floor. */
  sill: number;
  /** Which end the hinge is on, seen from the corner that `at` is measured from. */
  hinge: "start" | "end";
  swing: "in" | "out" | "none";
};

export type Item = {
  id: number;
  kind: Kind;
  /** What the visitor calls it. Without one it goes by its kind. */
  name?: string;
  /** The corner nearest to the upper left corner of the room. */
  x: number;
  y: number;
  /** Size of the piece itself, before turning. */
  w: number;
  d: number;
  h: number;
  /** 0, 90, 180 or 270, clockwise. At 0 the back is towards the upper wall. */
  angle: number;
  color: string;
  /** Already owned, so it is not on the list of things to buy. */
  have?: boolean;
};

export const patterns = ["herringbone", "boards", "tiles", "plain"] as const;
/** How the floor is laid. */
export type Pattern = (typeof patterns)[number];

export type Shell = { w: number; d: number; h: number; floor: string; pattern: Pattern; wall: string; openings: Opening[] };
/** One room with one layout. Everything that computes or draws takes this. */
export type Plan = Shell & { items: Item[] };

export type Place = { lat: number; lon: number; /** IANA time zone, or "" for plain sun time. */ zone: string };
/** Where the sun comes from: `north` is clockwise from the top of the plan, `day` counts from 1 January. */
export type Sky = { north: number; day: number; place: Place };

/** What the visitor works on: one shell, one sky and one or two layouts of the furniture. */
export type Doc = { title: string; shell: Shell; sky: Sky; layouts: Item[][]; active: number };

export const limits = { side: [150, 1200], height: [200, 400], piece: [10, 1200], items: 80, openings: 12, name: 60, title: 80 } as const;
/** How thick the walls are drawn and how deep the window reveals are. */
export const wallDepth = 14;

export const planOf = (doc: Doc, at = doc.active): Plan => ({ ...doc.shell, items: doc.layouts[at] ?? doc.layouts[0] });

/** The floor a piece covers. */
export function footprint(item: Pick<Item, "w" | "d" | "angle">): { w: number; d: number } {
  return item.angle % 180 === 0 ? { w: item.w, d: item.d } : { w: item.d, d: item.w };
}
export const rectOf = (item: Item): Rect => ({ x: item.x, y: item.y, ...footprint(item) });
/** The same as it really is: an oval for a round table. */
export const footOf = (item: Item): Foot => ({ ...rectOf(item), round: catalog[item.kind].round });

export function piece(kind: Kind, id: number, x: number, y: number, angle = 0, more: Partial<Item> = {}): Item {
  const [w, d, h] = catalog[kind].size;
  return { kind, id, x, y, w, d, h, color: catalog[kind].color, angle, ...more };
}

/** Keeps a piece inside the room. */
export function fit(item: Item, room: Pick<Shell, "w" | "d"> & { h?: number }): Item {
  const turned = item.angle % 180 !== 0;
  const tall = room.h ?? 260;
  const next = {
    ...item,
    w: tidy(clamp(item.w, limits.piece[0], turned ? room.d : room.w)),
    d: tidy(clamp(item.d, limits.piece[0], turned ? room.w : room.d)),
    h: item.kind === "Wall block" ? tall : tidy(clamp(item.h, 1, tall)),
  };
  const size = footprint(next);
  return { ...next, x: tidy(clamp(item.x, 0, room.w - size.w)), y: tidy(clamp(item.y, 0, room.d - size.d)) };
}

/** The strip where the backrest of a chair stands. */
function backOf(item: Item): Rect {
  const r = rectOf(item);
  const deep = 8;
  if (item.angle === 90) return { ...r, x: r.x + r.w - deep, w: deep };
  if (item.angle === 180) return { ...r, y: r.y + r.d - deep, d: deep };
  return item.angle === 270 ? { ...r, w: deep } : { ...r, d: deep };
}

/** A chair pushed under a table is where it belongs, as long as its back stays out. */
function tucked(a: Item, b: Item): boolean {
  const [chair, table] = roleOf(a.kind) === "chair" ? [a, b] : [b, a];
  if (roleOf(chair.kind) !== "chair" || roleOf(table.kind) !== "table" || table.h < 60) return false;
  return chair.kind === "Ottoman" ? chair.h < table.h - 4 : !shares(backOf(chair), footOf(table));
}

/** Whether two pieces are in each other's way. */
export function overlaps(a: Item, b: Item): boolean {
  if (a.id === b.id || roleOf(a.kind) === "flat" || roleOf(b.kind) === "flat") return false;
  return shares(footOf(a), footOf(b)) && !tucked(a, b);
}

/** A quarter turn clockwise around the centre. The same piece comes back when there is no room to turn it. */
export function turn(item: Item, room: Pick<Shell, "w" | "d"> & { h?: number }): Item {
  const before = footprint(item);
  const next = { ...item, angle: (item.angle + 90) % 360 };
  const size = footprint(next);
  if (size.w > room.w || size.d > room.d) return item;
  // Odd halves go one way and come back the other way, so four turns don't drift.
  const up = next.angle % 180 !== 0;
  return fit({ ...next, x: item.x + halved(before.w - size.w, up), y: item.y + halved(before.d - size.d, up) }, room);
}

export function freeId(list: readonly { id: number }[]): number {
  const taken = new Set(list.map((one) => one.id));
  let id = Math.max(...taken, 0) + 1;
  if (id > 999_999) {
    id = 1;
    while (taken.has(id)) id += 1;
  }
  return id;
}

/** A piece from the catalogue. Whoever measures in inches gets whole ones. */
export function fresh(kind: Kind, id: number, grid: Grid = metric): Item {
  const [w, d, h] = catalog[kind].size.map((side) => near(side, grid.step));
  return piece(kind, id, 0, 0, 0, { w, d, h });
}

type Placing = { /** The piece that this one is a copy of. */ copy?: Item; /** Floor that stays free when that is possible. */ avoid?: readonly Rect[]; grid?: Grid };

/** Finds the free spot nearest to the middle of the room, or nearest to the piece it is a copy of. */
export function place(room: Plan, kind: Kind, { copy, avoid = [], grid = metric }: Placing = {}): Item {
  const id = freeId(room.items);
  const original: Item = copy ? { ...copy, id } : { ...fresh(kind, id, grid), ...(kind === "Wall block" && { color: room.wall }) };
  const sideways = !copy && (original.w > room.w || original.d > room.d) && original.d <= room.w && original.w <= room.d;
  const candidate = fit(sideways ? { ...original, angle: 90 } : original, room);
  const { w, d } = footprint(candidate);
  const wantX = copy ? copy.x : (room.w - w) / 2;
  const wantY = copy ? copy.y : (room.d - d) / 2;
  const fallback = fit(copy ? { ...candidate, x: wantX, y: wantY } : { ...candidate, x: near(wantX, grid.fine), y: near(wantY, grid.fine) }, room);
  const flat = roleOf(kind) === "flat";
  const search = (zones: readonly Rect[]): Item | undefined => {
    // The closest free position lies at the target, at a wall or at the edge of something.
    const xs = new Set([0, room.w - w, fallback.x]);
    const ys = new Set([0, room.d - d, fallback.y]);
    for (const r of [...room.items.filter((one) => copy || roleOf(one.kind) !== "flat").map(rectOf), ...zones]) {
      if (r.x >= w) xs.add(r.x - w);
      if (r.x + r.w <= room.w - w) xs.add(r.x + r.w);
      if (r.y >= d) ys.add(r.y - d);
      if (r.y + r.d <= room.d - d) ys.add(r.y + r.d);
    }
    let best = Number.POSITIVE_INFINITY;
    let found: Item | undefined;
    for (const y of ys)
      for (const x of xs) {
        if (copy && x === copy.x && y === copy.y && (w < room.w || d < room.d)) continue;
        const far = (x - wantX) ** 2 + (y - wantY) ** 2;
        if (far >= best) continue;
        const here = { ...candidate, x: tidy(x), y: tidy(y) };
        if (room.items.some((one) => overlaps(one, here))) continue;
        if (!flat && zones.some((zone) => meets(zone, rectOf(here)))) continue;
        found = here;
        best = far;
      }
    return found;
  };
  // Doors stay free when that is possible.
  return (avoid.length ? search(avoid) : undefined) ?? search([]) ?? fallback;
}

/** Where a dragged piece comes to rest: walls and neighbours pull a little, otherwise it steps by 5 cm, or by 2 inches. */
export function settle(item: Item, room: Plan, x: number, y: number, snap: boolean, grid: Grid = metric): Item {
  const free = fit({ ...item, x: near(x, grid.fine), y: near(y, grid.fine) }, room);
  if (!snap) return free;
  const { w, d } = footprint(item);
  const pull = 5;
  const xs = [0, room.w - w];
  const ys = [0, room.d - d];
  if (roleOf(item.kind) !== "flat")
    for (const other of room.items) {
      if (other.id === item.id || roleOf(other.kind) === "flat") continue;
      const r = rectOf(other);
      if (free.y < r.y + r.d + 40 && free.y + d > r.y - 40) xs.push(r.x, r.x + r.w - w, r.x + r.w, r.x - w);
      if (free.x < r.x + r.w + 40 && free.x + w > r.x - 40) ys.push(r.y, r.y + r.d - d, r.y + r.d, r.y - d);
    }
  const nearest = (at: number, list: number[]) => {
    const edge = list.reduce((best, one) => (Math.abs(one - at) < Math.abs(best - at) ? one : best), list[0]);
    return Math.abs(edge - at) <= pull ? edge : near(at, grid.pull);
  };
  return fit({ ...item, x: nearest(free.x, xs), y: nearest(free.y, ys) }, room);
}
