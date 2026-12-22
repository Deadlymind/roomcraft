// The little linear algebra the scene needs. Matrices are column by column, as WebGL takes them.
import type { Vec } from "@/room/sun";

export type { Vec };
export type Mat4 = Float32Array<ArrayBuffer>;

export const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const add = (a: Vec, b: Vec, times = 1): Vec => [a[0] + b[0] * times, a[1] + b[1] * times, a[2] + b[2] * times];
export const dot = (a: Vec, b: Vec): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = (a: Vec): Vec => {
  const long = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / long, a[1] / long, a[2] / long];
};

export function multiply(a: Mat4, b: Mat4): Mat4 {
  const out = new Float32Array(16);
  for (let column = 0; column < 4; column += 1)
    for (let row = 0; row < 4; row += 1) for (let k = 0; k < 4; k += 1) out[column * 4 + row] += a[k * 4 + row] * b[column * 4 + k];
  return out;
}

/** From the world to an eye that sees along -z, with y up. */
export function lookAt(eye: Vec, target: Vec, up: Vec): Mat4 {
  // The plan's axes are left-handed when z points up, so the right hand side is the other way round.
  const back = unit(sub(eye, target));
  const right = unit(cross(back, up));
  const top = cross(right, back);
  return new Float32Array([right[0], top[0], back[0], 0, right[1], top[1], back[1], 0, right[2], top[2], back[2], 0, -dot(right, eye), -dot(top, eye), -dot(back, eye), 1]);
}

/** `fov` is the vertical angle in radians. */
export function perspective(fov: number, aspect: number, near: number, far: number): Mat4 {
  const f = 1 / Math.tan(fov / 2);
  return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, (2 * far * near) / (near - far), 0]);
}

export function orthographic(left: number, right: number, bottom: number, top: number, near: number, far: number): Mat4 {
  const [w, h, d] = [right - left, top - bottom, far - near];
  return new Float32Array([2 / w, 0, 0, 0, 0, 2 / h, 0, 0, 0, 0, -2 / d, 0, -(right + left) / w, -(top + bottom) / h, -(far + near) / d, 1]);
}

/** Clip coordinates of a point. */
export function transform(m: Mat4, [x, y, z]: Vec): [number, number, number, number] {
  return [0, 1, 2, 3].map((row) => m[row] * x + m[4 + row] * y + m[8 + row] * z + m[12 + row]) as [number, number, number, number];
}

export function invert(m: Mat4): Mat4 {
  const out = new Float32Array(16);
  const minor = (r0: number, r1: number, r2: number, c0: number, c1: number, c2: number) => {
    const at = (r: number, c: number) => m[c * 4 + r];
    return (
      at(r0, c0) * (at(r1, c1) * at(r2, c2) - at(r1, c2) * at(r2, c1)) -
      at(r0, c1) * (at(r1, c0) * at(r2, c2) - at(r1, c2) * at(r2, c0)) +
      at(r0, c2) * (at(r1, c0) * at(r2, c1) - at(r1, c1) * at(r2, c0))
    );
  };
  const rest = (i: number) => [0, 1, 2, 3].filter((k) => k !== i) as [number, number, number];
  let det = 0;
  for (let c = 0; c < 4; c += 1) {
    for (let r = 0; r < 4; r += 1) {
      const value = minor(...rest(r), ...rest(c)) * ((r + c) % 2 ? -1 : 1);
      out[r * 4 + c] = value;
      if (r === 0) det += value * m[c * 4];
    }
  }
  return out.map((value) => value / det) as Mat4;
}
