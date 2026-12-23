"use client";
// Everything that leaves the editor: PDF, picture, 3D model, shopping list, room file and link.
import { useTheme } from "next-themes";
import { useEffect, useRef, useState } from "react";
import { nameOf } from "@/drawing/names";
import { area, bare, calendarDay, clock, length, roomSize, scaleText, sizes, span, whole } from "@/drawing/units";
import { locale, t } from "@/i18n";
import { copy, fileName, save, toast } from "@/kit";
import { nameOfColor } from "@/room/colors";
import { type Saved, roomFile } from "@/room/doc";
import { toHash } from "@/room/link";
import { csv, listOf, separatorFor } from "@/room/list";
import { cityOf } from "@/room/places";
import { patchesOf, sunAt } from "@/room/sun";
import { freeFloor } from "@/room/walk";
import { orbitCamera } from "@/scene/camera";
import { shellColors } from "@/scene/painter";
import { colorsFor } from "@/scene/theme";
import { paper, unit } from "@/settings";
import { cameraOf } from "./RoomView";
import type { LookState } from "./useLook";
import type { RoomState } from "./useRoom";

/** The ground of the page, which pictures of the room stand on. */
const grounds = { light: "#eed2c7", dark: "#14231f" } as const;

/** An address for other people. It names this design, because the classic one can't read what it carries. */
const addressOf = async (saved: Saved): Promise<string> => `${window.location.origin}/editor/?look=new#${await toHash(saved)}`;

/** What stands above a column of numbers. Inches have their sign behind every number, except where a program reads them. */
const withUnit = (name: string, everywhere = false): string => (unit() === "cm" ? t("{name} (cm)", { name }) : everywhere ? t("{name} (inches)", { name }) : name);

export type Files = ReturnType<typeof useFiles>;

export function useFiles({ doc, plan, time }: Pick<RoomState, "doc" | "plan" | "time">, look: LookState) {
  const dark = useTheme().resolvedTheme === "dark";
  /** The file that is being made, so that a second click doesn't make it again. */
  const [busy, setBusy] = useState<"pdf" | "picture" | "model" | null>(null);
  const title = doc.title || t("Room");
  const sun = sunAt(doc.sky, time);

  const run = async (what: NonNullable<typeof busy>, make: () => Promise<Blob>, ending: string) => {
    if (busy) return;
    setBusy(what);
    try {
      save(await make(), fileName(title, ending));
    } catch (error) {
      console.error(error);
      toast.error(t("The file could not be made."), { description: t("Reload the page and try again. Your room is kept.") });
    } finally {
      setBusy(null);
    }
  };

  const makePdf = async (): Promise<Blob> => {
    const [{ pdf }, { planSheet }, { roomPicture }] = await Promise.all([import("@/export/pdf"), import("@/export/sheet"), import("@/export/picture")]);
    const patches = patchesOf(plan, sun.toward);
    const when = [calendarDay(doc.sky.day), clock(time), cityOf(doc.sky.place)].filter(Boolean).join(", ");
    const size = { width: 1920, height: 1080 };
    const image = await roomPicture((width, height) => ({ camera: orbitCamera(plan, look.orbit, width, height), picture: { plan, sun, colors: shellColors } }), size, grounds.light, "image/jpeg");
    return pdf({
      lang: locale(),
      title,
      paper: paper(),
      unit: unit(),
      facts: [t("Room of {size}, {height} high", { size: roomSize(plan.w, plan.d), height: length(plan.h) }), t("{floor} of floor, {free} of it free to walk on", { floor: area(plan.w * plan.d), free: area(freeFloor(plan)) }), t("Sunlight drawn for {when}", { when })].slice(0, sun.altitude > 0 ? 3 : 2),
      scaleText: (scale) => t("Scale {scale} when printed at full size", { scale: scaleText(scale) }),
      barText: span,
      north: { turn: doc.sky.north, letter: t("N") },
      heads: { name: t("Piece"), count: t("Count"), size: withUnit(`${t("Width")} × ${t("Depth")} × ${t("Height")}`) },
      rows: listOf(plan.items).map((row, index) => ({ number: whole(index + 1), name: nameOf(row), count: whole(row.ids.length), size: sizes(row.w, row.d, row.h) })),
      empty: t("No pieces in this room"),
      wide: plan.w,
      sheet: (point) => planSheet(plan, { unit: point, patches, numbers: true }),
      view: image && { image, ...size, text: when },
    });
  };

  /** What is on the stage right now, as a picture. */
  const makePicture = async (): Promise<Blob> => {
    const [{ planSheet }, { sheetPicture, roomPicture }] = await Promise.all([import("@/export/sheet"), import("@/export/picture")]);
    const drawing = () => {
      // About 3000 pixels on the longer side, with letters that can be read there.
      const scale = 3000 / (Math.max(plan.w, plan.d) + 160);
      return sheetPicture(planSheet(plan, { unit: 2.6 / scale, patches: patchesOf(plan, sun.toward) }), scale, "#ffffff");
    };
    if (look.view === "plan") return drawing();
    return (await roomPicture((width, height) => ({ camera: cameraOf(plan, look, width, height), picture: { plan, sun, colors: colorsFor(dark) } }), { width: 2400, height: 1500 }, dark ? grounds.dark : grounds.light)) ?? drawing();
  };

  const makeModel = async (): Promise<Blob> => {
    const { glb } = await import("@/export/glb");
    return new Blob([glb(plan, title, shellColors)], { type: "model/gltf-binary" });
  };

  const list = () => {
    const head = [t("Piece"), t("Count"), ...[t("Width"), t("Depth"), t("Height")].map((name) => withUnit(name, true)), t("Colour"), t("Already there")];
    const rows = listOf(plan.items).map((row) => [nameOf(row), row.ids.length, bare(row.w), bare(row.d), bare(row.h), t(nameOfColor(row.color)), row.have ? t("yes") : t("no")]);
    save(new Blob([csv([head, ...rows], separatorFor(locale()))], { type: "text/csv" }), fileName(title, "csv"));
  };

  // Some browsers only allow copying right in the click, so the address is made as soon as the room stands still.
  const known = useRef<(Saved & { address: string }) | null>(null);
  useEffect(() => {
    let active = true;
    const wait = setTimeout(() => {
      addressOf({ doc, time })
        .then((address) => {
          if (active) known.current = { doc, time, address };
        })
        .catch(() => undefined);
    }, 400);
    return () => {
      active = false;
      clearTimeout(wait);
    };
  }, [doc, time]);
  const link = async () => {
    const ready = known.current;
    const address = ready?.doc === doc && ready.time === time ? ready.address : await addressOf({ doc, time });
    await copy(address, t("Copied the link. The whole room is in the address."));
  };

  return {
    title,
    busy,
    pdf: () => run("pdf", makePdf, "pdf"),
    picture: () => run("picture", makePicture, "png"),
    model: () => run("model", makeModel, "glb"),
    list,
    room: () => save(roomFile({ doc, time }), fileName(title, "room.json")),
    link: () => void link(),
    /** For other apps, which ask for the file once they are open. */
    toSend: { like: { name: fileName(title, "glb"), type: "model/gltf-binary" }, make: async () => [new File([await makeModel()], fileName(title, "glb"), { type: "model/gltf-binary" })] },
  };
}
