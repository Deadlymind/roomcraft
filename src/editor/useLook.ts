"use client";
// Where one looks from: round the room from outside, straight down on the plan, or standing in it.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { clamp, type Point } from "@/room/geometry";
import type { Plan } from "@/room/plan";
import { type Orbit, type Stand, startOrbit } from "@/scene/camera";
import { ahead, enter, indoors, look, step } from "@/scene/walker";

export type View = "room" | "plan" | "inside";
export type LookState = ReturnType<typeof useLook>;

export const zooms = [0.6, 4] as const;
export const pitches = [8, 89] as const;
const around = (degrees: number): number => ((((degrees + 180) % 360) + 360) % 360) - 180;
export const orbitBy = (orbit: Orbit, yaw: number, pitch: number): Orbit => ({ ...orbit, yaw: around(orbit.yaw + yaw), pitch: clamp(orbit.pitch + pitch, ...pitches) });
/** Centimetres in a second, at a stroll. */
const pace = 150;

export function useLook(plan: Plan) {
  const [view, setView] = useState<View>("room");
  /** The 3D view that comes back when one leaves the plan. */
  const [solid, setSolid] = useState<"room" | "inside">("room");
  const [orbit, setOrbit] = useState<Orbit>(() => startOrbit(plan));
  const [stood, setStand] = useState<Stand | null>(null);
  // A room that gets smaller must not leave anybody outside, where there is nothing to see.
  const stand = useMemo(() => stood && indoors(plan, stood), [plan, stood]);
  /** Whether somebody who came in has looked round yet. */
  const [moved, setMoved] = useState(false);
  // Walking goes on between two renders, so it reads the newest place and room from here.
  const here = useRef<Stand | null>(null);
  const plans = useRef(plan);
  useEffect(() => {
    plans.current = plan;
  });
  const put = useCallback((next: Stand | null) => {
    here.current = next;
    setStand(next);
  }, []);
  useEffect(() => {
    if (here.current) put(indoors(plan, here.current));
  }, [plan, put]);

  const frame = useRef(0);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  const stop = useCallback(() => cancelAnimationFrame(frame.current), []);

  /** Walks to a spot in a straight line and along what stands in the way. */
  const goTo = useCallback(
    (spot: Point) => {
      stop();
      setMoved(true);
      const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      let last = performance.now();
      const pass = (now: number) => {
        const before = here.current;
        if (!before) return;
        const far = still ? 1e5 : Math.min(60, (Math.max(0, now - last) / 1000) * pace);
        last = now;
        const [dx, dy] = [spot[0] - before.x, spot[1] - before.y];
        const left = Math.hypot(dx, dy);
        if (left < 2) return;
        const part = Math.min(1, far / left);
        const next = step(plans.current, before, dx * part, dy * part);
        if (next === before && far > 1) return;
        put(next);
        frame.current = requestAnimationFrame(pass);
      };
      frame.current = requestAnimationFrame(pass);
    },
    [put, stop],
  );

  const enterRoom = useCallback(() => {
    stop();
    setMoved(false);
    put(enter(plans.current));
  }, [put, stop]);
  const show = useCallback(
    (next: View) => {
      setView(next);
      if (next !== "plan") setSolid(next);
      if (next === "inside" && !here.current) enterRoom();
    },
    [enterRoom],
  );
  const swap = useCallback(() => show(view === "plan" ? solid : "plan"), [show, view, solid]);
  const turnHead = useCallback(
    (turn: number, tilt: number) => {
      setMoved(true);
      if (here.current) put(look(here.current, turn, tilt));
    },
    [put],
  );
  const stride = useCallback(
    (far: number) => {
      stop();
      setMoved(true);
      if (here.current) put(ahead(plans.current, here.current, far));
    },
    [put, stop],
  );
  /** Back to the view that greets one, and to the door for whoever stands in the room. */
  const reset = useCallback(() => {
    setOrbit(startOrbit(plans.current));
    if (here.current) enterRoom();
  }, [enterRoom]);

  return { view, solid, show, swap, orbit, setOrbit, stand, moved, put, goTo, turnHead, stride, reset };
}
