// Plain geometry on the floor, in centimetres. x runs to the right of the plan, y towards its lower edge.
export type Point = readonly [x: number, y: number];
export type Rect = { x: number; y: number; w: number; d: number };

export const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));

/** Whether two rectangles share floor, not only an edge. */
export const meets = (a: Rect, b: Rect): boolean => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.d && a.y + a.d > b.y;

/** The floor two rectangles share, or null. */
export function common(a: Rect, b: Rect): Rect | null {
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  const w = Math.min(a.x + a.w, b.x + b.w) - x;
  const d = Math.min(a.y + a.d, b.y + b.d) - y;
  return w > 0 && d > 0 ? { x, y, w, d } : null;
}

/** How far a point is from a rectangle; 0 inside. */
export function distance([x, y]: Point, r: Rect): number {
  return Math.hypot(Math.max(r.x - x, 0, x - r.x - r.w), Math.max(r.y - y, 0, y - r.y - r.d));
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
