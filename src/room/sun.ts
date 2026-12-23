// The sun: where it stands, when it rises, where its light lands in the room and when it reaches a piece.
//
// Directions are in the axes of the plan: x to the right, y to the lower wall, z up.
import { catalog, roleOf } from "./catalog";
import { areaOf, cornersOf, cut, type Point } from "./geometry";
import { isGlass, onWall } from "./openings";
import { type Item, type Plan, rectOf, type Shell, type Side, type Sky, wallDepth } from "./plan";

export type Vec = readonly [x: number, y: number, z: number];
export type Span = [from: number, to: number];

const rad = Math.PI / 180;

/** Declination in radians and equation of time in minutes (Spencer's series, good to about a minute). */
function season(day: number): { tilt: number; late: number } {
  const g = ((2 * Math.PI) / 365) * (day - 1);
  return {
    tilt: 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g),
    late: 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g)),
  };
}

/** A year of 365 days, so that day 60 is always 1 March. */
const plainYear = (now = new Date()): number => {
  const year = now.getFullYear();
  return new Date(Date.UTC(year, 1, 29)).getUTCMonth() === 1 ? year + 1 : year;
};
export const dateOf = (day: number, year = plainYear()): Date => new Date(Date.UTC(year, 0, day, 12));
export const dayOf = (month: number, date: number): number => Math.round((Date.UTC(2027, month - 1, date) - Date.UTC(2027, 0, 1)) / 86_400_000) + 1;
export const today = (now = new Date()): number => Math.min(365, dayOf(now.getMonth() + 1, now.getDate()));

const offsets = new Map<string, number>();
/** Minutes that clocks in a time zone are ahead of UTC on that day, summer time included. */
export function offsetOf(zone: string, day: number, year = plainYear()): number {
  const key = `${zone} ${day} ${year}`;
  const known = offsets.get(key);
  if (known !== undefined) return known;
  let ahead = 0;
  try {
    const date = dateOf(day, year);
    const parts = new Intl.DateTimeFormat("en-US", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" }).formatToParts(date);
    const read = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((part) => part.type === type)?.value);
    ahead = Math.round((Date.UTC(read("year"), read("month") - 1, read("day"), read("hour"), read("minute")) - date.getTime()) / 60_000);
  } catch {
    // A zone this browser does not know: its clocks then follow the sun.
  }
  offsets.set(key, ahead);
  return ahead;
}

/**
 * What to add to a clock to get the time of the sun, whose noon is when it stands highest. At most half a day:
 * the clocks of Samoa are 13 hours ahead, although it lies far in the west. There it is only another day.
 */
function sunShift({ place, day }: Sky, year = plainYear()): number {
  if (!place.zone) return 0;
  const shift = 4 * place.lon + season(day).late - offsetOf(place.zone, day, year);
  return shift - 1440 * Math.round(shift / 1440);
}

export type Sun = { /** Unit vector from the room towards the sun. */ toward: Vec; /** Degrees above the horizon. */ altitude: number; /** Degrees clockwise from north. */ azimuth: number };

/** Where the sun stands at a time on the clock, in minutes after midnight. */
export function sunAt(sky: Sky, clock: number, year = plainYear()): Sun {
  const { tilt } = season(sky.day);
  const lat = sky.place.lat * rad;
  const hour = ((clock + sunShift(sky, year)) / 4 - 180) * rad;
  const east = -Math.cos(tilt) * Math.sin(hour);
  const north = Math.cos(lat) * Math.sin(tilt) - Math.sin(lat) * Math.cos(tilt) * Math.cos(hour);
  const up = Math.sin(lat) * Math.sin(tilt) + Math.cos(lat) * Math.cos(tilt) * Math.cos(hour);
  const turn = sky.north * rad;
  return {
    toward: [east * Math.cos(turn) + north * Math.sin(turn), east * Math.sin(turn) - north * Math.cos(turn), up],
    altitude: Math.asin(Math.max(-1, Math.min(1, up))) / rad,
    azimuth: (Math.atan2(east, north) / rad + 360) % 360,
  };
}

/** Sunrise and sunset on the clock. A day without either is empty or the whole day. */
export function daylight(sky: Sky, year = plainYear()): Span {
  const { tilt } = season(sky.day);
  const lat = sky.place.lat * rad;
  const half = (Math.sin(-0.833 * rad) - Math.sin(lat) * Math.sin(tilt)) / (Math.cos(lat) * Math.cos(tilt));
  const noon = 720 - sunShift(sky, year);
  if (half >= 1) return [noon, noon];
  if (half <= -1) return [noon - 720, noon + 720];
  const wide = (Math.acos(half) / rad) * 4;
  return [noon - wide, noon + wide];
}

type Pane = { side: Side; from: number; to: number; low: number; high: number };
const panesOf = (room: Shell): Pane[] => room.openings.filter((one) => isGlass(one.kind)).map((one) => ({ side: one.side, from: one.at, to: one.at + one.w, low: one.sill, high: one.sill + one.h }));

type Block = { x: number; y: number; w: number; d: number; h: number };
const blocksOf = (plan: Plan, except: number): Block[] =>
  plan.items.filter((one) => one.id !== except && roleOf(one.kind) !== "flat" && one.kind !== "Floor lamp").map((one) => ({ ...rectOf(one), h: one.h }));

/** Whether a ray from a point in the room leaves it through glass, and through the depth of the wall as well. */
function escapes(room: Shell, panes: readonly Pane[], blocks: readonly Block[], [x, y, z]: Vec, [sx, sy, sz]: Vec): boolean {
  if (sz <= 0) return false;
  const tx = sx > 0 ? (room.w - x) / sx : sx < 0 ? -x / sx : Number.POSITIVE_INFINITY;
  const ty = sy > 0 ? (room.d - y) / sy : sy < 0 ? -y / sy : Number.POSITIVE_INFINITY;
  const t = Math.min(tx, ty);
  const high = z + sz * t;
  if (!Number.isFinite(t) || high > room.h) return false;
  const across = tx < ty;
  const side: Side = across ? (sx > 0 ? "right" : "left") : sy > 0 ? "bottom" : "top";
  const along = across ? y + sy * t : x + sx * t;
  const more = wallDepth / Math.abs(across ? sx : sy);
  const alongOut = along + (across ? sy : sx) * more;
  const highOut = high + sz * more;
  if (!panes.some((one) => one.side === side && along > one.from && along < one.to && high > one.low && high < one.high && alongOut > one.from && alongOut < one.to && highOut < one.high)) return false;
  return !blocks.some((one) => {
    let near = 0;
    let far = t;
    for (const [from, to, at, way] of [
      [one.x, one.x + one.w, x, sx],
      [one.y, one.y + one.d, y, sy],
    ]) {
      if (Math.abs(way) < 1e-9) {
        if (at <= from || at >= to) return false;
        continue;
      }
      const a = (from - at) / way;
      const b = (to - at) / way;
      near = Math.max(near, Math.min(a, b));
      far = Math.min(far, Math.max(a, b));
    }
    return near < far && z + sz * near < one.h;
  });
}

/** Nine points on the surface where one sits, lies or works. */
function pointsOn(item: Item): Vec[] {
  const r = rectOf(item);
  const z = Math.min(catalog[item.kind].rest ?? item.h, item.h) + 0.5;
  return [0.2, 0.5, 0.8].flatMap((v) => [0.2, 0.5, 0.8].map((u): Vec => [r.x + r.w * u, r.y + r.d * v, z]));
}

/** The share of a piece that lies in the sun, from 0 to 1. */
export function sunlit(plan: Plan, item: Item, toward: Vec): number {
  const panes = panesOf(plan);
  const blocks = blocksOf(plan, item.id);
  const points = pointsOn(item);
  return points.filter((point) => escapes(plan, panes, blocks, point, toward)).length / points.length;
}

/** The times of the day when at least a third of a piece is in the sun. */
export function sunOn(plan: Plan, sky: Sky, item: Item, year = plainYear(), step = 10): Span[] {
  const panes = panesOf(plan);
  if (!panes.length) return [];
  const blocks = blocksOf(plan, item.id);
  const points = pointsOn(item);
  const lit = (clock: number) => {
    const { toward } = sunAt(sky, clock, year);
    let count = 0;
    for (const point of points) if (escapes(plan, panes, blocks, point, toward)) count += 1;
    return count >= 3;
  };
  /** The minute at which it changes, somewhere between two times. */
  const edge = (from: number, to: number, before: boolean) => {
    let a = from;
    let b = to;
    while (b - a > 1) {
      const middle = (a + b) / 2;
      if (lit(middle) === before) a = middle;
      else b = middle;
    }
    return Math.round((a + b) / 2);
  };
  const [rise, set] = daylight(sky, year);
  const out: Span[] = [];
  let began: number | null = null;
  let was = false;
  for (let clock = rise; clock <= set + step; clock += step) {
    const now = clock <= set && lit(clock);
    if (now && !was) began = edge(clock - step, clock, false);
    if (!now && was && began !== null) {
      out.push([Math.max(0, began), Math.min(1440, edge(clock - step, clock, true))]);
      began = null;
    }
    was = now;
  }
  return out.filter(([a, b]) => b - a >= 2);
}

export type Week = { day: number; light: Span; lit: Span[] };
/** Every seventh day of the year: when it is light outside and when the piece is in the sun. */
export function sunYear(plan: Plan, sky: Sky, item: Item, year = plainYear()): { weeks: Week[]; hours: number } {
  const weeks = Array.from({ length: 53 }, (_, index): Week => {
    const day = Math.min(365, 1 + index * 7);
    const then = { ...sky, day };
    return { day, light: daylight(then, year), lit: sunOn(plan, then, item, year, 15) };
  });
  const minutes = weeks.slice(0, 52).reduce((sum, week) => sum + week.lit.reduce((part, [a, b]) => part + b - a, 0), 0);
  return { weeks, hours: (minutes / 60) * (365 / 52) };
}

export type Patch = { id: number; points: Point[]; area: number };
/** The sun on the floor: one patch for every window it shines through, cut off where the room ends. */
export function patchesOf(room: Shell, [sx, sy, sz]: Vec): Patch[] {
  if (sz <= 0.01) return [];
  const floor = cornersOf({ x: 0, y: 0, w: room.w, d: room.d });
  return room.openings.flatMap((one) => {
    if (!isGlass(one.kind)) return [];
    const [ox, oy] = onWall(room, one.side, 0, -1);
    const [ix, iy] = onWall(room, one.side, 0, 0);
    // Only walls that face the sun let it in.
    if ((ox - ix) * sx + (oy - iy) * sy <= 0.01) return [];
    const frame = (deep: number): Point[] =>
      [
        [one.at, one.sill],
        [one.at + one.w, one.sill],
        [one.at + one.w, one.sill + one.h],
        [one.at, one.sill + one.h],
      ].map(([far, z]) => {
        const [x, y] = onWall(room, one.side, far, deep);
        return [x - (sx * z) / sz, y - (sy * z) / sz];
      });
    const points = cut(cut(frame(0), frame(-wallDepth)), floor);
    const area = areaOf(points);
    return area > 1 ? [{ id: one.id, points, area }] : [];
  });
}
