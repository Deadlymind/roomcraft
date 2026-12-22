"use client";
// The room of the hero once more, this time as the drawing one would take to the furniture shop.
import { useMemo } from "react";
import type { Choice, Hold } from "@/drawing/hold";
import { nameOf } from "@/drawing/names";
import { scaleFor } from "@/drawing/around";
import { PlanDrawing } from "@/drawing/PlanDrawing";
import { area, cm, sizes } from "@/drawing/units";
import { t } from "@/i18n";
import { inspect } from "@/room/checks";
import { type Doc, planOf } from "@/room/plan";
import { patchesOf, sunAt } from "@/room/sun";
import { useSize } from "@/scene/RoomPicture";
import { useLocale } from "@/use-locale";

export function PlanSection({ doc, time, chosen, hold }: { doc: Doc; time: number; chosen: Choice | null; hold: Hold }) {
  useLocale();
  const [frame, size] = useSize<HTMLDivElement>();
  const plan = useMemo(() => planOf(doc), [doc]);
  const found = useMemo(() => inspect(plan), [plan]);
  const patches = useMemo(() => patchesOf(plan, sunAt(doc.sky, time).toward), [plan, doc.sky, time]);
  // On a phone lines on two sides have to do, so that the plan itself stays large.
  const measures = size && size.width < 560 ? "some" : "all";
  const scale = size ? scaleFor(plan, size.width, Number.POSITIVE_INFINITY, measures) : 0;
  const piece = plan.items.find((one) => chosen?.type === "item" && one.id === chosen.id) ?? plan.items.find((one) => one.kind === "Armchair");
  const [narrowest] = found.passages;

  const facts: [string, string][] = [
    [t("Floor"), area(plan.w * plan.d)],
    [t("Free to walk on"), area(found.free)],
    [t("Narrowest way"), narrowest ? cm(Math.round(narrowest.width)) : t("None")],
    ...(piece ? ([[nameOf(piece), cm(piece.w, piece.d, piece.h)]] as [string, string][]) : []),
  ];

  return (
    <section className="measured" aria-labelledby="measured-title">
      <div className="measured-words">
        <h2 id="measured-title">The same room, to the centimetre</h2>
        <p>Move a piece here and it moves in the picture above as well. The lines at the edge say how far it stands from every wall.</p>
        <dl className="title-block" data-user-content="">
          {facts.map(([term, value]) => (
            <div key={term}>
              <dt>{term}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="measured-plan" ref={frame} style={size ? undefined : { aspectRatio: `${plan.w} / ${plan.d}` }}>
        {scale > 0 && (
          <PlanDrawing
            plan={plan}
            scale={scale}
            patches={patches}
            choice={piece ? { type: "item", id: piece.id } : null}
            ways={found.passages.filter((one) => one.narrow)}
            measures={measures}
            title={t("Floor plan, {size} cm", { size: sizes(plan.w, plan.d) })}
            hold={hold}
          />
        )}
        <p className="plan-note">All measures in centimetres</p>
      </div>
    </section>
  );
}
