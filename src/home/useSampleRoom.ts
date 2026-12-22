"use client";
// The room on the home page. The hero, the plan and the calendar all show and change this one.
import { useCallback, useMemo, useState } from "react";
import type { Choice, Hold } from "@/drawing/hold";
import { changeItem, changeOpening } from "@/room/edit";
import { dragOpening } from "@/room/openings";
import { type Doc, fit, settle, turn } from "@/room/plan";
import { sample } from "@/room/samples";

/** The lounge with plastered walls. */
export function homeRoom(): Doc {
  const doc = sample("Lounge");
  return { ...doc, shell: { ...doc.shell, wall: "#efd3c7" } };
}

export const arrows: Record<string, readonly [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

export function useSampleRoom() {
  const [doc, setDoc] = useState(homeRoom);
  const [chosen, setChosen] = useState<Choice | null>(null);
  const [touched, setTouched] = useState(false);

  const change = useCallback((next: (doc: Doc) => Doc) => {
    setTouched(true);
    setDoc(next);
  }, []);

  const hold = useMemo<Hold>(
    () => ({
      choose: setChosen,
      drag: (grip, x, y, from) => {
        if (grip.type === "item") change((now) => changeItem(now, grip.id, (item, room) => settle(item, room, x - from[0], y - from[1], true)));
        if (grip.type === "opening") change((now) => changeOpening(now, grip.id, (opening, room) => dragOpening(opening, room, [x, y], from[0])));
      },
      drop: () => undefined,
      key: (event, choice) => {
        if (event.key === "Escape") setChosen(null);
        const way = arrows[event.key];
        const { type, id } = choice;
        if (way) {
          event.preventDefault();
          const step = event.shiftKey ? 20 : 5;
          if (type === "item") change((now) => changeItem(now, id, (item, room) => fit({ ...item, x: item.x + way[0] * step, y: item.y + way[1] * step }, room)));
          else change((now) => changeOpening(now, id, (opening) => ({ ...opening, at: opening.at + (way[0] || way[1]) * step })));
        } else if (type === "item" && event.key.toLowerCase() === "r" && !event.ctrlKey && !event.metaKey) change((now) => changeItem(now, id, turn));
      },
    }),
    [change],
  );
  return { doc, chosen, touched, hold };
}
