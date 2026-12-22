"use client";
// The time of day as a sun on a sill. The path above it is where the sun really goes on that day.
import { useMemo } from "react";
import { clock } from "@/drawing/units";
import { t } from "@/i18n";
import type { Sky } from "@/room/plan";
import { daylight, sunAt } from "@/room/sun";
import { useLocale } from "@/use-locale";

export type Box = { left: number; top: number; width: number; height: number };

type Props = {
  /** The piece of sky; its lower edge is the sill. */
  box: Box;
  sky: Sky;
  time: number;
  range: readonly [number, number];
  onTime: (time: number) => void;
  /** Whether it is dark behind the numbers. */
  dark: boolean;
  /** Puts the time into the corner of the sky instead of under the sun. */
  corner?: boolean;
};

export function SunRail({ box, sky, time, range, onTime, dark, corner = false }: Props) {
  useLocale();
  const [from, to] = range;
  const { width, height } = box;
  // The middle of the thumb runs from half its width to half its width before the end.
  const thumb = 30;
  const across = (clockTime: number) => thumb / 2 + ((clockTime - from) / (to - from)) * (width - thumb);
  const path = useMemo(() => {
    const steps = Array.from({ length: 61 }, (_, i) => from + ((to - from) * i) / 60);
    const highest = Math.max(20, ...steps.map((one) => sunAt(sky, one).altitude));
    return { highest, points: steps.map((one) => [one, sunAt(sky, one).altitude] as const) };
  }, [sky, from, to]);
  const up = (altitude: number) => height - (altitude / path.highest) * height * 0.8;
  const { altitude } = sunAt(sky, time);
  const [rise, set] = daylight(sky);
  const x = across(time);

  return (
    <div className={`sun-rail ${dark ? "dark-behind" : ""}`} style={{ left: box.left, top: box.top, width, height }} dir="ltr">
      <svg width={width} height={height} aria-hidden="true">
        <path className="sun-path" d={`M${path.points.map(([one, high]) => `${across(one).toFixed(1)} ${up(high).toFixed(1)}`).join("L")}`} />
        <path className="sun-thread" d={`M${x} ${height}V${Math.min(height, up(altitude))}`} />
        <circle className="sun-disc" cx={x} cy={up(altitude)} r={Math.min(20, Math.max(13, height * 0.09))} />
      </svg>
      <input
        type="range"
        min={from}
        max={to}
        step={5}
        value={Math.round(time / 5) * 5}
        onChange={(event) => onTime(Number(event.currentTarget.value))}
        aria-label={t("Time of day")}
        aria-valuetext={altitude > 0 ? t("{time}, sun {degrees}° high", { time: clock(time), degrees: Math.round(altitude) }) : t("{time}, after dark", { time: clock(time) })}
      />
      {[rise, set].map((one) => (one > from && one < to ? <i key={one} className="sun-tick" style={{ left: across(one) }} /> : null))}
      <output data-value="" className={corner ? "corner" : ""} style={corner ? undefined : { left: Math.min(width - 34, Math.max(34, x)) }}>
        {clock(time)}
      </output>
    </div>
  );
}
