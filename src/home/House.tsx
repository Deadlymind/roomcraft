"use client";
// Four rooms as one house, cut open. Each is drawn by the painter and leads into the editor.
import { useMemo } from "react";
import { clock, span } from "@/drawing/units";
import { plural, t } from "@/i18n";
import { planOf } from "@/room/plan";
import { sample, type SampleName } from "@/room/samples";
import { sunAt } from "@/room/sun";
import { sectionCamera } from "@/scene/camera";
import type { Picture } from "@/scene/painter";
import { RoomPicture, useSize } from "@/scene/RoomPicture";
import { grid } from "@/settings";
import { useLocale } from "@/use-locale";

function Room({ name, time }: { name: SampleName; time: number }) {
  useLocale();
  const [frame, size] = useSize<HTMLDivElement>();
  const ruler = grid();
  const doc = useMemo(() => sample(name, undefined, name, ruler), [name, ruler]);
  const plan = useMemo(() => planOf(doc), [doc]);
  const picture = useMemo<Picture | null>(() => {
    if (!size) return null;
    // The cut fills the frame exactly: one looks into the room from where its fourth wall was.
    const front = size.width / plan.w;
    const eye = 150;
    const away = 330;
    const scale = (front * away) / (away + plan.d);
    const horizon = size.height - front * eye;
    return { plan, camera: sectionCamera(plan, { width: size.width, height: size.height, scale, base: horizon + scale * eye, eye, away }), sun: sunAt(doc.sky, time) };
  }, [plan, doc.sky, size, time]);
  return (
    <a className="house-room" href={`/editor/#start=${name}`} style={{ flexGrow: plan.w / plan.h }}>
      <div ref={frame} style={{ aspectRatio: `${plan.w} / ${plan.h}` }}>
        <RoomPicture picture={picture} />
      </div>
      <span className="house-label">
        <strong>{t(name)}</strong>
        <span data-user-content="">{`${t("{width} by {depth}", { width: span(plan.w), depth: span(plan.d) })}, ${plural(plan.items.length, "{count} piece", "{count} pieces")}`}</span>
      </span>
    </a>
  );
}

export function House({ time, setTime }: { time: number; setTime: (time: number) => void }) {
  useLocale();
  return (
    <section className="house" aria-labelledby="house-title">
      <div className="house-words">
        <h2 id="house-title">Four rooms to walk into</h2>
        <p>Choose one and you stand in it at eye level. Look round, then move whatever is in the wrong place.</p>
        <label className="house-time">
          <span>Time of day in the house</span>
          <input type="range" min={360} max={1320} step={5} value={Math.round(time / 5) * 5} onChange={(event) => setTime(Number(event.currentTarget.value))} aria-valuetext={clock(time)} />
          <output data-value="">{clock(time)}</output>
        </label>
      </div>
      <div className="house-front">
        <svg className="house-roof" viewBox="0 0 1000 150" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 150L500 0L1000 150z" />
        </svg>
        <div className="house-floor">
          <Room name="Bedroom" time={time} />
          <Room name="Bathroom" time={time} />
        </div>
        <div className="house-floor">
          <Room name="Kitchen" time={time} />
          <Room name="Office" time={time} />
        </div>
      </div>
      <p className="house-more">
        <a href="/editor/#start=Empty">Start with an empty room of your own size</a>
      </p>
    </section>
  );
}
