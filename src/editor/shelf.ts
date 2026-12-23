// The rooms somebody has worked on before, kept in this browser.
import { asideOf, readKey, removeKey, removeKeys, writeKey, writeKeys } from "@/kit";
import { pack, parseRoom, readSaved, type Saved } from "@/room/doc";
import type { Doc } from "@/room/plan";

/** Where the room in the editor is kept. */
export const draftKey = "room";
/** The kit puts the room of a second tab here, so that neither overwrites the other. */
const otherTab = asideOf(draftKey);
const key = "rooms";
const most = 40;
type Entry = { id: string; at: number; room?: Record<string, unknown> };
export type Kept = { id: string; at: number; saved: Saved };

async function entries(): Promise<Entry[]> {
  const found = await readKey<Entry[]>(key).catch(() => undefined);
  return Array.isArray(found) ? found : [];
}

/** Newest first. Whatever cannot be read any more is left out. */
export async function shelf(): Promise<Kept[]> {
  return (await entries()).flatMap(({ id, at, room }) => {
    try {
      return [{ id, at, saved: readSaved(room) }];
    } catch {
      return [];
    }
  });
}

/** What makes a room this room. The sun moves on in it without making another one of it. */
const partsOf = (one: Entry["room"]): string => JSON.stringify([one?.title, one?.room, one?.layouts]);

/** Puts a room on the shelf, the newest first. The same room is not kept twice. */
export async function shelve(saved: Saved, at = Date.now()): Promise<void> {
  const room = pack(saved);
  const same = partsOf(room);
  const others = (await entries()).filter((one) => partsOf(one.room) !== same);
  await writeKey(
    key,
    [{ id: crypto.randomUUID(), at, room }, ...others].sort((a, b) => b.at - a.at).slice(0, most),
  );
}

/** The room in the editor, and the one of another tab when there were two. */
export async function drafts(): Promise<Kept[]> {
  const found = await Promise.all([draftKey, otherTab].map(async (id) => ({ id, draft: await readKey<{ at: number; value: unknown }>(id) })));
  return found.flatMap(({ id, draft }) => {
    try {
      return draft ? [{ id, at: draft.at, saved: readSaved(draft.value) }] : [];
    } catch {
      return [];
    }
  });
}

/** The classic design keeps its room here for as long as the tab is open. The room belongs to that design, so it is only read. */
export const classicDraft = "roomcraft.draft.v1";
/** The room it begins with, before anybody has touched it: the shell, and a line for each piece. */
const classicStart = `540 410 #e8cba8 #fbf7ef
Rug 103 76 301 214 2 0 #f0e2ce
Sofa 145 20 215 92 80 0 #557f70
Table 195 162 105 55 44 0 #ba8855
Armchair 360 156 85 86 78 90 #d68b5e
Plant 452 24 45 45 90 0 #507a5c
Shelf 22 14 120 32 170 0 #dbb27f
Console 165 350 155 40 55 180 #d09d70
Ottoman 71 223 60 60 48 0 #ba725e
Plant 12 334 45 45 90 0 #507a5c`;
const linesOf = ({ shell, layouts: [items] }: Doc): string =>
  [[shell.w, shell.d, shell.floor, shell.wall], ...items.map((one) => [one.kind, one.x, one.y, one.w, one.d, one.h, one.angle, one.color])].map((line) => line.join(" ")).join("\n");

/** What somebody has made in the classic design in this tab, letter by letter, or null when there is nothing. */
function classicText(): string | null {
  try {
    const text = window.sessionStorage.getItem(classicDraft);
    return text && linesOf(parseRoom(text).doc) !== classicStart ? text : null;
  } catch {
    return null;
  }
}

/** Every part of a file under the same name in the same place. */
const inOrder = (_: string, value: unknown): unknown =>
  value && typeof value === "object" && !Array.isArray(value) ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1))) : value;

/** The same with its parts in a fixed order. After a reload the classic design writes them in another one, and that is no news. */
export function classicRoom(): string | null {
  const text = classicText();
  return text === null ? null : JSON.stringify(JSON.parse(text), inOrder);
}

/** The same for a list of rooms. */
export function classicKept(): Kept[] {
  const text = classicText();
  return text === null ? [] : [{ id: classicDraft, at: 0, saved: parseRoom(text) }];
}

/** Removes every room from this browser, that of the classic design as well. What it returns puts them back. */
export async function clearRooms(): Promise<() => Promise<void>> {
  const names = [draftKey, otherTab, key];
  const classic = classicText();
  if (classic !== null) window.sessionStorage.removeItem(classicDraft);
  // Both are asked for at once and answered in this order. Whoever leaves the page at this moment has cleared it all the same.
  const [before] = await Promise.all([Promise.all(names.map(async (name) => [name, await readKey(name)] as const)), removeKeys(names)]);
  return async () => {
    if (classic !== null) window.sessionStorage.setItem(classicDraft, classic);
    await writeKeys(before.filter(([, value]) => value !== undefined));
  };
}

export async function discard(id: string): Promise<void> {
  const left = (await entries()).filter((one) => one.id !== id);
  await (left.length ? writeKey(key, left) : removeKey(key));
}
