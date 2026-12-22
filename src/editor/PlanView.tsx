"use client";
// The plan, as large as its place allows.
import { useEffect } from "react";
import type { Hold } from "@/drawing/hold";
import { PlanDrawing } from "@/drawing/PlanDrawing";
import { sizes } from "@/drawing/units";
import { t } from "@/i18n";
import { type Plan, wallDepth } from "@/room/plan";
import type { Patch } from "@/room/sun";
import type { Passage } from "@/room/walk";
import type { Stand } from "@/scene/camera";
import { useSize } from "@/scene/RoomPicture";
import { useLocale } from "@/use-locale";
import type { Locate } from "./RoomView";
import type { RoomState } from "./useRoom";

type Props = { plan: Plan; patches: readonly Patch[]; room: Pick<RoomState, "choice" | "tape">; hold?: Hold; ways: readonly Passage[]; showWays: boolean; locate?: Locate; stand?: Stand | null; small?: boolean };

export function PlanView({ plan, patches, room, hold, ways, showWays, locate, stand, small = false }: Props) {
  useLocale();
  const [frame, size] = useSize<HTMLDivElement>();
  const margin = small ? 8 : 58;
  // The page arrives with a drawing of about the right size, before anything is measured.
  const scale = size ? Math.max(0.05, Math.min((size.width - margin * 2) / (plan.w + 2 * wallDepth), (size.height - margin * 2) / (plan.d + 2 * wallDepth))) : small ? 0.44 : 0.9;

  useEffect(() => {
    if (!locate || !size) return;
    locate.current = (x, y) => {
      const drawing = frame.current?.querySelector("svg")?.getBoundingClientRect();
      const box = frame.current?.getBoundingClientRect();
      if (!drawing || !box || x < box.left || y < box.top || x > box.right || y > box.bottom) return null;
      const edge = margin + wallDepth * scale;
      return [(x - drawing.left - edge) / scale, (y - drawing.top - edge) / scale];
    };
    return () => {
      locate.current = null;
    };
  }, [locate, scale, margin, frame, size]);

  return (
    <div className={small ? "plan-view small" : "plan-view"} ref={frame}>
      <PlanDrawing
        plan={plan}
        scale={scale}
        margin={margin}
        patches={patches}
        choice={room.choice}
        ways={small ? [] : showWays ? ways : ways.filter((one) => one.narrow)}
        tape={room.tape}
        labels={!small}
        measures={!small}
        title={t("Floor plan, {size} cm", { size: sizes(plan.w, plan.d) })}
        hold={hold}
        stand={stand}
      />
    </div>
  );
}
