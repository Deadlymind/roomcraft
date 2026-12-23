"use client";
// The widths of ways, written on the floor of a room in 3D.
import { way } from "@/drawing/units";
import type { Passage } from "@/room/walk";
import { useLocale } from "@/use-locale";
import type { Camera } from "./camera";
import { labelSpots } from "./outline";

export function WayLabels({ ways, camera }: { ways: readonly Passage[]; camera: Camera }) {
  useLocale();
  const texts = ways.map((one) => ({ way: one, text: way(one.width) }));
  return labelSpots(texts, camera).map(({ way: one, text, spot }) => (
    <span key={one.key} className={one.narrow ? "mark-label" : "mark-label wide"} style={{ left: spot[0], top: spot[1] }} data-user-content="">
      {text}
    </span>
  ));
}
