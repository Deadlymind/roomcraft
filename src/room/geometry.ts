// Plain geometry on the floor, in centimetres. x runs to the right of the plan, y towards its lower edge.
import { hair } from "./measure";

export type Point = readonly [x: number, y: number];
export type Rect = { x: number; y: number; w: number; d: number };
/** The floor under a piece: a rectangle, or the oval that fills it. */
export type Foot = Rect & { round?: boolean };

export const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));

/** Whether two rectangles share floor, not only an edge. */
export const meets = (a: Rect, b: Rect): boolean => a.x < b.x + b.w - hair && a.x + a.w > b.x + hair && a.y < b.y + b.d - hair && a.y + a.d > b.y + hair;

/** The floor two rectangles share, or null. */
export function common(a: Rect, b: Rect): Rect | null {
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  const w = Math.min(a.x + a.w, b.x + b.w) - x;
  const d = Math.min(a.y + a.d, b.y + b.d) - y;
  return w > 0 && d > 0 ? { x, y, w, d } : null;
}

/** The point of an oval's edge that is nearest to a point outside of it, both seen from its middle (Chatfield). For a circle the first round is exact. */
function onEdge([px, py]: Point, a: number, b: number): Point {
  const [x, y] = [Math.abs(px), Math.abs(py)];
  let [tx, ty] = [Math.SQRT1_2, Math.SQRT1_2];
  for (let i = 0; i < 4; i += 1) {
    const [ex, ey] = [((a * a - b * b) * tx ** 3) / a, ((b * b - a * a) * ty ** 3) / b];
    const [rx, ry, qx, qy] = [a * tx - ex, b * ty - ey, x - ex, y - ey];
    const part = Math.hypot(rx, ry) / (Math.hypot(qx, qy) || 1);
    [tx, ty] = [clamp((qx * part + ex) / a, 0, 1), clamp((qy * part + ey) / b, 0, 1)];
    const long = Math.hypot(tx, ty) || 1;
    [tx, ty] = [tx / long, ty / long];
  }
  return [Math.sign(px) * a * tx, Math.sign(py) * b * ty];
}

/** The point of a footprint nearest to a point. One that lies inside stays where it is. */
function nearestIn(foot: Foot, [x, y]: Point): Point {
  if (!foot.round) return [clamp(x, foot.x, foot.x + foot.w), clamp(y, foot.y, foot.y + foot.d)];
  const [a, b] = [foot.w / 2, foot.d / 2];
  const [mx, my] = [foot.x + a, foot.y + b];
  if (((x - mx) / a) ** 2 + ((y - my) / b) ** 2 <= 1) return [x, y];
  const [ex, ey] = onEdge([x - mx, y - my], a, b);
  return [mx + ex, my + ey];
}

/** How far a point is from a footprint; 0 inside. */
export function distance(point: Point, foot: Foot): number {
  const [x, y] = nearestIn(foot, point);
  return Math.hypot(point[0] - x, point[1] - y);
}

/** The shortest line from one footprint to another. Going back and forth between the two finds it. */
export function closest(a: Foot, b: Foot): [Point, Point] {
  let from: Point = [a.x + a.w / 2, a.y + a.d / 2];
  let to = nearestIn(b, from);
  for (let i = 0; i < 24; i += 1) {
    from = nearestIn(a, to);
    to = nearestIn(b, from);
  }
  return [from, to];
}

/** Whether two footprints share floor. */
export function shares(a: Foot, b: Foot): boolean {
  if (!meets(a, b)) return false;
  if (!a.round && !b.round) return true;
  const less = ({ x, y, w, d, round }: Foot): Foot => ({ x: x + hair / 2, y: y + hair / 2, w: w - hair, d: d - hair, round });
  const [from, to] = closest(less(a), less(b));
  return Math.hypot(from[0] - to[0], from[1] - to[1]) < 0.01;
}

export function areaOf(points: readonly Point[]): number {
  let sum = 0;
  for (let i = 0; i < points.length; i += 1) {
    const [x1, y1] = points[i];
    const [x2, y2] = points[(i + 1) % points.length];
    sum += x1 * y2 - x2 * y1;
  }
  return Math.abs(sum) / 2;
}

export function centreOf(points: readonly Point[]): Point {
  let sum = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < points.length; i += 1) {
    const [x1, y1] = points[i];
    const [x2, y2] = points[(i + 1) % points.length];
    const cross = x1 * y2 - x2 * y1;
    sum += cross;
    cx += (x1 + x2) * cross;
    cy += (y1 + y2) * cross;
  }
  if (Math.abs(sum) < 1e-9) return points[0] ?? [0, 0];
  return [cx / (3 * sum), cy / (3 * sum)];
}

/** Cuts a polygon with a convex one (Sutherland and Hodgman). */
export function cut(subject: readonly Point[], knife: readonly Point[]): Point[] {
  let turn = 0;
  for (let i = 0; i < knife.length; i += 1) {
    const [x1, y1] = knife[i];
    const [x2, y2] = knife[(i + 1) % knife.length];
    turn += x1 * y2 - x2 * y1;
  }
  const way = Math.sign(turn) || 1;
  let out: Point[] = [...subject];
  for (let i = 0; i < knife.length && out.length; i += 1) {
    const [ax, ay] = knife[i];
    const [bx, by] = knife[(i + 1) % knife.length];
    const side = ([x, y]: Point) => ((bx - ax) * (y - ay) - (by - ay) * (x - ax)) * way;
    const from = out;
    out = [];
    for (let k = 0; k < from.length; k += 1) {
      const p = from[k];
      const q = from[(k + 1) % from.length];
      const sp = side(p);
      const sq = side(q);
      if (sp >= 0) out.push(p);
      if (sp > 0 !== sq > 0 && sp !== sq) {
        const part = sp / (sp - sq);
        if (part > 0 && part < 1) out.push([p[0] + (q[0] - p[0]) * part, p[1] + (q[1] - p[1]) * part]);
      }
    }
  }
  return out.length > 2 ? out : [];
}

export const cornersOf = ({ x, y, w, d }: Rect): Point[] => [
  [x, y],
  [x + w, y],
  [x + w, y + d],
  [x, y + d],
];

/** The convex outline around points (Andrew's monotone chain). */
export function hull(points: readonly Point[]): Point[] {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (sorted.length < 3) return sorted;
  const turn = (o: Point, a: Point, b: Point) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list: readonly Point[]) => {
    const chain: Point[] = [];
    for (const point of list) {
      while (chain.length > 1 && turn(chain[chain.length - 2], chain[chain.length - 1], point) <= 1e-9) chain.pop();
      chain.push(point);
    }
    chain.pop();
    return chain;
  };
  return [...half(sorted), ...half([...sorted].reverse())];
}

/** What is left of [from, to] after taking away the given stretches. */
export function leftover(from: number, to: number, taken: readonly (readonly [number, number])[]): [number, number][] {
  const out: [number, number][] = [];
  let at = from;
  for (const [a, b] of [...taken].sort((one, two) => one[0] - two[0])) {
    if (b <= at) continue;
    if (a >= to) break;
    if (a > at) out.push([at, a]);
    at = Math.max(at, b);
  }
  if (at < to) out.push([at, to]);
  return out;
}
