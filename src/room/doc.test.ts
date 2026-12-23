import { describe, expect, it } from "vitest";
import { openRoom, pack, parseRoom, readSaved, RoomError, roomFile } from "./doc";
import { addLayout } from "./edit";
import { fromHash, hasRoom, toHash } from "./link";
import { imperial, inch } from "./measure";
import { piece } from "./plan";
import { sample, sampleNames } from "./samples";

const saved = { doc: addLayout(sample("Lounge")), time: 950 };
type Loose = Record<string, unknown>;
/** The file of the lounge with something changed in it. */
const file = (change: (room: Loose & { room: Loose; sun: Loose; layouts: Loose[][] }) => void): string => {
  const data = JSON.parse(JSON.stringify(pack({ doc: sample("Lounge"), time: 950 })));
  change(data);
  return JSON.stringify(data);
};

describe("room files", () => {
  it.each(sampleNames)("%s comes back as it was", async (name) => {
    const one = { doc: sample(name), time: 613 };
    expect(await openRoom(roomFile(one))).toEqual(one);
  });

  it.each(sampleNames)("%s comes back as it was in inches, also from a link", async (name) => {
    const one = { doc: sample(name, undefined, name, imperial), time: 613 };
    expect(await openRoom(roomFile(one))).toEqual(one);
    expect(await fromHash(`#${await toHash(one)}`)).toEqual(one);
  });

  it("may have pieces that decimals push a hair over the wall, but no more", () => {
    // Two pieces of 33 3/8 inches make 169.55 cm, in a room of 66 3/4 inches: 169.545.
    const small = (x: number) => file((data) => Object.assign(data, { room: { ...data.room, w: 169.545, openings: [] }, layouts: [[{ ...piece("Desk", 1, x, 0), w: 33.375 * inch }]] }));
    const { doc } = parseRoom(small(84.78));
    expect(doc.layouts[0][0].x + doc.layouts[0][0].w).toBeLessThan(doc.shell.w + 0.001);
    expect(() => parseRoom(small(85.5))).toThrow(RoomError);
  });

  it("of a size that no room has are not even read", async () => {
    const film = { size: 4e9, text: () => Promise.reject(new Error("read")) } as unknown as Blob;
    await expect(openRoom(film)).rejects.toThrow(RoomError);
  });

  it("keep both layouts, names, and what is already there", () => {
    const [first, ...rest] = saved.doc.layouts[1];
    const doc = { ...saved.doc, layouts: [saved.doc.layouts[0], [{ ...first, name: "Grandma’s rug", have: true }, ...rest]] };
    expect(readSaved(pack({ doc, time: 5 }))).toEqual({ doc, time: 5 });
  });

  it("of the previous version still open", () => {
    const old = { w: 400, d: 350, floor: "#c79a6b", wall: "#f2dcd5", items: [{ id: 1, kind: "Sofa", x: 10, y: 20, w: 215, d: 92, h: 80, angle: 90, color: "#4d62d2", extra: "gone" }] };
    const { doc } = parseRoom(`\uFEFF${JSON.stringify(old)}`);
    expect(doc.shell).toMatchObject({ w: 400, d: 350, h: 260, openings: [] });
    expect(doc.layouts).toEqual([[{ id: 1, kind: "Sofa", x: 10, y: 20, w: 215, d: 92, h: 80, angle: 90, color: "#4d62d2" }]]);
  });

  it("say what is wrong when they are something else", () => {
    for (const text of ["", "hello", "[]", "null", "{}", '{"format":"other"}', '{"w":400}']) expect(() => parseRoom(text), text).toThrow(RoomError);
    expect(() => parseRoom(file((data) => Object.assign(data, { version: 3 })))).toThrow(/newer version/);
    expect(() => parseRoom("x".repeat(400_001))).toThrow(RoomError);
  });

  it("are refused when a value would break the drawing", () => {
    const bad: Parameters<typeof file>[0][] = [
      (data) => Object.assign(data.room, { wall: "url(x)" }),
      (data) => Object.assign(data.room, { w: 100_000 }),
      (data) => Object.assign(data.room, { h: "260" }),
      (data) => Object.assign(data.layouts[0][0], { x: -1 }),
      (data) => Object.assign(data.layouts[0][0], { w: 1e9 }),
      (data) => Object.assign(data.layouts[0][0], { angle: 45 }),
      (data) => Object.assign(data.layouts[0][0], { kind: "constructor" }),
      (data) => Object.assign(data.layouts[0][0], { color: "red" }),
      (data) => Object.assign(data.layouts[0][0], { id: data.layouts[0][1].id }),
      (data) => data.layouts.push(data.layouts[0], data.layouts[0]),
      (data) => Object.assign(data.room, { openings: [{ id: 1, kind: "Window", side: "top", at: 700, w: 120, h: 100, sill: 90 }] }),
      (data) => Object.assign(data.room, { openings: [{ id: 1, kind: "Window", side: "roof", at: 0, w: 120, h: 100, sill: 90 }] }),
      (data) => Object.assign(data, { layouts: [Array.from({ length: 81 }, (_, i) => piece("Chair", i + 1, 0, 0))] }),
    ];
    for (const change of bad) expect(() => parseRoom(file(change)), String(change)).toThrow(RoomError);
  });

  it("are refused when two doors are in the same place", () => {
    const door = (id: number, at: number) => ({ id, kind: "Door", side: "bottom", at, w: 90, h: 205, sill: 0 });
    const withDoors = (...at: number[]) => file(({ room }) => Object.assign(room, { openings: at.map((one, index) => door(index + 1, one)) }));
    expect(() => parseRoom(withDoors(100, 150))).toThrow(/same place/);
    expect(parseRoom(withDoors(100, 200)).doc.shell.openings).toHaveLength(2);
  });

  it("turned pieces must fit through as they stand", () => {
    const turned = (y: number) => ({ w: 400, d: 350, floor: "#ffffff", wall: "#ffffff", items: [{ ...piece("Desk", 1, 0, y), angle: 90 }] });
    expect(readSaved(turned(210)).doc.layouts[0]).toHaveLength(1);
    expect(() => readSaved(turned(311))).toThrow(RoomError);
  });

  it("clean up names and drop what they don't know", () => {
    const text = file((data) => {
      data.title = ` Two${"\n".repeat(3)}rooms\u0000 `;
      data.layouts[0][0].name = "x".repeat(200);
      data.layouts[0][0].onclick = "alert(1)";
      data.sun.zone = "Atlantis/Lost";
    });
    const { doc } = parseRoom(text);
    expect(doc.title).toBe("Two rooms");
    expect(doc.layouts[0][0].name).toHaveLength(60);
    expect(doc.layouts[0][0]).not.toHaveProperty("onclick");
    expect(doc.sky.place.zone).toBe("");
  });
});

describe("links", () => {
  it("carry the whole room and stay short", async () => {
    const hash = await toHash(saved);
    expect(hash).toMatch(/^room=1[\w-]+$/);
    expect(hash.length).toBeLessThan(1500);
    expect(await fromHash(`#${hash}`)).toEqual(saved);
  });

  it("are told apart from other addresses", async () => {
    expect(hasRoom("#room=1abc")).toBe(true);
    expect(hasRoom("#start=Office")).toBe(false);
    expect(await fromHash("#content")).toBeNull();
  });

  it("that were cut off or changed give a clear message", async () => {
    const hash = await toHash(saved);
    for (const broken of [hash.slice(0, 200), "room=1", "room=", "room=1%%%", `room=0${btoa("nonsense")}`]) await expect(fromHash(broken), broken.slice(0, 20)).rejects.toThrow(RoomError);
  });

  it("can't unpack to more than a room can be", async () => {
    const zeros = new Blob([new Uint8Array(3_000_000)]).stream().pipeThrough(new CompressionStream("deflate-raw"));
    const packed = Buffer.from(await new Response(zeros).arrayBuffer()).toString("base64url");
    await expect(fromHash(`room=1${packed}`)).rejects.toThrow(/damaged/);
  });
});
