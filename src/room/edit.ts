// Everything one can do to a room, as functions from one document to the next.
// None of them changes what it is given, so every step can be undone.
import type { Kind } from "./catalog";
import { clamp } from "./geometry";
import { type Grid, hair, halved, metric, tidy } from "./measure";
import { fitOpening, freeOpening, keepFree, placeOpening } from "./openings";
import { type Doc, fit, footprint, freeId, type Item, limits, type Opening, type OpeningKind, type Plan, place, planOf, type Shell } from "./plan";

/** What a change made, so that it can be selected. */
export type Made = { doc: Doc; id: number };

export const withItems = (doc: Doc, items: Item[], at = doc.active): Doc => ({ ...doc, layouts: doc.layouts.map((one, index) => (index === at ? items : one)) });

export function changeItem(doc: Doc, id: number, change: (item: Item, room: Plan) => Item): Doc {
  const plan = planOf(doc);
  let same = true;
  const items = plan.items.map((one) => {
    if (one.id !== id) return one;
    const next = change(one, plan);
    if (next !== one) same = false;
    return next;
  });
  return same ? doc : withItems(doc, items);
}

/** A new piece in a free spot, away from the doors. Null when the room is full. */
export function addItem(doc: Doc, kind: Kind, more: Partial<Item> = {}, grid: Grid = metric): Made | null {
  const plan = planOf(doc);
  if (plan.items.length >= limits.items) return null;
  const item = { ...place(plan, kind, { avoid: keepFree(plan), grid }), ...more };
  return { doc: withItems(doc, [...plan.items, item]), id: item.id };
}

export function copyItem(doc: Doc, id: number): Made | null {
  const plan = planOf(doc);
  const original = plan.items.find((one) => one.id === id);
  if (!original || plan.items.length >= limits.items) return null;
  const item = place(plan, original.kind, { copy: original });
  return { doc: withItems(doc, [...plan.items, item]), id: item.id };
}

export const removeItem = (doc: Doc, id: number): Doc => withItems(doc, planOf(doc).items.filter((one) => one.id !== id));

/** Changes the size around the middle of the piece, or along the wall it stands at. */
export function resizeItem(item: Item, room: Plan, size: Partial<Pick<Item, "w" | "d" | "h">>): Item {
  const before = footprint(item);
  const next = { ...item, ...size };
  const after = footprint(fit(next, room));
  const hold = (at: number, was: number, is: number, long: number) => (at < hair ? 0 : at + was > long - hair ? long - is : at + halved(was - is, true));
  return fit({ ...next, x: hold(item.x, before.w, after.w, room.w), y: hold(item.y, before.d, after.d, room.d) }, room);
}

const withOpenings = (doc: Doc, openings: Opening[]): Doc => ({ ...doc, shell: { ...doc.shell, openings } });

/** Moves or resizes an opening. It stays as it was when there is no space for that on its wall. */
export function changeOpening(doc: Doc, id: number, change: (opening: Opening, room: Shell) => Opening): Doc {
  const { shell } = doc;
  const before = shell.openings.find((one) => one.id === id);
  if (!before) return doc;
  const next = freeOpening(change(before, shell), shell);
  return next ? withOpenings(doc, shell.openings.map((one) => (one.id === id ? next : one))) : doc;
}

export function addOpening(doc: Doc, kind: OpeningKind, grid: Grid = metric): Made | null {
  const opening = placeOpening(doc.shell, kind, grid);
  return opening && { doc: withOpenings(doc, [...doc.shell.openings, opening]), id: opening.id };
}

export const removeOpening = (doc: Doc, id: number): Doc => withOpenings(doc, doc.shell.openings.filter((one) => one.id !== id));

/** A new size for the room. What stood at the right or lower wall stays at that wall. */
export function resizeRoom(doc: Doc, size: Partial<Pick<Shell, "w" | "d" | "h">>): Doc {
  const { shell } = doc;
  const next = {
    w: tidy(clamp(size.w ?? shell.w, ...limits.side)),
    d: tidy(clamp(size.d ?? shell.d, ...limits.side)),
    h: tidy(clamp(size.h ?? shell.h, ...limits.height)),
  };
  const openings: Opening[] = [];
  for (const one of shell.openings) {
    const found = freeOpening(fitOpening(one, next), { ...shell, ...next, openings });
    if (found) openings.push(found);
  }
  const layouts = doc.layouts.map((items) =>
    items.map((item) => {
      const { w, d } = footprint(item);
      const x = item.x > 0 && item.x + w > shell.w - hair ? next.w - w : item.x;
      const y = item.y > 0 && item.y + d > shell.d - hair ? next.d - d : item.y;
      return fit({ ...item, x, y }, next);
    }),
  );
  return { ...doc, shell: { ...shell, ...next, openings }, layouts };
}

/** A room that is being resized, and what it was before. */
export type Resized = { before: Doc; after: Doc };

/**
 * One more step of resizing. As long as nothing else happens in between, every step starts from the first room:
 * whatever had to shrink, move or leave its wall comes back when the room grows again.
 */
export function resizeOn(last: Resized | null, now: Doc, size: Partial<Pick<Shell, "w" | "d" | "h">>): Resized {
  const before = last?.after === now ? last.before : now;
  const { w, d, h } = now.shell;
  const after = resizeRoom(before, { w, d, h, ...size });
  return { before, after: after.shell.w === w && after.shell.d === d && after.shell.h === h ? now : after };
}

/** A second layout to try something else in. It starts as a copy. */
export const addLayout = (doc: Doc): Doc => (doc.layouts.length > 1 ? doc : { ...doc, layouts: [...doc.layouts, doc.layouts[0].map((one) => ({ ...one }))], active: 1 });
export const keepLayout = (doc: Doc, at: number): Doc => (doc.layouts.length < 2 ? doc : { ...doc, layouts: [doc.layouts[at]], active: 0 });
