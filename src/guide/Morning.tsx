"use client";
// The same bedroom four times on one morning, and where the light is by then.
import { useTheme } from "next-themes";
import { useMemo } from "react";
import { clock } from "@/drawing/units";
import { dayOf, patchesOf, sunAt } from "@/room/sun";
import { orbitCamera } from "@/scene/camera";
import type { Picture } from "@/scene/painter";
import { RoomPicture, useSize } from "@/scene/RoomPicture";
import { colorsFor } from "@/scene/theme";
import { useLocale } from "@/use-locale";
import { bedroom, roomNow } from "./bedroom";
import { Figure } from "./Figure";

const midsummer = { ...bedroom.sky, day: dayOf(6, 21) };
const hours = [
  [450, "The armchair has it first."],
  [510, "Then it crosses the floor."],
  [570, "Later it lies on the bed."],
  [660, "Before noon it draws back to the window."],
] as const;

function Hour({ time }: { time: number }) {
  useLocale();
  const room = roomNow();
  const [frame, size] = useSize<HTMLDivElement>();
  const dark = useTheme().resolvedTheme === "dark";
  const sun = useMemo(() => sunAt(midsummer, time), [time]);
  const patches = useMemo(() => patchesOf(room, sun.toward), [room, sun]);
  const picture = useMemo<Picture | null>(() => size && { plan: room, camera: orbitCamera(room, { yaw: -25, pitch: 44, zoom: 1 }, size.width, size.height, 0.005), sun, colors: colorsFor(dark) }, [room, size, sun, dark]);
  return (
    <div className="morning-room" ref={frame}>
      {/* It gives way to the picture, or stays where the browser can't draw one. */}
      <Figure plan={room} first={0.6} labels={false} patches={patches} />
      <RoomPicture picture={picture} />
    </div>
  );
}

export function Morning() {
  useLocale();
  return (
    <section className="morning" aria-labelledby="morning-title">
      <div className="morning-words">
        <h2 id="morning-title">Follow the sun</h2>
        <p>Turn the ring with the N until it matches your room, then choose the nearest city and a day. From then on the light falls where it would really fall at that hour. This is the 21st of June.</p>
      </div>
      <ol className="morning-hours">
        {hours.map(([time, where]) => (
          <li key={time}>
            <Hour time={time} />
            <strong data-user-content="">{clock(time)}</strong>
            <p>{where}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
