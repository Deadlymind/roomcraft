"use client";
// A year of sun: weeks from left to right, hours from top to bottom.
import { useEffect, useRef, useState } from "react";
import { dayOf, type Week } from "@/room/sun";
import { useLocale } from "@/use-locale";
import { calendarDay, clock, monthName } from "./units";
import "./year.css";

const [first, last] = [240, 1380];
const wide = 730;
const high = 400;
const across = (day: number) => ((day - 1) / 365) * wide;
const down = (time: number) => ((Math.min(last, Math.max(first, time)) - first) / (last - first)) * high;
/** Where each month begins, as a part of the year. */
const begins = Array.from({ length: 12 }, (_, month) => ({ month, at: across(dayOf(month + 1, 1)) / wide }));
/** Pixels between two names. */
const air = 6;

/** The names of the months: all of them, or every second, third or fourth one where the language needs more room than there is. */
function Months() {
  useLocale();
  const row = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState(2);
  useEffect(() => {
    const box = row.current;
    if (!box) return;
    const names = Array.from(box.children, (one) => one as HTMLElement);
    const watcher = new ResizeObserver(() => {
      const width = box.clientWidth;
      const fits = (every: number) => begins.every(({ month, at }) => month % every > 0 || at * width + names[month].offsetWidth <= (begins[month + every] ? begins[month + every].at * width - air : width));
      setStep([1, 2, 3, 4].find(fits) ?? 6);
    });
    for (const one of [box, ...names]) watcher.observe(one);
    return () => watcher.disconnect();
  }, []);
  return (
    <div ref={row} className="year-months" aria-hidden="true">
      {begins.map(({ month, at }) => (
        <span key={month} className={month % step ? "left-out" : undefined} style={{ left: month % step ? 0 : `${at * 100}%` }}>
          {monthName(month)}
        </span>
      ))}
    </div>
  );
}

type Props = {
  weeks: readonly Week[];
  day: number;
  time: number;
  /** The time is missing when only the day was changed. */
  onPick: (day: number, time?: number) => void;
  label: string;
};

export function YearChart({ weeks, day, time, onPick, label }: Props) {
  useLocale();
  const chart = useRef<SVGSVGElement>(null);
  const point = (event: React.PointerEvent) => {
    if (event.type === "pointermove" && !event.buttons) return;
    const box = chart.current?.getBoundingClientRect();
    if (!box) return;
    const part = (at: number, from: number, long: number) => Math.min(1, Math.max(0, (at - from) / long));
    onPick(Math.min(365, Math.round(part(event.clientX, box.left, box.width) * 365) + 1), Math.round((first + part(event.clientY, box.top, box.height) * (last - first)) / 5) * 5);
  };
  // Every week is a step, so the jumps in spring and autumn are the clocks changing.
  const edge = (index: 0 | 1) => weeks.flatMap(({ day: one, light }) => [`${across(one)} ${down(light[index])}`, `${across(Math.min(366, one + 7))} ${down(light[index])}`]);

  return (
    <div className="year-chart" dir="ltr">
      <div className="year-hours" aria-hidden="true">
        {[360, 720, 1080].map((one) => (
          <span key={one} style={{ top: `${(down(one) / high) * 100}%` }}>
            {clock(one)}
          </span>
        ))}
      </div>
      {/* biome-ignore lint/a11y/noSvgWithoutTitle: the label says what the chart shows */}
      <svg ref={chart} viewBox={`0 0 ${wide} ${high}`} preserveAspectRatio="none" role="img" aria-label={label} onPointerDown={point} onPointerMove={point}>
        <rect className="year-night" width={wide} height={high} />
        <path className="year-day" d={`M${edge(0).join("L")}L${edge(1).reverse().join("L")}z`} />
        {[360, 540, 720, 900, 1080, 1260].map((one) => (
          <path key={one} className="year-grid" d={`M0 ${down(one)}H${wide}`} />
        ))}
        <g className="year-sun">{weeks.flatMap(({ day: one, lit }) => lit.map(([a, b]) => <rect key={`${one}-${a}`} x={across(one) + 0.8} y={down(a)} width={12.4} height={Math.max(1.5, down(b) - down(a))} />))}</g>
        <path className="year-mark" d={`M${across(day)} 0V${high}`} />
      </svg>
      <i className="year-dot" style={{ left: `calc(var(--hours) + (100% - var(--hours)) * ${(across(day) / wide).toFixed(4)})`, top: `calc(var(--high) * ${(down(time) / high).toFixed(4)})` }} />
      <input type="range" min={1} max={365} value={day} onChange={(event) => onPick(Number(event.currentTarget.value))} aria-label="Day of the year" aria-valuetext={calendarDay(day)} />
      <Months />
    </div>
  );
}
