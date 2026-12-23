"use client";
// The plan, as large as its place allows.
import { useEffect } from "react";
import { around, type Measures, scaleFor } from "@/drawing/around";
import type { Hold } from "@/drawing/hold";
import { PlanDrawing } from "@/drawing/PlanDrawing";
import { roomSize } from "@/drawing/units";
import { t } from "@/i18n";
import { type Plan, wallDepth } from "@/room/plan";
import type { Patch } from "@/room/sun";
import type { Passage } from "@/room/walk";
import type { Stand } from "@/scene/camera";
import { useSize } from "@/scene/RoomPicture";
import { useLocale } from "@/use-locale";
import type { Locate } from "./RoomView";
import type { RoomState } from "./useRoom";

const least = 6;

type Props = { plan: Plan; patches: readonly Patch[]; room: Pick<RoomState, "choice" | "tape">; hold?: Hold; ways: readonly Passage[]; showWays: boolean; locate?: Locate; stand?: Stand | null; small?: boolean };

export function PlanView({ plan, patches, room, hold, ways, showWays, locate, stand, small = false }: Props) {
  useLocale();
  const [frame, size] = useSize<HTMLDivElement>();
  const [width, height] = size ? [size.width - size.free.left - size.free.right, size.height - size.free.top - size.free.bottom] : [0, 0];
  // On a phone lines on two sides have to do, so that the plan itself stays large.
  const measures: Measures = small ? "none" : size && (width < 520 || height < 330) ? "some" : "all";
  // The page arrives with a drawing of about the right size, before anything is measured.
  const scale = size ? scaleFor(plan, width, height, measures, least) : small ? 0.42 : 0.9;

  useEffect(() => {
    if (!locate || !size) return;
    locate.current = (x, y) => {
      const drawing = frame.current?.querySelector("svg")?.getBoundingClientRect();
      const box = frame.current?.getBoundingClientRect();
      if (!drawing || !box || x < box.left || y < box.top || x > box.right || y > box.bottom) return null;
      const { left, top } = around(plan, scale, measures, least);
      return [(x - drawing.left - left.margin) / scale - wallDepth, (y - drawing.top - top.margin) / scale - wallDepth];
    };
    return () => {
      locate.current = null;
    };
  }, [locate, plan, scale, measures, frame, size]);

  return (
    <div className={small ? "plan-view small" : "plan-view"} ref={frame}>
      <PlanDrawing
        plan={plan}
        scale={scale}
        margin={least}
        patches={patches}
        choice={room.choice}
        ways={small ? [] : showWays ? ways : ways.filter((one) => one.narrow)}
        tape={room.tape}
        labels={!small}
        measures={measures}
        title={t("Floor plan, {size}", { size: roomSize(plan.w, plan.d) })}
        hold={hold}
        stand={stand}
      />
    </div>
  );
}
