"use client";
// The first screen: a wall with a window in it, drawn by the same painter as the editor.
import { Move } from "lucide-react";
import { useTheme } from "next-themes";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Choice, Hold } from "@/drawing/hold";
import { about, way } from "@/drawing/units";
import { t } from "@/i18n";
import { inspect } from "@/room/checks";
import { toHash } from "@/room/link";
import type { Doc } from "@/room/plan";
import { planOf, rectOf } from "@/room/plan";
import { inPlace } from "@/room/samples";
import { sunAt } from "@/room/sun";
import { project } from "@/scene/camera";
import { Handles, standing } from "@/scene/Handles";
import { wallBrightness } from "@/scene/light";
import type { Picture } from "@/scene/painter";
import { RoomPicture, useSize } from "@/scene/RoomPicture";
import { colorsFor } from "@/scene/theme";
import { WayLabels } from "@/scene/WayLabels";
import { homePlace } from "@/settings";
import { useLocale } from "@/use-locale";
import { heroCamera } from "./heroCamera";
import { Sketch } from "./Sketch";
import { SunRail } from "./SunRail";
import { homeRoom } from "./useSampleRoom";

const dayRange = [360, 1320] as const;
const useBrowserLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;
/** Pixels between the edge of the picture and the words. */
const inset = 20;

type Place = { left: number; width: number; height: number; /** The upper left corner of the floor lamp, as seen from the words. */ lamp: { left: number; top: number } };

/** Whether the words stay on the bare wall: above the sofa, before the window, and beside or above the lamp. */
function fits(block: HTMLElement, { width, height, lamp }: Place): boolean {
  if (block.scrollHeight > height || block.scrollWidth > width + 1) return false;
  const { left, top } = block.getBoundingClientRect();
  return [...block.children].every((child) => {
    const box = child.getBoundingClientRect();
    const range = document.createRange();
    range.selectNodeContents(child);
    const button = child instanceof HTMLAnchorElement;
    // The boxes of the letters are taller than the line in the middle of which they stand.
    const high = button ? box.height : Number.parseFloat(getComputedStyle(child).lineHeight);
    return (button ? [box] : [...range.getClientRects()]).every((line) => (line.top + line.bottom + high) / 2 - top < lamp.top || line.right - left < lamp.left);
  });
}

/** Makes the lettering as big as the wall allows. The size that was found is a share of the wanted one. */
function letter(block: HTMLElement, place: Place | null): void {
  const biggest = (sentences: "all" | "few"): number => {
    block.dataset.words = sentences;
    let share = 1;
    for (; share > 0.4; share -= 0.03) {
      block.style.setProperty("--fit", share.toFixed(2));
      if (!place || fits(block, place)) break;
    }
    return share;
  };
  const all = biggest("all");
  // On low windows the paragraph makes the headline small. Then it goes, if that helps enough.
  if (all < 0.8 && biggest("few") < all * 1.1) biggest("all");
}

/** The editor with this room in it, in the city and the language of the visitor. */
const addressOf = ({ doc, time }: { doc: Doc; time: number }): Promise<string> =>
  toHash({ doc: { ...inPlace(doc, homePlace()), title: t("Lounge") }, time }).then(
    (hash) => `/editor/#${hash}`,
    () => "/editor/",
  );

type Props = { doc: Doc; time: number; setTime: (time: number) => void; hold: Hold; chosen: Choice | null; touched: boolean };

export function Hero({ doc, time, setTime, hold, chosen, touched }: Props) {
  const locale = useLocale();
  const [stage, size] = useSize<HTMLDivElement>();
  /** The browser can't draw in 3D, so there is nothing here to take hold of. */
  const [flat, setFlat] = useState(false);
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

  // The sun moves along the sill of the window in the upper wall, or where it was before somebody moved it.
  const glass = useMemo(() => plan.openings.find((one) => one.kind === "Window" && one.side === "top") ?? homeRoom().shell.openings[0], [plan.openings]);

  // The words stand on the wall. They start where it starts, and above the lamp they may go on until the window.
  const place = useMemo<Place | null>(() => {
    const lamp = planOf(homeRoom()).items.find((one) => one.kind === "Floor lamp");
    if (!camera || tall || !lamp) return null;
    const left = Math.max(24, project(camera, [0, 0, 0])[0] + 24);
    const [pane] = project(camera, [glass.at, 0, 0]);
    // The lamp with the brightest part of its light, in which pale letters would vanish
    const [side, top] = project(camera, [lamp.x - 14, lamp.y, lamp.h + 42]);
    const [, below] = project(camera, [0, 30, 82]);
    const beside = side - left;
    // From right to left the lines start at the far end, so there they all keep away from the lamp.
    const rtl = locale !== "en" && document.documentElement.dir === "rtl";
    return { left, width: rtl ? beside : Math.max(beside, pane - left - 26), height: below - inset - 26, lamp: { left: beside + 1, top: top - inset } };
  }, [camera, tall, glass, locale]);

  const words = useRef<HTMLDivElement>(null);
  useBrowserLayoutEffect(() => {
    const block = words.current;
    if (!block) return;
    letter(block, place);
    // Lines of the headline that would touch are moved apart, see kit/whole.ts. The words are taller then, and are fitted again.
    const moved = new MutationObserver(() => letter(block, place));
    moved.observe(block, { subtree: true, attributeFilter: ["data-whole-line"] });
    return () => moved.disconnect();
  }, [place, locale]);

  const state = useMemo(() => ({ doc, time: Math.round(time) }), [doc, time]);
  const [address, setAddress] = useState<{ of: typeof state | null; href: string }>({ of: null, href: "/editor/" });
  useEffect(() => {
    const wait = setTimeout(() => void addressOf(state).then((href) => setAddress({ of: state, href })), 250);
    return () => clearTimeout(wait);
  }, [state]);
  /** Somebody who clicks right after a change takes that change along. */
  const follow = (event: React.MouseEvent) => {
    if (address.of === state || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    void addressOf(state).then((href) => window.location.assign(href));
  };

  const sill = useMemo(() => {
    if (!camera) return null;
    if (tall) {
      const [left, top] = project(camera, [0, 0, plan.h]);
      const [right] = project(camera, [plan.w, 0, plan.h]);
      return { left: left + 4, top: 14, width: right - left - 8, height: top - 14 };
    }
    const [left, top] = project(camera, [glass.at, 0, glass.sill + glass.h]);
    const [right, bottom] = project(camera, [glass.at + glass.w, 0, glass.sill]);
    return { left, top, width: right - left, height: bottom - top };
  }, [camera, tall, plan.w, plan.h, glass]);

  // The armchair wears a sign that it can be moved, until something has been moved.
  const handle = useMemo(() => {
    const chair = plan.items.find((one) => one.kind === "Armchair");
    if (!camera || !chair) return null;
    const { x, y, w, d } = rectOf(chair);
    return project(camera, [x + w / 2, y + d, 6]);
  }, [camera, plan]);

  // On a phone the rug stays where it is, because a finger on it wants to scroll the page.
  const furniture = useMemo(() => (tall ? standing(plan) : plan), [plan, tall]);

  return (
    <section className={`hero ${light}`} aria-labelledby="hero-title">
      <div className="hero-words" ref={words} style={place ? { left: place.left, width: place.width } : undefined}>
        <h1 id="hero-title">Plan a room and watch the sun cross it.</h1>
        <p style={place ? { maxWidth: place.lamp.left } : undefined}>Furniture to scale, and light where it would really fall.</p>
        <a className="btn solid" style={place ? { maxWidth: place.lamp.left - 4 } : undefined} href={address.href} onClick={follow}>
          Open this room in the editor
        </a>
      </div>
      <div className="hero-stage" ref={stage}>
        <Sketch room={doc.shell} />
        <Sketch room={doc.shell} tall />
        <RoomPicture picture={picture} onBroken={() => setFlat(true)} />
        {camera && !flat && <Handles plan={furniture} camera={camera} chosen={chosen} hold={hold} label={t("Room with furniture to move")} describedBy="hero-help" />}
        {camera && !flat && <WayLabels ways={narrow.slice(0, 3)} camera={camera} />}
        {handle && !flat && !touched && (
          <span className="hero-grip" style={{ left: handle[0], top: handle[1] }} aria-hidden="true">
            <Move size={20} strokeWidth={1.75} />
          </span>
        )}
        {sill && <SunRail box={sill} sky={doc.sky} time={time} range={dayRange} onTime={setTime} dark={light === "evening" && !tall} corner={tall} />}
      </div>
      <p className={`hero-foot ${narrow.length ? "warns" : ""}`} id="hero-help" data-user-content="" aria-live="polite">
        {narrow.length ? (
          t("Only {width} to walk through there. A person needs {clear}.", { width: way(narrow[0].width), clear: about(60, 24) })
        ) : touched && passages.length ? (
          t("Every way is wide enough. The narrowest is {width}.", { width: way(passages[0].width) })
        ) : flat ? (
          t("Further down is the plan of this room, where every piece can be dragged.")
        ) : (
          <>
            <span className="for-mouse">{t("Drag any piece, or pick one with the Tab key and use the arrows. Then move the sun along the sill.")}</span>
            <span className="for-finger">{t("Drag any piece with your finger. Then move the sun along the wall.")}</span>
          </>
        )}
      </p>
    </section>
  );
}
