"use client";
// A canvas that shows a room. It paints only when something changed.
import { useEffect, useRef, useState } from "react";
import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { type Painter, painter, type Picture } from "./painter";
import "./scene.css";

const pending = new Map<HTMLCanvasElement, Picture>();
/** What was painted in a hurry and gets a sharp picture as soon as it stands still. */
const rough = new Map<HTMLCanvasElement, Picture>();
/** These stand still now, however short ago they moved. */
const still = new Set<HTMLCanvasElement>();
const lastPaint = new WeakMap<HTMLCanvasElement, number>();
let frame = 0;
let polish: ReturnType<typeof setTimeout> | undefined;
let later: ReturnType<typeof setTimeout> | undefined;
/** Below 1 on slow devices while something moves. A still picture is always sharp. */
let quality = 1;

const density = (): number => Math.min(2, window.devicePixelRatio || 1);
const seen = (canvas: HTMLCanvasElement): boolean => {
  const box = canvas.getBoundingClientRect();
  return box.bottom > -80 && box.top < window.innerHeight + 80;
};

function paint(brush: Painter | null, canvas: HTMLCanvasElement, picture: Picture): void {
  const now = performance.now();
  const moving = !still.delete(canvas) && now - (lastPaint.get(canvas) ?? -1e4) < 400;
  pending.delete(canvas);
  lastPaint.set(canvas, now);
  if (!brush) canvas.dispatchEvent(new Event("nopicture"));
  else brush.paint(canvas, picture, density() * (moving ? quality : 1));
  if (moving && quality < 1) rough.set(canvas, picture);
  else rough.delete(canvas);
  // When the next frame is late, the picture was too large for this device.
  if (moving)
    requestAnimationFrame(() => {
      const cost = performance.now() - now;
      quality = cost > 40 ? Math.max(0.45, quality * 0.85) : Math.min(1, quality * 1.04);
    });
  canvas.dataset.painted = String(Number(canvas.dataset.painted ?? 0) + 1);
}

async function flush(): Promise<void> {
  const brush = await painter();
  frame = 0;
  const waiting: HTMLCanvasElement[] = [];
  let busy = false;
  for (const [canvas, picture] of [...pending]) {
    if (!canvas.isConnected) pending.delete(canvas);
    else if (!seen(canvas)) waiting.push(canvas);
    else {
      busy = true;
      paint(brush, canvas, picture);
    }
  }
  // Pictures outside the window wait until nothing moves in it, and then come one at a time.
  if (waiting.length && !busy) {
    const [next] = waiting;
    const picture = pending.get(next);
    if (picture) paint(brush, next, picture);
  }
  clearTimeout(later);
  if (waiting.length > (busy ? 0 : 1)) later = setTimeout(ask, busy ? 160 : 0);
  if (rough.size) {
    clearTimeout(polish);
    polish = setTimeout(() => {
      for (const [canvas, picture] of rough) {
        if (pending.has(canvas)) continue;
        still.add(canvas);
        pending.set(canvas, picture);
      }
      rough.clear();
      ask();
    }, 180);
  }
}

function ask(): void {
  if (!frame) frame = requestAnimationFrame(() => void flush());
}

/** The size of an element in CSS pixels, once it is known. */
export function useSize<T extends HTMLElement>(): [ref: React.RefObject<T | null>, size: { width: number; height: number } | null] {
  const ref = useRef<T>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const watcher = new ResizeObserver(() => {
      const next = { width: element.clientWidth, height: element.clientHeight };
      setSize((before) => (next.width < 2 || next.height < 2 || (before?.width === next.width && before.height === next.height) ? before : next));
    });
    watcher.observe(element);
    return () => watcher.disconnect();
  }, []);
  return [ref, size];
}

export function RoomPicture({ picture, className = "" }: { picture: Picture | null; className?: string }) {
  useLocale();
  const ref = useRef<HTMLCanvasElement>(null);
  const [broken, setBroken] = useState(false);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !picture) return;
    pending.set(canvas, picture);
    ask();
  }, [picture]);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const fail = () => setBroken(true);
    canvas.addEventListener("nopicture", fail);
    return () => {
      canvas.removeEventListener("nopicture", fail);
      pending.delete(canvas);
      rough.delete(canvas);
      still.delete(canvas);
    };
  }, []);

  return (
    <>
      <canvas ref={ref} className={`room-picture ${className}`} {...{ "aria-hidden": true }} />
      {broken && <p className="no-picture">{t("This browser can’t draw in 3D. Turn on hardware acceleration in its settings, or use the plan, which works without it.")}</p>}
    </>
  );
}
