// The programs that run on the graphics card.
//
// Sunlight is not faked with a picture: every point of the room looks towards the sun and asks whether
// the ray leaves through a window, past its glazing bars and through the thickness of the wall.
export const mostWindows = 8;
export const mostPatches = 6;
export const mostBulbs = 6;
/** Heights at which the cavity map is computed. */
export const levels = [0, 12, 30, 48, 75, 105, 150, 205] as const;
/** What the height map counts as full. */
export const heightRange = 400;

const place = /* glsl */ `
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNormal;
layout(location=2) in float aWall;
layout(location=3) in vec3 aColor;
layout(location=4) in float aKind;
layout(location=5) in float aBase;
uniform mat4 uMatrix;
uniform vec4 uPlace;
uniform vec2 uHalf;
uniform vec4 uCuts;
/** Where walls sink, what stood higher is cut: 1 for a corner that was moved down, 0 for all others. */
float lowered = 0.0;
vec3 placed() {
  vec2 q = aPos.xy - uHalf;
  vec3 p = vec3(uPlace.xy + vec2(q.x * uPlace.z - q.y * uPlace.w, q.x * uPlace.w + q.y * uPlace.z), aPos.z);
  if (aWall > 0.5) {
    float cut = aWall < 1.5 ? uCuts.x : aWall < 2.5 ? uCuts.y : aWall < 3.5 ? uCuts.z : uCuts.w;
    lowered = step(cut + 0.01, p.z);
    p.z = aBase >= cut ? 1e9 : min(p.z, cut);
  }
  return p;
}`;

export const mainVertex = /* glsl */ `#version 300 es
precision highp float;
${place}
out vec3 vPos;
out vec3 vNormal;
out vec3 vColor;
out float vLowered;
flat out float vKind;
void main() {
  vec3 p = placed();
  vPos = p;
  vLowered = lowered;
  vNormal = vec3(aNormal.x * uPlace.z - aNormal.y * uPlace.w, aNormal.x * uPlace.w + aNormal.y * uPlace.z, aNormal.z);
  vColor = pow(aColor, vec3(2.2));
  vKind = aKind;
  gl_Position = p.z > 1e8 ? vec4(2.0, 2.0, 2.0, 1.0) : uMatrix * vec4(p, 1.0);
}`;

/** Draws only depths: for shadows, and for the height map seen from above. */
export const depthVertex = /* glsl */ `#version 300 es
precision highp float;
${place}
out float vHigh;
void main() {
  vec3 p = placed();
  vHigh = p.z;
  gl_Position = uMatrix * vec4(p, 1.0);
}`;
export const depthFragment = /* glsl */ `#version 300 es
precision highp float;
in float vHigh;
out vec4 color;
void main() { color = vec4(vHigh / ${heightRange.toFixed(1)}, 0.0, 0.0, 1.0); }`;

export const screenVertex = /* glsl */ `#version 300 es
void main() {
  vec2 p = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  gl_Position = vec4(p, 0.0, 1.0);
}`;

/** How open the space is above every point of the floor, at eight heights. */
export const cavityFragment = /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D uHeight;
uniform float uCell;
layout(location=0) out vec4 low;
layout(location=1) out vec4 high;
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy);
  ivec2 size = textureSize(uHeight, 0);
  float own = texelFetch(uHeight, at, 0).r * ${heightRange.toFixed(1)};
  vec4 za = vec4(${levels.slice(0, 4).map((z) => z.toFixed(1)).join(", ")});
  vec4 zb = vec4(${levels.slice(4).map((z) => z.toFixed(1)).join(", ")});
  vec4 sumA = vec4(0.0), sumB = vec4(0.0);
  float reach[6] = float[6](4.0, 10.0, 20.0, 36.0, 60.0, 95.0);
  for (int k = 0; k < 8; k++) {
    float angle = (float(k) + 0.5) * 0.7853982;
    vec2 way = vec2(cos(angle), sin(angle));
    vec4 steepA = vec4(0.0), steepB = vec4(0.0);
    for (int i = 0; i < 6; i++) {
      float r = reach[i];
      ivec2 spot = clamp(at + ivec2(round(way * r / uCell)), ivec2(0), size - 1);
      float there = texelFetch(uHeight, spot, 0).r * ${heightRange.toFixed(1)};
      vec4 a = max(vec4(there) - za, 0.0), b = max(vec4(there) - zb, 0.0);
      steepA = max(steepA, a / sqrt(a * a + r * r));
      steepB = max(steepB, b / sqrt(b * b + r * r));
    }
    sumA += 1.0 - steepA;
    sumB += 1.0 - steepB;
  }
  low = sumA / 8.0 * mix(vec4(1.0), vec4(0.45), step(za + 1.0, vec4(own)));
  high = sumB / 8.0 * mix(vec4(1.0), vec4(0.45), step(zb + 1.0, vec4(own)));
}`;

export const mainFragment = /* glsl */ `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
precision highp sampler2DShadow;
in vec3 vPos;
in vec3 vNormal;
in vec3 vColor;
in float vLowered;
flat in float vKind;
out vec4 color;

uniform vec3 uCut;
/** 1 for what is solid, less for what one looks through. */
uniform float uSolid;
uniform vec3 uEye;
uniform vec3 uRoom;
uniform float uCeiling;
uniform float uWallDepth;
uniform int uPattern;
uniform vec3 uSun;
uniform vec3 uSunLight;
uniform vec3 uAmbient;
uniform vec3 uSky;
uniform vec3 uSkyLow;
uniform vec3 uSkyTop;
uniform int uWindows;
uniform vec4 uWinA[${mostWindows}];
uniform vec4 uWinB[${mostWindows}];
uniform vec4 uWinC[${mostWindows}];
uniform int uPatches;
uniform vec3 uPatch[${mostPatches}];
uniform int uBulbs;
uniform vec4 uBulbA[${mostBulbs}];
uniform vec2 uBulbB[${mostBulbs}];
uniform float uGlow;
uniform sampler2D uHeight;
uniform sampler2D uOpenA;
uniform sampler2D uOpenB;
uniform vec3 uMap;
uniform sampler2DShadow uShadow;
uniform mat4 uSunMatrix;

const float PI = 3.14159265;

float heightAt(vec2 p) { return textureLod(uHeight, (p - uMap.xy) * uMap.z, 0.0).r * ${heightRange.toFixed(1)}; }

/** Openness at a point, between the two nearest levels of the cavity map. */
float cavity(vec3 p) {
  vec2 uv = (p.xy - uMap.xy) * uMap.z;
  vec4 a = textureLod(uOpenA, uv, 0.0), b = textureLod(uOpenB, uv, 0.0);
  float z = p.z;
  if (z < 12.0) return mix(a.x, a.y, clamp(z / 12.0, 0.0, 1.0));
  if (z < 30.0) return mix(a.y, a.z, (z - 12.0) / 18.0);
  if (z < 48.0) return mix(a.z, a.w, (z - 30.0) / 18.0);
  if (z < 75.0) return mix(a.w, b.x, (z - 48.0) / 27.0);
  if (z < 105.0) return mix(b.x, b.y, (z - 75.0) / 30.0);
  if (z < 150.0) return mix(b.y, b.z, (z - 105.0) / 45.0);
  return mix(mix(b.z, b.w, clamp((z - 150.0) / 55.0, 0.0, 1.0)), 1.0, smoothstep(205.0, 235.0, z));
}

/** 1 inside a rectangle from the origin, with edges as soft as s. */
float inside(vec2 p, vec2 size, float s) {
  vec2 a = smoothstep(vec2(-s), vec2(s), p) * smoothstep(vec2(-s), vec2(s), size - p);
  return a.x * a.y;
}

/** How much of the sun reaches a point through the windows. */
float throughWindows(vec3 p) {
  float lit = 0.0;
  for (int i = 0; i < uWindows; i++) {
    vec4 A = uWinA[i], B = uWinB[i], C = uWinC[i];
    float facing = dot(uSun.xy, B.zw);
    if (facing < 0.02) continue;
    vec2 rel = p.xy - A.xy;
    float outside = dot(rel, B.zw);
    vec2 size = vec2(A.w, C.x);
    float t = (uWallDepth - outside) / facing;
    float s = 0.5 + max(0.0, t) * 0.006;
    vec2 far = vec2(dot(rel + uSun.xy * t, B.xy), p.z + uSun.z * t - A.z);
    float m = inside(far, size, s);
    if (outside < 0.02) {
      float t0 = -outside / facing;
      m *= inside(vec2(dot(rel + uSun.xy * t0, B.xy), p.z + uSun.z * t0 - A.z), size, s);
    }
    if (m < 0.004) continue;
    float t1 = (7.5 - outside) / facing;
    vec2 mid = vec2(dot(rel + uSun.xy * t1, B.xy), p.z + uSun.z * t1 - A.z);
    m *= inside(mid - vec2(5.0, C.z), size - vec2(10.0, 5.0 + C.z), s);
    int panes = int(C.y + 0.5);
    for (int k = 1; k < panes; k++) {
      float d = mid.x - float(k) * A.w / C.y;
      m *= 1.0 - (smoothstep(-s, s, d + 2.5) - smoothstep(-s, s, d - 2.5));
    }
    lit += m;
  }
  return min(1.0, lit);
}

/** How much of the sun gets past the furniture. */
float pastFurniture(vec3 p, vec3 n) {
  vec4 c = uSunMatrix * vec4(p + n * 1.4, 1.0);
  vec3 q = c.xyz * 0.5 + 0.5;
  float cell = 1.35 / float(textureSize(uShadow, 0).x);
  float lit = 0.0;
  for (int j = -1; j <= 1; j++)
    for (int i = -1; i <= 1; i++) lit += textureLod(uShadow, vec3(q.xy + vec2(float(i), float(j)) * cell, q.z - 0.0005), 0.0);
  return lit / 9.0;
}

float hash(vec2 p) {
  uvec2 q = uvec2(ivec2(floor(p + 0.5))) * uvec2(1597334673u, 3812015801u);
  uint n = (q.x ^ q.y) * 1597334673u;
  return float(n >> 8) / 16777215.0;
}

/** Wood and tiles: a little different from piece to piece, with a fine gap between them. */
float flooring(vec2 p, float fine) {
  if (uPattern == 3) return 1.0;
  vec2 id;
  vec4 edge;
  float vary = 0.15;
  if (uPattern == 0) {
    // Herringbone: blocks of 12 by 60 cm, turned by 45 degrees.
    const float B = 12.0;
    const float N = 5.0;
    vec2 q = vec2(p.x + p.y, p.y - p.x) * 0.70710678;
    vec2 cell = floor(q / B);
    float m = mod(cell.x - cell.y, 2.0 * N);
    if (m < N) {
      id = vec2(cell.x - m, cell.y);
      vec2 o = q - id * B;
      edge = vec4(o.x, B * N - o.x, o.y, B - o.y);
    } else {
      m -= N;
      id = vec2(cell.x, cell.y - (N - 1.0 - m));
      vec2 o = q - id * B;
      edge = vec4(o.x, B - o.x, o.y, B * N - o.y);
      id += vec2(500.0, 900.0);
    }
  } else if (uPattern == 1) {
    // Boards of 15 cm, laid along the room with staggered ends.
    float row = floor(p.y / 15.0);
    float shift = hash(vec2(row, 7.0)) * 180.0;
    float column = floor((p.x + shift) / 180.0);
    id = vec2(column, row);
    float x = p.x + shift - column * 180.0, y = p.y - row * 15.0;
    edge = vec4(x, 180.0 - x, y, 15.0 - y);
  } else {
    // Square tiles of 30 cm.
    id = floor(p / 30.0);
    vec2 o = p - id * 30.0;
    edge = vec4(o.x, 30.0 - o.x, o.y, 30.0 - o.y);
    vary = 0.05;
  }
  float gap = min(min(edge.x, edge.y), min(edge.z, edge.w));
  float line = (1.0 - smoothstep(0.08, 0.5 + fine, gap)) * 0.9 / (0.9 + fine);
  return (1.0 - vary * 0.6 + hash(id) * vary) * (1.0 - 0.28 * line);
}

void main() {
  vec3 p = vPos;
  vec3 n = normalize(vNormal);
  vec3 v = normalize(uEye - p);
  int kind = int(vKind + 0.5);
  vec3 c = vColor;
  float alpha = 1.0;
  vec3 col;
  // Centimetres in one pixel, so that thin lines fade out instead of flickering.
  float fine = fwidth(p.x) + fwidth(p.y);

  if (kind == 4 || (vLowered > 0.99 && n.z > 0.5)) {
    // Walls are cut, and so is a door or a frame that sank with its wall.
    col = uCut * (n.z > 0.5 ? 1.0 : 0.8);
  } else if (kind == 3) {
    col = mix(uSkyLow, uSkyTop, clamp(p.z / uRoom.z, 0.0, 1.0));
  } else if (kind == 5) {
    float stripe = abs(fract((p.x + p.y) / 9.0) - 0.5) * 2.0;
    col = mix(c, vec3(0.86, 0.36, 0.28), smoothstep(0.5, 0.6, stripe));
  } else {
    if (kind == 7 && dot(n, v) < 0.0) n = -n;
    if (kind == 1) c *= flooring(p.xy, fine);

    float open = 0.32 + 0.68 * cavity(vec3(p.xy + n.xy * 7.0, p.z + 3.0 + max(0.0, n.z) * 16.0));
    vec3 lean = 1.0 - abs(n);
    vec2 near = exp(-max(vec2(0.0), p.xy) / 34.0), away = exp(-max(vec2(0.0), uRoom.xy - p.xy) / 34.0);
    open *= (1.0 - 0.3 * lean.x * near.x) * (1.0 - 0.3 * lean.x * away.x) * (1.0 - 0.3 * lean.y * near.y) * (1.0 - 0.3 * lean.y * away.y * uCeiling);
    open *= (1.0 - 0.34 * lean.z * exp(-max(0.0, p.z) / 34.0)) * (1.0 - 0.25 * uCeiling * lean.z * exp(-max(0.0, uRoom.z - p.z) / 34.0));

    vec3 light = uAmbient * open * (0.86 + 0.14 * n.z);

    // The windows as soft lights.
    for (int i = 0; i < uWindows; i++) {
      vec4 A = uWinA[i], B = uWinB[i];
      float high = uWinC[i].x, area = A.w * high * 0.5;
      for (int k = 0; k < 2; k++) {
        vec3 l = vec3(A.xy + B.xy * A.w * (0.25 + 0.5 * float(k)), A.z + high * 0.5) - p;
        float r2 = dot(l, l);
        l /= sqrt(r2) + 1e-3;
        float e = max(0.0, (dot(n, l) + 0.12) / 1.12) * max(0.0, dot(l.xy, B.zw));
        light += uSky * area * e / (PI * r2 + area * 0.6) * (0.35 + 0.65 * open);
      }
    }
    // The sunny floor lights its surroundings.
    for (int i = 0; i < uPatches; i++) {
      vec3 l = vec3(uPatch[i].xy, 4.0) - p;
      float r2 = dot(l, l), area = uPatch[i].z;
      l /= sqrt(r2) + 1e-3;
      float e = max(0.0, (dot(n, l) + 0.3) / 1.3) * max(0.0, -l.z);
      light += vec3(1.0, 0.72, 0.45) * uSunLight * 0.55 * area * e / (PI * r2 + area * 1.4) * (0.4 + 0.6 * open);
    }
    // The sun itself.
    float facing = kind == 7 ? abs(dot(n, uSun)) * 0.8 + 0.2 : dot(n, uSun);
    if (facing > 0.0 && uSunLight.r > 0.0) {
      float t = throughWindows(p);
      if (t > 0.003) light += uSunLight * t * pastFurniture(p, n) * min(1.0, facing * 1.15 + 0.08);
    }
    // Lamps shine out of the open ends of their shades and a little through them.
    if (uGlow > 0.0) {
      for (int i = 0; i < uBulbs; i++) {
        vec3 l = uBulbA[i].xyz - p;
        float r2 = dot(l, l);
        vec3 w = l / (sqrt(r2) + 1e-3);
        float slope = abs(l.z) / max(1.0, length(l.xy));
        bool hangs = uBulbB[i].x > 0.5;
        float end = hangs ? (l.z > 0.0 ? smoothstep(0.4, 0.8, slope) : 0.0) : smoothstep(0.5, 0.85, slope * uBulbA[i].w / uBulbB[i].y * 0.8);
        float e = max(0.0, (dot(n, w) + 0.15) / 1.15) * (0.2 + 0.8 * end) * 16000.0 / (r2 + 2600.0);
        float clear = 1.0;
        for (int k = 1; k <= 16; k++) {
          vec3 q = p + n * 4.0 + l * (float(k) / 17.0);
          clear = min(clear, 1.0 - smoothstep(0.0, 16.0, heightAt(q.xy) - q.z));
        }
        light += vec3(1.0, 0.62, 0.24) * uGlow * e * mix(0.4, 1.0, clear) * (0.45 + 0.55 * open);
      }
      light += vec3(1.0, 0.62, 0.24) * uGlow * 0.035 * float(uBulbs) * open;
    }
    col = c * light;

    // Polished surfaces mirror the bright windows.
    if (kind == 1 || kind == 9) {
      vec3 r = reflect(-v, n);
      float shine = (0.03 + 0.5 * pow(1.0 - max(0.0, dot(n, v)), 4.0)) * (uPattern == 3 && kind == 1 ? 0.15 : 0.5);
      for (int i = 0; i < uWindows; i++) {
        vec4 A = uWinA[i], B = uWinB[i];
        float f = dot(r.xy, B.zw);
        if (f < 0.02) continue;
        vec2 rel = p.xy - A.xy;
        float t = -dot(rel, B.zw) / f;
        float m = inside(vec2(dot(rel + r.xy * t, B.xy), p.z + r.z * t - A.z), vec2(A.w, uWinC[i].x), 10.0 + t * 0.22);
        if (m < 0.01) continue;
        float clear = 1.0;
        for (int k = 1; k <= 14; k++) {
          float s = (float(k) - 0.5) / 14.0;
          vec3 q = p + r * t * s;
          clear = min(clear, 1.0 - smoothstep(-6.0 - 40.0 * s, 26.0 + 40.0 * s, heightAt(q.xy) - q.z));
        }
        m *= clear;
        col += uSky * m * shine;
      }
    }
    if (kind == 2) col = col * (1.0 - 0.6 * uGlow) + vec3(1.0, 0.62, 0.22) * uGlow * 0.95;
    if (kind == 6) alpha = 0.28;
  }

  // Everything keeps its own colour up to a point. What is brighter rolls off softly, towards the white of sunlight and not that of paper.
  vec3 brightest = kind == 3 ? vec3(1.0) : vec3(1.0, 0.955, 0.86);
  vec3 soft = 0.72 + (brightest - 0.72) * (1.0 - exp(-(col - 0.72) / (brightest - 0.72)));
  col = mix(col, soft, step(0.72, col));
  col = pow(max(col, 0.0), vec3(1.0 / 2.2));
  alpha *= uSolid;
  color = vec4(col * alpha, alpha);
}`;
