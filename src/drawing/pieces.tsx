// Single pieces as pictures: from above as on the plan, and from the front as in the catalogue.
import { memo } from "react";
import { catalog, type Kind } from "@/room/catalog";
import { openingSize } from "@/room/openings";
import { footprint, type Item, type OpeningKind } from "@/room/plan";
import { rgb, type Tone, toneOf } from "@/scene/shapes";
import { frontSymbol, planSymbol, type Shape } from "./symbols";

const fillOf = (tone: Tone, color: string): string => `rgb(${toneOf(tone, rgb(color)).join(" ")})`;

/** The paths of a piece from above, tinted like the drawing they are in. */
export const Drawing = memo(function Drawing({ item: { kind, w, d, h, color } }: { item: Pick<Item, "kind" | "w" | "d" | "h" | "color"> }) {
  const paint = (tone: Tone) => (tone === "cut" ? "var(--cut)" : `color-mix(in srgb, ${fillOf(tone, color)} var(--tint), var(--sheet))`);
  return planSymbol(kind, w, d, h).map((shape, index) => <path key={`${index}-${shape.tone}`} d={shape.d} style={kind === "Hanging lamp" ? undefined : { fill: paint(shape.tone) }} />);
});

/** A piece from above, turned as it stands, no larger than `most` pixels. */
export function PieceSymbol({ item, most }: { item: Item; most: number }) {
  const { w, d } = footprint(item);
  const scale = most / Math.max(w, d);
  return (
    <svg className={`piece-symbol ${item.kind === "Hanging lamp" ? "overhead" : ""}`} width={w * scale} height={d * scale} viewBox={`0 0 ${w} ${d}`} aria-hidden="true">
      <g transform={`translate(${w / 2} ${d / 2}) rotate(${item.angle}) translate(${-item.w / 2} ${-item.d / 2})`}>
        <Drawing item={item} />
      </g>
    </svg>
  );
}

type SilhouetteProps = { kind: Kind; color?: string; size?: readonly [w: number, d: number, h: number]; /** Pixels for one centimetre. */ scale: number };

export function Silhouette({ kind, color = catalog[kind].color, size = catalog[kind].size, scale }: SilhouetteProps) {
  const [w, d, h] = size;
  const flat = kind === "Rug";
  const hangs = kind === "Hanging lamp";
  // A rug has no front, so it lies there a little askew. Of a hanging lamp one sees the shade and some cord.
  const [wide, high] = flat ? [w + d * 0.45, d * 0.42] : [w, hangs ? h * 0.62 : h];
  const shapes: Shape[] = flat ? planSymbol(kind, w, d, h) : frontSymbol(kind, w, d, h);
  return (
    <svg className="silhouette" width={wide * scale} height={high * scale} viewBox={`0 0 ${wide} ${high}`} aria-hidden="true">
      <g transform={flat ? `matrix(1 0 -0.45 0.42 ${d * 0.45} 0)` : hangs ? `translate(0 ${-h * 0.38})` : undefined}>
        {shapes.map(({ d: path, tone }, index) => (
          <path key={`${index}-${tone}`} d={path} fill={fillOf(tone, color)} />
        ))}
      </g>
    </svg>
  );
}

/** A door or a window from the front, at its height above the floor. */
export function OpeningFront({ kind, scale }: { kind: OpeningKind; scale: number }) {
  const { w, h, sill } = openingSize[kind];
  const glass = kind === "Window" || kind === "Glass door";
  return (
    <svg className="silhouette" width={w * scale} height={(h + sill) * scale} viewBox={`0 0 ${w} ${h + sill}`} aria-hidden="true">
      <rect className={glass ? "hole glass" : "hole"} x="3" y="3" width={w - 6} height={h - 6} />
      {glass && <path className="hole" d={`M${w / 2} 3V${h - 3}`} />}
      {kind === "Door" && <path className="hole thin" d={`M14 16H${w - 14}V92H14zM14 112H${w - 14}V${h - 16}H14z`} />}
    </svg>
  );
}
