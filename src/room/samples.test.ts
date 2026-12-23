import { describe, expect, it } from "vitest";
import { inspect } from "./checks";
import { changeItem, changeOpening, resizeRoom } from "./edit";
import { imperial, inch, metric } from "./measure";
import { overlaps, planOf, rectOf } from "./plan";
import { placeOf } from "./places";
import { inPlace, plaster, sample, sampleNames, untouched } from "./samples";

const isWhole = (cm: number): boolean => Math.abs(cm / inch - Math.round(cm / inch)) < 0.005;
const same = (name: string): string => name;

describe("the rooms to start from, in inches", () => {
  it.each(sampleNames)("%s has whole inches everywhere, and is as tidy as in centimetres", (name) => {
    const doc = sample(name, undefined, name, imperial);
    const plan = planOf(doc);
    const lengths = [plan.w, plan.d, plan.h, ...plan.openings.flatMap(({ at, w, h, sill }) => [at, w, h, sill]), ...plan.items.flatMap(({ x, y, w, d, h }) => [x, y, w, d, h])];
    expect(lengths.filter((one) => !isWhole(one))).toEqual([]);
    for (const item of plan.items) {
      const r = rectOf(item);
      expect(r.x + r.w, item.kind).toBeLessThanOrEqual(plan.w);
      expect(r.y + r.d, item.kind).toBeLessThanOrEqual(plan.d);
    }
    for (const a of plan.items) for (const b of plan.items) expect(overlaps(a, b), `${a.kind} and ${b.kind}`).toBe(false);
    expect(inspect(plan).checks).toEqual([]);
    // The same room, give or take an inch.
    const metres = planOf(sample(name));
    expect(Math.abs(plan.w - metres.w)).toBeLessThan(inch);
    plan.items.forEach((item, index) => expect(Math.hypot(item.x - metres.items[index].x, item.y - metres.items[index].y), item.kind).toBeLessThan(3 * inch));
  });
});

describe("a room to start from in another city", () => {
  it("is turned round south of the equator, and back again", () => {
    const lounge = sample("Lounge");
    const sydney = placeOf("Australia/Sydney");
    expect(sydney).toBeDefined();
    if (!sydney) return;
    const south = inPlace(lounge, sydney);
    expect(south.sky).toMatchObject({ north: (lounge.sky.north + 180) % 360, place: sydney });
    expect(inPlace(south, lounge.sky.place)).toEqual(lounge);
    expect(sample("Lounge", sydney).sky).toEqual(south.sky);
  });
});

describe("a room that nobody has changed", () => {
  it.each(sampleNames)("is recognised, whatever its city, day, language or units: %s", (name) => {
    for (const grid of [metric, imperial]) {
      const doc = sample(name, placeOf("Australia/Sydney"), `${name} in French`, grid);
      expect(untouched({ ...doc, sky: { ...doc.sky, day: 7 } }, (one) => `${one} in French`)).toBe(true);
    }
  });

  it("is so on the home page too, whose lounge has plastered walls", () => {
    const lounge = sample("Lounge");
    expect(untouched({ ...lounge, shell: { ...lounge.shell, wall: plaster } }, same)).toBe(true);
  });

  it("is somebody's own as soon as anything in it is different", () => {
    const lounge = sample("Lounge");
    for (const [change, doc] of Object.entries({
      "a moved piece": changeItem(lounge, 2, (one) => ({ ...one, x: one.x + 1 })),
      "a colour": changeItem(lounge, 2, (one) => ({ ...one, color: "#123456" })),
      "a window": changeOpening(lounge, 1, (one) => ({ ...one, at: one.at + 5 })),
      "the size": resizeRoom(lounge, { w: 700 }),
      "the walls": { ...lounge, shell: { ...lounge.shell, wall: "#ffffff" } },
      "the name": { ...lounge, title: "Mine" },
      "the way it faces": { ...lounge, sky: { ...lounge.sky, north: 200 } },
      "a second layout": { ...lounge, layouts: [lounge.layouts[0], lounge.layouts[0]] },
    }))
      expect(untouched(doc, same), change).toBe(false);
  });
});
