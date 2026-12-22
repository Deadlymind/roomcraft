// The furnished room as plain blocks. It is part of the page's markup, so the stage is never empty
// while the picture is still being painted.
import { roleOf } from "@/room/catalog";
import type { Point } from "@/room/geometry";
import { type Plan, sides } from "@/room/plan";
import { lengthOf, onWall } from "@/room/openings";
import { orbitCamera, project, startOrbit, stub } from "@/scene/camera";
import type { Vec } from "@/scene/mat";
import { outlineOf, outlineOfOpening } from "@/scene/outline";

const size = { width: 1000, height: 480 };
const shape = (points: readonly Point[]): string => points.map(([x, y]) => `${Math.round(x)},${Math.round(y)}`).join(" ");

export function Massing({ plan }: { plan: Plan }) {
  const camera = orbitCamera(plan, startOrbit(plan), size.width, size.height, 0.01);
  const at = (point: Vec): Point => {
    const [x, y] = project(camera, point);
    return [x, y];
  };
  const far = (x: number, y: number) => Math.hypot(camera.eye[0] - x, camera.eye[1] - y);
  const blocks = [...plan.items].sort((a, b) => Number(roleOf(b.kind) === "flat") - Number(roleOf(a.kind) === "flat") || far(b.x + b.w / 2, b.y + b.d / 2) - far(a.x + a.w / 2, a.y + a.d / 2));
  return (
    <svg className="massing" viewBox={`0 0 ${size.width} ${size.height}`} aria-hidden="true">
      <polygon className="massing-floor" points={shape([at([0, 0, 0]), at([plan.w, 0, 0]), at([plan.w, plan.d, 0]), at([0, plan.d, 0])])} />
      {sides.map((side, index) => {
        const long = lengthOf(plan, side);
        const high = camera.cuts[index];
        const foot = (along: number, z: number) => at([...onWall(plan, side, along, 0), z]);
        return high > stub * 2 ? <polygon key={side} className={`massing-wall ${side}`} points={shape([foot(0, 0), foot(long, 0), foot(long, high), foot(0, high)])} /> : null;
      })}
      {plan.openings.map((one) => (
        <polygon key={one.id} className="massing-hole" points={shape(outlineOfOpening(one, plan, camera))} />
      ))}
      {blocks.map((item) => (
        <polygon key={item.id} style={{ fill: item.color }} points={shape(outlineOf(item, camera, plan.h))} />
      ))}
    </svg>
  );
}
