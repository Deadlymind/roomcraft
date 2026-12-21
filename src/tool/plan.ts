import { clamp } from "./util";

export const catalog = {
  Sofa: [215, 92, 80, "#557f70"],
  Armchair: [85, 86, 78, "#d68b5e"],
  Desk: [135, 65, 74, "#b27d53"],
  Chair: [46, 50, 92, "#36565e"],
  Table: [105, 55, 44, "#ba8855"],
  Bed: [155, 200, 86, "#89acae"],
  Nightstand: [45, 45, 48, "#996b49"],
  Shelf: [120, 32, 170, "#dbb27f"],
  Wardrobe: [145, 62, 210, "#af9479"],
  Rug: [200, 140, 2, "#e8c3a2"],
  Plant: [45, 45, 90, "#507a5c"],
  Console: [155, 40, 55, "#d09d70"],
  Ottoman: [60, 60, 48, "#ba725e"],
  Bench: [132, 42, 46, "#67838c"],
  Kitchen: [200, 60, 90, "#d6d4cb"],
  Bath: [80, 170, 57, "#ffffff"],
} as const;
export type Name = keyof typeof catalog;
export type Item = {
  id: number;
  kind: Name;
  x: number;
  y: number;
  w: number;
  d: number;
  h: number;
  angle: number;
  color: string;
};
export type Plan = {
  w: number;
  d: number;
  floor: string;
  wall: string;
  items: Item[];
};
export const names = Object.keys(catalog) as Name[];
export function piece(
  kind: Name,
  id: number,
  x: number,
  y: number,
  angle = 0,
): Item {
  const [w, d, h, color] = catalog[kind];
  return { kind, id, x, y, w, d, h, color, angle };
}
export function sample(room = "Lounge"): Plan {
  const main: Plan = {
    w: 540,
    d: 410,
    floor: "#e8cba8",
    wall: "#fbf7ef",
    items: [],
  };
  if (room === "Lounge")
    main.items = [
      { ...piece("Rug", 1, 103, 76), w: 301, d: 214, color: "#f0e2ce" },
      piece("Sofa", 2, 145, 20),
      piece("Table", 3, 195, 162),
      piece("Armchair", 4, 360, 156, 90),
      piece("Plant", 5, 452, 24),
      piece("Shelf", 6, 22, 14),
      piece("Console", 7, 165, 350, 180),
      piece("Ottoman", 8, 71, 223),
      piece("Plant", 9, 12, 334),
    ];
  if (room === "Bedroom")
    main.items = [
      { ...piece("Rug", 1, 120, 134), w: 290, d: 160 },
      piece("Bed", 2, 189, 10),
      piece("Nightstand", 3, 128, 18),
      piece("Nightstand", 4, 360, 18),
      piece("Wardrobe", 5, 3, 74, 270),
      piece("Bench", 6, 200, 227),
      piece("Plant", 7, 463, 26),
      piece("Desk", 8, 384, 333, 180),
      piece("Chair", 9, 427, 275, 0),
    ];
  if (room === "Office")
    main.items = [
      piece("Desk", 1, 40, 30),
      piece("Chair", 2, 83, 105, 180),
      piece("Desk", 3, 324, 30),
      piece("Chair", 4, 365, 105, 180),
      piece("Shelf", 5, 12, 223, 270),
      piece("Plant", 6, 242, 36),
      piece("Sofa", 7, 143, 302, 180),
      piece("Table", 8, 201, 208),
    ];
  return main;
}
export function footprint(item: Item) {
  return item.angle % 180 === 0
    ? { w: item.w, d: item.d }
    : { w: item.d, d: item.w };
}
export function fit(item: Item, room: Pick<Plan, "w" | "d">) {
  const turn = item.angle % 180 !== 0;
  const result = {
    ...item,
    w: clamp(item.w, 10, turn ? room.d : room.w),
    d: clamp(item.d, 10, turn ? room.w : room.d),
    h: clamp(item.h, 1, 260),
  };
  const size = footprint(result);
  return {
    ...result,
    x: clamp(item.x, 0, room.w - size.w),
    y: clamp(item.y, 0, room.d - size.d),
  };
}
export function overlaps(a: Item, b: Item) {
  const one = footprint(a),
    two = footprint(b);
  return (
    a.id !== b.id &&
    a.kind !== "Rug" &&
    b.kind !== "Rug" &&
    a.x < b.x + two.w &&
    a.x + one.w > b.x &&
    a.y < b.y + two.d &&
    a.y + one.d > b.y
  );
}
export function turn(item: Item, room: Plan) {
  const before = footprint(item),
    next = { ...item, angle: (item.angle + 90) % 360 },
    size = footprint(next);
  if (size.w > room.w || size.d > room.d) return item;
  // Pair opposite half-centimetre roundings so four turns don't drift.
  const round = next.angle % 180 ? Math.ceil : Math.floor;
  return fit(
    {
      ...next,
      x: round(item.x + (before.w - size.w) / 2),
      y: round(item.y + (before.d - size.d) / 2),
    },
    room,
  );
}
export function place(room: Plan, kind: Name, copy?: Item) {
  const taken = new Set(room.items.map((i) => i.id));
  let id = Math.max(...taken, 0) + 1;
  if (id > 999999) {
    id = 1;
    while (taken.has(id)) id++;
  }
  const original = copy ? { ...copy, id } : piece(kind, id, 0, 0);
  const rotate =
    !copy &&
    (original.w > room.w || original.d > room.d) &&
    original.d <= room.w &&
    original.w <= room.d;
  const candidate = fit(rotate ? { ...original, angle: 90 } : original, room);
  const { w, d } = footprint(candidate);
  const midX = copy ? copy.x : (room.w - w) / 2,
    midY = copy ? copy.y : (room.d - d) / 2;
  let best = Infinity,
    pick = fit(
      { ...candidate, x: Math.round(midX), y: Math.round(midY) },
      room,
    );
  // The closest free position lies at the target, a wall or a piece edge.
  const xs = new Set([0, room.w - w, pick.x]);
  const ys = new Set([0, room.d - d, pick.y]);
  for (const i of room.items) {
    if (i.kind === "Rug" && !copy) continue;
    const f = footprint(i);
    if (i.x >= w) xs.add(i.x - w);
    if (i.x + f.w <= room.w - w) xs.add(i.x + f.w);
    if (i.y >= d) ys.add(i.y - d);
    if (i.y + f.d <= room.d - d) ys.add(i.y + f.d);
  }
  for (const y of ys)
    for (const x of xs) {
      if (copy && x === copy.x && y === copy.y && (w < room.w || d < room.d))
        continue;
      const temp = { ...candidate, x, y },
        dist = (x - midX) ** 2 + (y - midY) ** 2;
      if (dist < best && !room.items.some((i) => overlaps(i, temp))) {
        pick = temp;
        best = dist;
      }
    }
  return pick;
}
const color = (val: unknown) =>
  typeof val === "string" && /^#[\da-f]{6}$/i.test(val);
export function readRoom(raw: string): Plan {
  if (raw.length > 200000) throw Error();
  const r: Plan = JSON.parse(raw.replace(/^\uFEFF/, ""));
  const valid = (n: number, a: number, b: number) =>
    Number.isInteger(n) && n >= a && n <= b;
  if (
    !r ||
    !valid(r.w, 150, 1200) ||
    !valid(r.d, 150, 1200) ||
    !color(r.wall) ||
    !color(r.floor) ||
    !Array.isArray(r.items) ||
    r.items.length > 80
  )
    throw Error();
  const ids = new Set<number>();
  for (const i of r.items) {
    if (
      !i ||
      !names.includes(i.kind) ||
      !color(i.color) ||
      !valid(i.id, 1, 999999) ||
      ids.has(i.id) ||
      ![0, 90, 180, 270].includes(i.angle) ||
      !valid(i.h, 1, 260) ||
      !valid(i.w, 10, 1200) ||
      !valid(i.d, 10, 1200) ||
      !valid(i.x, 0, r.w - footprint(i).w) ||
      !valid(i.y, 0, r.d - footprint(i).d)
    )
      throw Error();
    ids.add(i.id);
  }
  // Only keep fields the editor understands, including on subsequent exports.
  return {
    w: r.w,
    d: r.d,
    floor: r.floor,
    wall: r.wall,
    items: r.items.map(({ id, kind, x, y, w, d, h, angle, color }) => ({
      id,
      kind,
      x,
      y,
      w,
      d,
      h,
      angle,
      color,
    })),
  };
}
