"use client";
// The empty room: how large it is, what it is made of, and where its doors and windows are.
import { t } from "@/i18n";
import { area, length, pieceSize } from "@/drawing/units";
import { floors, nameOfColor, walls } from "@/room/colors";
import { limits, type OpeningKind, openingKinds, type Pattern, patterns, type Side } from "@/room/plan";
import { choose, grid, type Unit, unit } from "@/settings";
import { useLocale } from "@/use-locale";
import { Colors, LengthSlider, Pick } from "./fields";
import { Layouts } from "./Toolbar";
import type { RoomState } from "./useRoom";

const patternNames: Record<Pattern, string> = { herringbone: "Herringbone", boards: "Boards", tiles: "Tiles", plain: "Plain" };
const patternPaths: Record<Pattern, string> = {
  herringbone: "M-4 16L10 2M6 26L20 12M0 6L10 16M10 2L24 16M20 12L34 26M20 -8L34 6M24 16L38 2M30 6L44 20M34 26L48 12",
  boards: "M0 7H44M0 14H44M0 21H44M12 0V7M30 7V14M8 14V21M26 21V28M36 0V7",
  tiles: "M0 9.3H44M0 18.6H44M11 0V28M22 0V28M33 0V28",
  plain: "",
};
const sideNames: Record<Side, string> = { top: "Upper wall", right: "Right wall", bottom: "Lower wall", left: "Left wall" };

type Props = { room: RoomState; comparing: boolean; onCompare: (on: boolean) => void; /** A door or a window was picked, whose panel is another one. */ onOpening: () => void };

export function RoomPanel({ room, comparing, onCompare, onOpening }: Props) {
  useLocale();
  const { doc, plan, edit } = room;
  const { shell } = doc;
  const size = (key: "w" | "d" | "h") => (value: number) => room.resize({ [key]: value });
  const paint = (change: Partial<typeof shell>, label?: string) => edit((from) => ({ ...from, shell: { ...from.shell, ...change } }), label);
  return (
    <>
      <h2 data-user-content="">{t("Room, {area}", { area: area(plan.w * plan.d) })}</h2>
      <LengthSlider label="Width" value={shell.w} min={limits.side[0]} max={limits.side[1]} onChange={size("w")} />
      <LengthSlider label="Depth" value={shell.d} min={limits.side[0]} max={limits.side[1]} onChange={size("d")} />
      <LengthSlider label="Height" value={shell.h} min={limits.height[0]} max={limits.height[1]} onChange={size("h")} />
      <Pick<Unit>
        label="Measures"
        value={unit()}
        options={[
          { value: "cm", label: t("Centimetres") },
          { value: "in", label: t("Feet and inches") },
        ]}
        onChange={(next) => choose({ unit: next })}
      />
      <Pick<Pattern>
        label="Floor"
        className="swatches"
        value={shell.pattern}
        options={patterns.map((one) => ({
          value: one,
          label: t(patternNames[one]),
          icon: (
            <svg width="44" height="28" viewBox="0 0 44 28" aria-hidden="true">
              <rect width="44" height="28" fill={shell.floor} />
              <path d={patternPaths[one]} />
            </svg>
          ),
        }))}
        onChange={(pattern) => paint({ pattern })}
      />
      <Colors label={t("Floor colour: {name}", { name: t(nameOfColor(shell.floor)) })} value={shell.floor} colors={floors} onChange={(floor) => paint({ floor }, "floor")} />
      <Colors label={t("Wall colour: {name}", { name: t(nameOfColor(shell.wall)) })} value={shell.wall} colors={walls} onChange={(wall) => paint({ wall }, "wall")} />
      <section className="holes" aria-labelledby="holes-title">
        <h3 id="holes-title">Doors and windows</h3>
        <ul>
          {shell.openings.map((one) => (
            <li key={one.id}>
              <button
                type="button"
                onClick={() => {
                  room.choose({ type: "opening", id: one.id });
                  onOpening();
                }}
                data-user-content=""
              >
                <strong>{t(one.kind)}</strong>
                <span>{`${t(sideNames[one.side])}, ${pieceSize(one.w, one.h)}`}</span>
              </button>
            </li>
          ))}
        </ul>
        {shell.openings.length === 0 && <p>This room has none yet, so no daylight comes in and nobody gets out.</p>}
        <label className="field">
          <span>Add to a wall</span>
          <select
            value=""
            onChange={(event) => {
              const kind = event.currentTarget.value as OpeningKind;
              if (kind && room.addHole(kind)) onOpening();
            }}
          >
            <option value="">{t("Choose a door or a window")}</option>
            {openingKinds.map((kind) => (
              <option key={kind} value={kind}>
                {t(kind)}
              </option>
            ))}
          </select>
        </label>
      </section>
      <label className="check">
        <input type="checkbox" checked={room.snap} onChange={(event) => room.setSnap(event.currentTarget.checked)} />
        <span data-user-content="">{t("Pull dragged pieces to walls, neighbours and steps of {step}", { step: length(grid().pull) })}</span>
      </label>
      <div className="phone-only">
        <Layouts room={room} comparing={comparing} onCompare={onCompare} />
      </div>
    </>
  );
}
