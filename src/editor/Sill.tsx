"use client";
// The window sill under the room. The sun on it is the time of day.
import { Pause, Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { calendarDay, clock } from "@/drawing/units";
import { t } from "@/i18n";
import type { Sky } from "@/room/plan";
import { daylight, type Span, sunAt } from "@/room/sun";
import { useLocale } from "@/use-locale";

const day = 1440;
const part = (minutes: number): string => `${((minutes / day) * 100).toFixed(2)}%`;
const twoDigits = (value: number): string => String(value).padStart(2, "0");

type Props = { sky: Sky; time: number; onTime: (time: number) => void; /** When the selected piece is in the sun. */ sunny: readonly Span[]; onDay: () => void; playing: boolean; onPlay: (playing: boolean) => void };

/** Lets the sun cross the sky once, from an hour before sunrise until the lamps are on. */
export function useDayPlayer(sky: Sky, time: number, onTime: (time: number) => void): [playing: boolean, setPlaying: (playing: boolean) => void] {
  const [playing, setPlaying] = useState(false);
  const from = useRef(time);
  const set = useRef(onTime);
  useEffect(() => {
    set.current = onTime;
    if (!playing) from.current = time;
  });
  useEffect(() => {
    if (!playing) return;
    const [rise, down] = daylight(sky);
    const [start, end] = [Math.max(0, rise - 40), Math.min(day - 1, down + 70)];
    let now = from.current >= start && from.current < end - 5 ? from.current : start;
    let last = performance.now();
    let frame = requestAnimationFrame(function pass(at) {
      // A whole day takes about fourteen seconds.
      now += (Math.min(100, Math.max(0, at - last)) / 14_000) * (end - start);
      last = at;
      set.current(Math.min(end, now));
      if (now < end) frame = requestAnimationFrame(pass);
      else setPlaying(false);
    });
    return () => cancelAnimationFrame(frame);
  }, [playing, sky]);
  return [playing, setPlaying];
}

export function Sill({ sky, time, onTime, sunny, onDay, playing, onPlay }: Props) {
  useLocale();
  const [rise, down] = daylight(sky);
  const { altitude } = sunAt(sky, time);
  return (
    <div className="sill">
      <button type="button" className="icon-button" aria-label={playing ? t("Stop the day") : t("Play the day")} title={playing ? t("Stop the day") : t("Play the day")} onClick={() => onPlay(!playing)}>
        {playing ? <Pause size={20} strokeWidth={1.75} aria-hidden="true" /> : <Play size={20} strokeWidth={1.75} aria-hidden="true" />}
      </button>
      <input
        type="time"
        className="sill-time"
        value={`${twoDigits(Math.floor(time / 60))}:${twoDigits(time % 60)}`}
        onChange={(event) => {
          const [hours, minutes] = event.currentTarget.value.split(":").map(Number);
          if (Number.isFinite(hours) && Number.isFinite(minutes)) onTime(hours * 60 + minutes);
        }}
        aria-label="Time of day"
      />
      <div className="sill-day" dir="ltr">
        <i className="sill-light" style={{ left: part(rise), width: part(Math.max(0, down - rise)) }} />
        {sunny.map(([from, until]) => (
          <i key={from} className="sill-sun" style={{ left: part(from), width: part(until - from) }} />
        ))}
        {[360, 720, 1080].map((one) => (
          <span key={one} style={{ left: part(one) }} aria-hidden="true">
            {clock(one)}
          </span>
        ))}
        <input
          type="range"
          min={0}
          max={day - 5}
          step={5}
          value={Math.round(time / 5) * 5}
          onChange={(event) => onTime(Number(event.currentTarget.value))}
          aria-label="Time of day"
          aria-valuetext={altitude > 0 ? t("{time}, sun {degrees}° high", { time: clock(time), degrees: Math.round(altitude) }) : t("{time}, after dark", { time: clock(time) })}
        />
      </div>
      <button type="button" className="sill-date" onClick={onDay} title={t("Change the day")} data-user-content="">
        {calendarDay(sky.day)}
      </button>
    </div>
  );
}
