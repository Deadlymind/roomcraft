// Pieces as line drawings, made from the same parts as the ones in 3D:
// from above for the plan, from the front for the catalogue.
import { catalog, type Kind, roleOf } from "@/room/catalog";
import { hull, type Point, type Rect } from "@/room/geometry";
import { partsOf } from "@/scene/furniture";
import type { Part, Tone } from "@/scene/shapes";

/** A closed shape as an SVG path, with the tone it is filled with. */
export type Shape = { d: string; tone: Tone; bounds: Bounds };
type Bounds = [left: number, top: number, right: number, bottom: number];
type Flat = Shape & { level: number };

const n = (value: number): string => String(Math.round(value * 10) / 10);

function rounded(x: number, y: number, w: number, h: number, radius: number): string {
  const r = Math.min(radius, w / 2, h / 2);
  if (r < 0.4) return `M${n(x)} ${n(y)}h${n(w)}v${n(h)}h${n(-w)}z`;
  const arc = (dx: number, dy: number) => `a${n(r)} ${n(r)} 0 0 1 ${n(dx)} ${n(dy)}`;
  return `M${n(x + r)} ${n(y)}h${n(w - 2 * r)}${arc(r, r)}v${n(h - 2 * r)}${arc(-r, r)}h${n(2 * r - w)}${arc(-r, -r)}v${n(2 * r - h)}${arc(r, -r)}z`;
}
export const ellipse = (x: number, y: number, a: number, b: number): string => `M${n(x - a)} ${n(y)}a${n(a)} ${n(b)} 0 1 0 ${n(2 * a)} 0a${n(a)} ${n(b)} 0 1 0 ${n(-2 * a)} 0z`;
const polygon = (points: readonly Point[]): string => `M${points.map(([x, y]) => `${n(x)} ${n(y)}`).join("L")}z`;
const boundsOf = (points: readonly Point[]): Bounds => [Math.min(...points.map(([x]) => x)), Math.min(...points.map(([, y]) => y)), Math.max(...points.map(([x]) => x)), Math.max(...points.map(([, y]) => y))];

function spun(x: number, y: number, w: number, h: number, degrees: number): Point[] {
  const [s, c] = [Math.sin((degrees * Math.PI) / 180), Math.cos((degrees * Math.PI) / 180)];
  return [
    [-w / 2, -h / 2],
    [w / 2, -h / 2],
    [w / 2, h / 2],
    [-w / 2, h / 2],
  ].map(([a, b]) => [x + w / 2 + a * c - b * s, y + h / 2 + a * s + b * c]);
}

/** A rod seen from a side: a bar, or a disc when it points at the viewer. `toward` is how far it runs that way. */
function tube(a: Point, b: Point, toward: number, r: number, s: number): Point[] {
  const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (long < Math.abs(toward)) {
    const count = Math.max(r, s) > 4 ? 28 : 8;
    const around = ([x, y]: Point, radius: number): Point[] => Array.from({ length: count }, (_, k) => [x + radius * Math.cos((k * 2 * Math.PI) / count), y + radius * Math.sin((k * 2 * Math.PI) / count)]);
    return hull([...around(a, r), ...around(b, s)]);
  }
  const [x, y] = [-(b[1] - a[1]) / long, (b[0] - a[0]) / long];
  return [
    [a[0] + x * r, a[1] + y * r],
    [b[0] + x * s, b[1] + y * s],
    [b[0] - x * s, b[1] - y * s],
    [a[0] - x * r, a[1] - y * r],
  ];
}

/** A leaf seen from any side: a spindle around its rib. */
function spindle(points: readonly Point[], width: number): Point[] {
  const last = points.length - 1;
  const sides = points.map(([x, y], i): [Point, Point] => {
    const [ax, ay] = points[Math.max(0, i - 1)];
    const [bx, by] = points[Math.min(last, i + 1)];
    const long = Math.hypot(bx - ax, by - ay) || 1;
    const half = (width / 2) * Math.sin(Math.PI * (i / last) ** 0.75) + 0.2;
    const [ox, oy] = [(-(by - ay) / long) * half, ((bx - ax) / long) * half];
    return [
      [x + ox, y + oy],
      [x - ox, y - oy],
    ];
  });
  return [...sides.map(([one]) => one), ...sides.map(([, other]) => other).reverse()];
}

function fromAbove(part: Part): Flat {
  const { tone } = part;
  if (part.form === "box") {
    const { x, y, z, w, d, h, round = 0, turn = 0 } = part;
    if (turn) {
      const points = spun(x, y, w, d, turn);
      return { d: polygon(points), tone, bounds: boundsOf(points), level: z + h };
    }
    return { d: rounded(x, y, w, d, round), tone, bounds: [x, y, x + w, y + d], level: z + h };
  }
  if (part.form === "lathe") {
    const a = Math.max(...part.profile.map(([r]) => r));
    const b = a * (part.stretch ?? 1);
    return { d: ellipse(part.x, part.y, a, b), tone, bounds: [part.x - a, part.y - b, part.x + a, part.y + b], level: Math.max(...part.profile.map(([, z]) => z)) };
  }
  if (part.form === "rod") {
    const [a, b] = [part.a, part.b];
    const points = tube([a[0], a[1]], [b[0], b[1]], b[2] - a[2], part.r, part.r2 ?? part.r);
    return { d: polygon(points), tone, bounds: boundsOf(points), level: Math.max(a[2], b[2]) };
  }
  const points = spindle(
    part.points.map(([x, y]) => [x, y]),
    part.width,
  );
  return { d: polygon(points), tone, bounds: boundsOf(points), level: part.points[part.points.length - 1][2] };
}

/** `h` is the height of the piece: in the drawing up is up. */
function fromFront(part: Part, h: number): Flat {
  const { tone } = part;
  if (part.form === "box") {
    const { x, y, z, w, d, h: high, round = 0 } = part;
    return { d: rounded(x, h - z - high, w, high, round), tone, bounds: [x, h - z - high, x + w, h - z], level: y + d };
  }
  if (part.form === "lathe") {
    const points: Point[] = [...part.profile.map(([r, z]): Point => [part.x + r, h - z]), ...[...part.profile].reverse().map(([r, z]): Point => [part.x - r, h - z])];
    const a = Math.max(...part.profile.map(([r]) => r));
    return { d: polygon(points), tone, bounds: boundsOf(points), level: part.y + a * (part.stretch ?? 1) };
  }
  if (part.form === "rod") {
    const points = tube([part.a[0], h - part.a[2]], [part.b[0], h - part.b[2]], part.b[1] - part.a[1], part.r, part.r2 ?? part.r);
    return { d: polygon(points), tone, bounds: boundsOf(points), level: Math.max(part.a[1], part.b[1]) };
  }
  const points = spindle(
    part.points.map(([x, , z]) => [x, h - z]),
    part.width * 0.8,
  );
  return { d: polygon(points), tone, bounds: boundsOf(points), level: part.points[2][1] };
}

const holds = (outer: Bounds, inner: Bounds): boolean => outer[0] <= inner[0] + 0.3 && outer[1] <= inner[1] + 0.3 && outer[2] >= inner[2] - 0.3 && outer[3] >= inner[3] - 0.3;

/** Draws from the farthest to the nearest and leaves out what is covered. */
function stack(shapes: Flat[], solid: (index: number) => boolean): Shape[] {
  const order = shapes.map((shape, index) => ({ shape, index })).sort((a, b) => a.shape.level - b.shape.level || a.index - b.index);
  return order.filter(({ shape }, i) => !order.slice(i + 1).some((over) => solid(over.index) && holds(over.shape.bounds, shape.bounds))).map(({ shape: { d, tone, bounds } }) => ({ d, tone, bounds }));
}

const known = new Map<string, Shape[]>();
const remember = (key: string, make: () => Shape[]): Shape[] => {
  const before = known.get(key);
  if (before) return before;
  if (known.size > 600) known.clear();
  const made = make();
  known.set(key, made);
  return made;
};
const covers = (part: Part): boolean => part.tone !== "glass" && (part.form === "box" || (part.form === "lathe" && part.profile[part.profile.length - 1][0] < 0.1));

const lowest = (part: Part): number => (part.form === "box" ? part.z : part.form === "lathe" ? part.profile[0][1] : part.form === "rod" ? Math.min(part.a[2], part.b[2]) : part.points[0][2]);

/** A piece from above, back edge at the top, in centimetres from its upper left corner. */
export function planSymbol(kind: Kind, w: number, d: number, h: number): Shape[] {
  return remember(`plan ${kind} ${w} ${d} ${h}`, () => {
    if (kind === "Hanging lamp") return [{ d: ellipse(w / 2, d / 2, w / 2, d / 2), tone: "glow", bounds: [0, 0, w, d] }];
    // What lies on a table would only be in the way of its name.
    const parts = partsOf(kind, w, d, h).filter((part) => roleOf(kind) !== "table" || lowest(part) < h - 0.01);
    return stack(parts.map(fromAbove), (index) => covers(parts[index]));
  });
}

/** What a name would be hard to read on: a sink, a hob, a tap, the keys of a piano. From the same corner as the symbol. */
export function detailsOf(kind: Kind, w: number, d: number, h: number): Rect[] {
  const shapes = planSymbol(kind, w, d, h);
  return shapes.flatMap(({ tone, bounds }, index) => {
    const [x, y, right, bottom] = bounds;
    const [wide, deep] = [right - x, bottom - y];
    const busy = tone === "metal" ? Math.max(wide, deep) > 5 : tone === "dark" ? Math.min(wide, deep) > 10 : tone === "white" && kind === "Piano";
    // The foot of a lamp is not seen under its shade.
    const hidden = shapes.slice(index + 1).some((over) => over.tone !== "glass" && holds(over.bounds, bounds));
    return busy && !hidden ? [{ x, y, w: wide, d: deep }] : [];
  });
}

/** A piece from the front, standing on the lower edge of a box of its width and height. */
export function frontSymbol(kind: Kind, w = catalog[kind].size[0], d = catalog[kind].size[1], h = catalog[kind].size[2]): Shape[] {
  return remember(`front ${kind} ${w} ${d} ${h}`, () => {
    // A hanging lamp is shown with a short piece of its cord.
    const parts = partsOf(kind, w, d, h, h);
    return stack(
      parts.map((part) => fromFront(part, h)),
      (index) => covers(parts[index]),
    );
  });
}
