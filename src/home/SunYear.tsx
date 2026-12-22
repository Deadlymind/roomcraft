"use client";
// A year of sun for one piece of furniture, and the room at the hour one points at.
import { useTheme } from "next-themes";
import { useDeferredValue, useId, useMemo, useState } from "react";
import { nameOf, numbered } from "@/drawing/names";
import { calendarDay, clock, together, whole } from "@/drawing/units";
import { YearChart } from "@/drawing/YearChart";
import { plural, t } from "@/i18n";
import { sunny } from "@/room/catalog";
import { type Doc, planOf } from "@/room/plan";
import { sunAt, sunOn, sunYear } from "@/room/sun";
import { orbitCamera } from "@/scene/camera";
import type { Picture } from "@/scene/painter";
import { RoomPicture, useSize } from "@/scene/RoomPicture";
import { colorsFor } from "@/scene/theme";
import { useLocale } from "@/use-locale";

export function SunYear({ doc }: { doc: Doc }) {
  useLocale();
  const id = useId();
  const plan = useDeferredValue(useMemo(() => planOf(doc), [doc]));
  const choices = plan.items.filter((one) => sunny(one.kind));
  const [wanted, setWanted] = useState(() => choices.find((one) => one.kind === "Armchair")?.id);
  const item = choices.find((one) => one.id === wanted) ?? choices[0];
  const { sky } = doc;
  const year = useMemo(() => sunYear(plan, sky, item), [plan, sky, item]);
  const [day, setDay] = useState(sky.day);
  const [picked, setPicked] = useState<number | null>(null);
  const spans = useMemo(() => sunOn(plan, { ...sky, day }, item), [plan, sky, day, item]);
  // Until somebody points at an hour, the picture shows the middle of the first sunny stretch.
  const time = picked ?? (spans[0] ? (spans[0][0] + spans[0][1]) / 2 : 780);
  const [view, size] = useSize<HTMLDivElement>();
  const dark = useTheme().resolvedTheme === "dark";
  const picture = useMemo<Picture | null>(
    () => size && { plan, camera: orbitCamera(plan, { yaw: -24, pitch: 40, zoom: 1 }, size.width, size.height, 0.02), sun: sunAt({ ...sky, day }, time), colors: colorsFor(dark) },
    [plan, sky, day, time, size, dark],
  );
  const name = nameOf(item);
  const times = spans.map(([from, until]) => t("{from} to {until}", { from: clock(from), until: clock(until) }));

  return (
    <section className="year" aria-labelledby={`${id}title`}>
      <div className="year-words">
        <h2 id={`${id}title`}>Find the seat that gets the sun</h2>
        <p>Every column is a week. Gold is when direct sun falls through the window onto the piece, with the rest of the furniture in the way. Point at a week to see it.</p>
        <label className="field">
          <span>Piece of furniture</span>
          <select value={item.id} onChange={(event) => setWanted(Number(event.currentTarget.value))} data-user-content="">
            {numbered(choices).map((one) => (
              <option key={one.id} value={one.id}>
                {one.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <YearChart
        weeks={year.weeks}
        day={day}
        time={time}
        label={t("Sun on this piece through the year: {name}", { name })}
        onPick={(nextDay, nextTime) => {
          setDay(nextDay);
          setPicked(nextTime ?? null);
        }}
      />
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
