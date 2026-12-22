"use client";
// A room with a corner missing, as one draws it in the editor.
import { PlanDrawing } from "@/drawing/PlanDrawing";
import { t } from "@/i18n";
import { type Plan, piece } from "@/room/plan";
import { useLocale } from "@/use-locale";

const plan: Plan = {
  w: 470,
  d: 390,
  h: 260,
  floor: "#d9a878",
  pattern: "boards",
  wall: "#f9efea",
  openings: [
    { id: 1, kind: "Window", side: "top", at: 40, w: 160, h: 130, sill: 90, hinge: "start", swing: "in" },
    { id: 2, kind: "Door", side: "bottom", at: 170, w: 85, h: 205, sill: 0, hinge: "end", swing: "in" },
  ],
  items: [piece("Wall block", 1, 280, 230, 0, { w: 190, d: 160 }), piece("Bed", 2, 265, 35, 90), piece("Desk", 3, 0, 60, 270), piece("Chair", 4, 52, 107, 90), piece("Shelf", 5, 0, 358, 180)],
};

export function Corner() {
  useLocale();
  return <PlanDrawing plan={plan} scale={0.8} title={t("Floor plan of a room with a corner missing")} />;
}
