"use client";
import { useTheme } from "next-themes";
import { useDeferredValue, useEffect, useRef, useState } from "react";
import { keepsUp } from "@/scene/RoomPicture";
import { Hero } from "./Hero";
import { House } from "./House";
import { PlanSection } from "./PlanSection";
import { SunYear } from "./SunYear";
import { useSampleRoom } from "./useSampleRoom";
import "./home.css";

const afternoon = 950;
const evening = 1240;

export function Home() {
  const { doc, chosen, touched, hold } = useSampleRoom();
  const [time, setTime] = useState(afternoon);
  const { resolvedTheme } = useTheme();
  const moved = useRef(false);
  const move = (next: number) => {
    moved.current = true;
    setTime(next);
  };

  // The day passes once until the afternoon, in the dark theme until the lamp is on.
  // After that the sun belongs to the visitor. A device that can't keep up gets the finished picture instead.
  useEffect(() => {
    if (moved.current || !resolvedTheme) return;
    const end = resolvedTheme === "dark" ? evening : afternoon;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setTime(end);
      return;
    }
    const began = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      if (moved.current) return;
      const done = keepsUp() ? Math.min(1, Math.max(0, (now - began) / 1300)) : 1;
      setTime(end - 330 * (1 - done) ** 3);
      if (done < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [resolvedTheme]);
  // What is further down follows when the browser has time for it.
  const later = useDeferredValue(time);

  return (
    <>
      <Hero doc={doc} time={time} setTime={move} hold={hold} chosen={chosen} touched={touched} />
      <PlanSection doc={doc} time={later} chosen={chosen} hold={hold} />
      <SunYear doc={doc} />
      <House time={later} setTime={move} />
    </>
  );
}
