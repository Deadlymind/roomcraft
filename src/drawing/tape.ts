// What turns the two ends of the measuring tape into buttons that the arrow keys move.
import { t } from "@/i18n";
import { near } from "@/room/measure";
import { grid } from "@/settings";
import type { Hold, Tape } from "./hold";

const ways: Record<string, readonly [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

/** What the tape says: nobody reads it finer than a centimetre or half an inch. */
export const tapeLength = ({ a, b }: Tape): number => near(Math.hypot(b[0] - a[0], b[1] - a[1]), grid().fine);

export function tapeButton(tape: Tape, end: "a" | "b", hold: Hold | undefined) {
  if (!hold?.key) return {};
  return {
    role: "button",
    tabIndex: 0,
    "aria-label": end === "a" ? t("Start of the measuring tape") : t("End of the measuring tape"),
    onKeyDown: (event: React.KeyboardEvent) => {
      const way = ways[event.key];
      if (!way) return;
      event.preventDefault();
      event.stopPropagation();
      const step = event.shiftKey ? grid().leap : grid().step;
      hold.drag({ type: "tape", end }, tape[end][0] + way[0] * step, tape[end][1] + way[1] * step, [0, 0]);
    },
  };
}
