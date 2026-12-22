import { describe, expect, it } from "vitest";
import { kinds } from "@/room/catalog";
import { catalog } from "@/room/catalog";
import { piece, type Plan, planOf, rectOf, sides } from "@/room/plan";
import { sample, sampleNames } from "@/room/samples";
import { insideCamera, onLevel, orbitCamera, project, sectionCamera, startOrbit } from "./camera";
import { partsOf } from "./furniture";
import { cross, dot, invert, multiply, sub, transform, type Vec } from "./mat";
import { outlineOf, outlineOfOpening, pick, pickOpening } from "./outline";
import { build, type Mesh, rgb, stride } from "./shapes";
import { buildShell } from "./shell";
import { ahead, enter, look, step } from "./walker";

const lounge = planOf(sample("Lounge"));
const [width, height] = [1000, 560];

describe("cameras", () => {
  const cameras = {
    orbit: orbitCamera(lounge, startOrbit, width, height),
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
  const camera = orbitCamera(lounge, startOrbit, width, height);
  it("finds a piece at its own spot", () => {
    for (const item of lounge.items.filter((one) => one.kind !== "Rug")) {
      const r = rectOf(item);
      const [x, y] = project(camera, [r.x + r.w / 2, r.y + r.d / 2, item.h]);
      expect(pick(lounge, camera, x, y)?.item.id, item.kind).toBe(item.id);
    }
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
  });

  it("has no outline for what is behind the viewer", () => {
    const inside = insideCamera(lounge, { x: 360, y: 20, turn: 0, tilt: 0 }, width, height);
    expect(outlineOf(lounge.items[2], inside, lounge.h)).toEqual([]);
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

  it("lets nobody get stuck in a piece that was just put there", () => {
    const plan: Plan = { ...planOf(sample("Empty")), items: [piece("Wardrobe", 1, 150, 100)] };
    expect(step(plan, { x: 200, y: 130, turn: 0, tilt: 0 }, 0, 20).y).toBe(150);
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
