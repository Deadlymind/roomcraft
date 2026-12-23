import { describe, expect, it } from "vitest";
import { catalog, kinds } from "@/room/catalog";
import type { Point } from "@/room/geometry";
import { piece, type Plan, planOf, rectOf, sides } from "@/room/plan";
import { sample, sampleNames } from "@/room/samples";
import { walk } from "@/room/walk";
import { insideCamera, onLevel, orbitCamera, project, sectionCamera, startOrbit } from "./camera";
import { partsOf } from "./furniture";
import { cross, dot, invert, multiply, sub, transform, type Vec } from "./mat";
import { alongAt, labelSpot, labelSpots, outlineOf, outlineOfOpening, pick, pickOpening } from "./outline";
import { build, type Mesh, rgb, stride, surface } from "./shapes";
import { buildCeiling, buildShell } from "./shell";
import { edgesOf, solidity } from "./veil";
import { ahead, enter, indoors, look, step } from "./walker";

const lounge = planOf(sample("Lounge"));
const [width, height] = [1000, 560];
const start = startOrbit(lounge);

describe("cameras", () => {
  const cameras = {
    orbit: orbitCamera(lounge, start, width, height),
    above: orbitCamera(lounge, { yaw: 0, pitch: 89, zoom: 1 }, width, height),
    inside: insideCamera(lounge, { x: 300, y: 400, turn: 20, tilt: -10 }, width, height),
    section: sectionCamera(lounge, { width, height, scale: 0.9, base: 380, eye: 150, away: 420 }),
  };

  it.each(Object.entries(cameras))("%s finds the point of the floor that it shows", (_, camera) => {
    for (const [x, y] of [
      [300, 200],
      [420, 60],
      [500, 240],
    ]) {
      const [px, py, far] = project(camera, [x, y, 0]);
      expect(far).toBeGreaterThan(0);
      const back = onLevel(camera, px, py);
      expect(back?.[0]).toBeCloseTo(x, 0);
      expect(back?.[1]).toBeCloseTo(y, 0);
    }
  });

  it("show the whole room from every side", () => {
    for (let yaw = -180; yaw < 180; yaw += 30)
      for (const pitch of [12, 35, 60, 89]) {
        const camera = orbitCamera(lounge, { yaw, pitch, zoom: 1 }, width, height);
        for (const x of [0, lounge.w])
          for (const y of [0, lounge.d]) {
            const [px, py] = project(camera, [x, y, 0]);
            expect(px, `${yaw} ${pitch}`).toBeGreaterThan(0);
            expect(px, `${yaw} ${pitch}`).toBeLessThan(width);
            expect(py, `${yaw} ${pitch}`).toBeGreaterThan(0);
            expect(py, `${yaw} ${pitch}`).toBeLessThan(height);
          }
      }
  });

  it("keep the room out of the space that controls need", () => {
    const free = { top: 60, right: 20, bottom: 50, left: 180 };
    for (const [yaw, pitch] of [[-25, 30], [25, 30], [140, 55]]) {
      const camera = orbitCamera(lounge, { yaw, pitch, zoom: 1 }, width, height, 0, free);
      const seen = [];
      for (const x of [-14, lounge.w + 14]) for (const y of [-14, lounge.d + 14]) seen.push(project(camera, [x, y, -18]));
      for (const [x, y] of seen) {
        expect(x).toBeGreaterThan(free.left - 1);
        expect(x).toBeLessThan(width - free.right + 1);
        expect(y).toBeGreaterThan(free.top - 1);
        expect(y).toBeLessThan(height - free.bottom + 1);
      }
      // Pixels stay square, and a point on the screen still leads back to the floor.
      const [px, py] = project(camera, [360, 220, 0]);
      const back = onLevel(camera, px, py);
      expect(back?.[0]).toBeCloseTo(360, 0);
      expect(back?.[1]).toBeCloseTo(220, 0);
    }
  });

  it("begin on the side from where one sees the windows and the tall furniture", () => {
    expect(startOrbit(lounge).yaw).toBeLessThan(0);
    const mirrored: Plan = { ...lounge, openings: lounge.openings.map((one) => (one.side === "right" ? { ...one, side: "left" } : one)) };
    expect(startOrbit(mirrored).yaw).toBeGreaterThan(0);
    // The study has its shelf on the left and no glass on either side.
    expect(startOrbit(planOf(sample("Office"))).yaw).toBeGreaterThan(0);
  });

  it("let the walls in front sink, and none of them from inside", () => {
    const front = orbitCamera(lounge, { yaw: 0, pitch: 30, zoom: 1 }, width, height);
    expect(front.cuts[sides.indexOf("top")]).toBeCloseTo(lounge.h);
    expect(front.cuts[sides.indexOf("bottom")]).toBeLessThan(20);
    expect(cameras.inside.cuts.every((one) => one === lounge.h)).toBe(true);
  });

  it("have matrices that can be undone", () => {
    const { matrix } = cameras.orbit;
    const one = multiply(matrix, invert(matrix));
    for (let i = 0; i < 16; i += 1) expect(one[i]).toBeCloseTo(i % 5 ? 0 : 1, 2);
    expect(transform(one, [3, 4, 5]).map(Math.round)).toEqual([3, 4, 5, 1]);
  });
});

describe("taking hold of things in the picture", () => {
  const camera = orbitCamera(lounge, start, width, height);
  const shelf = lounge.items.find((one) => one.kind === "Shelf");
  it("finds a piece at its own spot", () => {
    for (const item of lounge.items.filter((one) => one.kind !== "Rug" && one !== shelf)) {
      const r = rectOf(item);
      const [x, y] = project(camera, [r.x + r.w / 2, r.y + r.d / 2, item.h]);
      expect(pick(lounge, camera, x, y)?.item.id, item.kind).toBe(item.id);
    }
  });

  it("reaches through a tall piece that stands in front of the room", () => {
    if (!shelf) throw new Error("The lounge has a shelf");
    const r = rectOf(shelf);
    const [x, y] = project(camera, [r.x + r.w / 2, r.y + r.d / 2, shelf.h]);
    expect(pick(lounge, camera, x, y)?.item.kind).toBe("Sofa");
    // It is there where nothing else is, and everywhere once it is selected.
    const [lowX, lowY] = project(camera, [r.x + r.w, r.y + r.d / 2, 20]);
    expect(pick(lounge, camera, lowX, lowY)?.item.id).toBe(shelf.id);
    expect(pick(lounge, camera, x, y, shelf.id)?.item.id).toBe(shelf.id);
  });

  it("takes what is in front, and a rug last of all", () => {
    const rug = lounge.items.find((one) => one.kind === "Rug");
    const table = lounge.items.find((one) => one.kind === "Table");
    expect(rug && table).toBeTruthy();
    if (!rug || !table) return;
    const r = rectOf(table);
    const [x, y] = project(camera, [r.x + r.w / 2, r.y + r.d / 2, table.h]);
    expect(pick(lounge, camera, x, y)?.item.id).toBe(table.id);
    const [fx, fy] = project(camera, [rug.x + 250, rug.y + 170, 1]);
    expect(pick(lounge, camera, fx, fy)?.item.id).toBe(rug.id);
    expect(pick(lounge, camera, 2, 2)).toBeNull();
  });

  it("finds a window on a wall that stands, not on one that sank", () => {
    const [glass] = lounge.openings;
    const [x, y] = project(camera, [glass.at + glass.w / 2, 0, glass.sill + glass.h / 2]);
    expect(pickOpening(lounge, camera, x, y)?.opening.id).toBe(glass.id);
    expect(outlineOfOpening(glass, lounge, camera)).toHaveLength(4);
    const behind = orbitCamera(lounge, { yaw: 180, pitch: 30, zoom: 1 }, width, height);
    expect(outlineOfOpening(glass, lounge, behind)).toEqual([]);
    // Once it is chosen one still sees where it is.
    expect(outlineOfOpening(glass, lounge, behind, true)).toHaveLength(4);
  });

  it("finds a door in a wall that sank as the gap in what is left of it", () => {
    const door = lounge.openings.find((one) => one.side === "left");
    if (!door) throw new Error("The lounge has a door on the left");
    expect(camera.cuts[3]).toBeLessThan(20);
    const tallest = (points: readonly (readonly [number, number])[]) => Math.max(...points.map(([, y]) => y)) - Math.min(...points.map(([, y]) => y));
    const gap = outlineOfOpening(door, lounge, camera);
    expect(gap.length).toBeGreaterThan(3);
    expect(tallest(outlineOfOpening(door, lounge, camera, true))).toBeGreaterThan(tallest(gap));
    // In the middle of the gap, on the floor
    const [x, y] = project(camera, [-7, door.at + door.w / 2, 0]);
    const hit = pickOpening(lounge, camera, x, y);
    expect(hit?.opening.id).toBe(door.id);
    expect(hit?.along).toBeCloseTo(door.at + door.w / 2, 0);
    // It follows the pointer along the wall, and a hand that shakes does not throw it around.
    const [fx, fy] = project(camera, [-7, door.at - 60, 0]);
    expect(alongAt(camera, lounge, door, fx, fy)).toBeCloseTo(door.at - 60, 0);
    expect(Math.abs((alongAt(camera, lounge, door, x + 4, y) ?? 0) - (hit?.along ?? 0))).toBeLessThan(8);
    // Not beside it
    const [bx, by] = project(camera, [-7, door.at - 40, 0]);
    expect(pickOpening(lounge, camera, bx, by)).toBeNull();
    // Where the wall was it can only be held once it is chosen.
    const [hx, hy] = project(camera, [0, door.at + door.w / 2, 150]);
    expect(pickOpening(lounge, camera, hx, hy)).toBeNull();
    expect(pickOpening(lounge, camera, hx, hy, door.id)?.opening.id).toBe(door.id);
  });

  it("has no outline for what is behind the viewer", () => {
    const inside = insideCamera(lounge, { x: 360, y: 20, turn: 0, tilt: 0 }, width, height);
    expect(outlineOf(lounge.items[2], inside, lounge.h)).toEqual([]);
  });
});

describe("the width of a way", () => {
  const camera = orbitCamera(lounge, startOrbit(lounge), 1000, 600);
  const area: Point[] = [[300, 200], [340, 200], [340, 260], [300, 260]];
  const way = { from: [300, 230] as Point, to: [340, 230] as Point, area };

  it("stands in the middle of a wide way, and below the red mark of a narrow one", () => {
    const [mx, my] = project(camera, [320, 230, 3]);
    const wide = labelSpot({ ...way, narrow: false }, camera);
    expect(Math.hypot((wide?.[0] ?? 0) - mx, (wide?.[1] ?? 0) - my)).toBeLessThan(3);
    const spot = labelSpot({ ...way, narrow: true }, camera);
    expect(spot).not.toBeNull();
    // Half a line of text below the edge that is nearest to the viewer
    const low = area.map(([x, y]) => project(camera, [x, y, 3])[1]).sort((a, b) => b - a);
    expect(spot?.[1]).toBeGreaterThan((low[0] + low[1]) / 2 + 12);
    expect(Math.abs((spot?.[0] ?? 0) - mx)).toBeLessThan(40);
  });

  it("covers no other width, and the narrowest one keeps its place", () => {
    const shown = sampleNames.flatMap((name) =>
      [[1066, 510], [1011, 367], [390, 335]].map(([width, height]) => {
        const plan = planOf(sample(name));
        const camera = orbitCamera(plan, startOrbit(plan), width, height, 0.01);
        const ways = walk(plan).passages.map((one) => ({ way: one, text: `${Math.round(one.width)} cm` }));
        const labels = labelSpots(ways, camera);
        if (ways.length) expect(labels[0].spot).toEqual(labelSpot(ways[0].way, camera));
        // The signs were measured in the browser: 27 pixels high, 61 wide with two digits and 71 with three.
        const wide = (text: string) => (text.length > 5 ? 71 : 61);
        labels.forEach((a, i) => {
          for (const b of labels.slice(i + 1)) expect(Math.abs(a.spot[0] - b.spot[0]) >= (wide(a.text) + wide(b.text)) / 2 || Math.abs(a.spot[1] - b.spot[1]) >= 27, `${name}, ${width}: ${a.text} and ${b.text}`).toBe(true);
        });
        return [name, width, new Set(labels.map((one) => one.text)).size, new Set(ways.map((one) => one.text)).size];
      }),
    );
    // Of the seven widths in the lounge one is left out at most, and of the five different ones in the kitchen none on a large screen.
    expect(shown.filter(([name]) => name === "Lounge").every(([, , count, all]) => all === 7 && Number(count) >= 6)).toBe(true);
    expect(shown).toContainEqual(["Kitchen", 1066, 5, 5]);
  });

  it("is never left out when it is a warning", () => {
    const narrow = [44, 40, 42, 41, 43, 45].map((width) => ({ way: { ...way, narrow: true, width }, text: `${width} cm` }));
    const labels = labelSpots(narrow, camera);
    expect(labels.map((one) => one.way.width)).toEqual([40, 41, 42, 43, 44, 45]);
    // The first three have places of their own.
    expect(new Set(labels.slice(0, 3).map((one) => one.spot[1])).size).toBe(3);
  });

  it("is left out when the way is out of the picture", () => {
    expect(labelSpot({ from: [9000, 9000], to: [9040, 9000], area, narrow: false }, camera)).toBeNull();
  });
});

describe("tall furniture in front of the room", () => {
  const empty = planOf(sample("Empty"));
  const at = (x: number, y: number, kind: "Wardrobe" | "Sofa" | "Plant" = "Wardrobe") => piece(kind, 1, x, y);
  const solid = (item: ReturnType<typeof at>, yaw: number) => solidity(item, empty, orbitCamera(empty, { yaw, pitch: 30, zoom: 1 }, width, height));

  it("fades beside a wall that sank, and nowhere else", () => {
    expect(solid(at(100, empty.d - 60), 0)).toBeLessThan(0.3);
    expect(solid(at(100, 0), 0)).toBe(1);
    expect(solid(at(100, 150), 0)).toBe(1);
    // From the other side it is the other way round.
    expect(solid(at(100, 0), 180)).toBeLessThan(0.3);
  });

  it("stays when it is low or thin, in a corner with a wall that stands, and for people inside", () => {
    expect(solid(at(100, empty.d - 92, "Sofa"), 0)).toBe(1);
    expect(solid(at(100, empty.d - 55, "Plant"), 0)).toBe(1);
    expect(solid(at(0, empty.d - 60), 25)).toBe(1);
    expect(solidity(at(100, empty.d - 60), empty, insideCamera(empty, { x: 200, y: 100, turn: 180, tilt: 0 }, width, height))).toBe(1);
  });

  it("keeps its twelve edges inside its own size", () => {
    const mesh = edgesOf({ w: 150, d: 60, h: 210 }, [20, 57, 47]);
    expect(mesh.index.length).toBe(12 * 6 * 2 * 3);
    for (let i = 0; i < mesh.corners; i += 1) {
      const [x, y, z] = corner(mesh, i).at;
      expect(x >= 0 && x <= 150 && y >= 0 && y <= 60 && z >= 0 && z <= 210).toBe(true);
    }
  });
});

describe("the walls", () => {
  it("reach into each other, so that no light shows between them", () => {
    const mesh = buildShell(lounge, { cut: rgb("#14392f"), frame: rgb("#1f5b49"), trim: rgb("#fbf3ec") });
    const points = Array.from({ length: mesh.corners }, (_, i) => corner(mesh, i));
    // The inner face of the upper wall goes on behind the left and the right one, and a little below the floor.
    const upper = points.filter(({ at: [, y], normal }) => Math.abs(y) < 1e-6 && normal[1] > 100);
    expect(Math.min(...upper.map(({ at }) => at[0]))).toBeLessThan(0);
    expect(Math.max(...upper.map(({ at }) => at[0]))).toBeGreaterThan(lounge.w);
    expect(Math.min(...upper.map(({ at }) => at[2]))).toBeLessThan(0);
    const above = buildCeiling(lounge);
    expect(Math.max(...Array.from({ length: above.corners }, (_, i) => corner(above, i).at[2]))).toBeLessThan(lounge.h);
  });

  it("show their dark cut from outside, and hide it from whoever stands inside", () => {
    const colors = { cut: rgb("#14392f"), frame: rgb("#1f5b49"), trim: rgb("#fbf3ec") };
    /** How many corners above the floor belong to a cut. */
    const cuts = (inside: boolean): number => {
      const mesh = buildShell(lounge, colors, inside);
      const kinds = new Uint8Array(mesh.data);
      return Array.from({ length: mesh.corners }, (_, i) => corner(mesh, i).at[2] > 0.5 && kinds[i * stride + 19] === surface.cut).filter(Boolean).length;
    };
    expect(cuts(false)).toBeGreaterThan(20);
    expect(cuts(true)).toBe(0);
  });
});

describe("walking through the room", () => {
  const blocked = (plan: Plan, x: number, y: number) => plan.items.some((item) => {
    const r = rectOf(item);
    return item.h > 30 && item.kind !== "Hanging lamp" && x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.d;
  });

  it.each(sampleNames)("begins at the door of the %s, on free floor, looking in", (name) => {
    const plan = planOf(sample(name));
    const stand = enter(plan);
    expect(stand.x).toBeGreaterThan(0);
    expect(stand.x).toBeLessThan(plan.w);
    expect(blocked(plan, stand.x, stand.y)).toBe(false);
    const further = ahead(plan, stand, 40);
    expect(Math.hypot(further.x - plan.w / 2, further.y - plan.d / 2)).toBeLessThanOrEqual(Math.hypot(stand.x - plan.w / 2, stand.y - plan.d / 2) + 1);
  });

  it("stops at walls and slides along furniture", () => {
    const plan: Plan = { ...planOf(sample("Empty")), items: [piece("Wardrobe", 1, 150, 100)] };
    const start = { x: 200, y: 260, turn: 0, tilt: 0 };
    let now = start;
    for (let i = 0; i < 60; i += 1) now = step(plan, now, 0, -10);
    expect(now.y).toBeGreaterThanOrEqual(160);
    const slid = step(plan, now, 10, -10);
    expect(slid.x).toBe(now.x + 10);
    for (let i = 0; i < 60; i += 1) now = step(plan, now, 50, 0);
    expect(now.x).toBeLessThan(plan.w);
  });

  it("goes past a round table where a square one would be in the way", () => {
    const at = { x: 185, y: 185, turn: 0, tilt: 0 };
    const plan = (kind: "Round table" | "Table"): Plan => ({ ...planOf(sample("Empty")), w: 500, d: 500, items: [piece(kind, 1, 200, 200, 0, { w: 110, d: 110, h: 75 })] });
    // The shoulders then reach to 216 each way: over the corner of the square, 55.2 cm from the middle of a circle of 55.
    expect(step(plan("Round table"), at, 20, 20)).toMatchObject({ x: 205, y: 205 });
    expect(step(plan("Table"), at, 20, 20)).toMatchObject({ x: 205, y: 185 });
  });

  it("lets nobody get stuck in a piece that was just put there", () => {
    const plan: Plan = { ...planOf(sample("Empty")), items: [piece("Wardrobe", 1, 150, 100)] };
    expect(step(plan, { x: 200, y: 130, turn: 0, tilt: 0 }, 0, 20).y).toBe(150);
  });

  it("takes nobody outside when the room gets smaller", () => {
    const stand = { x: 650, y: 400, turn: 30, tilt: -6 };
    expect(indoors(lounge, stand)).toBe(stand);
    expect(indoors({ ...lounge, w: 300, d: 150 }, stand)).toEqual({ x: 278, y: 128, turn: 30, tilt: -6 });
  });

  it("turns the head all the way round, but not over backwards", () => {
    expect(look({ x: 0, y: 0, turn: 350, tilt: 0 }, 20, 90)).toMatchObject({ turn: 10, tilt: 55 });
    expect(look({ x: 0, y: 0, turn: 5, tilt: 0 }, -10, 0).turn).toBe(355);
  });
});

/** Position and normal of a corner of a mesh. */
const corner = ({ data }: Mesh, i: number): { at: Vec; normal: Vec } => {
  const [floats, signed] = [new Float32Array(data), new Int8Array(data)];
  const start = (i * stride) / 4;
  return { at: [floats[start], floats[start + 1], floats[start + 2]], normal: [signed[i * stride + 12], signed[i * stride + 13], signed[i * stride + 14]] };
};

describe("the furniture in 3D", () => {
  it.each(kinds)("%s stays within its own size", (kind) => {
    const [w, d, h] = catalog[kind].size;
    const mesh = build(partsOf(kind, w, d, h, 260), catalog[kind].color);
    expect(mesh.corners).toBeGreaterThan(0);
    for (let i = 0; i < mesh.corners; i += 1) {
      const [x, y, z] = corner(mesh, i).at;
      // Leaves of plants and soft cushions may stick out by a few centimetres.
      expect(x).toBeGreaterThan(-6);
      expect(x).toBeLessThan(w + 6);
      expect(y).toBeGreaterThan(-6);
      expect(y).toBeLessThan(d + 6);
      expect(z).toBeGreaterThan(-0.6);
      if (kind !== "Hanging lamp") expect(z).toBeLessThan(h + 32);
    }
  });

  it("is made of triangles that face the way their light says", () => {
    const meshes = [...kinds.map((kind) => build(partsOf(kind, ...catalog[kind].size), catalog[kind].color)), buildShell(lounge, { cut: rgb("#14392f"), frame: rgb("#1f5b49"), trim: rgb("#fbf3ec") })];
    for (const mesh of meshes) {
      let wrong = 0;
      for (let i = 0; i < mesh.index.length; i += 3) {
        const [a, b, c] = [0, 1, 2].map((k) => corner(mesh, mesh.index[i + k]));
        const face = cross(sub(b.at, a.at), sub(c.at, a.at));
        // Mirrored axes: seen from the front the corners run the other way round.
        if (dot(face, a.normal) > 1e-3) wrong += 1;
      }
      expect(wrong).toBe(0);
    }
  });

  it("survives the smallest and the largest sizes", () => {
    for (const kind of kinds)
      for (const size of [10, 1200]) {
        const mesh = build(partsOf(kind, size, size, Math.min(size, 400), 400), "#123456");
        const floats = new Float32Array(mesh.data);
        for (let i = 0; i < mesh.corners; i += 1) for (let k = 0; k < 3; k += 1) expect(Number.isFinite(floats[(i * stride) / 4 + k])).toBe(true);
      }
  });
});
