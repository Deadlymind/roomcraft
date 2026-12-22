// Tall furniture along a wall that has sunk stands between the viewer and the room.
// It is drawn like glass with its edges, so that one sees the room and still sees the piece.
import type { Kind } from "@/room/catalog";
import { type Item, rectOf, type Shell } from "@/room/plan";
import { type Camera, stub } from "./camera";
import { Builder, type Mesh, type Rgb, surface } from "./shapes";

/** Furniture hides what is behind it from this height on. */
const tall = 140;
/** How close to a wall a piece stands to go with it. */
const close = 45;
/** How much is left of it. */
const least = 0.2;
/** These are thin, or clear already. */
const slim: ReadonlySet<Kind> = new Set<Kind>(["Floor lamp", "Hanging lamp", "Plant", "Shower"]);

/** How solid a piece is drawn, from 1 for everything that stands in nobody's way. */
export function solidity(item: Item, room: Pick<Shell, "w" | "d" | "h">, { cuts, ceiling }: Pick<Camera, "cuts" | "ceiling">): number {
  if (ceiling || item.h < tall || slim.has(item.kind)) return 1;
  const r = rectOf(item);
  // In the order of the walls: upper, right, lower, left.
  const near = [r.y, room.w - r.x - r.w, room.d - r.y - r.d, r.x].flatMap((gap, i) => (gap <= close ? [(cuts[i] - stub) / (room.h - stub)] : []));
  if (!near.length) return 1;
  // Beside a wall that stands, a piece hides little more than that wall.
  return least + (1 - least) * Math.min(1, Math.max(0, ...near));
}

/** The twelve edges of a piece as thin bars. */
export function edgesOf({ w, d, h }: Pick<Item, "w" | "d" | "h">, color: Rgb): Mesh {
  const builder = new Builder();
  const thick = 1.5;
  const paint = { color, kind: surface.cut };
  const [right, back, top] = [w - thick, d - thick, h - thick];
  for (const x of [0, right]) for (const y of [0, back]) builder.block(x, y, 0, thick, thick, h, paint);
  for (const z of [0, top]) {
    for (const y of [0, back]) builder.block(thick, y, z, w - 2 * thick, thick, thick, paint);
    for (const x of [0, right]) builder.block(x, thick, z, thick, d - 2 * thick, thick, paint);
  }
  return builder.done();
}
