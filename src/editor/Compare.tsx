"use client";
// The two layouts of a room side by side, seen from the same spot at the same time of day.
import { useTheme } from "next-themes";
import { useMemo, useRef, useState } from "react";
import { scaleFor } from "@/drawing/around";
import { PlanDrawing } from "@/drawing/PlanDrawing";
import { area, cm, sizes, whole } from "@/drawing/units";
import { plural, t } from "@/i18n";
import { inspect } from "@/room/checks";
import { type Doc, planOf } from "@/room/plan";
import type { Sun } from "@/room/sun";
import { orbitCamera } from "@/scene/camera";
import type { Picture } from "@/scene/painter";
import { RoomPicture, useSize } from "@/scene/RoomPicture";
import { colorsFor } from "@/scene/theme";
import { useLocale } from "@/use-locale";
import { type LookState, orbitBy } from "./useLook";

type Props = { doc: Doc; sun: Sun; look: LookState; onEdit: (at: number) => void; onKeep: (at: number) => void };

function Half({ doc, at, sun, look, onEdit, onKeep }: Props & { at: number }) {
  useLocale();
  const [frame, size] = useSize<HTMLDivElement>();
  const dark = useTheme().resolvedTheme === "dark";
  const plan = useMemo(() => planOf(doc, at), [doc, at]);
  const found = useMemo(() => inspect(plan), [plan]);
  const { orbit, setOrbit } = look;
  const narrow = useMemo(() => found.passages.filter((one) => one.narrow), [found]);
  const marks = useMemo(() => narrow.map((one) => one.area), [narrow]);
  /** The browser can't draw in 3D, so the plans are compared. */
  const [flat, setFlat] = useState(false);
  const picture = useMemo<Picture | null>(() => size && { plan, camera: orbitCamera(plan, orbit, size.width, size.height, 0.04), sun, marks, colors: colorsFor(dark) }, [plan, orbit, size, sun, marks, dark]);
  const last = useRef<[number, number] | null>(null);
  const letter = at ? "B" : "A";
  const [narrowest] = found.passages;
  const facts: [string, string][] = [
    [t("Free floor"), area(found.free)],
    [t("Narrowest way"), narrowest ? cm(Math.round(narrowest.width)) : t("None")],
    [t("Pieces"), whole(plan.items.length)],
    [t("To check"), found.checks.length ? plural(found.checks.length, "{count} thing", "{count} things") : t("Nothing")],
  ];
  return (
    <section className={doc.active === at ? "half active" : "half"} aria-label={t("Layout {letter}", { letter })}>
      <h2>{t("Layout {letter}", { letter })}</h2>
      <div
        className="half-view"
        ref={frame}
        onPointerDown={(event) => {
          last.current = [event.clientX, event.clientY];
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={(event) => {
          const before = last.current;
          if (!before || !event.buttons) return;
          last.current = [event.clientX, event.clientY];
          setOrbit((now) => orbitBy(now, (before[0] - event.clientX) * 0.35, (event.clientY - before[1]) * 0.3));
        }}
      >
        {flat && size ? <PlanDrawing plan={plan} scale={scaleFor(plan, size.width, size.height, "none", 6)} margin={6} ways={narrow} title={t("Floor plan, {size} cm", { size: sizes(plan.w, plan.d) })} /> : <RoomPicture picture={picture} onBroken={() => setFlat(true)} />}
      </div>
      <dl data-user-content="">
        {facts.map(([term, value]) => (
          <div key={term}>
            <dt>{term}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <div className="half-buttons">
        <button type="button" className="btn solid" onClick={() => onEdit(at)}>
          {t("Go on with layout {letter}", { letter })}
        </button>
        <button type="button" className="btn" onClick={() => onKeep(at)}>
          {t("Keep only layout {letter}", { letter })}
        </button>
      </div>
    </section>
  );
}

export function Compare(props: Props) {
  useLocale();
  return (
    <div className="stage compare">
      <Half {...props} at={0} />
      <Half {...props} at={1} />
    </div>
  );
}
