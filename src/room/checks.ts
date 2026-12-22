// What is wrong with a plan, in the order in which it would annoy somebody living there.
import { catalog, roleOf } from "./catalog";
import { meets } from "./geometry";
import { hits, isWay, swingsOf, zoneOf } from "./openings";
import { type Item, type Opening, overlaps, type Plan, rectOf } from "./plan";
import { type Passage, type Walk, walk } from "./walk";

export type Check =
  | { kind: "overlap"; key: string; a: Item; b: Item }
  | { kind: "door"; key: string; a: Item; opening: Opening }
  | { kind: "narrow"; key: string; a: Item; passage: Passage }
  | { kind: "reach"; key: string; a: Item }
  | { kind: "window"; key: string; a: Item; opening: Opening };

/** Whether a piece stands where a door swings or where one walks through it. */
export function blocks(item: Item, opening: Opening, room: Plan): boolean {
  if (roleOf(item.kind) === "flat" || !isWay(opening.kind)) return false;
  const r = rectOf(item);
  return swingsOf(opening, room).some((swing) => hits(swing, r)) || meets(r, zoneOf(opening, room, opening.swing === "in" ? 40 : 60));
}

/** Whether a piece is in the way of a window that opens into the room. */
export function stopsWindow(item: Item, opening: Opening, room: Plan): boolean {
  if (opening.kind !== "Window" || roleOf(item.kind) === "flat" || item.h <= opening.sill + 2) return false;
  // Plants and lamps are moved aside in a moment; furniture is not.
  if (item.kind === "Plant" || item.kind === "Floor lamp") return false;
  const r = rectOf(item);
  return swingsOf(opening, room).some((swing) => hits(swing, r));
}

export type Findings = Walk & { checks: Check[] };

export function inspect(plan: Plan): Findings {
  const found = walk(plan);
  const checks: Check[] = [];
  plan.items.forEach((a, index) => {
    for (const b of plan.items.slice(index + 1)) if (overlaps(a, b)) checks.push({ kind: "overlap", key: `overlap-${a.id}-${b.id}`, a, b });
  });
  for (const opening of plan.openings) for (const a of plan.items) if (blocks(a, opening, plan)) checks.push({ kind: "door", key: `door-${opening.id}-${a.id}`, a, opening });
  for (const passage of found.passages) if (passage.narrow) checks.push({ kind: "narrow", key: `narrow-${passage.key}`, a: passage.a, passage });
  // A piece that something else stands on or a narrow way leads to is already on the list.
  const named = new Set(checks.flatMap((one) => (one.kind === "overlap" ? [one.a.id, one.b.id] : [])));
  for (const a of found.cutOff) if (!named.has(a.id)) checks.push({ kind: "reach", key: `reach-${a.id}`, a });
  for (const opening of plan.openings) for (const a of plan.items) if (stopsWindow(a, opening, plan)) checks.push({ kind: "window", key: `window-${opening.id}-${a.id}`, a, opening });
  return { ...found, checks };
}

export const usesFloor = (item: Item): boolean => roleOf(item.kind) !== "flat" && catalog[item.kind].group !== "Building";
