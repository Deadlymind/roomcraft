"use client";
// The widths of ways, written on the floor of a room in 3D.
import { whole } from "@/drawing/units";
import { t } from "@/i18n";
import type { Passage } from "@/room/walk";
import { useLocale } from "@/use-locale";
import type { Camera } from "./camera";
import { labelSpot } from "./outline";

export function WayLabels({ ways, camera }: { ways: readonly Passage[]; camera: Camera }) {
  useLocale();
  return ways.map((one) => {
    const spot = labelSpot(one, camera);
    if (!spot) return null;
    return (
      <span key={one.key} className={one.narrow ? "mark-label" : "mark-label wide"} style={{ left: spot[0], top: spot[1] }} data-user-content="">
        {t("{size} cm", { size: whole(one.width) })}
      </span>
    );
  });
}
