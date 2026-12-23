import { afterEach, describe, expect, it } from "vitest";
import { labelOf, labelSize } from "@/drawing/labels";
import { numbered, stacked } from "@/drawing/names";
import { sizes } from "@/drawing/units";
import { detailsOf } from "@/drawing/symbols";
import { apart, measure, stepAside, widthOf } from "@/drawing/walls";
import { meets } from "@/room/geometry";
import { listOf } from "@/room/list";
import { type Grid, imperial, metric } from "@/room/measure";
import { freeOpening, placeOpening } from "@/room/openings";
import { openingKinds, piece, type Plan, planOf, rectOf, sides } from "@/room/plan";
import { sample, sampleNames } from "@/room/samples";
import { pointsPerCm, rulers, scaleFor } from "@/room/scale";
import { patchesOf, sunAt } from "@/room/sun";
import { walk } from "@/room/walk";
import { shellColors } from "@/scene/painter";
import { adopt } from "@/settings";
import { glb } from "./glb";
import { hex, listColumns, planSheet, positions, table } from "./sheet";

const doc = sample("Kitchen");
const plan = planOf(doc);
afterEach(() => adopt({ unit: "cm" }));

describe("the drawing on paper", () => {
  const patches = patchesOf(plan, sunAt(doc.sky, 600, 2027).toward);
  const { box, marks } = planSheet(plan, { unit: 1.76, patches, numbers: true });
  const texts = marks.flatMap((one) => (one.type === "text" ? [one.text] : []));

  it("carries the numbers of the list and the measures of the room", () => {
    const order = positions(plan.items);
    const chair = plan.items.find((one) => one.kind === "Chair");
    expect(chair && order.get(chair.id)).toBe(listOf(plan.items).findIndex((one) => one.kind === "Chair") + 1);
    // Four chairs are one line of the list, so they all have its number.
    expect(texts.filter((one) => one.startsWith(`${chair && order.get(chair.id)}`)).length).toBeGreaterThanOrEqual(4);
    expect(texts).toContain("480");
    expect(texts).toContain("400");
    // The window: 60 cm from the corner, 150 cm wide, 270 cm to the other one.
    for (const one of ["60", "150", "270"]) expect(texts).toContain(one);
  });

  it("writes only the number on a plant, on a ground without leaves", () => {
    const plant = plan.items.find((one) => one.kind === "Plant");
    const number = String(plant && positions(plan.items).get(plant.id));
    const at = marks.findIndex((one) => one.type === "text" && one.text === number);
    expect(at).toBeGreaterThan(0);
    expect(marks[at - 1]).toMatchObject({ type: "path", fill: "#ffffff" });
    expect(texts.some((one) => /Plant/.test(one))).toBe(false);
    // A name that somebody gave it stands in the list, and on a drawing without numbers, like on the screen.
    const fig = { ...plan, items: plan.items.map((one) => (one.id === plant?.id ? { ...one, name: "Fig" } : one)) };
    const written = (of: Plan, numbers: boolean) => planSheet(of, { unit: 1.76, numbers }).marks.flatMap((one) => (one.type === "text" ? [one.text] : []));
    expect(written(fig, true).filter((one) => /Fig/.test(one))).toEqual([]);
    expect(written(fig, false)).toContain("Fig");
    expect(written(plan, false)).not.toContain("Plant");
  });

  it("stays inside its frame", () => {
    for (const mark of marks)
      if (mark.type === "text") {
        expect(mark.x, mark.text).toBeGreaterThan(box.x);
        expect(mark.x, mark.text).toBeLessThan(box.x + box.w);
        expect(mark.y, mark.text).toBeGreaterThan(box.y);
        expect(mark.y, mark.text).toBeLessThan(box.y + box.d);
      }
  });

  it("keeps measures clear of doors that open outwards", () => {
    const wide = planOf(sample("Lounge"));
    const [, glass] = wide.openings;
    expect(glass).toMatchObject({ side: "right", swing: "out" });
    const { box: frame, marks: all } = planSheet(wide, { unit: 1.76 });
    const leaf = wide.w + glass.w / 2;
    expect(frame.x + frame.w).toBeGreaterThan(leaf);
    const beside = all.filter((one) => one.type === "text" && one.x > wide.w + 14);
    expect(beside).toHaveLength(3);
    for (const one of beside) if (one.type === "text") expect(one.x).toBeGreaterThan(leaf);
  });

  it.each(sampleNames)("fits an A4 page with its measures and doors: %s", (name) => {
    // What the PDF has between its margins and above the title block
    const space = { w: 774, h: 453 };
    const room = planOf(sample(name));
    const draw = (unit: number) => planSheet(room, { unit, numbers: true }).box;
    const cm = pointsPerCm(scaleFor(draw, space));
    const { w, d } = draw(1 / cm);
    expect(w * cm).toBeLessThanOrEqual(space.w);
    expect(d * cm).toBeLessThanOrEqual(space.h);
    // The list of pieces still has a place beside it.
    expect(space.w - w * cm).toBeGreaterThan(224);
  });

  it.each([
    ["Lounge", 48],
    ["Kitchen", 48],
    ["Bedroom", 32],
    ["Bathroom", 32],
    ["Office", 32],
    ["Empty", 32],
  ] as const)("fits a sheet of US Letter in feet and inches, with the list of its pieces: %s at 1:%i", (name, wanted) => {
    adopt({ unit: "in" });
    // Letter is 792 × 612 points; less the margins and the title block.
    const space = { w: 724, h: 470 };
    const room = planOf(sample(name, undefined, name, imperial));
    const draw = (unit: number) => planSheet(room, { unit, numbers: true }).box;
    const listed = (drawn: { w: number; h: number }) => listColumns(space, drawn, listOf(room.items).length).length > 0;
    const scale = scaleFor(draw, space, rulers.in, listed);
    expect(scale).toBe(wanted);
    const cm = pointsPerCm(scale);
    const { w, d } = draw(1 / cm);
    expect(w * cm).toBeLessThanOrEqual(space.w);
    expect(d * cm).toBeLessThanOrEqual(space.h);
    expect(listed({ w: w * cm, h: d * cm })).toBe(true);
  });

  it("makes the plan at most a third smaller for the sake of the list", () => {
    const plan = () => ({ w: 1000, d: 600 });
    // 1000 cm are 567 points at 1:50, and 378 at 1:75.
    const space = { w: 600, h: 400 };
    expect(scaleFor(plan, space)).toBe(50);
    expect(scaleFor(plan, space, rulers.cm, ({ w }) => w < 400)).toBe(75);
    expect(scaleFor(plan, space, rulers.cm, ({ w }) => w < 300)).toBe(50);
  });

  it("puts the list of pieces beside the plan, below it, or on a page of its own", () => {
    const space = { w: 724, h: 470 };
    expect(listColumns(space, { w: 400, h: 460 }, 9)).toEqual([{ from: 424, down: 0, w: 300, lines: 31 }]);
    expect(listColumns(space, { w: 500, h: 460 }, 9)).toEqual([{ from: 524, down: 0, w: 200, lines: 31 }]);
    // 470 less 330 for the drawing, 24 for the distance and 14 for the head are 102 points: seven lines of 14.5.
    expect(listColumns(space, { w: 501, h: 330 }, 7)).toEqual([{ from: 0, down: 354, w: 300, lines: 7 }]);
    expect(listColumns(space, { w: 501, h: 330 }, 9)).toEqual([
      { from: 0, down: 354, w: 300, lines: 5 },
      { from: 324, down: 354, w: 300, lines: 5 },
    ]);
    expect(listColumns(space, { w: 501, h: 330 }, 21).map((one) => [Math.round(one.from), Math.round(one.w), one.lines])).toEqual([
      [0, 225, 7],
      [249, 225, 7],
      [499, 225, 7],
    ]);
    expect(listColumns(space, { w: 501, h: 330 }, 22)).toEqual([]);
    expect(listColumns(space, { w: 501, h: 430 }, 1)).toEqual([]);
    // An empty room says so as well.
    expect(listColumns(space, { w: 501, h: 330 }, 0)).toEqual([{ from: 0, down: 354, w: 300, lines: 1 }]);
    for (const w of [300, 520, 700])
      for (const h of [100, 250, 400])
        for (const count of [1, 8, 15, 60])
          for (const one of listColumns(space, { w, h }, count)) {
            expect(one.from + one.w).toBeLessThanOrEqual(space.w + 0.01);
            expect(one.down + table.head + one.lines * table.line).toBeLessThanOrEqual(space.h);
          }
  });

  it("has no two numbers in one place, and none on a wall or outside of its frame", () => {
    // Rooms with doors and windows anywhere, always the same ones.
    let seed = 7;
    const random = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    const from = <T,>(list: readonly T[]): T => list[Math.floor(random() * list.length)];
    const onLine = (cm: number, { step }: Grid) => Math.round(cm / step) * step;
    const wrong: string[] = [];
    for (let round = 0; round < 80; round += 1) {
      const [unit, grid] = round % 2 ? (["in", imperial] as const) : (["cm", metric] as const);
      adopt({ unit });
      let room: Plan = { ...planOf(sample("Empty")), w: onLine(150 + random() * 1050, grid), d: onLine(150 + random() * 1050, grid), openings: [], items: [] };
      for (let count = 1 + Math.floor(random() * 8); count > 0; count -= 1) {
        const made = placeOpening(room, from(openingKinds), grid);
        const put = made && freeOpening({ ...made, side: from(sides), w: onLine(40 + random() * 160, grid), at: onLine(random() * 800, grid), swing: from(["in", "out"]) }, room);
        if (put) room = { ...room, openings: [...room.openings, put] };
      }
      const point = 1 / pointsPerCm(scaleFor((one) => planSheet(room, { unit: one }).box, { w: 774, h: 453 }, rulers[unit]));
      const { box: frame, marks: all } = planSheet(room, { unit: point });
      const numbers = all.flatMap((one) => {
        if (one.type !== "text") return [];
        // Digits are 0.56 of the size wide in the letters of a PDF, signs less than half of that.
        const wide = [...one.text].reduce((sum, char) => sum + (/\d/.test(char) ? 0.56 : char === "½" ? 0.83 : 0.28), 0) * one.size;
        const high = one.size * 0.72;
        return [one.turn ? { text: one.text, x: one.x - high, y: one.y - wide / 2, w: high, d: wide } : { text: one.text, x: one.x - wide / 2, y: one.y - high, w: wide, d: high }];
      });
      const walls = { x: -14, y: -14, w: room.w + 28, d: room.d + 28 };
      numbers.forEach((one, index) => {
        for (const other of numbers.slice(index + 1)) if (meets(one, other)) wrong.push(`${one.text} on ${other.text}`);
        if (meets(one, walls)) wrong.push(`${one.text} on the wall`);
        if (one.x < frame.x || one.y < frame.y || one.x + one.w > frame.x + frame.w || one.y + one.d > frame.y + frame.d) wrong.push(`${one.text} outside`);
      });
    }
    expect(wrong).toEqual([]);
  });

  it("has no broken path in it", () => {
    for (const mark of marks) if (mark.type === "path") expect(mark.d, mark.d).toMatch(/^M[-\d.\sA-Za-z,]+$/);
    expect(marks.some((one) => one.type === "path" && /NaN|undefined|Infinity/.test(one.d))).toBe(false);
    expect(hex([1, 160, 255])).toBe("#01a0ff");
  });

  it("does not number walls", () => {
    const wall: Plan = { ...plan, items: [piece("Wall block", 1, 0, 0), piece("Chair", 2, 100, 100)] };
    expect([...positions(wall.items)]).toEqual([[2, 1]]);
  });
});

describe("dimension lines", () => {
  it("are read from below or from the right", () => {
    for (const [to, turn] of [
      [[100, 0], 0],
      [[-100, 0], 0],
      [[0, 100], -90],
      [[0, -100], -90],
      [[100, 100], 45],
      [[-100, -100], 45],
      [[-100, 100], -45],
    ] as const)
      expect(measure([0, 0], to, "100", 1)?.turn, to.join()).toBeCloseTo(turn);
    expect(measure([5, 5], [5, 5], "0", 1)).toBeNull();
  });

  it("have a place of their own for the number of a piece beside another short one", () => {
    const text = (long: number) => String(long);
    // The lines are 20 and 21 long and their middles 20.5 apart, but each of the numbers needs 22.
    expect(widthOf("20", 1)).toBe(22);
    expect(stepAside([0, 20, 41, 400], text, 1)).toBeCloseTo(1.5);
    expect(stepAside([0, 359, 380, 400], text, 1)).toBeCloseTo(-1.5);
    // Where one of the two has room on its line, nothing moves.
    expect(stepAside([0, 60, 80, 400], text, 1)).toBe(0);
    expect(stepAside([0, 20, 80, 400], text, 1)).toBe(0);
    // A piece at the wall has no number beside it there.
    expect(stepAside([0, 0, 20, 400], text, 1)).toBe(0);
  });

  it("of ways that cross don't write one number over the other, and the narrowest keeps its place", () => {
    for (const name of sampleNames)
      for (const scale of [0.23, 0.45, 0.7, 1.1]) {
        const all = walk(planOf(sample(name))).passages.map(({ from, to, width }) => ({ from, to, text: String(Math.round(width)) }));
        const found = apart(all, 1 / scale);
        if (all.length) expect(found[0]).toEqual({ away: 1, aside: [0, 0] });
        // Only on a small plan is there no room for all of them.
        if (scale > 1) expect(found).not.toContain(null);
        const ways = all.filter((_, i) => found[i]);
        const places = found.filter((one) => one !== null);
        // Every digit as a point of its own: 8 pixels from one to the next, half as high as the letters are large
        const digits = places.map(({ away, aside }, i) => {
          const at = measure(ways[i].from, ways[i].to, ways[i].text, 1 / scale, away);
          if (!at) throw new Error("no line");
          const angle = (at.turn * Math.PI) / 180;
          return [...ways[i].text].map((_, k, all) => {
            const [along, up] = [(k - (all.length - 1) / 2) * (7.8 / scale), 4.7 / scale];
            return [at.x + aside[0] + along * Math.cos(angle) + up * Math.sin(angle), at.y + aside[1] + along * Math.sin(angle) - up * Math.cos(angle)];
          });
        });
        digits.forEach((a, i) => {
          for (const b of digits.slice(i + 1)) for (const [x, y] of a) for (const [u, v] of b) expect(Math.hypot(x - u, y - v) * scale, `${name} ${ways[i].text}`).toBeGreaterThan(7.5);
        });
      }
  });
});

describe("names on the plan", () => {
  it("fit into their piece, also in scripts with wide letters", () => {
    expect(labelSize("Sofa", 200, 90)).toBeGreaterThan(labelSize("Chest of drawers", 200, 90));
    expect(labelSize("食器棚", 40, 60)).toBeLessThan(labelSize("abc", 40, 60));
    expect(sizes(215, 92)).toBe("215 × 92");
  });

  it("stand in the middle, or where nothing covers them", () => {
    const desk = piece("Desk", 1, 0, 0, 0, { w: 160, d: 80 });
    expect(labelOf("Desk", desk, [], 12, 5)).toMatchObject({ x: 80, y: 40, size: 12, turn: 0 });
    const chair = piece("Chair", 2, 60, 20, 0, { w: 50, d: 60 });
    const moved = labelOf("Desk", desk, [chair], 12, 5);
    expect(moved).not.toBeNull();
    if (moved) expect(meets(rectOf(chair), { x: moved.x - 13, y: moved.y - 6, w: 26, d: 12 })).toBe(false);
    // Nothing is left of it, or the letters would be too small.
    expect(labelOf("Desk", desk, [piece("Wardrobe", 3, 0, 0, 0, { w: 160, d: 80 })], 12, 5)).toBeNull();
    expect(labelOf("Chest of drawers", { ...desk, w: 40, d: 40 }, [], 12, 5)).toBeNull();
    // Upright pieces have their name along them where that makes it much larger, and a lamp above is only an outline.
    expect(labelOf("Wardrobe", { ...desk, w: 30, d: 150 }, [], 12, 5)).toMatchObject({ x: 15, y: 75, turn: -90 });
    expect(labelOf("Wardrobe", { ...desk, w: 60, d: 150 }, [], 12, 5)).toMatchObject({ x: 30, y: 75, turn: 0 });
    expect(labelOf("Desk", desk, [piece("Hanging lamp", 4, 0, 0, 0, { w: 160, d: 80 })], 12, 5)).not.toBeNull();
  });

  it("keep off the sink and the hob, whichever way the kitchen units stand", () => {
    for (const angle of [0, 90, 180, 270]) {
      const units = piece("Kitchen", 1, 40, 20, angle, { w: 300 });
      // The sink is in the second unit from the left, the hob in the last one, both seen from the front.
      const [sink, hob] = [
        { x: 67.2, y: 13.2, w: 45.6, d: 31.2 },
        { x: 243, y: 9.6, w: 54, d: 40.8 },
      ];
      expect(detailsOf("Kitchen", 300, 60, 90).map(({ x, y, w, d }) => [x, y, w, d].map((one) => Math.round(one * 10) / 10))).toEqual(expect.arrayContaining([sink, hob].map(({ x, y, w, d }) => [x, y, w, d])));
      const label = labelOf("1 Kitchen units", units, [], 15, 9);
      expect(label).not.toBeNull();
      if (!label) return;
      // From the left end of the units to the middle of the name, seen from the front
      const middle = { 0: label.x - 40, 90: label.y - 20, 180: 340 - label.x, 270: 320 - label.y }[angle] ?? 0;
      const half = (15 * 0.56 * label.size) / 2;
      expect(middle - half).toBeGreaterThanOrEqual(sink.x + sink.w - 0.1);
      expect(middle + half).toBeLessThanOrEqual(hob.x + 0.1);
      expect(label.turn).toBe(angle % 180 ? -90 : 0);
    }
    // Without room beside them the name stands in the middle as before.
    expect(labelOf("Kitchen units", piece("Kitchen", 1, 0, 0), [], 15, 14)).toMatchObject({ x: 100, y: 30, size: 15 });
  });

  it("keep off taps, the drain and the keys of a piano", () => {
    for (const kind of ["Piano", "Washbasin", "Toilet", "Shower", "Bath"] as const) {
      const one = piece(kind, 1, 0, 0);
      const label = labelOf(kind, one, [], 15, 6, true);
      const [long, high] = [kind.length * 0.56 * (label?.size ?? 0), 1.2 * (label?.size ?? 0)];
      const [x, y] = [label?.x ?? 0, label?.y ?? 0];
      const spot = label?.turn ? { x: x - high / 2, y: y - long / 2, w: high, d: long } : { x: x - long / 2, y: y - high / 2, w: long, d: high };
      const details = detailsOf(kind, one.w, one.d, one.h);
      expect(details.length, kind).toBeGreaterThan(0);
      expect(label && details.filter((detail) => meets(detail, spot)), kind).toEqual([]);
    }
    // The foot of a lamp is under its shade, so the number may stand in the middle.
    expect(detailsOf("Floor lamp", 42, 42, 155)).toEqual([]);
  });

  it("give way to a number alone on paper, where they would cross a sink", () => {
    const room = { ...planOf(sample("Empty")), openings: [], items: [piece("Kitchen", 1, 100, 100)] };
    const written = (numbers: boolean) => planSheet(room, { unit: 1.76, numbers }).marks.flatMap((one) => (one.type === "text" && one.x > 100 && one.x < 300 && one.y > 100 && one.y < 160 ? [one.text] : []));
    expect(written(true)).toEqual(["1"]);
    expect(written(false)).toEqual(["Kitchen units"]);
  });

  it("are left to the list on small pieces full of lines", () => {
    const written = (numbers: boolean) => planSheet(planOf(sample("Bathroom")), { unit: 1.76, numbers }).marks.flatMap((one) => (one.type === "text" && /Toilet|Washbasin|Bath/.test(one.text) ? [one.text] : []));
    expect(written(true)).toEqual(["1 Bath"]);
    expect(written(false).sort()).toEqual(["Bath", "Toilet", "Washbasin"]);
  });

  it("stand beside the circle of a hanging lamp, not on it", () => {
    for (const name of ["Kitchen", "Bedroom"] as const) {
      const room = planOf(sample(name));
      const lamp = room.items.find((one) => one.kind === "Hanging lamp");
      const number = planSheet(room, { unit: 1.76, numbers: true }).marks.find((one) => one.type === "text" && one.text === String(lamp && positions(room.items).get(lamp.id)));
      if (!lamp || number?.type !== "text") throw new Error("no lamp");
      // The corner of the number that is nearest to the lamp
      expect(Math.hypot(number.x - number.size * 0.28 - lamp.x - lamp.w / 2, number.y - lamp.y - lamp.d / 2), name).toBeGreaterThan(lamp.w / 2);
    }
  });

  it("never lie under another piece in the rooms to start with", () => {
    for (const name of sampleNames) {
      const pile = stacked(planOf(sample(name)).items);
      pile.forEach((item, index) => {
        const label = labelOf(item.kind, item, pile.slice(index + 1), 12, 6);
        if (!label) return;
        for (const one of pile.slice(index + 1)) if (one.kind !== "Hanging lamp") expect(meets(rectOf(one), { x: label.x - 1, y: label.y - 1, w: 2, d: 2 }), `${name}: ${item.kind}`).toBe(false);
      });
    }
  });

  it("are counted when there are several", () => {
    expect(numbered([piece("Chair", 4, 0, 0), piece("Sofa", 5, 0, 0), piece("Chair", 9, 0, 0)])).toEqual([
      { id: 4, name: "Chair 1" },
      { id: 5, name: "Sofa" },
      { id: 9, name: "Chair 2" },
    ]);
  });
});

type Gltf = {
  asset: { version: string };
  nodes: { name: string; mesh?: number; children?: number[]; translation?: number[]; rotation?: number[] }[];
  meshes: { primitives: { attributes: { POSITION: number; NORMAL: number }; indices: number; material: number }[] }[];
  accessors: { bufferView: number; count: number; min?: number[]; max?: number[] }[];
  bufferViews: { byteOffset: number; byteLength: number }[];
  buffers: { byteLength: number }[];
  materials: unknown[];
};

describe("the 3D model", () => {
  const bytes = glb(plan, "Küche", shellColors);
  const view = new DataView(bytes.buffer);
  const long = view.getUint32(12, true);
  const data = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + long))) as Gltf;
  const from = 28 + long;

  it("is a GLB file whose lengths are right", () => {
    expect(new TextDecoder().decode(bytes.subarray(0, 4))).toBe("glTF");
    expect(view.getUint32(4, true)).toBe(2);
    expect(view.getUint32(8, true)).toBe(bytes.length);
    expect(long % 4).toBe(0);
    expect(view.getUint32(20 + long, true)).toBe(data.buffers[0].byteLength);
    expect(from + data.buffers[0].byteLength).toBe(bytes.length);
    expect(data.asset.version).toBe("2.0");
  });

  it("names every piece and shares the shape of equal ones", () => {
    expect(data.nodes[0]).toMatchObject({ name: "Küche" });
    expect(data.nodes[0].children).toHaveLength(plan.items.length + 1);
    const chairs = data.nodes.filter((one) => one.name === "Chair");
    expect(chairs).toHaveLength(4);
    expect(new Set(chairs.map((one) => one.mesh)).size).toBe(1);
  });

  it("puts everything where it stands, in metres", () => {
    const pieces = data.nodes.slice(2);
    plan.items.forEach((item, index) => {
      const node = pieces[index];
      const mesh = data.meshes[node.mesh ?? -1];
      const [x, , z] = node.translation ?? [0, 0, 0];
      const [, qy, , qw] = node.rotation ?? [0, 0, 0, 1];
      // Turned by the angle that the plan says, seen from above.
      const angle = 2 * Math.atan2(qy, qw);
      const size = mesh.primitives.reduce((most, { attributes }) => Math.max(most, data.accessors[attributes.POSITION].max?.[0] ?? 0), 0);
      expect(size).toBeLessThan(item.w / 100 + 0.07);
      // The middle of the piece, turned with it.
      const [mx, mz] = [item.w / 200, item.d / 200];
      const [cx, cz] = [x + mx * Math.cos(angle) + mz * Math.sin(angle), z - mx * Math.sin(angle) + mz * Math.cos(angle)];
      const turned = item.angle % 180 !== 0;
      expect(cx, item.kind).toBeCloseTo((item.x + (turned ? item.d : item.w) / 2) / 100, 4);
      expect(cz, item.kind).toBeCloseTo((item.y + (turned ? item.w : item.d) / 2) / 100, 4);
    });
  });

  it("has corners that exist, and triangles that face outwards", () => {
    let wrong = 0;
    for (const { primitives } of data.meshes)
      for (const { attributes, indices, material } of primitives) {
        expect(data.materials[material]).toBeTruthy();
        const read = (index: number) => data.accessors[index];
        const floats = (index: number) => new Float32Array(bytes.buffer, from + data.bufferViews[read(index).bufferView].byteOffset, read(index).count * 3);
        const [p, n] = [floats(attributes.POSITION), floats(attributes.NORMAL)];
        const list = new Uint32Array(bytes.buffer, from + data.bufferViews[read(indices).bufferView].byteOffset, read(indices).count);
        for (let i = 0; i < list.length; i += 3) {
          const [a, b, c] = [list[i] * 3, list[i + 1] * 3, list[i + 2] * 3];
          expect(Math.max(a, b, c)).toBeLessThan(p.length);
          const [ux, uy, uz, vx, vy, vz] = [p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2], p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]];
          if ((uy * vz - uz * vy) * n[a] + (uz * vx - ux * vz) * n[a + 1] + (ux * vy - uy * vx) * n[a + 2] < -1e-7) wrong += 1;
        }
      }
    expect(wrong).toBe(0);
  });
});
