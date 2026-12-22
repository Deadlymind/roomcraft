// The furnished room as a GLB file: metres, y up, one named object for each piece and one material for each colour.
import { nameOf } from "@/drawing/names";
import { t } from "@/i18n";
import { type Item, type Plan, rectOf } from "@/room/plan";
import { partsOf } from "@/scene/furniture";
import type { Vec } from "@/scene/mat";
import { build, type Mesh, type Rgb, stride, surface } from "@/scene/shapes";
import { buildShell, type ShellColors } from "@/scene/shell";

type Accessor = { bufferView: number; componentType: number; count: number; type: "SCALAR" | "VEC3"; min?: number[]; max?: number[] };
type Primitive = { attributes: { POSITION: number; NORMAL: number }; indices: number; material: number };
type Node = { name: string; mesh?: number; children?: number[]; translation?: number[]; rotation?: number[] };

const float = 5126;
const whole = 5125;
const linear = (value: number): number => {
  const v = value / 255;
  return Number((v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).toFixed(5));
};

/** From centimetres with z up, on a plan whose y runs towards the viewer, to metres with y up. */
const turned = ([x, y, z]: Vec): Vec => [x / 100, z / 100, y / 100];

export function glb(plan: Plan, title: string, colors: ShellColors): Uint8Array<ArrayBuffer> {
  const chunks: ArrayBufferView[] = [];
  let size = 0;
  const bufferViews: { buffer: 0; byteOffset: number; byteLength: number; target: number }[] = [];
  const accessors: Accessor[] = [];
  const materials: Record<string, unknown>[] = [];
  const meshes: { name: string; primitives: Primitive[] }[] = [];

  const store = (data: Float32Array | Uint32Array, target: number, more: Omit<Accessor, "bufferView" | "count">): number => {
    bufferViews.push({ buffer: 0, byteOffset: size, byteLength: data.byteLength, target });
    chunks.push(data);
    size += data.byteLength;
    accessors.push({ bufferView: bufferViews.length - 1, count: data.length / (more.type === "VEC3" ? 3 : 1), ...more });
    return accessors.length - 1;
  };

  const known = new Map<string, number>();
  const materialOf = (color: Rgb, kind: number): number => {
    const clear = kind === surface.glass || kind === surface.sky;
    const key = `${color.join()} ${kind}`;
    const before = known.get(key);
    if (before !== undefined) return before;
    const base = color.map(linear);
    materials.push({
      name: `#${color.map((one) => one.toString(16).padStart(2, "0")).join("")}`,
      pbrMetallicRoughness: { baseColorFactor: [...base, clear ? 0.28 : 1], metallicFactor: 0, roughnessFactor: clear ? 0.1 : 0.85 },
      ...(clear && { alphaMode: "BLEND" }),
      ...(kind === surface.glow && { emissiveFactor: base }),
      // Leaves and panes are thin and seen from both sides.
      ...((clear || kind === surface.leaf) && { doubleSided: true }),
    });
    known.set(key, materials.length - 1);
    return materials.length - 1;
  };

  /** Sorts the triangles of a mesh by their colour. */
  const add = (name: string, { data, index }: Mesh): number => {
    const floats = new Float32Array(data);
    const signed = new Int8Array(data);
    const bytes = new Uint8Array(data);
    const groups = new Map<number, number[]>();
    for (let i = 0; i < index.length; i += 3) {
      const at = index[i] * stride + 16;
      const material = materialOf([bytes[at], bytes[at + 1], bytes[at + 2]], bytes[at + 3]);
      const list = groups.get(material) ?? [];
      list.push(index[i], index[i + 1], index[i + 2]);
      groups.set(material, list);
    }
    const primitives = [...groups].map(([material, corners]): Primitive => {
      const places = new Map<number, number>();
      const indices = new Uint32Array(corners.length);
      const xyz: number[] = [];
      const normals: number[] = [];
      const [min, max] = [
        [Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY],
        [Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY],
      ];
      corners.forEach((corner, i) => {
        let place = places.get(corner);
        if (place === undefined) {
          place = places.size;
          places.set(corner, place);
          const start = (corner * stride) / 4;
          const p = turned([floats[start], floats[start + 1], floats[start + 2]]).map(Math.fround);
          p.forEach((value, axis) => {
            min[axis] = Math.min(min[axis], value);
            max[axis] = Math.max(max[axis], value);
          });
          xyz.push(...p);
          const n: Vec = [signed[corner * stride + 12], signed[corner * stride + 14], signed[corner * stride + 13]];
          const long = Math.hypot(...n) || 1;
          normals.push(n[0] / long, n[1] / long, n[2] / long);
        }
        indices[i] = place;
      });
      return {
        attributes: { POSITION: store(new Float32Array(xyz), 34962, { componentType: float, type: "VEC3", min, max }), NORMAL: store(new Float32Array(normals), 34962, { componentType: float, type: "VEC3" }) },
        indices: store(indices, 34963, { componentType: whole, type: "SCALAR" }),
        material,
      };
    });
    meshes.push({ name, primitives });
    return meshes.length - 1;
  };

  const nodes: Node[] = [{ name: title || "Room", children: [] }];
  const put = (node: Node) => {
    nodes.push(node);
    nodes[0].children?.push(nodes.length - 1);
  };
  put({ name: t("Walls and floor"), mesh: add("Walls and floor", buildShell(plan, colors)) });
  const shapes = new Map<string, number>();
  const meshOf = (item: Item): number => {
    // Four equal chairs share one mesh.
    const key = [item.kind, item.w, item.d, item.h, item.color].join();
    const mesh = shapes.get(key) ?? add(item.kind, build(partsOf(item.kind, item.w, item.d, item.h, plan.h), item.color));
    shapes.set(key, mesh);
    return mesh;
  };
  for (const item of plan.items) {
    const r = rectOf(item);
    const angle = (item.angle * Math.PI) / 180;
    const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
    // A mesh counts from its own corner, which turns around the middle of the piece.
    const corner: Vec = [r.x + r.w / 2 - (cos * item.w) / 2 + (sin * item.d) / 2, r.y + r.d / 2 - (sin * item.w) / 2 - (cos * item.d) / 2, 0];
    put({ name: nameOf(item), mesh: meshOf(item), translation: [...turned(corner)], ...(item.angle && { rotation: [0, -Math.sin(angle / 2), 0, Math.cos(angle / 2)] }) });
  }

  const json = JSON.stringify({ asset: { version: "2.0", generator: "RoomCraft" }, scene: 0, scenes: [{ name: title || "Room", nodes: [0] }], nodes, meshes, materials, accessors, bufferViews, buffers: [{ byteLength: size }] });
  const text = new TextEncoder().encode(json);
  const padded = Math.ceil(text.length / 4) * 4;
  const out = new Uint8Array(12 + 8 + padded + 8 + size);
  const view = new DataView(out.buffer);
  const words = [0x46546c67, 2, out.length, padded, 0x4e4f534a];
  words.forEach((word, i) => {
    view.setUint32(i * 4, word, true);
  });
  out.fill(32, 20, 20 + padded);
  out.set(text, 20);
  view.setUint32(20 + padded, size, true);
  view.setUint32(24 + padded, 0x004e4942, true);
  let at = 28 + padded;
  for (const chunk of chunks) {
    out.set(new Uint8Array(chunk.buffer, chunk.byteOffset, chunk.byteLength), at);
    at += chunk.byteLength;
  }
  return out;
}
