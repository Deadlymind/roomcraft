"use client";
// Lies over a picture of a room and lets one take hold of what is in it.
import { useRef, useState } from "react";
import type { Choice, Grip, Hold, Tape } from "@/drawing/hold";
import { nameOf } from "@/drawing/names";
import { tapeButton } from "@/drawing/tape";
import { cm, whole } from "@/drawing/units";
import { t } from "@/i18n";
import { roleOf } from "@/room/catalog";
import type { Point } from "@/room/geometry";
import { onWall } from "@/room/openings";
import type { Item, Plan } from "@/room/plan";
import { useLocale } from "@/use-locale";
import { type Camera, onLevel, project } from "./camera";
import { alongAt, outlineOf, outlineOfOpening, pick, pickOpening } from "./outline";

type Props = {
  plan: Plan;
  camera: Camera;
  chosen: Choice | null;
  hold: Hold;
  label: string;
  describedBy?: string;
  /** What a piece is called for people who listen to the page. */
  describe?: (item: Item) => string;
  openings?: boolean;
  tape?: Tape | null;
  /** A drag that starts beside the furniture. Without it the page scrolls as usual. */
  onTurn?: (dx: number, dy: number, start: boolean) => void;
  /** Two fingers: how far apart they are compared with the beginning. */
  onPinch?: (times: number, start: boolean) => void;
  /** A tap on the bare floor. */
  onFloor?: (spot: Point) => void;
};

type Hit = { grip: Grip; from: Point; to: (x: number, y: number) => Point | null };
const pathOf = (points: readonly Point[]): string => points.map((point) => point.map((one) => one.toFixed(1)).join(",")).join(" ");

export function Handles({ plan, camera, chosen, hold, label, describedBy, describe, openings = false, tape = null, onTurn, onPinch, onFloor }: Props) {
  useLocale();
  const [over, setOver] = useState<Choice | null>(null);
  const [dragging, setDragging] = useState(false);
  const svg = useRef<SVGSVGElement>(null);
  const fingers = useRef(new Map<number, Point>());
  const at = (event: { clientX: number; clientY: number }): Point => {
    const box = svg.current?.getBoundingClientRect();
    return box ? [((event.clientX - box.left) * camera.width) / box.width, ((event.clientY - box.top) * camera.height) / box.height] : [0, 0];
  };

  /** What lies under a point: the nearest piece, door or window. What lies on the floor comes last. */
  const under = ([x, y]: Point): Hit | null => {
    const piece = pick(plan, camera, x, y, chosen?.type === "item" ? chosen.id : undefined);
    const hole = openings ? pickOpening(plan, camera, x, y, chosen?.type === "opening" ? chosen.id : undefined) : null;
    if (hole && (!piece || hole.far < piece.far)) {
      const { opening, along } = hole;
      return {
        grip: { type: "opening", id: opening.id },
        from: [along - opening.at, 0],
        to: (nx, ny) => {
          const spot = alongAt(camera, plan, opening, nx, ny);
          return spot === null ? null : onWall(plan, opening.side, spot, 0);
        },
      };
    }
    if (!piece) return null;
    // The spot that was touched stays under the pointer, at its own height.
    const { item, at: spot } = piece;
    return { grip: { type: "item", id: item.id }, from: [spot[0] - item.x, spot[1] - item.y], to: (nx, ny) => onLevel(camera, nx, ny, spot[2]) };
  };

  const press = (event: React.PointerEvent<SVGSVGElement>) => {
    if (event.button !== 0 || !(event.target instanceof Element)) return;
    const target = event.currentTarget;
    const { pointerId } = event;
    const start = at(event);
    const end = event.target.closest("[data-grip]")?.getAttribute("data-grip");
    const hit: Hit | null = end ? { grip: { type: "tape", end: end === "a" ? "a" : "b" }, from: [0, 0], to: (nx, ny) => onLevel(camera, nx, ny) } : under(start);
    if (!hit && !onTurn && !onFloor) {
      hold.choose(null);
      return;
    }
    fingers.current.set(pointerId, start);
    if (hit && hit.grip.type !== "tape") hold.choose(hit.grip);
    const active = document.activeElement;
    if (hit && hit.grip.type !== "tape") target.querySelector<SVGElement>(`[data-piece="${hit.grip.type} ${hit.grip.id}"]`)?.focus({ preventScroll: true });
    else if (!end && active instanceof SVGElement && target.contains(active)) active.blur();
    if (!hit) onTurn?.(0, 0, true);
    let moved = false;
    let apart = 0;
    const move = (next: PointerEvent) => {
      if (next.pointerId !== pointerId) return;
      const here = at(next);
      fingers.current.set(pointerId, here);
      if (!hit && fingers.current.size > 1) {
        const [a, b] = [...fingers.current.values()];
        const now = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (!apart) apart = now;
        onPinch?.(now / Math.max(1, apart), now === apart);
        moved = true;
        return;
      }
      if (!moved && Math.hypot(here[0] - start[0], here[1] - start[1]) < 4) return;
      if (!moved) setDragging(true);
      moved = true;
      if (!hit) {
        onTurn?.(here[0] - start[0], here[1] - start[1], false);
        return;
      }
      const spot = hit.to(...here);
      if (spot) hold.drag(hit.grip, spot[0], spot[1], hit.from);
    };
    const stop = (next: PointerEvent) => {
      if (next.pointerId !== pointerId) return;
      target.removeEventListener("pointermove", move);
      target.removeEventListener("pointerup", stop);
      target.removeEventListener("pointercancel", stop);
      fingers.current.delete(pointerId);
      setDragging(false);
      if (hit && moved) hold.drop();
      if (hit || moved || next.type === "pointercancel") return;
      hold.choose(null);
      const spot = onLevel(camera, ...start);
      if (spot && spot[0] > 0 && spot[1] > 0 && spot[0] < plan.w && spot[1] < plan.d) onFloor?.(spot);
    };
    target.setPointerCapture(pointerId);
    target.addEventListener("pointermove", move);
    target.addEventListener("pointerup", stop);
    target.addEventListener("pointercancel", stop);
  };

  const shape = (one: Choice, points: readonly Point[], name: string) => {
    if (points.length < 3) return null;
    const is = (other: Choice | null) => other?.type === one.type && other.id === one.id;
    const button = hold.key && {
      role: "button",
      tabIndex: 0,
      "aria-label": name,
      "aria-pressed": is(chosen),
      onFocus: () => {
        if (!is(chosen)) hold.choose(one);
      },
      onKeyDown: (event: React.KeyboardEvent) => hold.key?.(event, one),
    };
    return <polygon key={`${one.type}${one.id}`} data-piece={`${one.type} ${one.id}`} className={`${is(chosen) ? "chosen" : ""} ${is(over) ? "over" : ""}`} points={pathOf(points)} {...button} />;
  };

  const ends = tape && ([project(camera, [...tape.a, 0]), project(camera, [...tape.b, 0])] as const);

  return (
    // biome-ignore lint/a11y/noSvgWithoutTitle: a title element would follow the pointer around as a tooltip
    <svg
      ref={svg}
      className={`handles ${dragging ? "dragging" : ""} ${onTurn ? "turns" : ""}`}
      viewBox={`0 0 ${camera.width} ${camera.height}`}
      {...{ role: hold.key ? "group" : "img", "aria-label": label, "aria-describedby": describedBy }}
      // The browser would focus whatever outline is drawn last under the pointer, not the piece in front.
      onMouseDown={(event) => event.preventDefault()}
      onPointerDown={press}
      onPointerMove={(event) => {
        if (event.pointerType !== "mouse" || dragging) return;
        const grip = under(at(event))?.grip;
        setOver(grip && grip.type !== "tape" ? grip : null);
      }}
      onPointerLeave={() => setOver(null)}
    >
      {openings && plan.openings.map((opening) => shape({ type: "opening", id: opening.id }, outlineOfOpening(opening, plan, camera, chosen?.type === "opening" && chosen.id === opening.id), `${t(opening.kind)}, ${cm(opening.w)}`))}
      {plan.items.map((item) => shape({ type: "item", id: item.id }, outlineOf(item, camera, plan.h), describe?.(item) ?? `${nameOf(item)}, ${cm(item.w, item.d)}`))}
      {tape && ends && ends[0][2] > 5 && ends[1][2] > 5 && (
        <g className="floor-tape">
          <path d={`M${ends[0][0]} ${ends[0][1]}L${ends[1][0]} ${ends[1][1]}`} />
          {(["a", "b"] as const).map((end, index) => (
            <circle key={end} data-grip={end} cx={ends[index][0]} cy={ends[index][1]} r="11" {...tapeButton(tape, end, hold)} />
          ))}
          <text x={(ends[0][0] + ends[1][0]) / 2} y={(ends[0][1] + ends[1][1]) / 2 - 10} textAnchor="middle">
            {t("{size} cm", { size: whole(Math.hypot(tape.b[0] - tape.a[0], tape.b[1] - tape.a[1])) })}
          </text>
        </g>
      )}
    </svg>
  );
}

/** Rugs lie under everything, so on small screens they are left to the finger that scrolls. */
export const standing = (plan: Plan): Plan => ({ ...plan, items: plan.items.filter((one) => roleOf(one.kind) !== "flat") });
