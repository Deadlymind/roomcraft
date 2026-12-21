import { expect, it } from "vitest";
import {
  sample,
  turn,
  fit,
  footprint,
  place,
  overlaps,
  readRoom,
} from "./plan";
it("keeps all example furniture inside the room", () => {
  for (const type of ["Lounge", "Bedroom", "Office"]) {
    const p = sample(type);
    expect(readRoom(JSON.stringify(p))).toEqual(p);
    expect(p.items.some((a) => p.items.some((b) => overlaps(a, b)))).toBe(
      false,
    );
  }
});
it("rotates around the centre and clamps outside moves", () => {
  const p = sample(),
    sofa = p.items[1],
    out = turn(sofa, p);
  expect(footprint(out).d).toBe(sofa.w);
  expect(fit({ ...sofa, x: 3000 }, p).x).toBe(p.w - sofa.w);
});
it("places new objects in a free spot", () => {
  const p = sample();
  const table = place(p, "Table");
  expect(p.items.some((i) => overlaps(table, i))).toBe(false);
});
it("rejects malformed or unsafe plans", () => {
  expect(() =>
    readRoom(JSON.stringify({ ...sample(), wall: "url(unsafe)" })),
  ).toThrow();
});
