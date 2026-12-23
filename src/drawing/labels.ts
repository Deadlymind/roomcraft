// The names of pieces on a drawing: as large as they fit, and never under another piece.
import { meets, type Rect } from "@/room/geometry";
import { type Item, rectOf } from "@/room/plan";
import { detailsOf } from "./symbols";

/** How long a text is when its letters are 1 high. Marks above letters take no room. */
function lengthOf(text: string): number {
  let long = 0;
  for (const char of text) {
    if (/\p{Mark}/u.test(char)) continue;
    long += /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(char) ? 1 : 0.56;
  }
  return Math.max(1, long);
}

/** The largest type, in centimetres of the plan, in which a name fits a piece. */
export const labelSize = (name: string, w: number, d: number): number => Math.min((w * 0.86) / lengthOf(name), d * 0.5);

type Label = { /** The middle of the text. */ x: number; y: number; size: number; /** Along an upright piece a name is read from the right. */ turn: 0 | -90 };

const steps = 8;
/** Centimetres between a name and a sink, a tap or the keys of a piano, where there is room for them. */
const air = 3;

/** The details of a piece as it stands in the room. */
function detailsIn(item: Item, own: Rect): Rect[] {
  const quarter = (((item.angle / 90) % 4) + 4) % 4;
  return detailsOf(item.kind, item.w, item.d, item.h).map(({ x, y, w, d }) => {
    const [left, top] = [
      [x, y],
      [own.w - y - d, x],
      [own.w - x - w, own.d - y - d],
      [y, own.d - x - w],
    ][quarter];
    return { x: own.x + left, y: own.y + top, w: quarter % 2 ? d : w, d: quarter % 2 ? w : d };
  });
}

/**
 * Where the name of a piece stands: in its middle, or as near to it as nothing covers it. It keeps off a sink, a tap or the keys of a piano,
 * with smaller letters if need be. Without room beside them it crosses them, or is left out where it has to be `clean`.
 * `above` are the pieces drawn on top. Null when the letters would be smaller than `least` or have no free place.
 */
export function labelOf(text: string, item: Item, above: readonly Item[], most: number, least: number, clean = false): Label | null {
  const own = rectOf(item);
  const over = above.map((one) => ({ hangs: one.kind === "Hanging lamp", rect: rectOf(one) })).filter(({ rect }) => meets(own, rect));
  const flat = { turn: 0, size: Math.min(most, labelSize(text, own.w, own.d)) } as const;
  const upright = { turn: -90, size: Math.min(most, labelSize(text, own.d, own.w)) } as const;
  const details = detailsIn(item, own);
  const around = details.map(({ x, y, w, d }) => ({ x: x - air, y: y - air, w: w + 2 * air, d: d + 2 * air }));
  const place = (turn: 0 | -90, size: number, clear: readonly Rect[]): Label | null => {
    const long = lengthOf(text) * size;
    const [w, d] = turn ? [size * 1.2, long] : [long, size * 1.2];
    // Some air to the edge of the piece, where there is any
    const [px, py] = [Math.min(size * 0.4, (own.w - w) / 2), Math.min(size * 0.4, (own.d - d) / 2)];
    // All over the piece, and right beside each detail
    const along = (from: number, room: number, beside: readonly number[]) => [...Array.from({ length: steps + 1 }, (_, i) => from + (room * i) / steps), ...beside.filter((one) => one > from && one < from + room)];
    let best: Label | null = null;
    let nearest = Number.POSITIVE_INFINITY;
    for (const left of along(own.x + px, own.w - w - 2 * px, clear.flatMap((one) => [one.x - w, one.x + one.w])))
      for (const top of along(own.y + py, own.d - d - 2 * py, clear.flatMap((one) => [one.y - d, one.y + one.d]))) {
        const spot: Rect = { x: left, y: top, w, d };
        const hidden = over.filter(({ rect }) => meets(rect, spot));
        if (hidden.some(({ hangs }) => !hangs) || clear.some((one) => meets(one, spot))) continue;
        const [x, y] = [left + w / 2, top + d / 2];
        // A hanging lamp is only an outline, so a name may stand under it when there is no other place.
        const far = Math.hypot(x - own.x - own.w / 2, y - own.y - own.d / 2) + (hidden.length ? own.w + own.d : 0);
        if (far < nearest - 0.01) [best, nearest] = [{ x, y, size, turn }, far];
      }
    return best;
  };
  // Level names are easier to read, so only much larger letters are a reason to turn one.
  for (const { turn, size } of upright.size > flat.size * 1.4 ? [upright, flat] : [flat, upright]) {
    if (size < least) continue;
    const best = place(turn, size, around) ?? place(turn, size, details) ?? (details.length ? (place(turn, Math.max(least, size * 0.8), details) ?? (clean ? null : (place(turn, least, details) ?? place(turn, size, [])))) : null);
    if (best) return best;
  }
  return null;
}
