"use client";
// A plan as wide as its column.
import { scaleFor } from "@/drawing/around";
import { PlanDrawing } from "@/drawing/PlanDrawing";
import { roomSize } from "@/drawing/units";
import { t } from "@/i18n";
import { useSize } from "@/scene/RoomPicture";
import { useLocale } from "@/use-locale";

type Props = Omit<React.ComponentProps<typeof PlanDrawing>, "scale" | "margin" | "title"> & { /** The scale until the real width is known. */ first: number };

export function Figure({ plan, measures = "none", first, ...rest }: Props) {
  useLocale();
  const [frame, size] = useSize<HTMLDivElement>();
  return (
    <div className="guide-plan" ref={frame}>
      <PlanDrawing plan={plan} measures={measures} scale={size ? scaleFor(plan, size.width, Number.POSITIVE_INFINITY, measures) : first} title={t("Floor plan, {size}", { size: roomSize(plan.w, plan.d) })} {...rest} />
    </div>
  );
}
