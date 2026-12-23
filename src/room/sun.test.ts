import { describe, expect, it } from "vitest";
import { areaOf } from "./geometry";
import { byName, cityNamed, cityOf, guessPlace, placeOf, places } from "./places";
import { piece, type Place, type Plan, planOf, type Sky } from "./plan";
import { sample } from "./samples";
import { dateOf, dayOf, daylight, offsetOf, patchesOf, sunAt, sunlit, sunOn, sunYear } from "./sun";

const year = 2027;
const skyOf = (zone: string, month: number, date: number, north = 180): Sky => ({ north, day: dayOf(month, date), place: placeOf(zone) as Place });
const minutes = (hours: number, rest: number) => hours * 60 + rest;
const near = (value: number, wanted: number, by: number) => expect(Math.abs(value - wanted), `${value} instead of ${wanted}`).toBeLessThanOrEqual(by);

describe("the days of the year", () => {
  it("are counted from 1 January and leave out 29 February", () => {
    expect(dayOf(1, 1)).toBe(1);
    expect(dayOf(3, 1)).toBe(60);
    expect(dayOf(12, 31)).toBe(365);
    expect(dateOf(60, year).toISOString().slice(0, 10)).toBe("2027-03-01");
  });

  it("know when clocks are put forward", () => {
    expect(offsetOf("Europe/Paris", dayOf(1, 15), year)).toBe(60);
    expect(offsetOf("Europe/Paris", dayOf(7, 15), year)).toBe(120);
    expect(offsetOf("Asia/Kolkata", dayOf(7, 15), year)).toBe(330);
    expect(offsetOf("Nowhere/Atlantis", 1, year)).toBe(0);
  });
});

describe("sunrise and sunset", () => {
  // Published times of these cities, to the minute.
  it.each([
    ["Europe/Paris", 6, 21, minutes(5, 47), minutes(21, 58)],
    ["Europe/Paris", 12, 21, minutes(8, 41), minutes(16, 56)],
    ["Europe/London", 6, 21, minutes(4, 43), minutes(21, 21)],
    ["Australia/Sydney", 12, 21, minutes(5, 41), minutes(20, 5)],
    ["America/New_York", 3, 20, minutes(6, 59), minutes(19, 8)],
  ])("%s on %i/%i", (zone, month, date, rise, set) => {
    const [from, until] = daylight(skyOf(zone, month, date), year);
    near(from, rise, 4);
    near(until, set, 4);
  });

  it("are missing when the sun stays up or down", () => {
    const polar = (month: number): Sky => ({ north: 0, day: dayOf(month, 21), place: { lat: 78, lon: 15, zone: "" } });
    const [from, until] = daylight(polar(6), year);
    expect(until - from).toBe(1440);
    const [a, b] = daylight(polar(12), year);
    expect(a).toBe(b);
  });
});

describe("where the sun stands", () => {
  it("is highest in the south at noon, and in the north on the other half of the earth", () => {
    const paris = skyOf("Europe/Paris", 6, 21);
    const [rise, set] = daylight(paris, year);
    const noon = sunAt(paris, (rise + set) / 2, year);
    near(noon.altitude, 90 - 48.9 + 23.4, 0.3);
    near(noon.azimuth, 180, 0.5);
    const sydney = skyOf("Australia/Sydney", 6, 21);
    const [from, until] = daylight(sydney, year);
    const { azimuth } = sunAt(sydney, (from + until) / 2, year);
    near(Math.min(azimuth, 360 - azimuth), 0, 0.5);
  });

  it("rises in the east when day and night are equally long", () => {
    const sky = skyOf("Europe/Berlin", 3, 21);
    near(sunAt(sky, daylight(sky, year)[0], year).azimuth, 90, 2);
  });

  it("turns with the plan", () => {
    const noon = { north: 0, day: dayOf(3, 21), place: { lat: 45, lon: 0, zone: "" } };
    const time = daylight(noon, year).reduce((a, b) => a + b, 0) / 2;
    // North at the top: the sun stands beyond the lower wall. North at the bottom: beyond the upper one.
    expect(sunAt(noon, time, year).toward[1]).toBeGreaterThan(0.5);
    expect(sunAt({ ...noon, north: 180 }, time, year).toward[1]).toBeLessThan(-0.5);
    // North on the right: the sun comes from the left.
    expect(sunAt({ ...noon, north: 90 }, time, year).toward[0]).toBeLessThan(-0.5);
    for (const north of [0, 37, 180, 301]) near(Math.hypot(...sunAt({ ...noon, north }, 600, year).toward), 1, 1e-9);
  });
});

/** An empty room of 4 by 3.5 m with one window of 120 cm in the upper wall, which faces south. */
const room: Plan = planOf(sample("Empty"));
const sky = skyOf("Europe/Paris", 12, 21);

describe("sunlight in the room", () => {
  it("falls through the window and stays inside", () => {
    const { toward } = sunAt(sky, minutes(12, 50), year);
    const [patch] = patchesOf(room, toward);
    expect(patch.area).toBeGreaterThan(1000);
    expect(patch.area).toBe(areaOf(patch.points));
    for (const [x, y] of patch.points) {
      expect(x).toBeGreaterThanOrEqual(-1e-6);
      expect(x).toBeLessThanOrEqual(room.w + 1e-6);
      expect(y).toBeGreaterThanOrEqual(-1e-6);
      expect(y).toBeLessThanOrEqual(room.d + 1e-6);
    }
  });

  it("moves from left to right over a floor in the south", () => {
    const middle = (time: number) => {
      const [patch] = patchesOf(room, sunAt(sky, time, year).toward);
      return patch.points.reduce((sum, [x]) => sum + x, 0) / patch.points.length;
    };
    // Seen from inside, looking south: morning light from the left lands on the right.
    expect(middle(minutes(14, 0))).toBeLessThan(middle(minutes(11, 30)));
  });

  it("does not come in at night, from behind, or through a door of wood", () => {
    expect(patchesOf(room, sunAt(sky, minutes(23, 0), year).toward)).toEqual([]);
    expect(patchesOf(room, sunAt({ ...sky, north: 0 }, minutes(12, 50), year).toward)).toEqual([]);
    const door = { ...room, openings: room.openings.map((one) => ({ ...one, kind: "Door" as const })) };
    expect(patchesOf(door, sunAt(sky, minutes(12, 50), year).toward)).toEqual([]);
  });

  it("reaches a chair at the window, not one behind a wardrobe", () => {
    const chair = piece("Armchair", 1, 150, 130, 180);
    const { toward } = sunAt(sky, minutes(12, 50), year);
    const free = { ...room, items: [chair] };
    expect(sunlit(free, chair, toward)).toBeGreaterThan(0.3);
    const behind = { ...room, items: [chair, piece("Wardrobe", 2, 120, 10)] };
    expect(sunlit(behind, chair, toward)).toBe(0);
    expect(sunlit(free, chair, sunAt(sky, minutes(2, 0), year).toward)).toBe(0);
  });

  it("is given as times of the day, which lie between sunrise and sunset", () => {
    const chair = piece("Armchair", 1, 150, 130, 180);
    const spans = sunOn({ ...room, items: [chair] }, sky, chair, year);
    const [rise, set] = daylight(sky, year);
    expect(spans.length).toBeGreaterThan(0);
    for (const [from, until] of spans) {
      expect(from).toBeGreaterThanOrEqual(Math.floor(rise));
      expect(until).toBeLessThanOrEqual(Math.ceil(set));
      expect(until).toBeGreaterThan(from);
      // The edges are exact: it is light inside them and dark just outside.
      const lit = (time: number) => sunlit({ ...room, items: [chair] }, chair, sunAt(sky, time, year).toward) >= 1 / 3 - 1e-9;
      expect(lit((from + until) / 2)).toBe(true);
      if (from > rise + 2) expect(lit(from - 2)).toBe(false);
      if (until < set - 2) expect(lit(until + 2)).toBe(false);
    }
  });

  it("adds up over a year, and is nothing in a room that faces north", () => {
    const chair = piece("Armchair", 1, 150, 130, 180);
    const plan = { ...room, items: [chair] };
    const south = sunYear(plan, sky, chair, year);
    expect(south.weeks).toHaveLength(53);
    expect(south.weeks.at(-1)?.day).toBe(365);
    expect(south.hours).toBeGreaterThan(100);
    expect(south.hours).toBeLessThan(2500);
    expect(sunYear(plan, { ...sky, north: 0 }, chair, year).hours).toBeLessThan(south.hours / 4);
  });
});

describe("the place", () => {
  it("is guessed from the time zone, also under its newer name", () => {
    expect(guessPlace("Asia/Tokyo").lat).toBe(35.7);
    expect(guessPlace("Europe/Kyiv").zone).toBe("Europe/Kiev");
    expect(guessPlace("UTC").zone).toBe("Europe/Paris");
    expect(["Europe/Kiev", "America/Sao_Paulo", "America/New_York"].map((zone) => cityOf(guessPlace(zone)))).toEqual(["Kyiv", "São Paulo", "New York"]);
    for (const one of places) {
      expect(Math.abs(one.lat), one.zone).toBeLessThan(90);
      expect(Math.abs(one.lon), one.zone).toBeLessThanOrEqual(180);
      // Local noon by the clock is never far from noon by the sun, in the middle between its rise and its fall.
      const [rise, set] = daylight({ north: 0, day: 15, place: one }, year);
      expect(Math.abs((rise + set) / 2 - 720), one.zone).toBeLessThan(200);
    }
  });

  it("knows on which side of the date line the clocks are", () => {
    const samoa = { north: 0, day: dayOf(6, 21), place: guessPlace("Pacific/Apia") };
    const [rise, set] = daylight(samoa, year);
    // 13.8 degrees south and 171.8 west, with clocks 13 hours ahead: the sun is highest at 12:29, and 5 hours 39 minutes up before that.
    expect(Math.abs(rise - minutes(6, 49.5))).toBeLessThan(2);
    expect(Math.abs(set - minutes(18, 8))).toBeLessThan(2);
    expect(sunAt(samoa, 749, year).altitude).toBeCloseTo(90 - 13.8 - 23.44, 0);
  });

  it("has a city for every time zone, whose clock shows the same or an hour more or less", () => {
    const apart = (a: string, b: string, day: number) => {
      const between = Math.abs(offsetOf(a, day, year) - offsetOf(b, day, year)) % 1440;
      return Math.min(between, 1440 - between);
    };
    // Islands with a few thousand people at most, far from any city that has a sun like theirs.
    const lonely = ["Atlantic/South_Georgia", "Pacific/Easter", "Pacific/Pitcairn"];
    const off = Intl.supportedValuesOf("timeZone").filter((zone) => !/^(Etc\/|UTC$|GMT)/.test(zone) && !lonely.includes(zone) && [15, 196].some((day) => apart(zone, guessPlace(zone).zone, day) > 60));
    expect(off).toEqual([]);
  });

  it("can be one of several cities with the same clock", () => {
    const miami = cityNamed("Miami");
    expect(miami).toMatchObject({ zone: "America/New_York" });
    if (!miami) return;
    expect(cityOf(miami)).toBe("Miami");
    // Noon in Miami at the winter solstice: 90 − 25.8 − 23.4 degrees. In New York 14.9 degrees less.
    const height = (place: Place) => Math.max(...Array.from({ length: 240 }, (_, i) => sunAt({ north: 0, day: 355, place }, 600 + i, year).altitude));
    expect(height(miami)).toBeCloseTo(40.8, 0);
    expect(height(guessPlace("America/New_York"))).toBeCloseTo(25.9, 0);
    expect(new Set(byName.map((one) => one.name)).size).toBe(byName.length);
    for (const { name, place } of byName) expect(cityOf(place), name).toBe(name);
  });
});
