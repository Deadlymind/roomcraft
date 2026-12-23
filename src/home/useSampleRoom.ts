"use client";
// The room on the home page. The hero, the plan and the calendar all show and change this one.
import { useCallback, useMemo, useState } from "react";
import type { Choice, Hold } from "@/drawing/hold";
import { changeItem, changeOpening } from "@/room/edit";
import { dragOpening } from "@/room/openings";
import { type Grid, metric } from "@/room/measure";
import { type Doc, fit, settle, turn } from "@/room/plan";
import { plaster, sample } from "@/room/samples";
import { grid } from "@/settings";
import { useLocale } from "@/use-locale";

/** The lounge with plastered walls. */
export function homeRoom(ruler: Grid = metric): Doc {
  const doc = sample("Lounge", undefined, "Lounge", ruler);
  return { ...doc, shell: { ...doc.shell, wall: plaster } };
}

export const arrows: Record<string, readonly [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

export function useSampleRoom() {
  useLocale();
  const ruler = grid();
  const first = useMemo(() => homeRoom(ruler), [ruler]);
  /** The room once somebody has changed it. */
  const [own, setOwn] = useState<Doc | null>(null);
  const [chosen, setChosen] = useState<Choice | null>(null);
  const change = useCallback((next: (doc: Doc) => Doc) => setOwn((before) => next(before ?? first)), [first]);

  const hold = useMemo<Hold>(
    () => ({
      choose: setChosen,
      drag: (grip, x, y, from) => {
        if (grip.type === "item") change((now) => changeItem(now, grip.id, (item, room) => settle(item, room, x - from[0], y - from[1], true, ruler)));
        if (grip.type === "opening") change((now) => changeOpening(now, grip.id, (opening, room) => dragOpening(opening, room, [x, y], from[0], ruler)));
      },
      drop: () => undefined,
      key: (event, choice) => {
        if (event.key === "Escape") setChosen(null);
        const way = arrows[event.key];
        const { type, id } = choice;
        if (way) {
          event.preventDefault();
          const step = ruler.pull * (event.shiftKey ? 4 : 1);
          if (type === "item") change((now) => changeItem(now, id, (item, room) => fit({ ...item, x: item.x + way[0] * step, y: item.y + way[1] * step }, room)));
          else change((now) => changeOpening(now, id, (opening) => ({ ...opening, at: opening.at + (way[0] || way[1]) * step })));
        } else if (type === "item" && event.key.toLowerCase() === "r" && !event.ctrlKey && !event.metaKey) change((now) => changeItem(now, id, turn));
      },
    }),
    [change, ruler],
  );
  return { doc: own ?? first, chosen, touched: own !== null, hold };
}
