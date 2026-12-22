// Draws rooms with WebGL 2. One context serves every picture on the page: it paints off screen
// and the result is copied to the canvas that asked for it, so ten rooms cost no more memory than one.
import { type Item, type Plan, rectOf, type Shell, wallDepth } from "@/room/plan";
import type { Point } from "@/room/geometry";
import type { Sun } from "@/room/sun";
import type { Camera } from "./camera";
import { partsOf } from "./furniture";
import { lightAt, packLight } from "./light";
import { lookAt, type Mat4, multiply, orthographic, type Vec } from "./mat";
import { cavityFragment, depthFragment, depthVertex, mainFragment, mainVertex, screenVertex } from "./shaders";
import { build, type Mesh, type Rgb, rgb, stride } from "./shapes";
import { buildCeiling, buildMarks, buildShell, type ShellColors } from "./shell";
import { edgesOf, solidity } from "./veil";

export type Picture = {
  plan: Plan;
  camera: Camera;
  sun: Sun;
  /** Whether lamps come on when it gets dark. */
  lamps?: boolean;
  /** Stretches of floor to hatch in red. */
  marks?: readonly (readonly Point[])[];
  colors?: ShellColors;
  /** The piece that somebody works on is solid wherever it stands. */
  chosen?: number;
};

export const shellColors: ShellColors = { cut: rgb("#14392f"), frame: rgb("#1f5b49"), trim: rgb("#fbf3ec") };
const markColor: Rgb = rgb("#a8231a");
const mapSize = 256;
const shadowSize = 2048;

type Loaded = { vao: WebGLVertexArrayObject; buffers: WebGLBuffer[]; count: number };
type Program = { program: WebGLProgram; shaders: WebGLShader[]; at: (name: string) => WebGLUniformLocation | null };

/** Everything that decides how a plan looks from above, apart from the light. */
const layoutKey = (plan: Plan): string => `${plan.w} ${plan.d} ${plan.h} ${plan.items.map((one) => [one.kind, one.x, one.y, one.w, one.d, one.h, one.angle].join()).join(";")}`;
const meshKey = (item: Item, h: number): string => [item.kind, item.w, item.d, item.h, item.color, item.kind === "Hanging lamp" ? h : 0].join();
const shellKey = (room: Shell, colors: ShellColors, inside: boolean): string => JSON.stringify([room.w, room.d, room.h, room.floor, room.wall, room.openings, colors, inside]);

/** Lamps would throw the shadow of their own shade over everything. */
const shades = (item: Item): boolean => item.kind !== "Floor lamp" && item.kind !== "Hanging lamp";

class NoWebGL extends Error {}

export class Painter {
  readonly canvas: HTMLCanvasElement;
  private readonly gl: WebGL2RenderingContext;
  private readonly main: Program;
  private readonly depth: Program;
  private readonly cavity: Program;
  private readonly empty: WebGLVertexArrayObject;
  private readonly height: WebGLTexture;
  private readonly open: [WebGLTexture, WebGLTexture];
  private readonly shadow: WebGLTexture;
  private readonly targets: { height: WebGLFramebuffer; open: WebGLFramebuffer; shadow: WebGLFramebuffer };
  private readonly meshes = new Map<string, Loaded>();
  private layout = "";
  private sunlit = "";
  private sunMatrix: Mat4 = new Float32Array(16);

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const gl = canvas.getContext("webgl2", { alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: "high-performance" });
    if (!gl) throw new NoWebGL("WebGL 2 is not available");
    this.gl = gl;
    this.main = this.program(mainVertex, mainFragment);
    this.depth = this.program(depthVertex, depthFragment);
    this.cavity = this.program(screenVertex, cavityFragment);
    this.empty = gl.createVertexArray();
    const flat = () => this.texture(gl.RGBA8, mapSize, gl.LINEAR);
    this.height = this.texture(gl.R8, mapSize, gl.LINEAR);
    this.open = [flat(), flat()];
    this.shadow = this.texture(gl.DEPTH_COMPONENT24, shadowSize, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    this.targets = {
      height: this.target([this.height]),
      open: this.target(this.open),
      shadow: this.target([], this.shadow),
    };
  }

  /** Starts to translate a program for the graphics card. That may take a second, so `painter` waits for it. */
  private program(vertex: string, fragment: string): Program {
    const { gl } = this;
    const program = gl.createProgram();
    const shaders = [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, fragment],
    ].map(([type, source]) => {
      const shader = gl.createShader(type as number) as WebGLShader;
      gl.shaderSource(shader, source as string);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      return shader;
    });
    gl.linkProgram(program);
    const known = new Map<string, WebGLUniformLocation | null>();
    return {
      program,
      shaders,
      at: (name) => {
        if (!known.has(name)) known.set(name, gl.getUniformLocation(program, name));
        return known.get(name) ?? null;
      },
    };
  }

  /** Waits for the programs without holding up the page, and says what is wrong with them. */
  async ready(): Promise<this> {
    const { gl } = this;
    const parallel = gl.getExtension("KHR_parallel_shader_compile");
    for (const { program, shaders } of [this.main, this.depth, this.cavity]) {
      while (parallel && !gl.isContextLost() && !gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR)) await new Promise((resolve) => setTimeout(resolve, 12));
      if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost())
        throw new Error([...shaders.map((shader) => gl.getShaderInfoLog(shader)), gl.getProgramInfoLog(program)].filter(Boolean).join("\n"));
      for (const shader of shaders) gl.deleteShader(shader);
    }
    return this;
  }

  private texture(format: number, size: number, filter: number): WebGLTexture {
    const { gl } = this;
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texStorage2D(gl.TEXTURE_2D, 1, format, size, size);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return texture;
  }

  private target(colors: readonly WebGLTexture[], depth?: WebGLTexture): WebGLFramebuffer {
    const { gl } = this;
    const frame = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    colors.forEach((texture, i) => {
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, texture, 0);
    });
    if (depth) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
    gl.drawBuffers(colors.length ? colors.map((_, i) => gl.COLOR_ATTACHMENT0 + i) : [gl.NONE]);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return frame;
  }

  /** Puts a mesh on the graphics card, or finds it there. The one that was unused longest makes room. */
  private load(key: string, make: () => Mesh): Loaded {
    const known = this.meshes.get(key);
    if (known) {
      this.meshes.delete(key);
      this.meshes.set(key, known);
      return known;
    }
    const { gl } = this;
    const { data, index } = make();
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const buffers = [gl.createBuffer(), gl.createBuffer()];
    gl.bindBuffer(gl.ARRAY_BUFFER, buffers[0]);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffers[1]);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
    const layout: [size: number, type: number, normal: boolean, at: number][] = [
      [3, gl.FLOAT, false, 0],
      [3, gl.BYTE, true, 12],
      [1, gl.BYTE, false, 15],
      [3, gl.UNSIGNED_BYTE, true, 16],
      [1, gl.UNSIGNED_BYTE, false, 19],
      [1, gl.FLOAT, false, 20],
    ];
    layout.forEach(([size, type, normal, at], i) => {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, size, type, normal, stride, at);
    });
    gl.bindVertexArray(null);
    const loaded = { vao, buffers, count: index.length };
    this.meshes.set(key, loaded);
    if (this.meshes.size > 240) {
      const [oldest] = this.meshes.keys();
      const gone = this.meshes.get(oldest);
      if (gone) {
        gl.deleteVertexArray(gone.vao);
        for (const buffer of gone.buffers) gl.deleteBuffer(buffer);
      }
      this.meshes.delete(oldest);
    }
    return loaded;
  }

  private draw({ at }: Program, mesh: Loaded, item?: Item): void {
    const { gl } = this;
    if (item) {
      const r = rectOf(item);
      const angle = (item.angle * Math.PI) / 180;
      gl.uniform4f(at("uPlace"), r.x + r.w / 2, r.y + r.d / 2, Math.cos(angle), Math.sin(angle));
      gl.uniform2f(at("uHalf"), item.w / 2, item.d / 2);
    } else {
      gl.uniform4f(at("uPlace"), 0, 0, 1, 0);
      gl.uniform2f(at("uHalf"), 0, 0);
    }
    gl.bindVertexArray(mesh.vao);
    gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_INT, 0);
  }

  private choose({ program }: Program): void {
    // biome-ignore lint/correctness/useHookAtTopLevel: this one belongs to WebGL, not to React
    this.gl.useProgram(program);
  }

  private mesh(item: Item, h: number): Loaded {
    return this.load(meshKey(item, h), () => build(partsOf(item.kind, item.w, item.d, item.h, h), item.color));
  }

  /** The heights of the furniture seen from above, and from them how open every spot is. */
  private survey(plan: Plan, span: number): void {
    const key = layoutKey(plan);
    if (key === this.layout) return;
    this.layout = key;
    this.sunlit = "";
    const { gl } = this;
    gl.viewport(0, 0, mapSize, mapSize);
    gl.disable(gl.DEPTH_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.targets.height);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    this.choose(this.depth);
    const [x, y] = [plan.w / 2, plan.d / 2];
    // Rows of the texture run down the plan.
    gl.uniformMatrix4fv(this.depth.at("uMatrix"), false, orthographic(x - span / 2, x + span / 2, y - span / 2, y + span / 2, -1000, 1000));
    gl.enable(gl.BLEND);
    gl.blendEquation(gl.MAX);
    for (const item of plan.items) if (shades(item)) this.draw(this.depth, this.mesh(item, plan.h), item);
    gl.blendEquation(gl.FUNC_ADD);
    gl.disable(gl.BLEND);

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.targets.open);
    this.choose(this.cavity);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.height);
    gl.uniform1i(this.cavity.at("uHeight"), 0);
    gl.uniform1f(this.cavity.at("uCell"), span / mapSize);
    gl.bindVertexArray(this.empty);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /** The furniture seen from the sun. */
  private shadows(plan: Plan, sun: Sun): void {
    const key = `${this.layout} ${sun.toward.map((one) => one.toFixed(4)).join()}`;
    if (key === this.sunlit) return;
    this.sunlit = key;
    const { gl } = this;
    const wide = Math.hypot(plan.w, plan.d) / 2 + 40;
    const middle: Vec = [plan.w / 2, plan.d / 2, 60];
    const eye: Vec = [0, 1, 2].map((i) => middle[i] + sun.toward[i] * 1500) as unknown as Vec;
    this.sunMatrix = multiply(orthographic(-wide, wide, -wide, wide, 100, 3200), lookAt(eye, middle, sun.toward[2] > 0.98 ? [0, 1, 0] : [0, 0, 1]));
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.targets.shadow);
    gl.viewport(0, 0, shadowSize, shadowSize);
    gl.enable(gl.DEPTH_TEST);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    this.choose(this.depth);
    gl.uniformMatrix4fv(this.depth.at("uMatrix"), false, this.sunMatrix);
    for (const item of plan.items) if (shades(item)) this.draw(this.depth, this.mesh(item, plan.h), item);
  }

  /** Paints into the lower left corner of the shared canvas. */
  private render(picture: Picture, width: number, height: number): void {
    const { gl, main } = this;
    const { plan, camera, sun, lamps = true, marks = [], colors = shellColors, chosen } = picture;
    // The canvas only grows, because every new size costs a new buffer.
    if (this.canvas.width < width || this.canvas.height < height) {
      this.canvas.width = Math.max(this.canvas.width, width);
      this.canvas.height = Math.max(this.canvas.height, height);
    }
    const span = Math.max(plan.w, plan.d) + 60;
    this.survey(plan, span);
    const light = lightAt(sun.altitude, lamps);
    const shining = light.sun[0] > 0;
    if (shining) this.shadows(plan, sun);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, width, height);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(0, 0, width, height);
    gl.clearColor(0, 0, 0, 0);
    gl.enable(gl.DEPTH_TEST);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.choose(main);
    [this.height, this.open[0], this.open[1], this.shadow].forEach((texture, i) => {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, texture);
    });
    const packed = packLight(plan, sun);
    const { at } = main;
    gl.uniform1i(at("uHeight"), 0);
    gl.uniform1i(at("uOpenA"), 1);
    gl.uniform1i(at("uOpenB"), 2);
    gl.uniform1i(at("uShadow"), 3);
    gl.uniformMatrix4fv(at("uMatrix"), false, camera.matrix);
    gl.uniform4f(at("uCuts"), ...camera.cuts);
    gl.uniform3f(at("uEye"), ...camera.eye);
    gl.uniform3f(at("uRoom"), plan.w, plan.d, plan.h);
    gl.uniform1f(at("uCeiling"), camera.ceiling ? 1 : 0);
    gl.uniform1f(at("uWallDepth"), wallDepth);
    gl.uniform1i(at("uPattern"), ["herringbone", "boards", "tiles", "plain"].indexOf(plan.pattern));
    gl.uniform3f(at("uSun"), ...sun.toward);
    gl.uniform3f(at("uSunLight"), ...light.sun);
    gl.uniform3f(at("uAmbient"), ...light.ambient);
    gl.uniform3f(at("uSky"), ...light.sky);
    gl.uniform3f(at("uSkyLow"), ...light.skyLow);
    gl.uniform3f(at("uSkyTop"), ...light.skyTop);
    gl.uniform1f(at("uGlow"), light.lamps);
    gl.uniform3f(at("uCut"), ...(colors.cut.map((one) => (one / 255) ** 2.2) as unknown as Vec));
    gl.uniform1f(at("uSolid"), 1);
    gl.uniform3f(at("uMap"), plan.w / 2 - span / 2, plan.d / 2 - span / 2, 1 / span);
    gl.uniformMatrix4fv(at("uSunMatrix"), false, this.sunMatrix);
    gl.uniform1i(at("uWindows"), packed.windows);
    if (packed.windows) {
      gl.uniform4fv(at("uWinA"), packed.a);
      gl.uniform4fv(at("uWinB"), packed.b);
      gl.uniform4fv(at("uWinC"), packed.c);
    }
    gl.uniform1i(at("uPatches"), shining ? packed.patches : 0);
    if (packed.patches) gl.uniform3fv(at("uPatch"), packed.patch);
    gl.uniform1i(at("uBulbs"), packed.bulbs);
    if (packed.bulbs) {
      gl.uniform4fv(at("uBulbA"), packed.bulbA);
      gl.uniform2fv(at("uBulbB"), packed.bulbB);
    }

    const inside = camera.cuts.every((cut) => cut >= plan.h);
    this.draw(
      main,
      this.load(shellKey(plan, colors, inside), () => buildShell(plan, colors, inside)),
    );
    if (camera.ceiling)
      this.draw(
        main,
        this.load(`ceiling ${plan.w} ${plan.d} ${plan.h} ${plan.wall}`, () => buildCeiling(plan)),
      );
    // What one looks through goes last, so that it shows what is behind it: glass, and tall furniture in front of the room.
    const parts = plan.items.map((item) => ({ item, solid: item.id === chosen ? 1 : solidity(item, plan, camera) }));
    const glass = ({ item }: (typeof parts)[number]) => item.kind === "Shower";
    for (const one of parts) if (one.solid === 1 && !glass(one)) this.draw(main, this.mesh(one.item, plan.h), one.item);
    if (marks.length)
      this.draw(
        main,
        this.load(`marks ${JSON.stringify(marks)}`, () => buildMarks(marks, markColor)),
      );
    for (const one of parts) if (glass(one)) this.draw(main, this.mesh(one.item, plan.h), one.item);
    const away = ({ x, y }: Item) => Math.hypot(x - camera.eye[0], y - camera.eye[1]);
    for (const { item, solid } of parts.filter((one) => one.solid < 1).sort((a, b) => away(b.item) - away(a.item))) {
      gl.uniform1f(at("uSolid"), (1 - solid) * 0.55);
      gl.depthMask(false);
      this.draw(
        main,
        this.load(`edges ${item.w} ${item.d} ${item.h} ${colors.cut}`, () => edgesOf(item, colors.cut)),
        item,
      );
      gl.depthMask(true);
      const mesh = this.mesh(item, plan.h);
      // Its depth comes first, so that only its front is seen and not what is inside.
      gl.colorMask(false, false, false, false);
      this.draw(main, mesh, item);
      gl.colorMask(true, true, true, true);
      gl.depthFunc(gl.LEQUAL);
      gl.uniform1f(at("uSolid"), solid);
      this.draw(main, mesh, item);
      gl.depthFunc(gl.LESS);
      gl.uniform1f(at("uSolid"), 1);
    }
    gl.disable(gl.BLEND);
    gl.disable(gl.SCISSOR_TEST);
    gl.bindVertexArray(null);
  }

  /**
   * Paints a picture onto a canvas of the page. `density` is device pixels for one CSS pixel.
   * False when the graphics card was reset: the canvas then keeps the picture it had.
   */
  paint(onto: HTMLCanvasElement, picture: Picture, density: number): boolean {
    const width = Math.max(1, Math.round(picture.camera.width * density));
    const height = Math.max(1, Math.round(picture.camera.height * density));
    this.render(picture, width, height);
    if (this.gl.isContextLost()) return false;
    if (onto.width !== width || onto.height !== height) {
      onto.width = width;
      onto.height = height;
    }
    const context = onto.getContext("2d");
    if (!context) return true;
    context.clearRect(0, 0, width, height);
    context.drawImage(this.canvas, 0, this.canvas.height - height, width, height, 0, 0, width, height);
    return true;
  }
}

let shared: Promise<Painter | null> | null = null;

async function begin(canvas: HTMLCanvasElement): Promise<Painter | null> {
  // A graphics card that was reset forgets everything. Whoever asks for the painter then waits until the
  // browser hands the card back, which it only does when this event is claimed.
  const lost = (event: Event) => {
    event.preventDefault();
    shared = new Promise((resolve) => canvas.addEventListener("webglcontextrestored", () => resolve(begin(canvas)), { once: true }));
  };
  canvas.addEventListener("webglcontextlost", lost, { once: true });
  try {
    return await new Painter(canvas).ready();
  } catch (error) {
    if (!(error instanceof NoWebGL)) console.error("The scene can't be drawn:", error);
    return null;
  }
}

/** The painter of this page, or null where the browser can't draw in 3D. */
export function painter(): Promise<Painter | null> {
  shared ??= begin(document.createElement("canvas"));
  return shared;
}
