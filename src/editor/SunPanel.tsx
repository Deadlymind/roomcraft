"use client";
// Where the room stands under the sky, and when the sun reaches a piece.
import { useDeferredValue, useId, useMemo, useRef, useState } from "react";
import { nameOf, numbered } from "@/drawing/names";
import { calendarDay, clock, whole } from "@/drawing/units";
import { YearChart } from "@/drawing/YearChart";
import { plural, t } from "@/i18n";
import { sunny } from "@/room/catalog";
import { byName, cityOf } from "@/room/places";
import type { Plan, Sky } from "@/room/plan";
import { dateOf, dayOf, daylight, type Sun, sunYear, today } from "@/room/sun";
import { chooseCity } from "@/settings";
import { useLocale } from "@/use-locale";
import { NumberField, Slider } from "./fields";
import type { RoomState } from "./useRoom";

/** Whole sentences, because directions change their form in many languages. */
const facings = ["The upper wall faces north.", "The upper wall faces north-east.", "The upper wall faces east.", "The upper wall faces south-east.", "The upper wall faces south.", "The upper wall faces south-west.", "The upper wall faces west.", "The upper wall faces north-west."] as const;

/** The plan with a ring around it that carries the north and the sun. */
function Compass({ plan, north, sun, onNorth }: { plan: Plan; north: number; sun: Sun; onNorth: (north: number) => void }) {
  useLocale();
  const dial = useRef<SVGSVGElement>(null);
  const turnTo = (event: React.PointerEvent) => {
    const box = dial.current?.getBoundingClientRect();
    if (!box) return;
    const angle = (Math.atan2(event.clientX - box.left - box.width / 2, box.top + box.height / 2 - event.clientY) * 180) / Math.PI;
    const near = Math.round(angle / 45) * 45;
    onNorth((Math.round(Math.abs(angle - near) < 5 ? near : angle) + 360) % 360);
  };
  const scale = 78 / Math.hypot(plan.w, plan.d);
  const [w, d] = [plan.w * scale, plan.d * scale];
  const at = (degrees: number, far: number): [number, number] => [Math.sin((degrees * Math.PI) / 180) * far, -Math.cos((degrees * Math.PI) / 180) * far];
  const [sx, sy] = at(north + sun.azimuth, 62);
  const [nx, ny] = at(north, 62);
  return (
    // biome-ignore lint/a11y/noSvgWithoutTitle: the slider beside it says the same in words
    <svg
      ref={dial}
      className="compass"
      viewBox="-84 -84 168 168"
      {...{ "aria-hidden": true }}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        turnTo(event);
      }}
      onPointerMove={(event) => {
        if (event.buttons) turnTo(event);
      }}
    >
      <circle className="compass-ring" r="62" />
      {Array.from({ length: 24 }, (_, i) => {
        const [a, b] = [at(north + i * 15, 56), at(north + i * 15, i % 6 ? 59 : 62)];
        return <path key={i * 15} className="compass-tick" d={`M${a.join(" ")}L${b.join(" ")}`} />;
      })}
      <rect className="compass-room" x={-w / 2} y={-d / 2} width={w} height={d} />
      <path className="compass-top" d={`M${-w / 2} ${-d / 2}H${w / 2}`} />
      {sun.altitude > 0 && <circle className="compass-sun" cx={sx} cy={sy} r="9" />}
      <g className="compass-north" transform={`translate(${nx} ${ny})`}>
        <circle r="17" />
        <text textAnchor="middle" dominantBaseline="central">
          {t("N")}
        </text>
      </g>
    </svg>
  );
}

/** The year as a slider, and the day of the month beside it. */
function DaySlider({ day, onChange }: { day: number; onChange: (day: number) => void }) {
  useLocale();
  const id = useId();
  const date = dateOf(day);
  const month = date.getUTCMonth() + 1;
  const last = month === 12 ? 31 : dayOf(month + 1, 1) - dayOf(month, 1);
  return (
    <div className="slider">
      <label htmlFor={id} data-user-content="">
        {t("Day: {day}", { day: calendarDay(day) })}
      </label>
      <input id={id} type="range" min={1} max={365} value={day} onChange={(event) => onChange(Number(event.currentTarget.value))} aria-valuetext={calendarDay(day)} />
      <NumberField label={t("Day of the month")} quiet value={date.getUTCDate()} min={1} max={last} onChange={(value) => onChange(dayOf(month, value))} />
    </div>
  );
}

export function SunPanel({ room, sun, onTime }: { room: RoomState; sun: Sun; onTime: (time: number) => void }) {
  useLocale();
  const { doc, plan, time, item, edit } = room;
  const { sky } = doc;
  const change = (next: Partial<Sky>, label?: string) => edit((from) => ({ ...from, sky: { ...from.sky, ...next } }), label);
  const [rise, down] = daylight(sky);
  const south = sky.place.lat < 0;
  const [longest, shortest] = south ? [dayOf(12, 21), dayOf(6, 21)] : [dayOf(6, 21), dayOf(12, 21)];

  // The calendar shows the selected piece, or the one that was asked for last.
  const choices = plan.items.filter((one) => sunny(one.kind));
  const [wanted, setWanted] = useState<number | null>(null);
  const shown = (item && sunny(item.kind) ? item : undefined) ?? choices.find((one) => one.id === wanted) ?? choices.find((one) => one.kind === "Armchair" || one.kind === "Sofa") ?? choices[0];
  const [settled, laterItem, laterSky] = [useDeferredValue(plan), useDeferredValue(shown), useDeferredValue(sky)];
  // The day only moves the mark, so it doesn't count the year again.
  const { north, place } = laterSky;
  const year = useMemo(() => laterItem && sunYear(settled, { north, place, day: 1 }, laterItem), [settled, laterItem, north, place]);

  return (
    <>
      <h2 data-user-content="">{t("Sun from {from} to {until}", { from: clock(rise), until: clock(down) })}</h2>
      <div className="compass-line">
        <Compass plan={plan} north={sky.north} sun={sun} onNorth={(value) => change({ north: value }, "north")} />
        <p>{facings[Math.round((360 - sky.north) / 45) % 8]}</p>
      </div>
      <Slider label="North, clockwise from the top of the plan" value={sky.north} min={0} max={359} unit="°" onChange={(value) => change({ north: value }, "north")} />
      <label className="field">
        <span>Nearest city</span>
        <select
          value={cityOf(sky.place)}
          onChange={(event) => {
            const name = event.currentTarget.value;
            const found = byName.find((one) => one.name === name);
            if (!found) return;
            change({ place: found.place });
            // The next room stands in the same city.
            chooseCity(found.place);
          }}
          data-user-content=""
        >
          {!byName.some((one) => one.name === cityOf(sky.place)) && <option value={cityOf(sky.place)}>{cityOf(sky.place) || t("Sun time")}</option>}
          {byName.map(({ name }) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <div className="day">
        <DaySlider day={sky.day} onChange={(day) => change({ day }, "day")} />
        <div className="day-picks">
          <button type="button" onClick={() => change({ day: today() })}>
            Today
          </button>
          <button type="button" onClick={() => change({ day: longest })}>
            Longest day
          </button>
          <button type="button" onClick={() => change({ day: shortest })}>
            Shortest day
          </button>
        </div>
      </div>
      {shown && year && (
        <section className="sun-year" aria-labelledby="sun-year-title">
          <h3 id="sun-year-title">A year of sun</h3>
          <label className="field">
            <span>Piece of furniture</span>
            <select
              value={shown.id}
              onChange={(event) => {
                const id = Number(event.currentTarget.value);
                setWanted(id);
                room.choose({ type: "item", id });
              }}
              data-user-content=""
            >
              {numbered(choices).map((one) => (
                <option key={one.id} value={one.id}>
                  {one.name}
                </option>
              ))}
            </select>
          </label>
          <YearChart
            weeks={year.weeks}
            day={sky.day}
            time={time}
            label={t("Sun on this piece through the year: {name}", { name: nameOf(shown) })}
            onPick={(day, nextTime) => {
              change({ day }, "day");
              if (nextTime !== undefined) onTime(nextTime);
            }}
          />
          <p data-user-content="">{plural(Math.round(year.hours), "{count} hour of sun in a year without clouds", "{hours} hours of sun in a year without clouds", { hours: whole(year.hours) })}</p>
        </section>
      )}
    </>
  );
}
