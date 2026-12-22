// Furniture is made of a few simple parts. This file turns parts into triangles;
// the plan symbols and the silhouettes are drawn from the same parts.
import { cross, dot, sub, unit, type Vec } from "./mat";

/** Which colour a part takes. "main" is the colour the visitor chose for the piece. */
export type Tone = "main" | "pale" | "deep" | "wood" | "dark" | "metal" | "white" | "accent" | "leaf" | "stem" | "clay" | "glow" | "glass" | "screen" | "water" | "paper" | "cut";

export type Part =
  | {
      form: "box";
      x: number;
      y: number;
      z: number;
      w: number;
      d: number;
      h: number;
      tone: Tone;
      /** Radius of the edges. */
      round?: number;
      /** How far soft faces bulge. */
      puff?: number;
      /** Degrees that the part leans back around its lower edge, and that it is turned around its middle. */
      lean?: number;
      turn?: number;
    }
  | { form: "rod"; a: Vec; b: Vec; r: number; r2?: number; tone: Tone }
  | { form: "lathe"; x: number; y: number; /** Radius and height from the lowest point up. */ profile: readonly (readonly [r: number, z: number])[]; /** Depth of the ellipse for a width of 1. */ stretch?: number; soft?: boolean; tone: Tone }
  | { form: "leaf"; points: readonly Vec[]; width: number; tone: Tone };

/** How the shader treats a surface. */
export const surface = { plain: 0, floor: 1, glow: 2, sky: 3, cut: 4, mark: 5, glass: 6, leaf: 7, wall: 8, water: 9 } as const;
export type Surface = (typeof surface)[keyof typeof surface];
export type Rgb = readonly [r: number, g: number, b: number];

/** Bytes per corner: position, normal and wall, colour and surface, and where the part begins that it belongs to. */
export const stride = 24;
export type Mesh = { data: ArrayBuffer; index: Uint32Array<ArrayBuffer>; corners: number };

export const rgb = (hex: string): Rgb => [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16)) as unknown as Rgb;
export const mix = (a: Rgb, b: Rgb, part: number): Rgb => [0, 1, 2].map((i) => Math.round(a[i] + (b[i] - a[i]) * part)) as unknown as Rgb;

const fixed: Partial<Record<Tone, Rgb>> = {
  wood: rgb("#9a6b45"),
  dark: rgb("#2b3d36"),
  metal: rgb("#8b958f"),
  white: rgb("#f6efe8"),
  accent: rgb("#c98b12"),
  leaf: rgb("#3f7a5c"),
  stem: rgb("#6f7f4d"),
  clay: rgb("#c0755a"),
  glow: rgb("#ffe6b0"),
  glass: rgb("#cfe0d8"),
  screen: rgb("#20372f"),
  water: rgb("#b9d3cb"),
  paper: rgb("#efe3d3"),
  cut: rgb("#14392f"),
};
/** The colour of a tone on a piece of the given colour. */
export function toneOf(tone: Tone, main: Rgb): Rgb {
  if (tone === "main") return main;
  if (tone === "pale") return mix(main, [255, 250, 242], 0.16);
  if (tone === "deep") return mix(main, [12, 30, 24], 0.22);
  return fixed[tone] ?? main;
}
const surfaces: Partial<Record<Tone, Surface>> = { glow: surface.glow, glass: surface.glass, leaf: surface.leaf, water: surface.water, cut: surface.cut };
const surfaceOf = (tone: Tone): Surface => surfaces[tone] ?? surface.plain;

export type Paint = {
  color: Rgb;
  kind: Surface;
  /** 1 to 4 for the walls that sink when one looks over them, 0 for everything else. */
  wall?: number;
  /** Height at which a part of a wall begins. It disappears when the wall is lower than that. */
  base?: number;
};

/** Collects triangles. Normals are given, so that round things look round. */
export class Builder {
  private xyz: number[] = [];
  private normals: number[] = [];
  private paints: number[] = [];
  private bases: number[] = [];
  private triangles: number[] = [];

  corner(p: Vec, n: Vec, { color, kind, wall = 0, base = 0 }: Paint): number {
    this.xyz.push(...p);
    this.normals.push(n[0], n[1], n[2], wall);
    this.paints.push(color[0], color[1], color[2], kind);
    this.bases.push(base);
    return this.xyz.length / 3 - 1;
  }

  /** The order of the corners is set right here, for programs that hide the backs of triangles. */
  triangle(a: number, b: number, c: number): void {
    const at = (i: number): Vec => [this.xyz[i * 3], this.xyz[i * 3 + 1], this.xyz[i * 3 + 2]];
    const face = cross(sub(at(b), at(a)), sub(at(c), at(a)));
    const n: Vec = [this.normals[a * 4], this.normals[a * 4 + 1], this.normals[a * 4 + 2]];
    // The axes of the plan are left-handed, so a face seen from the front runs the other way.
    if (dot(face, n) > 0) this.triangles.push(a, c, b);
    else this.triangles.push(a, b, c);
  }

  quad(a: Vec, b: Vec, c: Vec, d: Vec, n: Vec, paint: Paint): void {
    const [i, j, k, l] = [a, b, c, d].map((p) => this.corner(p, n, paint));
    this.triangle(i, j, k);
    this.triangle(i, k, l);
  }

  block(x: number, y: number, z: number, w: number, d: number, h: number, paint: Paint): void {
    const [a, b, c] = [x + w, y + d, z + h];
    this.quad([x, y, c], [a, y, c], [a, b, c], [x, b, c], [0, 0, 1], paint);
    this.quad([x, y, z], [a, y, z], [a, b, z], [x, b, z], [0, 0, -1], paint);
    this.quad([x, y, z], [a, y, z], [a, y, c], [x, y, c], [0, -1, 0], paint);
    this.quad([x, b, z], [a, b, z], [a, b, c], [x, b, c], [0, 1, 0], paint);
    this.quad([x, y, z], [x, b, z], [x, b, c], [x, y, c], [-1, 0, 0], paint);
    this.quad([a, y, z], [a, b, z], [a, b, c], [a, y, c], [1, 0, 0], paint);
  }

  /** A block with round edges: every point of the surface is pushed onto a small ball around the core. */
  private soft(half: Vec, radius: number, puff: number, place: (p: Vec) => Vec, way: (n: Vec) => Vec, paint: Paint): void {
    const steps = 2;
    const bend = Array.from({ length: steps + 1 }, (_, k) => Math.tan((k / steps) * (Math.PI / 4)) * radius);
    const linesOf = (a: number) => {
      const core = a - radius;
      const middle = puff ? [-0.55 * core, 0, 0.55 * core] : [];
      return [...bend.map((one) => -core - one).reverse(), ...middle, ...bend.map((one) => core + one)];
    };
    for (let axis = 0; axis < 3; axis += 1) {
      const [u, v] = [(axis + 1) % 3, (axis + 2) % 3];
      const us = linesOf(half[u]);
      const vs = linesOf(half[v]);
      for (const sign of [-1, 1]) {
        const ids = us.map((pu) =>
          vs.map((pv) => {
            const p = [0, 0, 0];
            p[axis] = sign * half[axis];
            p[u] = pu;
            p[v] = pv;
            const inner = p.map((value, i) => Math.max(radius - half[i], Math.min(half[i] - radius, value)));
            const n = [...unit(p.map((value, i) => value - inner[i]) as unknown as Vec)];
            const out = inner.map((value, i) => value + n[i] * radius);
            if (puff) {
              const [a, b] = [pu / half[u], pv / half[v]];
              out[axis] += sign * puff * (1 - a * a) * (1 - b * b);
              n[u] += ((2 * puff * a) / half[u]) * (1 - b * b);
              n[v] += ((2 * puff * b) / half[v]) * (1 - a * a);
            }
            return this.corner(place(out as unknown as Vec), way(unit(n as unknown as Vec)), paint);
          }),
        );
        for (let i = 0; i + 1 < us.length; i += 1)
          for (let j = 0; j + 1 < vs.length; j += 1) {
            this.triangle(ids[i][j], ids[i + 1][j], ids[i + 1][j + 1]);
            this.triangle(ids[i][j], ids[i + 1][j + 1], ids[i][j + 1]);
          }
      }
    }
  }

  part(part: Part, main: Rgb): void {
    const paint: Paint = { color: toneOf(part.tone, main), kind: surfaceOf(part.tone) };
    if (part.form === "box") {
      const { x, y, z, w, d, h, round = 0, puff = 0, lean = 0, turn = 0 } = part;
      if (!round && !lean && !turn) {
        this.block(x, y, z, w, d, h, paint);
        return;
      }
      const [sl, cl, st, ct] = [Math.sin((lean * Math.PI) / 180), Math.cos((lean * Math.PI) / 180), Math.sin((turn * Math.PI) / 180), Math.cos((turn * Math.PI) / 180)];
      const way = ([a, b, c]: Vec): Vec => {
        const [e, f] = [b * cl - c * sl, b * sl + c * cl];
        return [a * ct - e * st, a * st + e * ct, f];
      };
      const half: Vec = [w / 2, d / 2, h / 2];
      const radius = Math.min(round, ...half) * 0.999;
      const place = ([a, b, c]: Vec): Vec => {
        // Leaning turns around the lower edge at the back.
        const [e, f] = [b, c + half[2]];
        const [m, n] = [e * cl - f * sl, e * sl + f * cl];
        return [x + w / 2 + a * ct - m * st, y + d / 2 + a * st + m * ct, z + n];
      };
      if (radius < 0.05) {
        for (const [axis, sign] of [0, 1, 2].flatMap((one) => [-1, 1].map((s) => [one, s]))) {
          const at = (a: number, b: number): Vec => {
            const p = [0, 0, 0];
            p[axis] = sign * half[axis];
            p[(axis + 1) % 3] = a * half[(axis + 1) % 3];
            p[(axis + 2) % 3] = b * half[(axis + 2) % 3];
            return place(p as unknown as Vec);
          };
          const n = [0, 0, 0];
          n[axis] = sign;
          this.quad(at(-1, -1), at(1, -1), at(1, 1), at(-1, 1), way(n as unknown as Vec), paint);
        }
        return;
      }
      this.soft(half, radius, puff, place, way, paint);
    } else if (part.form === "rod") this.rod(part.a, part.b, part.r, part.r2 ?? part.r, paint);
    else if (part.form === "lathe") this.lathe(part.x, part.y, part.profile, part.stretch ?? 1, part.soft ?? false, paint);
    else this.leaf(part.points, part.width, paint);
  }

  rod(a: Vec, b: Vec, r: number, r2: number, paint: Paint): void {
    const way = unit(sub(b, a));
    const side = unit(cross(way, Math.abs(way[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1]));
    const other = cross(way, side);
    const count = Math.max(r, r2) > 4 ? 20 : 10;
    const ring = (at: Vec, radius: number, normal?: Vec) =>
      Array.from({ length: count + 1 }, (_, k) => {
        const angle = (k / count) * Math.PI * 2;
        const n: Vec = [0, 1, 2].map((i) => side[i] * Math.cos(angle) + other[i] * Math.sin(angle)) as unknown as Vec;
        return this.corner([at[0] + n[0] * radius, at[1] + n[1] * radius, at[2] + n[2] * radius], normal ?? n, paint);
      });
    const [low, high] = [ring(a, r), ring(b, r2)];
    for (let k = 0; k < count; k += 1) {
      this.triangle(low[k], low[k + 1], high[k + 1]);
      this.triangle(low[k], high[k + 1], high[k]);
    }
    for (const [at, radius, normal] of [
      [a, r, [-way[0], -way[1], -way[2]]],
      [b, r2, way],
    ] as [Vec, number, Vec][]) {
      const middle = this.corner(at, normal, paint);
      const edge = ring(at, radius, normal);
      for (let k = 0; k < count; k += 1) this.triangle(middle, edge[k], edge[k + 1]);
    }
  }

  lathe(x: number, y: number, profile: readonly (readonly [number, number])[], stretch: number, soft: boolean, paint: Paint): void {
    const widest = Math.max(...profile.map(([r]) => r));
    const count = widest > 25 ? 40 : widest > 8 ? 26 : 12;
    // The slope of each stretch of the profile gives the normals; soft profiles share them at the joints.
    const slopes = profile.slice(1).map(([r, z], i): [number, number] => {
      const [dr, dz] = [r - profile[i][0], z - profile[i][1]];
      const long = Math.hypot(dr, dz) || 1;
      return [dz / long, -dr / long];
    });
    const ring = ([r, z]: readonly [number, number], [out, up]: [number, number]) =>
      Array.from({ length: count + 1 }, (_, k) => {
        const angle = (k / count) * Math.PI * 2;
        const [c, s] = [Math.cos(angle), Math.sin(angle)];
        return this.corner([x + r * c, y + r * s * stretch, z], unit([out * c, (out * s) / stretch, up]), paint);
      });
    slopes.forEach((slope, i) => {
      const join = (other: [number, number] | undefined): [number, number] => (soft && other ? [slope[0] + other[0], slope[1] + other[1]] : slope);
      const low = ring(profile[i], join(slopes[i - 1]));
      const high = ring(profile[i + 1], join(slopes[i + 1]));
      for (let k = 0; k < count; k += 1) {
        if (profile[i][0] > 0.01) this.triangle(low[k], low[k + 1], high[k + 1]);
        if (profile[i + 1][0] > 0.01) this.triangle(low[k], high[k + 1], high[k]);
      }
    });
  }

  leaf(points: readonly Vec[], width: number, paint: Paint): void {
    const last = points.length - 1;
    const sides = points.map((p, i): [Vec, Vec, Vec] => {
      const way = unit(sub(points[Math.min(last, i + 1)], points[Math.max(0, i - 1)]));
      const across = unit(cross(way, [0, 0, 1]));
      const up = cross(across, way);
      const n: Vec = up[2] < 0 ? [-up[0], -up[1], -up[2]] : up;
      // Widest a little below the middle, pointed at the tip.
      const part = i / last;
      const half = (width / 2) * Math.sin(Math.PI * part ** 0.75) + 0.3;
      return [[p[0] - across[0] * half, p[1] - across[1] * half, p[2]], [p[0] + across[0] * half, p[1] + across[1] * half, p[2]], n];
    });
    const fold = 0.35;
    for (let i = 0; i < last; i += 1) {
      const [a, b] = [sides[i], sides[i + 1]];
      // The two halves are folded a little along the rib, so they catch the light differently.
      for (const side of [0, 1] as const) {
        const outward = (one: [Vec, Vec, Vec], at: Vec): Vec => unit([one[2][0] + (one[side][0] - at[0]) * (fold / (width / 2)), one[2][1] + (one[side][1] - at[1]) * (fold / (width / 2)), one[2][2]]);
        const [p, q] = [points[i], points[i + 1]];
        const ids = [this.corner(p, outward(a, p), paint), this.corner(q, outward(b, q), paint), this.corner(b[side], outward(b, q), paint), this.corner(a[side], outward(a, p), paint)];
        this.triangle(ids[0], ids[1], ids[2]);
        this.triangle(ids[0], ids[2], ids[3]);
      }
    }
  }

  done(): Mesh {
    const corners = this.xyz.length / 3;
    const data = new ArrayBuffer(corners * stride);
    const floats = new Float32Array(data);
    const signed = new Int8Array(data);
    const bytes = new Uint8Array(data);
    for (let i = 0; i < corners; i += 1) {
      floats.set(this.xyz.slice(i * 3, i * 3 + 3), (i * stride) / 4);
      floats[(i * stride) / 4 + 5] = this.bases[i];
      for (let k = 0; k < 3; k += 1) signed[i * stride + 12 + k] = Math.round(this.normals[i * 4 + k] * 127);
      signed[i * stride + 15] = this.normals[i * 4 + 3];
      for (let k = 0; k < 4; k += 1) bytes[i * stride + 16 + k] = this.paints[i * 4 + k];
    }
    return { data, index: new Uint32Array(this.triangles), corners };
  }
}

export function build(parts: readonly Part[], color: string): Mesh {
  const builder = new Builder();
  const main = rgb(color);
  for (const part of parts) builder.part(part, main);
  return builder.done();
}
