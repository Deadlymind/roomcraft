// The rooms somebody has worked on before, kept in this browser.
import { readKey, removeKey, writeKey } from "@/kit";
import { pack, readSaved, type Saved } from "@/room/doc";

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

/** Puts a room on the shelf. The same room is not kept twice. */
export async function shelve(saved: Saved): Promise<void> {
  const room = pack(saved);
  const same = JSON.stringify(room);
  const others = (await entries()).filter((one) => JSON.stringify(one.room) !== same);
  await writeKey(key, [{ id: crypto.randomUUID(), at: Date.now(), room }, ...others].slice(0, most));
}

export async function discard(id: string): Promise<void> {
  const left = (await entries()).filter((one) => one.id !== id);
  await (left.length ? writeKey(key, left) : removeKey(key));
}
