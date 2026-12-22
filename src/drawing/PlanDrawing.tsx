"use client";
// The room from above, drawn to scale. It knows how to be dragged but not what that means:
// whoever shows it decides what happens to the plan.
import { useId, useRef, useState } from "react";
import { t } from "@/i18n";
import { roleOf } from "@/room/catalog";
import type { Point } from "@/room/geometry";
import { isWay, onWall } from "@/room/openings";
import { footprint, type Item, type Opening, type Plan, rectOf, wallDepth } from "@/room/plan";
import type { Patch } from "@/room/sun";
import { clearWidth, type Passage } from "@/room/walk";
import { useLocale } from "@/use-locale";
import { type Around, around, type Measures } from "./around";
import { Dimension } from "./Dimension";
import type { Choice, Grip, Hold, Tape } from "./hold";
import { nameOf, stacked } from "./names";
import { Drawing } from "./pieces";
import { cm, labelSize, whole } from "./units";
import { openingPaths, outline as path, wallPath } from "./walls";
import "./plan.css";

const T = wallDepth;
/** For parts of a drawing that would only be numbers without a meaning when read aloud. */
const silent = { "aria-hidden": true } as const;

/** A door or a window with the way its leaves turn. */
function OpeningMark({ opening, plan }: { opening: Opening; plan: Plan }) {
  const { gap, lines, leaves } = openingPaths(opening, plan);
  return (
    <>
      <path className="plan-gap" d={gap} />
      <path className="plan-glass" strokeDasharray={opening.kind === "Doorway" ? "6 5" : undefined} d={lines} />
      {leaves.map(({ key, arc, leaf }) => (
        <g key={key} className={isWay(opening.kind) ? "plan-leaf" : "plan-leaf window"}>
          <path d={arc} />
          <path className="leaf" d={leaf} />
        </g>
      ))}
    </>
  );
}

type Props = {
  plan: Plan;
  /** Pixels for one centimetre. */
  scale: number;
  /** Pixels around the walls that stay free in any case. */
  margin?: number;
  patches?: readonly Patch[];
  choice?: Choice | null;
  /** Ways between the furniture to show with their width. */
  ways?: readonly Passage[];
  tape?: Tape | null;
  labels?: boolean;
  measures?: Measures;
  /** Without this the drawing is a picture. */
  hold?: Hold;
  /** Where somebody stands in the room, and which way they look. */
  stand?: { x: number; y: number; turn: number } | null;
  title: string;
  className?: string;
};

export function PlanDrawing({ plan, scale, margin = 0, patches = [], choice = null, ways = [], tape = null, labels = true, measures = "none", hold, stand = null, title, className = "" }: Props) {
  useLocale();
  const id = useId();
  const svg = useRef<SVGSVGElement>(null);
  const [dragging, setDragging] = useState(false);
  const unit = 1 / scale;
  const space = around(plan, scale, measures, margin);
  const [left, top] = [T + space.left.margin * unit, T + space.top.margin * unit];
  const [wide, tall] = [plan.w + left + T + space.right.margin * unit, plan.d + top + T + space.bottom.margin * unit];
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

  const interactive = Boolean(hold);
  const reachable = Boolean(hold?.key);
  const button = (one: Choice, name: string) =>
    reachable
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
      viewBox={`${-left} ${-top} ${wide} ${tall}`}
      width={wide * scale}
      height={tall * scale}
      role={reachable ? "group" : "img"}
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
      <path className="plan-walls" d={wallPath(plan)} />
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
        // A lamp that hangs over a table would only cover its name, and walls have none.
        const named = labels && item.kind !== "Hanging lamp" && item.kind !== "Wall block";
        const readable = named && size * scale >= 8.5;
        // Names run along the longer side when they only fit that way.
        const along = named && !readable && f.d > f.w ? Math.min(15 * unit, labelSize(name, f.d, f.w)) : 0;
        const picked = chosen?.id === item.id;
        return (
          <g key={item.id} data-grip={interactive ? `item ${item.id}` : undefined} className={`plan-item ${picked ? "chosen" : ""} ${item.kind === "Hanging lamp" ? "overhead" : roleOf(item.kind) === "flat" ? "flat" : ""}`} {...button({ type: "item", id: item.id }, `${name}, ${cm(item.w, item.d)}`)}>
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
      {measures !== "none" && (
        <g {...silent}>
          {measures === "all" ? <Whole plan={plan} x={-T - space.left.line * unit} y={-T - space.top.line * unit} unit={unit} /> : !chosen && <Whole plan={plan} {...beyond(plan, space, unit)} unit={unit} />}
          {chosen && <Chain plan={plan} item={chosen} {...beyond(plan, space, unit)} unit={unit} />}
        </g>
      )}
      {tape && <TapeLine tape={tape} unit={unit} hold={hold} />}
      {stand && (
        <g className="stand" transform={`translate(${stand.x} ${stand.y}) rotate(${stand.turn}) scale(${unit})`}>
          <path className="stand-sight" d="M0 0L-26 -34A43 43 0 0 1 26 -34z" />
          <circle r="7" />
        </g>
      )}
    </svg>
  );
}

type Lines = { plan: Plan; /** Where the upright and the level line run. */ x: number; y: number; unit: number };
/** The lines on the right and below the plan. */
const beyond = (plan: Plan, space: Around, unit: number) => ({ x: plan.w + T + space.right.line * unit, y: plan.d + T + space.bottom.line * unit });

/** How large the room is. */
const Whole = ({ plan, x, y, unit }: Lines) => (
  <>
    <Dimension from={[0, y]} to={[plan.w, y]} text={whole(plan.w)} unit={unit} />
    <Dimension from={[x, plan.d]} to={[x, 0]} text={whole(plan.d)} unit={unit} />
  </>
);

/** Wall, piece, wall: the three measures that say where something stands. */
function Chain({ plan, item, x, y, unit }: Lines & { item: Item }) {
  const r = rectOf(item);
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
        <g key={end} data-grip={`tape ${end}`} {...(hold?.key ? { role: "button", tabIndex: 0, "aria-label": end === "a" ? t("Start of the measuring tape") : t("End of the measuring tape"), onKeyDown: nudge(end) } : {})}>
          <circle className="plan-hit" cx={tape[end][0]} cy={tape[end][1]} r={22 * unit} />
          <circle className="tape-end" cx={tape[end][0]} cy={tape[end][1]} r={7 * unit} />
        </g>
      ))}
    </g>
  );
}
