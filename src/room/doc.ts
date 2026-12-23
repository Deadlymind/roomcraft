// Room files. Version 2 carries the openings, the sun and a second layout; files of version 1,
// which held only the furniture, still open.
import { homePlace } from "@/settings";
import { catalog, isKind, type Kind } from "./catalog";
import { hair, tidy } from "./measure";
import { fitOpening, freeOpening, lengthOf, openingSize } from "./openings";
import { type Doc, fit, footprint, type Item, limits, type Opening, openingKinds, patterns, type Place, type Shell, sides } from "./plan";
import { today } from "./sun";

/** A room and the time of day it is looked at. */
export type Saved = { doc: Doc; time: number };

/** What is wrong with a file, as a sentence for the person who opened it. */
export class RoomError extends Error {}

const wrongFile = "This isn’t a room saved with RoomCraft. Choose a file that ends in .room.json.";
const fail = (message: string): never => {
  throw new RoomError(message);
};

type Loose = Record<string, unknown>;
const isObject = (value: unknown): value is Loose => typeof value === "object" && value !== null && !Array.isArray(value);
const isColor = (value: unknown): value is string => typeof value === "string" && /^#[\da-f]{6}$/i.test(value);
const isWhole = (value: unknown, low: number, high: number): value is number => Number.isInteger(value) && (value as number) >= low && (value as number) <= high;
const isNumber = (value: unknown, low: number, high: number): value is number => typeof value === "number" && Number.isFinite(value) && value >= low && value <= high;
/** A length may have decimals, because feet and inches come to some. Two of them can add up to a hair too much. */
const isLength = (value: unknown, low: number, high: number): value is number => isNumber(value, low, high + hair);
/** One line of text without control characters. */
export const line = (value: unknown, most: number): string =>
  typeof value === "string"
    ? value
        .replace(/[\p{Cc}\p{Zl}\p{Zp}]+/gu, " ")
        .trim()
        .slice(0, most)
    : "";

function readItem(value: unknown, room: { w: number; d: number; h: number }, taken: Set<number>, short: boolean): Item {
  const bad = "This room file is damaged: a piece of furniture has an impossible size or place.";
  if (!isObject(value) || !isKind(value.kind)) return fail("This room file has a piece of furniture that RoomCraft doesn’t know.");
  const kind: Kind = value.kind;
  const size = catalog[kind].size;
  // Links leave out whatever is as in the catalogue.
  const read = (key: string, fallback: unknown): unknown => (value[key] === undefined && short ? fallback : value[key]);
  const item = { id: value.id, kind, x: value.x, y: value.y, w: read("w", size[0]), d: read("d", size[1]), h: read("h", size[2]), angle: read("angle", 0), color: read("color", catalog[kind].color) };
  if (
    !isWhole(item.id, 1, 999_999) ||
    taken.has(item.id) ||
    !isLength(item.w, ...limits.piece) ||
    !isLength(item.d, ...limits.piece) ||
    !isLength(item.h, 1, room.h) ||
    !(item.angle === 0 || item.angle === 90 || item.angle === 180 || item.angle === 270) ||
    !isColor(item.color)
  )
    return fail(bad);
  const { w, d } = footprint({ w: item.w, d: item.d, angle: item.angle });
  if (!isLength(item.x, 0, room.w - w) || !isLength(item.y, 0, room.d - d)) return fail(bad);
  taken.add(item.id);
  const name = line(value.name, limits.name);
  // Only what the editor understands is kept, so nothing foreign travels on in the next file.
  return fit({ id: item.id, kind, x: item.x, y: item.y, w: item.w, d: item.d, h: item.h, angle: item.angle, color: item.color, ...(name && { name }), ...(value.have === true && { have: true }) }, room);
}

function readOpening(value: unknown, room: { w: number; d: number; h: number }, taken: Set<number>): Opening {
  const bad = "This room file is damaged: a door or window has an impossible size or place.";
  if (!isObject(value)) return fail(bad);
  const kind = openingKinds.find((one) => one === value.kind);
  const side = sides.find((one) => one === value.side);
  const { id, at, w, h, sill, hinge = "start", swing = kind && openingSize[kind].swing } = value;
  if (!kind || !side || !isWhole(id, 1, 999_999) || taken.has(id) || !isLength(at, 0, 1200) || !isLength(w, 40, 1200) || !isLength(h, 30, 400) || !isLength(sill, 0, 400)) return fail(bad);
  if (!(hinge === "start" || hinge === "end") || !(swing === "in" || swing === "out" || swing === "none") || at + w > lengthOf(room, side) + hair || sill + h > room.h + hair) return fail(bad);
  taken.add(id);
  return fitOpening({ id, kind, side, at, w, h, sill, hinge, swing }, room);
}

function readOpenings(value: unknown, room: Omit<Shell, "openings">): Opening[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > limits.openings) return fail(wrongFile);
  const taken = new Set<number>();
  const openings: Opening[] = [];
  for (const one of value) {
    const opening = readOpening(one, room, taken);
    if (freeOpening(opening, { ...room, openings })?.at !== opening.at) return fail("This room file is damaged: two doors or windows are in the same place.");
    openings.push(opening);
  }
  return openings;
}

function readPlace(value: Loose): Place {
  const { lat, lon, zone } = value;
  if (!isNumber(lat, -90, 90) || !isNumber(lon, -180, 180)) return homePlace();
  let known = "";
  if (typeof zone === "string" && /^[\w+\-/]{1,64}$/.test(zone))
    try {
      new Intl.DateTimeFormat("en", { timeZone: zone });
      known = zone;
    } catch {
      // Named in another browser: its clocks then follow the sun.
    }
  return { lat, lon, zone: known };
}

function readItems(value: unknown, room: { w: number; d: number; h: number }, short: boolean): Item[] {
  if (!Array.isArray(value)) return fail(wrongFile);
  if (value.length > limits.items) return fail("This room has more than 80 pieces, which is more than RoomCraft can open.");
  const taken = new Set<number>();
  return value.map((one) => readItem(one, room, taken, short));
}

/** Checks everything a file or a link says before the editor sees it. */
export function readSaved(value: unknown, short = false): Saved {
  if (!isObject(value)) return fail(wrongFile);
  const now = { north: 180, day: today(), place: homePlace() };
  if (value.format === undefined) {
    // Version 1: a flat list of furniture in a room of 2.6 m.
    if (!isWhole(value.w, ...limits.side) || !isWhole(value.d, ...limits.side) || !isColor(value.wall) || !isColor(value.floor)) return fail(wrongFile);
    const shell = { w: value.w, d: value.d, h: 260, floor: value.floor, pattern: "boards" as const, wall: value.wall, openings: [] };
    return { doc: { title: "", shell, sky: now, layouts: [readItems(value.items, shell, false)], active: 0 }, time: 780 };
  }
  if (value.format !== "roomcraft") return fail(wrongFile);
  if (value.version !== 2) return fail("This room was saved with a newer version of RoomCraft. Reload the page, then open it again.");
  const { room, sun, layouts } = value;
  if (!isObject(room) || !isObject(sun) || !Array.isArray(layouts) || layouts.length < 1 || layouts.length > 2) return fail(wrongFile);
  if (!isLength(room.w, ...limits.side) || !isLength(room.d, ...limits.side) || !isLength(room.h, ...limits.height) || !isColor(room.wall) || !isColor(room.floor))
    return fail("This room file is damaged: the room has an impossible size or colour.");
  const shell: Omit<Shell, "openings"> = { w: tidy(room.w), d: tidy(room.d), h: tidy(room.h), floor: room.floor, pattern: patterns.find((one) => one === room.pattern) ?? "boards", wall: room.wall };
  return {
    doc: {
      title: line(value.title, limits.title),
      shell: { ...shell, openings: readOpenings(room.openings, shell) },
      sky: { north: isWhole(sun.north, 0, 359) ? sun.north : 180, day: isWhole(sun.day, 1, 365) ? sun.day : today(), place: readPlace(sun) },
      layouts: layouts.map((one) => readItems(one, shell, short)),
      active: value.active === 1 && layouts.length === 2 ? 1 : 0,
    },
    time: isWhole(sun.time, 0, 1439) ? sun.time : 780,
  };
}

/** The text of a file, as `readSaved` takes it. */
export function parseRoom(text: string): Saved {
  if (text.length > 400_000) return fail(wrongFile);
  let value: unknown;
  try {
    value = JSON.parse(text.replace(/^\uFEFF/, ""));
  } catch {
    return fail(wrongFile);
  }
  return readSaved(value);
}

/** The room in a file. No room is a megabyte large, so whatever is larger is not even read. */
export async function openRoom(file: Blob): Promise<Saved> {
  return file.size > 1_000_000 ? fail(wrongFile) : parseRoom(await file.text());
}

/** The room as plain data. In short form it leaves out what is as in the catalogue. */
export function pack({ doc, time }: Saved, short = false): Loose {
  const { north, day, place } = doc.sky;
  return {
    format: "roomcraft",
    version: 2,
    title: doc.title,
    room: doc.shell,
    sun: { north, day, lat: place.lat, lon: place.lon, zone: place.zone, time: Math.round(time) },
    layouts: doc.layouts.map((items) =>
      items.map((item) => {
        if (!short) return item;
        const { size, color } = catalog[item.kind];
        const { id, kind, x, y, w, d, h, angle, ...rest } = item;
        return { id, kind, x, y, ...(w !== size[0] && { w }), ...(d !== size[1] && { d }), ...(h !== size[2] && { h }), ...(angle && { angle }), ...rest, ...(item.color === color && { color: undefined }) };
      }),
    ),
    active: doc.active,
  };
}

export const roomFile = (saved: Saved): Blob => new Blob([`${JSON.stringify(pack(saved), null, 1)}\n`], { type: "application/json" });
