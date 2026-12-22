"use client";
// A year of sun for one piece of furniture: months from left to right, hours from top to bottom.
import { useTheme } from "next-themes";
import { useDeferredValue, useId, useMemo, useRef, useState } from "react";
import { nameOf } from "@/drawing/PlanDrawing";
import { calendarDay, clock, monthName, together, whole } from "@/drawing/units";
import { plural, t } from "@/i18n";
import { roleOf } from "@/room/catalog";
import { type Doc, type Item, planOf } from "@/room/plan";
import { dayOf, sunAt, sunOn, sunYear } from "@/room/sun";
import { orbitCamera } from "@/scene/camera";
import type { Picture } from "@/scene/painter";
import { RoomPicture, useSize } from "@/scene/RoomPicture";
import { colorsFor } from "@/scene/theme";
import { useLocale } from "@/use-locale";

const [first, last] = [240, 1380];
const wide = 730;
const high = 400;
const across = (day: number) => ((day - 1) / 365) * wide;
const down = (clockTime: number) => ((Math.min(last, Math.max(first, clockTime)) - first) / (last - first)) * high;

const sunny = (item: Item): boolean => roleOf(item.kind) !== "flat" && item.kind !== "Floor lamp" && item.kind !== "Wall block";

export function SunYear({ doc }: { doc: Doc }) {
  useLocale();
  const id = useId();
  const plan = useDeferredValue(useMemo(() => planOf(doc), [doc]));
  const choices = plan.items.filter(sunny);
  const [wanted, setWanted] = useState(() => choices.find((one) => one.kind === "Armchair")?.id ?? choices[0]?.id);
  const item = choices.find((one) => one.id === wanted) ?? choices[0];
  const { sky } = doc;
  const year = useMemo(() => sunYear(plan, sky, item), [plan, sky, item]);
  const [day, setDay] = useState(sky.day);
  const [picked, setPicked] = useState<number | null>(null);
  const spans = useMemo(() => sunOn(plan, { ...sky, day }, item), [plan, sky, day, item]);
  // Without a choice of its own the picture shows the middle of the first sunny stretch.
  const time = picked ?? (spans[0] ? (spans[0][0] + spans[0][1]) / 2 : 780);
  const chart = useRef<SVGSVGElement>(null);
  const [view, size] = useSize<HTMLDivElement>();
  const dark = useTheme().resolvedTheme === "dark";
  const picture = useMemo<Picture | null>(
    () => size && { plan, camera: orbitCamera(plan, { yaw: -24, pitch: 40, zoom: 1 }, size.width, size.height, 0.02), sun: sunAt({ ...sky, day }, time), colors: colorsFor(dark) },
    [plan, sky, day, time, size, dark],
  );

  const point = (event: React.PointerEvent) => {
    if (event.type === "pointermove" && !event.buttons) return;
    const box = chart.current?.getBoundingClientRect();
    if (!box) return;
    setDay(Math.min(365, Math.max(1, Math.round(((event.clientX - box.left) / box.width) * 365) + 1)));
    setPicked(Math.min(last, Math.max(first, Math.round((first + ((event.clientY - box.top) / box.height) * (last - first)) / 5) * 5)));
  };

  // Every week is a step, so the jumps in spring and autumn are the clocks changing.
  const edge = (index: 0 | 1) => year.weeks.flatMap(({ day: one, light }) => [`${across(one)} ${down(light[index])}`, `${across(Math.min(366, one + 7))} ${down(light[index])}`]);
  const name = nameOf(item);
  const times = spans.map(([a, b]) => t("{from} to {until}", { from: clock(a), until: clock(b) }));

  return (
    <section className="year" aria-labelledby={`${id}title`}>
      <div className="year-words">
        <h2 id={`${id}title`}>When the sun reaches the armchair</h2>
        <p>Every column is a week. Gold is when direct sun falls through the window onto the piece, with the rest of the furniture in the way. Point at a week to see it.</p>
        <label className="field">
          <span>Piece of furniture</span>
          <select value={item.id} onChange={(event) => setWanted(Number(event.currentTarget.value))} data-user-content="">
            {choices.map((one, index) => {
              const twins = choices.filter((other) => nameOf(other) === nameOf(one));
              return (
                <option key={one.id} value={one.id}>
                  {twins.length > 1 ? `${nameOf(one)} ${choices.slice(0, index + 1).filter((other) => nameOf(other) === nameOf(one)).length}` : nameOf(one)}
                </option>
              );
            })}
          </select>
        </label>
      </div>
      <div className="year-chart" dir="ltr">
        <div className="year-hours" aria-hidden="true">
          {[360, 720, 1080].map((one) => (
            <span key={one} style={{ top: `${(down(one) / high) * 100}%` }}>
              {clock(one)}
            </span>
          ))}
        </div>
        {/* biome-ignore lint/a11y/noSvgWithoutTitle: the label says what the chart shows */}
        <svg ref={chart} viewBox={`0 0 ${wide} ${high}`} preserveAspectRatio="none" role="img" aria-label={t("Sun on this piece through the year: {name}", { name })} onPointerDown={point} onPointerMove={point}>
          <rect className="year-night" width={wide} height={high} />
          <path className="year-day" d={`M${edge(0).join("L")}L${edge(1).reverse().join("L")}z`} />
          {[360, 540, 720, 900, 1080, 1260].map((one) => (
            <path key={one} className="year-grid" d={`M0 ${down(one)}H${wide}`} />
          ))}
          <g className="year-sun">
            {year.weeks.flatMap(({ day: one, lit }) => lit.map(([a, b]) => <rect key={`${one}-${a}`} x={across(one) + 0.8} y={down(a)} width={12.4} height={Math.max(1.5, down(b) - down(a))} />))}
          </g>
          <path className="year-mark" d={`M${across(day)} 0V${high}`} />
          <circle className="year-dot" cx={across(day)} cy={down(time)} r="7" />
        </svg>
        <input
          type="range"
          min={1}
          max={365}
          value={day}
          onChange={(event) => {
            setDay(Number(event.currentTarget.value));
            setPicked(null);
          }}
          aria-label={t("Day of the year")}
          aria-valuetext={calendarDay(day)}
        />
        <div className="year-months" aria-hidden="true">
          {Array.from({ length: 12 }, (_, month) => (
            <span key={monthName(month)} style={{ left: `${(across(dayOf(month + 1, 1)) / wide) * 100}%` }}>
              {monthName(month)}
            </span>
          ))}
        </div>
      </div>
      <figure className="year-view">
        <div ref={view}>
          <RoomPicture picture={picture} />
        </div>
        <figcaption data-user-content="">
          <strong>{`${calendarDay(day)}, ${clock(time)}`}</strong>
          <span>{times.length ? t("{name}: sun from {times}", { name, times: together(times) }) : t("{name}: no direct sun on this day", { name })}</span>
          <span>{plural(Math.round(year.hours), "{count} hour of sun in a year without clouds", "{hours} hours of sun in a year without clouds", { hours: whole(year.hours) })}</span>
        </figcaption>
      </figure>
    </section>
  );
}
