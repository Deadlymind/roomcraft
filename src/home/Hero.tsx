"use client";
// The first screen: a wall with a window in it, drawn by the same painter as the editor.
import { useTheme } from "next-themes";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { whole } from "@/drawing/units";
import { t } from "@/i18n";
import { inspect } from "@/room/checks";
import { roleOf } from "@/room/catalog";
import { toHash } from "@/room/link";
import type { Doc } from "@/room/plan";
import { planOf } from "@/room/plan";
import { sunAt } from "@/room/sun";
import { clearWidth } from "@/room/walk";
import { project } from "@/scene/camera";
import { Handles } from "@/scene/Handles";
import { wallBrightness } from "@/scene/light";
import type { Picture } from "@/scene/painter";
import { RoomPicture, useSize } from "@/scene/RoomPicture";
import { colorsFor } from "@/scene/theme";
import { useLocale } from "@/use-locale";
import { heroCamera } from "./heroCamera";
import { Sketch } from "./Sketch";
import { SunRail } from "./SunRail";
import type { RoomHold } from "./useSampleRoom";

const dayRange = [360, 1320] as const;
const useBrowserLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

type Props = { doc: Doc; time: number; setTime: (time: number) => void; hold: RoomHold; chosen: number | null; touched: boolean };

export function Hero({ doc, time, setTime, hold, chosen, touched }: Props) {
  useLocale();
  const [stage, size] = useSize<HTMLDivElement>();
  const { resolvedTheme } = useTheme();
  const dark = resolvedTheme === "dark";
  const plan = useMemo(() => planOf(doc), [doc]);
  const sun = useMemo(() => sunAt(doc.sky, time), [doc.sky, time]);
  const { passages } = useMemo(() => inspect(plan), [plan]);
  const narrow = useMemo(() => passages.filter((one) => one.narrow), [passages]);
  const tall = Boolean(size && size.width < 860);
  const camera = useMemo(() => size && heroCamera(doc.shell, size.width, size.height, tall), [doc.shell, size, tall]);
  const picture = useMemo<Picture | null>(() => camera && { plan, camera, sun, marks: narrow.map((one) => one.area), colors: colorsFor(dark) }, [plan, camera, sun, narrow, dark]);
  const light = picture ? (wallBrightness(sun.altitude) < 0.32 ? "evening" : "bright") : "";

  // The words stand on the wall: they start where it starts and end before the lamp.
  const place = useMemo(() => {
    if (!camera || tall) return null;
    const [left] = project(camera, [0, 0, 0]);
    const [glass] = plan.openings;
    const [right] = project(camera, [glass.at, 0, 0]);
    const lamp = project(camera, [280, 0, 0])[0];
    const [, below] = project(camera, [0, 30, 82]);
    return { left: Math.max(24, left + 24), width: Math.max(lamp - left - 36, Math.min(right - left - 60, 300)), height: below - 30 };
  }, [camera, tall, plan.openings]);

  const words = useRef<HTMLDivElement>(null);
  const locale = useLocale();
  useBrowserLayoutEffect(() => {
    // Some languages need more words than the wall has room for, so the lettering gets smaller.
    const block = words.current;
    if (!block || !place) return;
    let level = 1;
    for (let round = 0; round < 12; round += 1) {
      block.style.setProperty("--fit", String(level));
      if (block.scrollHeight <= place.height && block.scrollWidth <= place.width + 1) break;
      level -= 0.045;
    }
  }, [place, locale]);

  const [address, setAddress] = useState("/editor/");
  useEffect(() => {
    const wait = setTimeout(() => {
      toHash({ doc, time: Math.round(time) })
        .then((hash) => setAddress(`/editor/#${hash}`))
        .catch(() => setAddress("/editor/"));
    }, 250);
    return () => clearTimeout(wait);
  }, [doc, time]);

  const sill = useMemo(() => {
    if (!camera) return null;
    if (tall) {
      const [left, top] = project(camera, [0, 0, plan.h]);
      const [right] = project(camera, [plan.w, 0, plan.h]);
      return { left: left + 4, top: 14, width: right - left - 8, height: top - 14 };
    }
    const [glass] = plan.openings;
    const [left, top] = project(camera, [glass.at, 0, glass.sill + glass.h]);
    const [right, bottom] = project(camera, [glass.at + glass.w, 0, glass.sill]);
    return { left, top, width: right - left, height: bottom - top };
  }, [camera, tall, plan]);

  // On a phone the rug stays where it is, because a finger on it wants to scroll the page.
  const furniture = useMemo(() => (tall ? { ...plan, items: plan.items.filter((one) => roleOf(one.kind) !== "flat") } : plan), [plan, tall]);

  return (
    <section className={`hero ${light}`} aria-labelledby="hero-title">
      <div className="hero-words" ref={words} style={place ? { left: place.left, width: place.width } : undefined}>
        <h1 id="hero-title">Plan a room and watch the sun cross it.</h1>
        <p>Everything is to scale. Drag the furniture, then move the sun along the sill.</p>
        <a className="btn solid" href={address}>
          Open this room in the editor
        </a>
      </div>
      <div className="hero-stage" ref={stage}>
        <Sketch room={doc.shell} />
        <Sketch room={doc.shell} tall />
        <RoomPicture picture={picture} />
        {camera && <Handles plan={furniture} camera={camera} chosen={chosen} hold={hold} label={t("Room with furniture to move")} describedBy="hero-help" />}
        {camera &&
          narrow.slice(0, 3).map((one) => {
            const [x, y] = project(camera, [(one.from[0] + one.to[0]) / 2, (one.from[1] + one.to[1]) / 2, 4]);
            return (
              <span key={one.key} className="mark-label" style={{ left: Math.min(camera.width - 40, Math.max(40, x)), top: y }} data-user-content="">
                {t("{size} cm", { size: whole(one.width) })}
              </span>
            );
          })}
        {sill && <SunRail box={sill} sky={doc.sky} time={time} range={dayRange} onTime={setTime} dark={light === "evening" && !tall} />}
      </div>
      <p className="hero-foot" id="hero-help" data-user-content="">
        {narrow.length
          ? t("Only {width} cm to walk through there. A person needs {clear}.", { width: whole(narrow[0].width), clear: clearWidth })
          : touched && passages.length
            ? t("Every way is wide enough. The narrowest is {width} cm.", { width: whole(passages[0].width) })
            : t("Drag any piece, or choose one with the Tab key and move it with the arrows.")}
      </p>
    </section>
  );
}
