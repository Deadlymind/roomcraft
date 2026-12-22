"use client";
// The room on the home page. The hero, the plan and the calendar all show and change this one.
import { useCallback, useMemo, useState } from "react";
import type { Doc, Item } from "@/room/plan";
import { fit, planOf, settle, turn } from "@/room/plan";
import { sample } from "@/room/samples";
import type { Hold } from "@/scene/Handles";

export type RoomHold = Hold;

/** The lounge with plastered walls. */
export function homeRoom(): Doc {
  const doc = sample("Lounge");
  return { ...doc, shell: { ...doc.shell, wall: "#efd3c7" } };
}

const arrows: Record<string, readonly [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

export function useSampleRoom() {
  const [doc, setDoc] = useState(homeRoom);
  const [chosen, setChosen] = useState<number | null>(null);
  const [touched, setTouched] = useState(false);

  const change = useCallback((id: number, next: (item: Item, room: ReturnType<typeof planOf>) => Item) => {
    setTouched(true);
    setDoc((before) => {
      const plan = planOf(before);
      return { ...before, layouts: [plan.items.map((one) => (one.id === id ? next(one, plan) : one))] };
    });
  }, []);

  const hold = useMemo<RoomHold>(
    () => ({
      choose: setChosen,
      drag: (id, x, y) => change(id, (item, room) => settle(item, room, x, y, true)),
      drop: () => undefined,
      key: (event, id) => {
        const way = arrows[event.key];
        if (way) {
          event.preventDefault();
          const step = event.shiftKey ? 20 : 5;
          change(id, (item, room) => fit({ ...item, x: item.x + way[0] * step, y: item.y + way[1] * step }, room));
        } else if (event.key === "r" || event.key === "R") change(id, (item, room) => turn(item, room));
        else if (event.key === "Escape") setChosen(null);
      },
    }),
    [change],
  );
  return { doc, chosen, touched, hold };
}
