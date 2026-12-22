"use client";
// The room from above, drawn to scale. It knows how to be dragged but not what that means:
// whoever shows it decides what happens to the plan.
import { memo, useId, useRef, useState } from "react";
import { t } from "@/i18n";
import { roleOf } from "@/room/catalog";
import type { Point } from "@/room/geometry";
import { isWay, leavesOf, leavesSwing, lengthOf, onWall, wallLine } from "@/room/openings";
import { footprint, type Item, type Opening, type Plan, rectOf, type Side, sides, wallDepth } from "@/room/plan";
import type { Patch } from "@/room/sun";
import { clearWidth, type Passage } from "@/room/walk";
import { rgb, toneOf } from "@/scene/shapes";
import { useLocale } from "@/use-locale";
import { Dimension } from "./Dimension";
import { planSymbol } from "./symbols";
import { cm, labelSize, whole } from "./units";
import "./plan.css";

export type Choice = { type: "item" | "opening"; id: number };
export type Tape = { a: Point; b: Point };
export type Grip = Choice | { type: "tape"; end: "a" | "b" };

const T = wallDepth;
const path = (points: readonly Point[]): string => `M${points.map(([x, y]) => `${x} ${y}`).join("L")}z`;

/** The order in which pieces lie on top of each other. */
export const stacked = (items: readonly Item[]): Item[] => {
  const level = (item: Item) => (item.kind === "Hanging lamp" ? 1e4 : roleOf(item.kind) === "flat" ? -1 : item.h);
  return [...items].sort((a, b) => level(a) - level(b));
};

export const nameOf = (item: Pick<Item, "name" | "kind">): string => item.name || t(item.kind);

const Drawing = memo(function Drawing({ item }: { item: Pick<Item, "kind" | "w" | "d" | "h" | "color"> }) {
  const main = rgb(item.color);
  return planSymbol(item.kind, item.w, item.d, item.h).map(({ d, tone }, index) => {
    const [r, g, b] = toneOf(tone, main);
    return <path key={`${index}-${tone}`} d={d} style={{ fill: `color-mix(in srgb, rgb(${r} ${g} ${b}) var(--tint), var(--sheet))` }} />;
  });
});

function Walls({ plan }: { plan: Plan }) {
  return (
    <path
      className="plan-walls"
      d={sides
        .map((side) => {
          const past = side === "top" || side === "bottom" ? T : 0;
          const cuts = plan.openings.filter((one) => one.side === side).sort((a, b) => a.at - b.at);
          const out: string[] = [];
          let from = -past;
          for (const next of [...cuts, null]) {
            const to = next ? next.at : lengthOf(plan, side) + past;
            if (to > from) out.push(path([onWall(plan, side, from, 0), onWall(plan, side, to, 0), onWall(plan, side, to, -T), onWall(plan, side, from, -T)]));
            if (next) from = next.at + next.w;
          }
          return out.join("");
        })
        .join("")}
    />
  );
}

/** A door or a window with the way its leaves turn. */
function OpeningMark({ opening, plan }: { opening: Opening; plan: Plan }) {
  const { side, at, w, kind, swing } = opening;
  const p = (far: number, deep: number) => onWall(plan, side, far, deep);
  const line = (a: Point, b: Point) => `M${a[0]} ${a[1]}L${b[0]} ${b[1]}`;
  const count = leavesOf(opening);
  const glass = kind === "Window" || kind === "Glass door";
  const leaves = leavesSwing(opening, plan, swing === "in" ? 1 : swing === "out" ? -1 : 0);
  return (
    <>
      <path className="plan-gap" d={path([p(at, 0), p(at + w, 0), p(at + w, -T), p(at, -T)])} />
      {glass ? (
        <path className="plan-glass" d={`${line(p(at, -T * 0.35), p(at + w, -T * 0.35))}${line(p(at, -T * 0.65), p(at + w, -T * 0.65))}${Array.from({ length: count + 1 }, (_, i) => line(p(at + (i * w) / count, 0), p(at + (i * w) / count, -T))).join("")}`} />
      ) : (
        <path className="plan-glass" strokeDasharray={kind === "Doorway" ? "6 5" : undefined} d={`${line(p(at, 0), p(at + w, 0))}${line(p(at, -T), p(at + w, -T))}`} />
      )}
      {leaves.map(({ hinge, radius, closed, open }) => {
        // The sweep of the arc depends on which way round the leaf turns.
        const turn = (closed[0] - hinge[0]) * (open[1] - hinge[1]) - (closed[1] - hinge[1]) * (open[0] - hinge[0]) > 0 ? 1 : 0;
        return (
          <g key={`${hinge[0]} ${hinge[1]}`} className={isWay(kind) ? "plan-leaf" : "plan-leaf window"}>
            <path d={`M${closed[0]} ${closed[1]}A${radius} ${radius} 0 0 ${turn} ${open[0]} ${open[1]}`} />
            <path className="leaf" d={line(hinge, open)} />
          </g>
        );
      })}
    </>
  );
}

type Props = {
  plan: Plan;
  /** Pixels for one centimetre. */
  scale: number;
  /** Room for dimension lines around the walls, in pixels. */
  margin?: number;
  patches?: readonly Patch[];
  choice?: Choice | null;
  /** Ways between the furniture to show with their width. */
  ways?: readonly Passage[];
  tape?: Tape | null;
  labels?: boolean;
  /** Dimension lines of the whole room and of the selected piece. */
  measures?: boolean;
  /** Without this the drawing is a picture. */
  hold?: {
    choose: (choice: Choice | null) => void;
    drag: (grip: Grip, x: number, y: number, from: Point) => void;
    drop: () => void;
    key?: (event: React.KeyboardEvent, choice: Choice) => void;
  };
  title: string;
  className?: string;
};

export function PlanDrawing({ plan, scale, margin = 0, patches = [], choice = null, ways = [], tape = null, labels = true, measures = false, hold, title, className = "" }: Props) {
  useLocale();
  const id = useId();
  const svg = useRef<SVGSVGElement>(null);
  const [dragging, setDragging] = useState(false);
  const unit = 1 / scale;
  const m = margin * unit + T;
  const chosen = choice?.type === "item" ? plan.items.find((one) => one.id === choice.id) : undefined;

  const at = (event: { clientX: number; clientY: number }): Point => {
    const matrix = svg.current?.getScreenCTM();
    if (!matrix) return [0, 0];
    const { x, y } = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    return [x, y];
  };

  const press = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!hold || event.button !== 0 || !(event.target instanceof Element)) return;
    const [type, value] = (event.target.closest("[data-grip]")?.getAttribute("data-grip") ?? "").split(" ");
    if (!type) {
      hold.choose(null);
      return;
    }
    const grip: Grip = type === "tape" ? { type, end: value === "a" ? "a" : "b" } : { type: type === "opening" ? "opening" : "item", id: Number(value) };
    if (grip.type !== "tape") hold.choose(grip);
    const start = at(event);
    const item = grip.type === "item" ? plan.items.find((one) => one.id === grip.id) : undefined;
    const opening = grip.type === "opening" ? plan.openings.find((one) => one.id === grip.id) : undefined;
    // Where inside the piece it is held.
    const from: Point = item ? [start[0] - item.x, start[1] - item.y] : opening ? [(opening.side === "top" || opening.side === "bottom" ? start[0] : start[1]) - opening.at, 0] : [0, 0];
    const target = event.currentTarget;
    const { pointerId, clientX, clientY } = event;
    let moved = false;
    const move = (next: PointerEvent) => {
      if (next.pointerId !== pointerId) return;
      // A tap with a trembling finger is not a drag.
      if (!moved && Math.hypot(next.clientX - clientX, next.clientY - clientY) < 4) return;
      if (!moved) setDragging(true);
      moved = true;
      hold.drag(grip, ...at(next), from);
    };
    const end = (next: PointerEvent) => {
      if (next.pointerId !== pointerId) return;
      target.removeEventListener("pointermove", move);
      target.removeEventListener("pointerup", end);
      target.removeEventListener("pointercancel", end);
      setDragging(false);
      if (moved) hold.drop();
    };
    target.setPointerCapture(pointerId);
    target.addEventListener("pointermove", move);
    target.addEventListener("pointerup", end);
    target.addEventListener("pointercancel", end);
  };

  const edge = (side: Side, far: number): [Point, Point] => {
    // Dimension lines run outside the walls, the overall one farther out than the chain of a piece.
    const { inward } = wallLine(plan, side);
    const long = lengthOf(plan, side);
    const out = -(T + far * unit);
    const [a, b] = [onWall(plan, side, 0, 0), onWall(plan, side, long, 0)];
    return [
      [a[0] + inward[0] * out, a[1] + inward[1] * out],
      [b[0] + inward[0] * out, b[1] + inward[1] * out],
    ];
  };

  const interactive = Boolean(hold);
  const button = (one: Choice, name: string) =>
    interactive
      ? {
          role: "button",
          tabIndex: 0,
          "aria-label": name,
          "aria-pressed": choice?.type === one.type && choice.id === one.id,
          onFocus: () => hold?.choose(one),
          onKeyDown: (event: React.KeyboardEvent) => hold?.key?.(event, one),
        }
      : {};

  return (
    // biome-ignore lint/a11y/noSvgWithoutTitle: a title element would follow the pointer around as a tooltip
    <svg
      ref={svg}
      className={`plan ${interactive ? "live" : ""} ${dragging ? "dragging" : ""} ${className}`}
      viewBox={`${-m} ${-m} ${plan.w + 2 * m} ${plan.d + 2 * m}`}
      width={(plan.w + 2 * m) * scale}
      height={(plan.d + 2 * m) * scale}
      role={interactive ? "group" : "img"}
      aria-label={title}
      onPointerDown={press}
    >
      <defs>
        <pattern id={`${id}hatch`} width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="7" height="7" className="hatch-ground" />
          <rect width="3.2" height="7" className="hatch-line" />
        </pattern>
        <clipPath id={`${id}floor`}>
          <rect width={plan.w} height={plan.d} />
        </clipPath>
      </defs>
      <rect className="plan-floor" width={plan.w} height={plan.d} />
      <g clipPath={`url(#${id}floor)`}>
        {patches.map((one) => (
          <path key={one.id} className="plan-light" d={path(one.points)} />
        ))}
      </g>
      {ways
        .filter((one) => one.narrow)
        .map((one) => (
          <path key={one.key} d={path(one.area)} fill={`url(#${id}hatch)`} className="plan-mark" />
        ))}
      <Walls plan={plan} />
      {plan.openings.map((opening) => (
        <g key={opening.id} data-grip={interactive ? `opening ${opening.id}` : undefined} className={`plan-opening ${choice?.type === "opening" && choice.id === opening.id ? "chosen" : ""}`} {...button({ type: "opening", id: opening.id }, `${t(opening.kind)}, ${cm(opening.w)}`)}>
          <OpeningMark opening={opening} plan={plan} />
          {interactive && <path className="plan-hit" d={path([onWall(plan, opening.side, opening.at, 14), onWall(plan, opening.side, opening.at + opening.w, 14), onWall(plan, opening.side, opening.at + opening.w, -T - 8), onWall(plan, opening.side, opening.at, -T - 8)])} />}
        </g>
      ))}
      {stacked(plan.items).map((item) => {
        const f = footprint(item);
        const name = nameOf(item);
        const size = Math.min(15 * unit, labelSize(name, f.w, f.d));
        const readable = labels && size * scale >= 8.5;
        // Names run along the longer side when they only fit that way.
        const along = labels && !readable && f.d > f.w ? Math.min(15 * unit, labelSize(name, f.d, f.w)) : 0;
        const picked = chosen?.id === item.id;
        return (
          <g key={item.id} data-grip={interactive ? `item ${item.id}` : undefined} className={`plan-item ${picked ? "chosen" : ""} ${roleOf(item.kind) === "flat" ? "flat" : ""}`} {...button({ type: "item", id: item.id }, `${name}, ${cm(item.w, item.d)}`)}>
            <g transform={`translate(${item.x + f.w / 2} ${item.y + f.d / 2}) rotate(${item.angle}) translate(${-item.w / 2} ${-item.d / 2})`}>
              <Drawing item={item} />
            </g>
            <rect className="plan-hit" x={item.x} y={item.y} width={f.w} height={f.d} />
            {(readable || along * scale >= 8.5) && (
              <text x={item.x + f.w / 2} y={item.y + f.d / 2} fontSize={readable ? size : along} transform={readable ? undefined : `rotate(-90 ${item.x + f.w / 2} ${item.y + f.d / 2})`} textAnchor="middle" dominantBaseline="central">
                {name}
              </text>
            )}
          </g>
        );
      })}
      {ways.map((one) => (
        <Dimension key={one.key} from={one.from} to={one.to} text={whole(one.width)} unit={unit} className={one.width < clearWidth ? "narrow" : "wide"} />
      ))}
      {measures && (
        <g aria-hidden="true">
          <Dimension from={edge("top", 34)[0]} to={edge("top", 34)[1]} text={whole(plan.w)} unit={unit} />
          <Dimension from={edge("left", 34)[1]} to={edge("left", 34)[0]} text={whole(plan.d)} unit={unit} />
          {chosen && <Chain plan={plan} item={chosen} unit={unit} />}
        </g>
      )}
      {tape && <TapeLine tape={tape} unit={unit} hold={hold} />}
    </svg>
  );
}

/** Wall, piece, wall: the three measures that say where something stands. */
function Chain({ plan, item, unit }: { plan: Plan; item: Item; unit: number }) {
  const r = rectOf(item);
  const [y, x] = [plan.d + T + 24 * unit, plan.w + T + 24 * unit];
  const across: [number, number][] = [
    [0, r.x],
    [r.x, r.x + r.w],
    [r.x + r.w, plan.w],
  ];
  const down: [number, number][] = [
    [0, r.y],
    [r.y, r.y + r.d],
    [r.y + r.d, plan.d],
  ];
  return (
    <g className="chain">
      <path className="extend" d={`M${r.x} ${r.y + r.d}V${y}M${r.x + r.w} ${r.y + r.d}V${y}M${r.x + r.w} ${r.y}H${x}M${r.x + r.w} ${r.y + r.d}H${x}`} />
      {across.map(([a, b]) => (
        <Dimension key={`${a}-${b}x`} from={[a, y]} to={[b, y]} text={whole(b - a)} unit={unit} />
      ))}
      {down.map(([a, b]) => (
        <Dimension key={`${a}-${b}y`} from={[x, b]} to={[x, a]} text={whole(b - a)} unit={unit} />
      ))}
    </g>
  );
}

function TapeLine({ tape, unit, hold }: { tape: Tape; unit: number; hold: Props["hold"] }) {
  const long = Math.hypot(tape.b[0] - tape.a[0], tape.b[1] - tape.a[1]);
  const nudge = (end: "a" | "b") => (event: React.KeyboardEvent) => {
    const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (!way || !hold) return;
    event.preventDefault();
    event.stopPropagation();
    const step = event.shiftKey ? 10 : 1;
    hold.drag({ type: "tape", end }, tape[end][0] + way[0] * step, tape[end][1] + way[1] * step, [0, 0]);
    hold.drop();
  };
  return (
    <g className="tape">
      <path d={`M${tape.a[0]} ${tape.a[1]}L${tape.b[0]} ${tape.b[1]}`} />
      <Dimension from={tape.a} to={tape.b} text={cm(Math.round(long))} unit={unit} />
      {(["a", "b"] as const).map((end) => (
        <g key={end} data-grip={`tape ${end}`} role="button" tabIndex={hold ? 0 : undefined} aria-label={end === "a" ? t("Start of the measuring tape") : t("End of the measuring tape")} onKeyDown={nudge(end)}>
          <circle className="plan-hit" cx={tape[end][0]} cy={tape[end][1]} r={22 * unit} />
          <circle className="tape-end" cx={tape[end][0]} cy={tape[end][1]} r={7 * unit} />
        </g>
      ))}
    </g>
  );
}
