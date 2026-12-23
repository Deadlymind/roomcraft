// Standing and walking in a room at eye level.
import { roleOf } from "@/room/catalog";
import { clamp, type Point, shares } from "@/room/geometry";
import { isWay, onWall } from "@/room/openings";
import { footOf, type Plan } from "@/room/plan";
import type { Stand } from "./camera";

/** How close to walls and furniture one gets, in centimetres. */
const shoulder = 22;
/** Lower things don't stop anybody who is only looking round. */
const low = 30;

const inTheWay = (plan: Plan, x: number, y: number): boolean => {
  const body = { x: x - shoulder / 2, y: y - shoulder / 2, w: shoulder, d: shoulder };
  return plan.items.some((item) => roleOf(item.kind) !== "flat" && item.h > low && shares(footOf(item), body));
};
const inside = (plan: Plan, x: number, y: number): Point => [clamp(x, Math.min(shoulder, plan.w / 2), Math.max(plan.w - shoulder, plan.w / 2)), clamp(y, Math.min(shoulder, plan.d / 2), Math.max(plan.d - shoulder, plan.d / 2))];
const toward = (x: number, y: number, to: Point): number => (Math.round((Math.atan2(to[0] - x, y - to[1]) * 180) / Math.PI) + 360) % 360;

/** Just inside the door, looking across the room. */
export function enter(plan: Plan): Stand {
  const middle: Point = [plan.w / 2, plan.d / 2];
  const ways = plan.openings.filter((one) => isWay(one.kind)).sort((a, b) => Number(a.kind === "Glass door") - Number(b.kind === "Glass door"));
  const spots: Point[] = [...ways.flatMap((one) => [40, 70].map((deep) => onWall(plan, one.side, one.at + one.w / 2, deep))), [plan.w / 2, plan.d - 30], [30, plan.d - 30], [plan.w - 30, plan.d - 30], middle, [plan.w / 2, 30]];
  const [x, y] = inside(plan, ...(spots.find(([a, b]) => !inTheWay(plan, ...inside(plan, a, b))) ?? middle));
  // From the middle itself one looks at the upper wall.
  return { x, y, turn: Math.hypot(x - middle[0], y - middle[1]) < 20 ? 0 : toward(x, y, middle), tilt: -6 };
}

/** The same place after the walls have moved. Whoever would stand outside comes back in. */
export function indoors(plan: Plan, stand: Stand): Stand {
  const [x, y] = inside(plan, stand.x, stand.y);
  return x === stand.x && y === stand.y ? stand : { ...stand, x, y };
}

/** One step. Walls and furniture stop it, but one can slide along them. */
export function step(plan: Plan, stand: Stand, dx: number, dy: number): Stand {
  const stuck = inTheWay(plan, stand.x, stand.y);
  const tries: Point[] = [
    [stand.x + dx, stand.y + dy],
    [stand.x + dx, stand.y],
    [stand.x, stand.y + dy],
  ];
  for (const [x, y] of tries) {
    const [a, b] = inside(plan, x, y);
    // Whoever stands in a piece that was just put there may walk out of it.
    if ((a !== stand.x || b !== stand.y) && (stuck || !inTheWay(plan, a, b))) return { ...stand, x: a, y: b };
  }
  return stand;
}

/** A step forwards (or backwards) in the direction one looks. */
export const ahead = (plan: Plan, stand: Stand, far: number): Stand => step(plan, stand, Math.sin((stand.turn * Math.PI) / 180) * far, -Math.cos((stand.turn * Math.PI) / 180) * far);
export const look = (stand: Stand, turn: number, tilt: number): Stand => ({ ...stand, turn: (((stand.turn + turn) % 360) + 360) % 360, tilt: clamp(stand.tilt + tilt, -55, 55) });
