import { expect, it } from "vitest";
import {
  sample,
  turn,
  fit,
  footprint,
  place,
  overlaps,
  readRoom,
  piece,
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
it("keeps a mixed odd/even footprint centred after four quarter turns", () => {
  const sofa = piece("Sofa", 1, 120, 130);
  let current = sofa;
  for (let i = 0; i < 4; i++) current = turn(current, sample("Empty"));
  expect(current).toEqual(sofa);
});
it("uses narrow spaces that do not start on a grid line", () => {
  const room = { ...sample("Empty"), w: 153, d: 150 };
  room.items.push({ ...piece("Desk", 1, 0, 0), w: 107, d: 150 });
  const chair = place(room, "Chair");
  expect(chair.x).toBe(107);
  expect(overlaps(room.items[0], chair)).toBe(false);
});
it("rotates a long piece to preserve its catalog size", () => {
  const room = { ...sample("Empty"), w: 150 };
  expect(place(room, "Sofa")).toMatchObject({ angle: 90, w: 215, d: 92 });
});
it("handles maximum IDs, BOM and unrelated data on imported plans", () => {
  const desk = { ...piece("Desk", 999999, 0, 0), extra: "discard" };
  const room = readRoom(
    "\uFEFF" +
      JSON.stringify({
        ...sample("Empty"),
        notes: "discard",
        items: [desk],
      }),
  );
  expect(room).not.toHaveProperty("notes");
  expect(room.items[0]).not.toHaveProperty("extra");
  room.items.push(place(room, "Desk", desk));
  expect(room.items[1].id).toBe(1);
  expect(readRoom(JSON.stringify(room)).items).toHaveLength(2);
});
it("rejects duplicate IDs and rotated pieces crossing the back wall", () => {
  const room = sample("Empty");
  const desk = piece("Desk", 1, 0, 0);
  for (const items of [[desk, desk], [{ ...desk, y: 310, angle: 90 }]]) {
    expect(() => readRoom(JSON.stringify({ ...room, items }))).toThrow();
  }
});
