// How one looks into the room on the home page.
import type { Shell } from "@/room/plan";
import { type Camera, sectionCamera } from "@/scene/camera";

/** On wide screens the wall takes the upper part of the picture and the floor opens below it. */
export function heroCamera(room: Shell, width: number, height: number, tall: boolean): Camera {
  if (tall) {
    // On a phone one looks down into the room, so that there is floor to move things on.
    const scale = (width - 20) / (room.w + 28);
    const eye = 900;
    const top = 92;
    const base = top + scale * room.h;
    const horizon = base - scale * eye;
    // The front edge of the floor meets the lower edge of the picture, where the slab begins.
    const ratio = (height - horizon) / (base - horizon);
    return sectionCamera(room, { width, height, scale, base, eye, away: room.d / Math.max(0.2, ratio - 1) });
  }
  const share = 0.64;
  return sectionCamera(room, { width, height, scale: (height * share) / room.h, base: height * share, eye: room.h, away: room.d / (1 / share - 1) });
}
