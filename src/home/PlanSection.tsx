"use client";
// The room of the hero once more, this time as the drawing one would take to the furniture shop.
import { useMemo } from "react";
import { type Grip, nameOf, PlanDrawing } from "@/drawing/PlanDrawing";
import { area, cm, sizes } from "@/drawing/units";
import { t } from "@/i18n";
import { inspect } from "@/room/checks";
import type { Point } from "@/room/geometry";
import { type Doc, planOf } from "@/room/plan";
import { patchesOf, sunAt } from "@/room/sun";
import { useSize } from "@/scene/RoomPicture";
import { useLocale } from "@/use-locale";
import type { RoomHold } from "./useSampleRoom";

export function PlanSection({ doc, time, chosen, hold }: { doc: Doc; time: number; chosen: number | null; hold: RoomHold }) {
  useLocale();
  const [frame, size] = useSize<HTMLDivElement>();
  const plan = useMemo(() => planOf(doc), [doc]);
  const found = useMemo(() => inspect(plan), [plan]);
  const patches = useMemo(() => patchesOf(plan, sunAt(doc.sky, time).toward), [plan, doc.sky, time]);
  const margin = size && size.width < 560 ? 44 : 58;
  const scale = size ? (size.width - margin * 2) / (plan.w + 28) : 0;
  const piece = plan.items.find((one) => one.id === chosen) ?? plan.items.find((one) => one.kind === "Armchair");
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
            margin={margin}
            patches={patches}
            choice={piece ? { type: "item", id: piece.id } : null}
            ways={found.passages.filter((one) => one.narrow)}
            measures
            title={t("Floor plan, {size} cm", { size: sizes(plan.w, plan.d) })}
            hold={{
              choose: (choice) => hold.choose(choice?.type === "item" ? choice.id : null),
              drag: (grip: Grip, x: number, y: number, from: Point) => {
                if (grip.type === "item") hold.drag(grip.id, x - from[0], y - from[1]);
              },
              drop: () => undefined,
              key: (event, choice) => {
                if (choice.type === "item") hold.key?.(event, choice.id);
              },
            }}
          />
        )}
        <p className="plan-note">All measures in centimetres</p>
      </div>
    </section>
  );
}
