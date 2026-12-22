// What every piece looks like, in centimetres. x runs along the width from the left,
// y from the back to the front and z up. Everything follows from the size the visitor gives.
import type { Kind } from "@/room/catalog";
import type { Vec } from "./mat";
import type { Part, Tone } from "./shapes";

type Size = { w: number; d: number; h: number; /** Height of the room, for what hangs from the ceiling. */ room: number };
type Box = Extract<Part, { form: "box" }>;

const box = (x: number, y: number, z: number, w: number, d: number, h: number, tone: Tone, more: Partial<Omit<Box, "form" | "tone">> = {}): Part => ({ form: "box", x, y, z, w: Math.max(0.5, w), d: Math.max(0.5, d), h: Math.max(0.5, h), tone, ...more });
const rod = (a: Vec, b: Vec, r: number, tone: Tone, r2 = r): Part => ({ form: "rod", a, b, r, r2, tone });
const lathe = (x: number, y: number, profile: (readonly [number, number])[], tone: Tone, more: { stretch?: number; soft?: boolean } = {}): Part => ({ form: "lathe", x, y, profile, tone, ...more });
const times = <T>(count: number, make: (index: number) => T): T[] => Array.from({ length: count }, (_, index) => make(index));

/** Four legs that taper and stand a little outwards. */
function legs({ w, d }: Size, h: number, inset: number, tone: Tone = "wood", r = 2, splay = 1.5): Part[] {
  return [
    [inset, inset, -1, -1],
    [w - inset, inset, 1, -1],
    [inset, d - inset, -1, 1],
    [w - inset, d - inset, 1, 1],
  ].map(([x, y, a, b]) => rod([x + a * splay, y + b * splay, 0], [x, y, h], r * 0.62, tone, r));
}

/** Numbers that look random and stay the same for the same piece. */
function random(seed: number): () => number {
  let state = Math.round(seed * 7919) % 2147483647 || 1;
  return () => {
    state = (state * 48271) % 2147483647;
    return state / 2147483647;
  };
}

function sofa(size: Size, seats: number): Part[] {
  const { w, d, h } = size;
  const arm = Math.min(17, w * 0.16);
  const seat = Math.min(46, h * 0.57);
  const back = Math.min(24, d * 0.27);
  const inside = w - arm * 2;
  const each = inside / seats;
  return [
    ...legs(size, 13, 9, "wood", 2.4),
    box(2, 3, 12, w - 4, d - 5, seat - 26, "deep", { round: 3 }),
    box(arm - 4, 1, 14, inside + 8, back, h - 22, "main", { round: 6 }),
    ...[0, w - arm].map((x) => box(x, 2, 12, arm, d - 5, Math.min(h - 18, seat + 15) - 12, "main", { round: 6.5 })),
    ...times(seats, (i) => box(arm + i * each + 0.4, back - 4, seat - 16, each - 0.8, d - back + 3, 16, "pale", { round: 5.5, puff: 1.6 })),
    ...times(seats, (i) => box(arm + i * each + 0.8, back - 13, seat - 3, each - 1.6, 17, h - seat + 1, "pale", { round: 7, puff: 2.2, lean: 9 })),
  ];
}

const slab = (x: number, y: number, z: number, w: number, d: number, h: number, tone: Tone, round = 1.2) => box(x, y, z, w, d, h, tone, { round: Math.min(round, h / 2.05) });

/** Fronts of doors or drawers with a shadow gap and a small knob each. */
function fronts(x: number, y: number, z: number, w: number, h: number, columns: number, rows: number, tone: Tone, knob: "knob" | "bar" | "none", tones?: Tone[]): Part[] {
  const [cw, ch] = [w / columns, h / rows];
  return times(columns * rows, (i) => {
    const [column, row] = [i % columns, Math.floor(i / columns)];
    const [fx, fz] = [x + column * cw, z + row * ch];
    const parts: Part[] = [box(fx + 0.5, y, fz + 0.5, cw - 1, 1.8, ch - 1, tones?.[i % tones.length] ?? tone)];
    // Doors open away from each other; drawers have their handle in the middle.
    const door = rows === 1 && columns > 1;
    const hx = door ? (column % 2 ? fx + 5 : fx + cw - 5) : fx + cw / 2;
    if (knob === "knob") parts.push(rod([hx, y + 1.6, fz + (door ? ch * 0.55 : ch / 2)], [hx, y + 3.6, fz + (door ? ch * 0.55 : ch / 2)], 1.3, "metal"));
    if (knob === "bar") parts.push(door ? box(hx - 0.7, y + 1.8, fz + ch * 0.4, 1.4, 1.6, Math.min(26, ch * 0.24), "metal") : box(hx - Math.min(9, cw * 0.2), y + 1.8, fz + ch - 6, Math.min(18, cw * 0.4), 1.6, 1.4, "metal"));
    return parts;
  }).flat();
}

function shelf({ w, d, h }: Size): Part[] {
  const board = 2.2;
  const rows = Math.max(1, Math.round((h - 6) / 36));
  const bay = Math.max(1, Math.round(w / 62));
  const [rise, wide] = [(h - 6 - board) / rows, (w - board) / bay];
  const pick = random(w + h * 3 + d);
  const colours: Tone[] = ["accent", "clay", "dark", "paper", "main", "metal", "leaf", "paper"];
  const inside: Part[] = [];
  for (let row = 0; row < rows; row += 1)
    for (let column = 0; column < bay; column += 1) {
      const z = 6 + board + row * rise;
      const left = board + column * wide + 1.5;
      const space = wide - board - 3;
      const tall = rise - board;
      const kind = pick();
      if (kind < 0.16 || tall < 14) {
        inside.push(lathe(left + space / 2, d * 0.5, [[0, z], [5, z], [7.5, z + tall * 0.25], [3.4, z + tall * 0.6], [4.2, z + tall * 0.68]], pick() < 0.5 ? "clay" : "white", { soft: true }));
        continue;
      }
      // Books of different heights, sometimes only half a row.
      const until = left + space * (kind < 0.6 ? 0.55 + pick() * 0.25 : 0.97);
      for (let x = left; x < until; ) {
        const thick = 2 + pick() * 2.8;
        if (x + thick > until) break;
        const high = Math.min(tall - 3, 17 + pick() * 11);
        inside.push(box(x, d - 6 - (13 + pick() * 6), z, thick - 0.25, 13 + pick() * 5, high, colours[Math.floor(pick() * colours.length)]));
        x += thick;
      }
    }
  return [
    box(1, 2, 0, w - 2, d - 4, 6, "deep"),
    box(0, 0, 6, w, 1.4, h - 6, "deep"),
    ...times(bay + 1, (i) => box(i * wide, 1, 6, board, d - 1, h - 6, "main")),
    ...times(rows + 1, (i) => box(board, 1, 6 + i * rise, w - board * 2, d - 1.4, board, "main")),
    ...inside,
  ];
}

function plant({ w, d, h }: Size): Part[] {
  const pot = Math.min(w, d) * 0.29;
  const deep = Math.min(h * 0.27, pot * 1.9);
  const [x, y] = [w / 2, d / 2];
  const pick = random(w * 3 + h);
  const count = h > 70 ? 15 : 11;
  const leaves = times(count, (i): Part => {
    const angle = i * 2.4 + pick() * 0.5;
    const level = i / (count - 1);
    // Old leaves hang low and reach far out; young ones stand upright in the middle.
    const out = (Math.min(w, d) / 2 - 1) * (1.02 - level * 0.55);
    const top = deep + (h - deep) * (0.42 + level * 0.58);
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    const points = [0, 0.25, 0.5, 0.75, 1].map((part): Vec => {
      const reach = out * part ** 1.35;
      const rise = Math.sin(part * (Math.PI / 2) * (1.32 - level * 0.3));
      return [x + c * reach, y + s * reach, deep - 2 + (top - deep) * rise];
    });
    return { form: "leaf", points, width: Math.min(w, d) * (0.27 - level * 0.07), tone: i % 3 ? "main" : "leaf" };
  });
  return [
    lathe(x, y, [[0, 0], [pot * 0.74, 0], [pot, deep * 0.94], [pot * 1.05, deep * 0.94], [pot * 1.05, deep], [pot * 0.88, deep], [pot * 0.86, deep - 3], [0, deep - 3]], "clay"),
    ...leaves,
  ];
}

const parts: Record<Kind, (size: Size) => Part[]> = {
  Sofa: (s) => sofa(s, Math.max(1, Math.round((s.w - 34) / 88))),
  Armchair: (s) => sofa(s, 1),
  Ottoman: ({ w, d, h }) => {
    const r = w / 2;
    return [lathe(r, d / 2, [[0, 3], [r * 0.86, 3], [r * 0.9, 0], [0, 0]], "wood", { stretch: d / w }), lathe(r, d / 2, [[r * 0.93, 3], [r, 8], [r, h - 9], [r * 0.95, h - 3], [r * 0.82, h - 0.6], [r * 0.4, h], [0, h]], "main", { stretch: d / w, soft: true })];
  },
  Table: (s) => [...legs(s, s.h - 3, Math.min(9, s.w * 0.1), "wood", 2.2, 3), slab(0, 0, s.h - 3.2, s.w, s.d, 3.2, "main", 1.5), box(s.w * 0.13, s.d * 0.14, s.h - 3 - Math.min(16, s.h * 0.35), s.w * 0.74, s.d * 0.72, 1.6, "main"), box(s.w * 0.14, s.d * 0.3, s.h, 24, 17, 2.4, "clay", { turn: 8 }), box(s.w * 0.14 + 2, s.d * 0.3, s.h + 2.4, 20, 15, 1.8, "paper", { turn: -6 }), lathe(s.w * 0.72, s.d * 0.52, [[0, s.h], [5.4, s.h], [9.5, s.h + 5], [8.7, s.h + 5], [4, s.h + 1.2], [0, s.h + 1.2]], "white", { soft: true })],
  "Side table": ({ w, d, h }) => [lathe(w / 2, d / 2, [[0, 0], [w * 0.3, 0], [w * 0.3, 1.4], [0, 1.4]], "dark", { stretch: d / w }), rod([w / 2, d / 2, 1], [w / 2, d / 2, h - 2], 1.5, "dark"), lathe(w / 2, d / 2, [[0, h - 2.4], [w / 2, h - 2.4], [w / 2, h], [0, h]], "main", { stretch: d / w })],
  Console: (s) => [...legs({ ...s }, 14, 10, "dark", 1.8), box(0, 0, 13, s.w, s.d - 2, s.h - 13, "main", { round: 0.8 }), ...fronts(1.6, s.d - 2, 14.6, s.w - 3.2, s.h - 16.2, Math.max(1, Math.round(s.w / 52)), 1, "pale", "knob")],
  Shelf: shelf,
  "Floor lamp": ({ w, d, h }) => {
    const [r, shade] = [w / 2, Math.min(30, h * 0.24)];
    return [lathe(r, d / 2, [[0, 0], [r * 0.62, 0], [r * 0.62, 1.6], [0, 2.4]], "dark", { stretch: d / w }), rod([r, d / 2, 1], [r, d / 2, h - shade * 0.4], 1.1, "dark"), lathe(r, d / 2, [[r, h - shade], [r * 0.72, h]], "glow", { stretch: d / w })];
  },
  "Hanging lamp": ({ w, d, h, room }) => {
    const low = Math.max(20, room - h);
    const tall = Math.min(26, h * 0.3);
    const r = w / 2;
    return [rod([r, d / 2, low + tall], [r, d / 2, room], 0.5, "dark"), lathe(r, d / 2, [[r, low], [r * 0.94, low + tall * 0.42], [r * 0.62, low + tall * 0.82], [r * 0.16, low + tall]], "glow", { stretch: d / w, soft: true }), lathe(r, d / 2, [[r * 0.18, low + tall * 0.94], [r * 0.12, low + tall * 1.25], [0, low + tall * 1.25]], "dark", { stretch: d / w })];
  },
  Plant: plant,
  Rug: ({ w, d, h }) => {
    const edge = Math.min(14, w * 0.09, d * 0.09);
    const top = Math.min(h, 3);
    // The pattern lies only a hair higher every time. Real steps would be dotted lines from afar.
    const hair = 0.05;
    return [box(0, 0, 0, w, d, top - 3 * hair, "main"), box(edge, edge, 0, w - edge * 2, d - edge * 2, top - 2 * hair, "deep"), box(edge + 2, edge + 2, 0, w - edge * 2 - 4, d - edge * 2 - 4, top - hair, "main"), box(edge * 2.1, edge * 2.1, 0, w - edge * 4.2, d - edge * 4.2, top, "pale")];
  },
  "Dining table": (s) => [...legs(s, s.h - 3, 8, "main", 3, 1.5), slab(0, 0, s.h - 3.6, s.w, s.d, 3.6, "main", 1.6), box(10, 10, s.h - 10, s.w - 20, s.d - 20, 6.4, "deep"), lathe(s.w * 0.5, s.d * 0.5, [[0, s.h], [7, s.h], [13, s.h + 7], [12, s.h + 7], [5, s.h + 1.5], [0, s.h + 1.5]], "clay", { soft: true })],
  "Round table": ({ w, d, h }) => {
    const r = w / 2;
    return [
      lathe(r, d / 2, [[0, 0], [r * 0.52, 0], [r * 0.5, 2], [r * 0.12, 5], [r * 0.085, 16], [r * 0.085, h - 12], [r * 0.2, h - 3.4]], "dark", { stretch: d / w, soft: true }),
      lathe(r, d / 2, [[0, h - 3.4], [r * 0.97, h - 3.4], [r, h - 1.8], [r * 0.985, h], [0, h]], "main", { stretch: d / w }),
      lathe(r * 1.02, d * 0.46, [[0, h], [4, h], [5.6, h + 5], [4.6, h + 13], [2.2, h + 17], [2.8, h + 20]], "accent", { soft: true }),
    ];
  },
  Chair: (s) => {
    const { w, d, h } = s;
    const seat = Math.min(46, h * 0.56);
    return [...legs(s, seat - 2, 6, "wood", 1.9, 3), box(1.5, 4, seat - 4, w - 3, d - 5, 4.6, "main", { round: 2.2, puff: 0.6 }), ...[7, w - 7].map((x) => rod([x, 6.5, seat - 2], [x, 1.8, h - 8], 1.5, "wood")), box(2, 1, seat + (h - seat) * 0.36, w - 4, 4.2, (h - seat) * 0.6, "main", { round: 2, lean: 8 })];
  },
  Bench: (s) => [...legs(s, s.h - 8, 9, "wood", 2, 2), slab(0, 0, s.h - 9.5, s.w, s.d, 3.4, "main"), box(1.5, 1.5, s.h - 6.5, s.w - 3, s.d - 3, 6.5, "paper", { round: 3, puff: 0.9 })],
  Kitchen: ({ w, d, h }) => {
    const units = Math.max(1, Math.round(w / 60));
    const each = w / units;
    const sink = Math.min(units - 1, 1);
    const hob = units - 1;
    return [
      box(0, 3, 0, w, d - 8, 10, "dark"),
      box(0, 0, 10, w, d - 2.4, h - 13.6, "deep"),
      ...times(units, (i) => (i === hob && units > 2 ? fronts(i * each, d - 2.4, 10.4, each, h - 14.4, 1, 3, "main", "bar") : fronts(i * each, d - 2.4, 10.4, each, h - 14.4, 1, 1, "main", "bar"))).flat(),
      box(-0, 0, h - 3.6, w, d, 3.6, "paper"),
      box(sink * each + each * 0.12, d * 0.22, h - 0.05, each * 0.76, d * 0.52, 0.5, "metal"),
      box(sink * each + each * 0.16, d * 0.27, h + 0.2, each * 0.68, d * 0.42, 0.4, "dark"),
      rod([sink * each + each / 2, d * 0.14, h], [sink * each + each / 2, d * 0.14, h + 24], 1.1, "metal"),
      rod([sink * each + each / 2, d * 0.12, h + 24], [sink * each + each / 2, d * 0.42, h + 21], 1.1, "metal"),
      ...(units > 1
        ? [
            box(hob * each + 3, d * 0.16, h, each - 6, d * 0.68, 0.5, "dark"),
            ...[
              [0.3, 0.36, 7],
              [0.7, 0.36, 9],
              [0.3, 0.66, 9],
              [0.7, 0.66, 7],
            ].map(([x, y, r]) => lathe((hob + x) * each, d * y, [[r - 1, h + 0.5], [r - 1, h + 0.8], [r, h + 0.8], [r, h + 0.5]], "metal")),
          ]
        : []),
    ];
  },
  Fridge: ({ w, d, h }) => [box(0, 0, 2, w, d - 5, h - 2, "main", { round: 1.4 }), box(0.4, d - 5, 3, w - 0.8, 5, h * 0.36, "main", { round: 1.6 }), box(0.4, d - 5, h * 0.36 + 4, w - 0.8, 5, h * 0.64 - 4.6, "main", { round: 1.6 }), box(5, d - 0.4, h * 0.22, 2, 2.2, h * 0.13, "metal"), box(5, d - 0.4, h * 0.42, 2, 2.2, h * 0.2, "metal")],
  Bed: (s) => {
    const { w, d, h } = s;
    const two = w > 125;
    const top = Math.min(52, h * 0.55);
    const pillow = two ? (w - 14) / 2 : w - 18;
    return [
      ...legs(s, 12, 9, "wood", 2.6, 0),
      box(0, 0, 8, w, 7, h - 8, "deep", { round: 3 }),
      box(1.5, 6, 11, w - 3, d - 7, 13, "deep", { round: 2.4 }),
      box(3.5, 7, 22, w - 7, d - 10, top - 24, "white", { round: 5 }),
      box(0.8, d * 0.33, top - 21, w - 1.6, d * 0.67 - 1, 22, "main", { round: 5, puff: 1.2 }),
      box(0.6, d * 0.33, top - 20, w - 1.2, d * 0.1, 22.6, "white", { round: 4 }),
      ...times(two ? 2 : 1, (i) => box((two ? 5 : 9) + i * (pillow + 4), 10, top - 4, pillow, d * 0.19, 13, "white", { round: 6, puff: 2.4, lean: -10 })),
      box(0.4, d * 0.74, top - 19.6, w - 0.8, d * 0.15, 22.4, "accent", { round: 4.6 }),
    ];
  },
  Nightstand: (s) => [...legs(s, 12, 5, "wood", 1.7, 0.5), box(0, 0, 11, s.w, s.d - 2, s.h - 11, "main", { round: 0.8 }), ...fronts(1.4, s.d - 2, 12.4, s.w - 2.8, s.h - 14, 1, Math.max(1, Math.round((s.h - 14) / 17)), "pale", "knob")],
  Wardrobe: ({ w, d, h }) => [box(1.5, 2, 0, w - 3, d - 5, 7, "deep"), box(0, 0, 7, w, d - 2, h - 7, "main", { round: 0.6 }), ...fronts(1, d - 2, 8, w - 2, h - 10, Math.max(1, Math.round(w / 50)), 1, "pale", "bar")],
  "Chest of drawers": (s) => [...legs(s, 12, 6, "wood", 2, 0.5), box(0, 0, 11, s.w, s.d - 2, s.h - 11, "main", { round: 0.8 }), ...fronts(1.6, s.d - 2, 12.6, s.w - 3.2, s.h - 15.4, s.w > 90 ? 2 : 1, Math.max(1, Math.round((s.h - 14) / 23)), "pale", "knob")],
  Desk: (s) => {
    const { w, d, h } = s;
    const unit = Math.min(38, w * 0.3);
    return [
      ...legs(s, h - 3, 5, "dark", 1.8, 0),
      slab(0, 0, h - 3, w, d, 3, "main", 1),
      box(w - unit - 3, 4, h - 34, unit, d - 9, 31, "main", { round: 0.6 }),
      ...fronts(w - unit - 3, d - 5, h - 33.6, unit, 30.4, 1, 2, "pale", "knob"),
      box(w * 0.36, d * 0.44, h, 32, 21, 1.5, "metal", { round: 0.6 }),
      box(w * 0.36, d * 0.4, h + 0.8, 32, 1.2, 21, "metal", { lean: 14 }),
      box(w * 0.36 + 1.2, d * 0.4 + 0.9, h + 2.2, 29.6, 0.7, 18.4, "screen", { lean: 14 }),
      box(w * 0.08, d * 0.24, h, 21, 29, 0.6, "paper", { turn: -9 }),
      lathe(w * 0.84, d * 0.3, [[0, h], [4, h], [4.4, h + 9], [3.8, h + 9], [3.6, h + 1], [0, h + 1]], "accent"),
    ];
  },
  Piano: ({ w, d, h }) => {
    const [keys, board] = [Math.min(73, h * 0.6), d * 0.52];
    const octaves = Math.max(1, Math.round((w - 20) / 16.5));
    const step = (w - 14) / (octaves * 7);
    return [
      box(0, 0, 3, w, board, h - 5, "main", { round: 1 }),
      box(-0, 0, h - 2.6, w, board + 2, 2.6, "main", { round: 1 }),
      box(0, board - 2, keys - 9, w, d - board + 2, 8, "main", { round: 1 }),
      ...[0, w - 6].map((x) => box(x, board - 1, 3, 6, d - board - 1, keys + 6, "main", { round: 1.4 })),
      box(7, board + 2, keys - 1.4, w - 14, d - board - 5, 2.4, "white"),
      ...times(octaves * 7 - 1, (i) => i)
        .filter((i) => i % 7 !== 2 && i % 7 !== 6)
        .map((i) => box(7 + (i + 1) * step - step * 0.29, board + 2, keys + 0.6, step * 0.58, (d - board - 5) * 0.62, 1.4, "dark")),
      box(w * 0.32, board, keys + 14, w * 0.36, 1.4, 18, "paper", { lean: 10 }),
    ];
  },
  Bath: ({ w, d, h }) => {
    const rim = Math.min(8, w * 0.1);
    const low = h * 0.32;
    return [box(1.5, 1.5, 0, w - 3, d - 3, low, "main", { round: 2 }), ...[0, w - rim].map((x) => box(x, 0, 4, rim, d, h - 4, "main", { round: 3 })), ...[0, d - rim * 1.6].map((y) => box(rim * 0.4, y, 4, w - rim * 0.8, rim * 1.6, h - 4, "main", { round: 3 })), box(rim * 0.6, rim, h * 0.62, w - rim * 1.2, d - rim * 2, 1, "water"), rod([w / 2, rim * 0.8, h - 1], [w / 2, rim * 0.8, h + 15], 1.2, "metal"), rod([w / 2, rim * 0.6, h + 15], [w / 2, rim * 0.8 + 14, h + 13], 1.2, "metal")];
  },
  Shower: ({ w, d, h }) => [box(0, 0, 0, w, d, 5, "white", { round: 1.6 }), box(w * 0.42, d * 0.42, 5, w * 0.16, d * 0.16, 0.5, "metal"), box(0, d - 1.2, 5, w, 0.8, h - 15, "glass"), box(w - 1.2, 1, 5, 0.8, d - 2.2, h - 15, "glass"), rod([w * 0.5, 3, 95], [w * 0.5, 3, h - 2], 1, "metal"), rod([w * 0.5, 2, h - 3], [w * 0.5, d * 0.42, h - 3], 1, "metal"), lathe(w * 0.5, d * 0.42, [[0, h - 5], [11, h - 5], [11, h - 4], [0, h - 3]], "metal"), ...[0, w - 1.6].map((x) => box(x, d - 1.8, 5, 1.6, 1.6, h - 14, "metal"))],
  Washbasin: (s) => {
    const { w, d, h } = s;
    return [...legs(s, 18, 6, "dark", 1.6, 0), box(1, 0, 17, w - 2, d - 3, h - 31, "main", { round: 0.8 }), ...fronts(2, d - 3, 18, w - 4, h - 33, Math.max(1, Math.round(w / 45)), 1, "pale", "knob"), box(0, 0, h - 14, w, d, 13, "white", { round: 4 }), lathe(w / 2, d * 0.56, [[w * 0.36, h - 0.8], [w * 0.33, h - 1.1], [w * 0.2, h - 0.9], [0, h - 0.9]], "water", { stretch: 0.62 }), rod([w / 2, d * 0.14, h - 2], [w / 2, d * 0.14, h + 13], 1.2, "metal"), rod([w / 2, d * 0.12, h + 13], [w / 2, d * 0.42, h + 11], 1.2, "metal")];
  },
  Toilet: ({ w, d, h }) => {
    const [seat, tank] = [Math.min(42, h * 0.52), d * 0.26];
    const [r, y] = [w * 0.47, tank + (d - tank) * 0.5];
    const stretch = ((d - tank) * 0.52) / r;
    return [lathe(w / 2, y, [[0, 0], [r * 0.62, 0], [r * 0.56, seat * 0.4], [r * 0.96, seat * 0.86], [r, seat - 1], [r * 0.9, seat]], "main", { stretch, soft: true }), lathe(w / 2, y, [[r * 1.02, seat], [r * 1.02, seat + 2.4], [r * 0.9, seat + 3.6], [0, seat + 3.8]], "white", { stretch }), box(w * 0.2, 2, 0, w * 0.6, tank + 6, seat - 2, "main", { round: 4 }), box(w * 0.03, 0, seat - 3, w * 0.94, tank, h - seat + 2, "main", { round: 3 }), lathe(w / 2, tank / 2, [[0, h - 1], [3, h - 1], [3, h + 0.6], [0, h + 0.6]], "metal")];
  },
  "Washing machine": ({ w, d, h }) => {
    const r = Math.min(w, h) * 0.29;
    return [box(0, 0, 1, w, d - 3, h - 1, "main", { round: 1.6 }), box(1, d - 3.4, h - 13, w - 2, 1.6, 11, "white"), rod([w * 0.78, d - 3, h - 7.4], [w * 0.78, d - 0.4, h - 7.4], 2.8, "metal"), rod([w / 2, d - 3.6, h * 0.45], [w / 2, d - 0.6, h * 0.45], r, "metal"), rod([w / 2, d - 0.9, h * 0.45], [w / 2, d, h * 0.45], r * 0.8, "screen")];
  },
  "Wall block": ({ w, d, h }) => [box(0, 0, 0, w, d, h - 0.5, "main"), box(0, 0, h - 0.5, w, d, 0.5, "cut")],
  Box: ({ w, d, h }) => [box(0, 0, 0, w, d, h, "main", { round: Math.min(1.6, h * 0.1) })],
};

/** The parts of a piece, from its left back corner on the floor. */
export const partsOf = (kind: Kind, w: number, d: number, h: number, room = 260): Part[] => parts[kind]({ w, d, h, room });
