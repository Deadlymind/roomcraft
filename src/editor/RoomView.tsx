"use client";
// The room in 3D with everything one can take hold of, from outside or standing in it.
import { useTheme } from "next-themes";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Hold } from "@/drawing/hold";
import { nameOf } from "@/drawing/names";
import { cm, whole } from "@/drawing/units";
import { t } from "@/i18n";
import { clamp, type Point } from "@/room/geometry";
import type { Item, Plan } from "@/room/plan";
import type { Sun } from "@/room/sun";
import type { Passage } from "@/room/walk";
import { type Camera, type Free, insideCamera, onLevel, orbitCamera, project } from "@/scene/camera";
import { Handles } from "@/scene/Handles";
import type { Picture } from "@/scene/painter";
import { RoomPicture, useSize } from "@/scene/RoomPicture";
import { colorsFor } from "@/scene/theme";
import { useLocale } from "@/use-locale";
import { Massing } from "./Massing";
import { type LookState, orbitBy, zooms } from "./useLook";
import type { RoomState } from "./useRoom";

/** The camera of a view, for the picture on the screen and for the one that is saved. */
export function cameraOf(plan: Plan, look: Pick<LookState, "solid" | "orbit" | "stand">, width: number, height: number, free?: Free): Camera {
  return look.solid === "inside" && look.stand ? insideCamera(plan, look.stand, width, height) : orbitCamera(plan, look.orbit, width, height, free ? 0.01 : undefined, free);
}

/** Turns a point of the window into a point on the floor, for pieces that are carried in. */
export type Locate = React.RefObject<((x: number, y: number) => Point | null) | null>;

/** The widths of ways, written on the floor. */
export function FloorWays({ ways, camera }: { ways: readonly Passage[]; camera: Camera }) {
  useLocale();
  return ways.map((one) => {
    const [ax, ay, a] = project(camera, [...one.from, 3]);
    const [bx, by, b] = project(camera, [...one.to, 3]);
    const [x, y] = [(ax + bx) / 2, (ay + by) / 2];
    if (a < 5 || b < 5 || x < 0 || y < 0 || x > camera.width || y > camera.height) return null;
    return (
      <span key={one.key} className={`mark-label ${one.narrow ? "" : "wide"}`} style={{ left: clamp(x, 34, camera.width - 34), top: clamp(y, 16, camera.height - 16) }} data-user-content="">
        {t("{size} cm", { size: whole(one.width) })}
      </span>
    );
  });
}

type Props = { plan: Plan; sun: Sun; look: LookState; room: Pick<RoomState, "choice" | "tape">; hold: Hold; ways: readonly Passage[]; showWays: boolean; locate?: Locate; label: string; /** The browser can't draw in 3D. */ onBroken?: () => void };

export function RoomView({ plan, sun, look, room, hold, ways, showWays, locate, label, onBroken }: Props) {
  useLocale();
  const [frame, size] = useSize<HTMLDivElement>();
  const [broken, setBroken] = useState(false);
  const dark = useTheme().resolvedTheme === "dark";
  const { solid, orbit, stand, setOrbit, turnHead, stride } = look;
  const camera = useMemo(() => size && cameraOf(plan, { solid, orbit, stand }, size.width, size.height, size.free), [plan, solid, orbit, stand, size]);
  const narrow = useMemo(() => ways.filter((one) => one.narrow), [ways]);
  const chosen = room.choice?.type === "item" ? room.choice.id : undefined;
  const picture = useMemo<Picture | null>(() => camera && { plan, camera, sun, marks: narrow.map((one) => one.area), colors: colorsFor(dark), chosen }, [plan, camera, sun, narrow, dark, chosen]);

  useEffect(() => {
    if (!locate) return;
    locate.current = (x, y) => {
      const box = frame.current?.getBoundingClientRect();
      if (!box || !camera || x < box.left || y < box.top || x > box.right || y > box.bottom) return null;
      return onLevel(camera, x - box.left, y - box.top);
    };
    return () => {
      locate.current = null;
    };
  }, [locate, camera, frame]);

  // The wheel zooms from outside. The page must not scroll meanwhile, which React's own listener can't promise.
  useEffect(() => {
    const element = frame.current;
    if (!element) return;
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      const by = Math.exp(-clamp(event.deltaY, -60, 60) * 0.004);
      if (solid === "inside") stride(-Math.sign(event.deltaY) * 22);
      else setOrbit((before) => ({ ...before, zoom: clamp(before.zoom * by, ...zooms) }));
    };
    element.addEventListener("wheel", wheel, { passive: false });
    return () => element.removeEventListener("wheel", wheel);
  }, [frame, solid, setOrbit, stride]);

  const began = useRef({ yaw: 0, pitch: 0, zoom: 1, dx: 0, dy: 0 });
  const describe = (item: Item) => t("{name}, {size}, {left} cm from the left wall, {top} cm from the upper wall", { name: nameOf(item), size: cm(item.w, item.d), left: item.x, top: item.y });

  return (
    <div className="room-view" ref={frame}>
      {solid === "room" && !broken && <Massing plan={plan} />}
      <RoomPicture
        picture={picture}
        onBroken={() => {
          setBroken(true);
          onBroken?.();
        }}
      />
      {camera && !broken && (
        <Handles
          plan={plan}
          camera={camera}
          chosen={room.choice}
          hold={hold}
          label={label}
          describe={describe}
          openings
          tape={room.tape}
          onTurn={(dx, dy, start) => {
            if (start) {
              began.current = { ...orbit, dx: 0, dy: 0 };
              return;
            }
            const { yaw, pitch, dx: px, dy: py } = began.current;
            // Inside one pulls the room round, outside one pulls the room itself.
            if (solid === "inside") turnHead((px - dx) * 0.16, (dy - py) * 0.12);
            else setOrbit((before) => orbitBy({ ...before, yaw, pitch }, -dx * 0.35, dy * 0.3));
            began.current.dx = dx;
            began.current.dy = dy;
          }}
          onPinch={(times, start) => {
            if (start) began.current.zoom = orbit.zoom;
            else setOrbit((before) => ({ ...before, zoom: clamp(began.current.zoom * times, ...zooms) }));
          }}
          onFloor={solid === "inside" ? look.goTo : undefined}
        />
      )}
      {camera && !broken && <FloorWays ways={showWays ? ways : narrow} camera={camera} />}
    </div>
  );
}
