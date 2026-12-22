// The empty room as a line drawing. It is part of the page's markup, so there is something to see
// before the first picture is painted, and without JavaScript.
import type { Point } from "@/room/geometry";
import type { Shell } from "@/room/plan";
import { project } from "@/scene/camera";
import { heroCamera } from "./heroCamera";

export function Sketch({ room, tall = false }: { room: Shell; tall?: boolean }) {
  const [width, height] = tall ? [390, 437] : [1440, 758];
  const camera = heroCamera(room, width, height, tall);
  const at = (x: number, y: number, z: number): Point => {
    const [a, b] = project(camera, [x, y, z]);
    return [Math.round(a), Math.round(b)];
  };
  const shape = (...points: Point[]) => `M${points.map((one) => one.join(" ")).join("L")}z`;
  const { w, d, h } = room;
  const [glass] = room.openings;
  const pane = (from: number, to: number) => shape(at(from, 0, glass.sill), at(to, 0, glass.sill), at(to, 0, glass.sill + glass.h), at(from, 0, glass.sill + glass.h));
  return (
    <svg className={tall ? "sketch tall" : "sketch"} viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="xMidYMin slice" aria-hidden="true">
      <path className="sketch-wall" d={shape(at(0, 0, 0), at(w, 0, 0), at(w, 0, h), at(0, 0, h))} />
      <path className="sketch-side" d={`${shape(at(0, 0, 0), at(0, d, 0), at(0, d, h), at(0, 0, h))}${shape(at(w, 0, 0), at(w, d, 0), at(w, d, h), at(w, 0, h))}`} />
      <path className="sketch-floor" d={shape(at(0, 0, 0), at(w, 0, 0), at(w, d, 0), at(0, d, 0))} />
      {[0, 1, 2, 3].map((one) => (
        <path key={one} className="sketch-glass" d={pane(glass.at + (one * glass.w) / 4, glass.at + ((one + 1) * glass.w) / 4)} />
      ))}
    </svg>
  );
}
