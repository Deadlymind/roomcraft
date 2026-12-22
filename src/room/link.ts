// A link that is the plan. Everything sits behind the "#" of the address, which browsers never send to a server.
import { pack, readSaved, RoomError, type Saved } from "./doc";

const most = 400_000;
const damaged = "This link is damaged or incomplete, so the room in it can’t be opened. Ask for it again, or for the room file.";

function to64(bytes: Uint8Array): string {
  let text = "";
  for (let i = 0; i < bytes.length; i += 4096) text += String.fromCharCode(...bytes.subarray(i, i + 4096));
  return btoa(text).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}
const from64 = (text: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(text.replaceAll("-", "+").replaceAll("_", "/")), (char) => char.charCodeAt(0));

async function squeeze(bytes: Uint8Array<ArrayBuffer>, through: CompressionStream | DecompressionStream): Promise<Uint8Array<ArrayBuffer>> {
  const reader = new Blob([bytes]).stream().pipeThrough(through).getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    // A short link can unpack to gigabytes. No room is that large.
    if (size > most) {
      await reader.cancel();
      throw new RoomError(damaged);
    }
    parts.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

/** The part of the address behind "#". */
export async function toHash(saved: Saved): Promise<string> {
  const plain = new TextEncoder().encode(JSON.stringify(pack(saved, true)));
  if (typeof CompressionStream === "undefined") return `room=0${to64(plain)}`;
  return `room=1${to64(await squeeze(plain, new CompressionStream("deflate-raw")))}`;
}

export const hasRoom = (hash: string): boolean => /^#?room=/.test(hash);

/** The room in an address, or null when it carries none. */
export async function fromHash(hash: string): Promise<Saved | null> {
  if (!hasRoom(hash)) return null;
  const text = hash.replace(/^#?room=/, "");
  let value: unknown;
  try {
    const bytes = from64(text.slice(1));
    const plain = text[0] === "1" ? await squeeze(bytes, new DecompressionStream("deflate-raw")) : bytes;
    value = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(plain));
  } catch {
    throw new RoomError(damaged);
  }
  return readSaved(value, true);
}
