// The names of pieces on a drawing: as large as they fit, and never under another piece.
import { meets, type Rect } from "@/room/geometry";
import { type Item, rectOf } from "@/room/plan";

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
export const labelSize = (name: string, w: number, d: number): number => Math.min((w * 0.86) / lengthOf(name), d * 0.34);

type Label = { /** The middle of the text. */ x: number; y: number; size: number; /** Along an upright piece a name is read from the right. */ turn: 0 | -90 };

const steps = 8;

/**
 * Where the name of a piece stands: in its middle, or as near to it as nothing covers it.
 * `above` are the pieces drawn on top. Null when the letters would be smaller than `least` or have no free place.
 */
export function labelOf(text: string, item: Item, above: readonly Item[], most: number, least: number): Label | null {
  const own = rectOf(item);
  const over = above.map((one) => ({ hangs: one.kind === "Hanging lamp", rect: rectOf(one) })).filter(({ rect }) => meets(own, rect));
  const flat = { turn: 0, size: Math.min(most, labelSize(text, own.w, own.d)) } as const;
  const upright = { turn: -90, size: Math.min(most, labelSize(text, own.d, own.w)) } as const;
  // Level names are easier to read, so only much larger letters are a reason to turn one.
  for (const { turn, size } of upright.size > flat.size * 1.4 ? [upright, flat] : [flat, upright]) {
    if (size < least) continue;
    const long = lengthOf(text) * size;
    const [w, d] = turn ? [size * 1.2, long] : [long, size * 1.2];
    // Some air to the edge of the piece, where there is any
    const [px, py] = [Math.min(size * 0.4, (own.w - w) / 2), Math.min(size * 0.4, (own.d - d) / 2)];
    let best: Label | null = null;
    let nearest = Number.POSITIVE_INFINITY;
    for (let i = 0; i <= steps; i += 1)
      for (let j = 0; j <= steps; j += 1) {
        const spot: Rect = { x: own.x + px + ((own.w - w - 2 * px) * i) / steps, y: own.y + py + ((own.d - d - 2 * py) * j) / steps, w, d };
        const hidden = over.filter(({ rect }) => meets(rect, spot));
        if (hidden.some(({ hangs }) => !hangs)) continue;
        const [x, y] = [spot.x + w / 2, spot.y + d / 2];
        // A hanging lamp is only an outline, so a name may stand under it when there is no other place.
        const far = Math.hypot(x - own.x - own.w / 2, y - own.y - own.d / 2) + (hidden.length ? own.w + own.d : 0);
        if (far < nearest - 0.01) [best, nearest] = [{ x, y, size, turn }, far];
      }
    if (best) return best;
  }
  return null;
}
