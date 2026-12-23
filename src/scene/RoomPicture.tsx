"use client";
// A canvas that shows a room. It paints only when something changed.
import { useEffect, useRef, useState } from "react";
import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import type { Free } from "./camera";
import { type Painter, painter, type Picture } from "./painter";
import "./scene.css";

const pending = new Map<HTMLCanvasElement, Picture>();
/** What was painted in a hurry and gets a sharp picture as soon as it stands still. */
const rough = new Map<HTMLCanvasElement, Picture>();
/** These stand still now, however short ago they moved. */
const still = new Set<HTMLCanvasElement>();
/** When the last picture of a canvas was ready. A slow device may have worked on it for longer than the pause between two pictures of a movement. */
const lastPaint = new WeakMap<HTMLCanvasElement, number>();
/** What each canvas shows, for the case that the browser throws the picture away. */
const shown = new WeakMap<HTMLCanvasElement, Picture>();
let frame = 0;
let polish: ReturnType<typeof setTimeout> | undefined;
let later: ReturnType<typeof setTimeout> | undefined;
/** Below 1 on slow devices while something moves. A still picture is always sharp. */
let quality = 1;
/** Whether everything else that waits, such as clicks and words, gets its turn before the next picture: at the start, and after a picture that took long. */
let yields = true;

/** Whether this device paints a moving picture smoothly, as far as that has been seen yet. */
export const keepsUp = (): boolean => quality > 0.6;

const density = (): number => Math.min(2, window.devicePixelRatio || 1);
const seen = (canvas: HTMLCanvasElement): boolean => {
  const box = canvas.getBoundingClientRect();
  return box.bottom > -80 && box.top < window.innerHeight + 80;
};

function paint(brush: Painter | null, canvas: HTMLCanvasElement, picture: Picture): void {
  const now = performance.now();
  const moving = !still.delete(canvas) && now - (lastPaint.get(canvas) ?? -1e4) < 400;
  pending.delete(canvas);
  if (!brush) canvas.dispatchEvent(new Event("nopicture"));
  else if (!brush.paint(canvas, picture, density() * (moving ? quality : 1))) {
    // The graphics card was reset. The painter comes back with it, and then this picture is due again.
    pending.set(canvas, picture);
    setTimeout(ask, 100);
    return;
  }
  lastPaint.set(canvas, performance.now());
  yields = performance.now() - now > 100;
  if (moving && quality < 1) {
    rough.set(canvas, picture);
    sharpen();
  } else rough.delete(canvas);
  // When the next frame is late, the picture was too large for this device. When it is very late, much too large.
  if (moving)
    requestAnimationFrame(() => {
      const cost = performance.now() - now;
      quality = cost > 40 ? Math.max(0.45, quality * (cost > 150 ? 0.5 : 0.85)) : Math.min(1, quality * 1.04);
    });
  canvas.dataset.painted = String(Number(canvas.dataset.painted ?? 0) + 1);
}

/** Paints what is rough once more, as soon as nothing has moved for a moment. */
function sharpen(): void {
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
  // Pictures outside the window wait until nothing moves in it and all of it is sharp, and then come one at a time.
  const calm = !busy && !rough.size;
  if (waiting.length && calm) {
    const [next] = waiting;
    const picture = pending.get(next);
    if (picture) paint(brush, next, picture);
  }
  clearTimeout(later);
  if (waiting.length > (calm ? 1 : 0)) later = setTimeout(ask, calm ? 0 : 160);
}

function ask(): void {
  if (frame) return;
  const next = () => {
    frame = requestAnimationFrame(() => void flush());
  };
  // Safari cannot say when it has a moment.
  if (yields && "requestIdleCallback" in window) {
    frame = -1;
    requestIdleCallback(next, { timeout: 500 });
  } else next();
}

export type Size = { width: number; height: number; /** Its padding, where the style sheet keeps room for controls that lie over the picture. */ free: Free };

/** The size of an element in CSS pixels, once it is known. */
export function useSize<T extends HTMLElement>(): [ref: React.RefObject<T | null>, size: Size | null] {
  const ref = useRef<T>(null);
  const [size, setSize] = useState<Size | null>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const watcher = new ResizeObserver(() => {
      const { clientWidth: width, clientHeight: height } = element;
      if (width < 2 || height < 2) return;
      const style = getComputedStyle(element);
      const [top, right, bottom, left] = [style.paddingTop, style.paddingRight, style.paddingBottom, style.paddingLeft].map(Number.parseFloat);
      const next: Size = { width, height, free: { top, right, bottom, left } };
      setSize((before) => (JSON.stringify(before) === JSON.stringify(next) ? before : next));
    });
    watcher.observe(element);
    return () => watcher.disconnect();
  }, []);
  return [ref, size];
}

type Props = { picture: Picture | null; className?: string; /** The browser can't draw in 3D. */ onBroken?: () => void };

export function RoomPicture({ picture, className = "", onBroken }: Props) {
  useLocale();
  const ref = useRef<HTMLCanvasElement>(null);
  const [broken, setBroken] = useState(false);
  const tell = useRef(onBroken);
  useEffect(() => {
    tell.current = onBroken;
  });

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !picture) return;
    shown.set(canvas, picture);
    pending.set(canvas, picture);
    ask();
  }, [picture]);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const fail = () => {
      setBroken(true);
      tell.current?.();
    };
    const again = () => {
      const lost = shown.get(canvas);
      if (!lost) return;
      pending.set(canvas, lost);
      ask();
    };
    canvas.addEventListener("nopicture", fail);
    canvas.addEventListener("contextrestored", again);
    return () => {
      canvas.removeEventListener("nopicture", fail);
      canvas.removeEventListener("contextrestored", again);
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
