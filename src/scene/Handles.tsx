"use client";
// Lies over a room picture and lets one take hold of the furniture in it.
import { useRef, useState } from "react";
import { nameOf } from "@/drawing/PlanDrawing";
import { cm } from "@/drawing/units";
import type { Point } from "@/room/geometry";
import type { Plan } from "@/room/plan";
import { useLocale } from "@/use-locale";
import { type Camera, onLevel } from "./camera";
import { outlineOf, pick } from "./outline";

export type Hold = {
  choose: (id: number | null) => void;
  /** Where the corner of the piece should go, in centimetres. */
  drag: (id: number, x: number, y: number) => void;
  drop: () => void;
  key?: (event: React.KeyboardEvent, id: number) => void;
  /** A drag that starts beside the furniture. Without it the page scrolls as usual. */
  background?: (dx: number, dy: number, start: boolean) => void;
  menu?: (id: number) => void;
};

export function Handles({ plan, camera, chosen, hold, label, describedBy }: { plan: Plan; camera: Camera; chosen: number | null; hold: Hold; label: string; describedBy?: string }) {
  useLocale();
  const [over, setOver] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);
  const svg = useRef<SVGSVGElement>(null);
  const at = (event: { clientX: number; clientY: number }): Point => {
    const box = svg.current?.getBoundingClientRect();
    return box ? [((event.clientX - box.left) * camera.width) / box.width, ((event.clientY - box.top) * camera.height) / box.height] : [0, 0];
  };

  const press = (event: React.PointerEvent<SVGSVGElement>) => {
    if (event.button !== 0) return;
    const [x, y] = at(event);
    const hit = pick(plan, camera, x, y);
    const target = event.currentTarget;
    const { pointerId } = event;
    hold.choose(hit?.item.id ?? null);
    const active = document.activeElement;
    if (hit) target.querySelector<SVGElement>(`[data-piece="${hit.item.id}"]`)?.focus({ preventScroll: true });
    else if (active instanceof SVGElement && target.contains(active)) active.blur();
    if (!hit && !hold.background) return;
    if (!hit) hold.background?.(0, 0, true);
    // The spot that was touched stays under the pointer, at its own height.
    const level = hit?.at[2] ?? 0;
    const from: Point = hit ? [hit.at[0] - hit.item.x, hit.at[1] - hit.item.y] : [0, 0];
    let moved = false;
    const move = (next: PointerEvent) => {
      if (next.pointerId !== pointerId) return;
      const [nx, ny] = at(next);
      if (!moved && Math.hypot(nx - x, ny - y) < 4) return;
      if (!moved) setDragging(true);
      moved = true;
      if (!hit) {
        hold.background?.(nx - x, ny - y, false);
        return;
      }
      const spot = onLevel(camera, nx, ny, level);
      if (spot) hold.drag(hit.item.id, spot[0] - from[0], spot[1] - from[1]);
    };
    const end = (next: PointerEvent) => {
      if (next.pointerId !== pointerId) return;
      target.removeEventListener("pointermove", move);
      target.removeEventListener("pointerup", end);
      target.removeEventListener("pointercancel", end);
      setDragging(false);
      if (moved && hit) hold.drop();
    };
    target.setPointerCapture(pointerId);
    target.addEventListener("pointermove", move);
    target.addEventListener("pointerup", end);
    target.addEventListener("pointercancel", end);
  };

  return (
    // biome-ignore lint/a11y/noSvgWithoutTitle: a title element would follow the pointer around as a tooltip
    <svg
      ref={svg}
      className={`handles ${dragging ? "dragging" : ""} ${hold.background ? "turns" : ""}`}
      viewBox={`0 0 ${camera.width} ${camera.height}`}
      role="group"
      aria-label={label}
      aria-describedby={describedBy}
      // The browser would focus whatever outline is drawn last under the pointer, not the piece in front.
      onMouseDown={(event) => event.preventDefault()}
      onPointerDown={press}
      onPointerMove={(event) => {
        if (event.pointerType === "mouse" && !dragging) setOver(pick(plan, camera, ...at(event))?.item.id ?? null);
      }}
      onPointerLeave={() => setOver(null)}
    >
      {plan.items.map((item) => {
        const points = outlineOf(item, camera, plan.h);
        if (points.length < 3) return null;
        const state = `${chosen === item.id ? "chosen" : ""} ${over === item.id ? "over" : ""}`;
        const button = {
          role: "button",
          tabIndex: 0,
          "aria-label": `${nameOf(item)}, ${cm(item.w, item.d)}`,
          "aria-pressed": chosen === item.id,
          onFocus: () => hold.choose(item.id),
          onKeyDown: (event: React.KeyboardEvent) => hold.key?.(event, item.id),
        };
        return <polygon key={item.id} data-piece={item.id} className={state} points={points.map((point) => point.map((one) => one.toFixed(1)).join(",")).join(" ")} {...button} />;
      })}
    </svg>
  );
}
