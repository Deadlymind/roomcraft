// The rooms somebody has worked on before, kept in this browser.
import { readKey, removeKey, writeKey } from "@/kit";
import { asideOf } from "@/kit/keep";
import { pack, readSaved, type Saved } from "@/room/doc";

/** Where the room in the editor is kept, and where the one of the first version was for as long as its tab was open. */
export const draftKey = "room";
/** The kit puts the room of a second tab here, so that neither overwrites the other. */
const otherTab = asideOf(draftKey);
export const oldDraft = "roomcraft.draft.v1";
const key = "rooms";
const most = 12;
type Entry = { id: string; at: number; room: unknown };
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

/** Puts a room on the shelf, the newest first. The same room is not kept twice. */
export async function shelve(saved: Saved, at = Date.now()): Promise<void> {
  const room = pack(saved);
  const same = JSON.stringify(room);
  const others = (await entries()).filter((one) => JSON.stringify(one.room) !== same);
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

/** Removes every room from this browser. What it returns puts them back. */
export async function clearRooms(): Promise<() => Promise<void>> {
  const before = await Promise.all([draftKey, otherTab, key].map(async (name) => [name, await readKey(name)] as const));
  for (const [name] of before) await removeKey(name);
  window.sessionStorage.removeItem(oldDraft);
  return async () => {
    for (const [name, value] of before) if (value !== undefined) await writeKey(name, value);
  };
}

export async function discard(id: string): Promise<void> {
  const left = (await entries()).filter((one) => one.id !== id);
  await (left.length ? writeKey(key, left) : removeKey(key));
}
