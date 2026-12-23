"use client";
// The piece, door or window that is selected, with everything about it that has a number.
import { Copy, RotateCw, Trash2 } from "lucide-react";
import { useMemo } from "react";
import { nameOf } from "@/drawing/names";
import { PieceSymbol } from "@/drawing/pieces";
import { clock, pieceSize, together } from "@/drawing/units";
import { t } from "@/i18n";
import { sunny, titleOf } from "@/room/catalog";
import { nameOfColor, paintsFor } from "@/room/colors";
import { changeItem, resizeItem } from "@/room/edit";
import { isWay, lengthOf, newSize, openingSize } from "@/room/openings";
import { fit, footprint, type Item, limits, type Opening, type OpeningKind, openingKinds, type Side } from "@/room/plan";
import type { Span } from "@/room/sun";
import { grid } from "@/settings";
import { useLocale } from "@/use-locale";
import { Colors, LengthField, Pick } from "./fields";
import type { RoomState } from "./useRoom";

const icon = { size: 20, strokeWidth: 1.75, "aria-hidden": true } as const;
/** "Table is in the sun from 9:00 to 10:20". */
const spansText = (spans: readonly Span[]): string => together(spans.map(([from, until]) => t("{from} to {until}", { from: clock(from), until: clock(until) })));

function Position({ item, room }: { item: Item; room: RoomState }) {
  useLocale();
  const { plan, edit } = room;
  const { w, d } = footprint(item);
  const move = (x: number, y: number) => edit((from) => changeItem(from, item.id, (one, place) => fit({ ...one, x, y }, place)), `move item ${item.id}`);
  const [right, below] = [plan.w - w - item.x, plan.d - d - item.y];
  return (
    <fieldset className="position">
      <legend>Distance to the walls</legend>
      <LengthField className="at-top" long quiet label="To the upper wall" value={item.y} min={0} max={plan.d - d} onChange={(value) => move(item.x, value)} />
      <LengthField className="at-left" long quiet label="To the left wall" value={item.x} min={0} max={plan.w - w} onChange={(value) => move(value, item.y)} />
      <span className="position-piece">
        <PieceSymbol item={item} most={92} />
      </span>
      <LengthField className="at-right" long quiet label="To the right wall" value={right} min={0} max={plan.w - w} onChange={(value) => move(plan.w - w - value, item.y)} />
      <LengthField className="at-bottom" long quiet label="To the lower wall" value={below} min={0} max={plan.d - d} onChange={(value) => move(item.x, plan.d - d - value)} />
    </fieldset>
  );
}

function ItemPanel({ item, room, spans, onSun }: { item: Item; room: RoomState; spans: readonly Span[]; onSun: () => void }) {
  useLocale();
  const { plan, edit } = room;
  const change = (next: (one: Item) => Item, label?: string) => edit((from) => changeItem(from, item.id, next), label && `${label} ${item.id}`);
  const size = (key: "w" | "d" | "h") => (value: number) => edit((from) => changeItem(from, item.id, (one, place) => resizeItem(one, place, { [key]: value })), `size ${item.id}`);
  const turned = item.angle % 180 !== 0;
  const colors = useMemo(() => paintsFor(item.kind), [item.kind]);
  return (
    <>
      <div className="numbers">
        <LengthField label="Width" value={item.w} min={limits.piece[0]} max={turned ? plan.d : plan.w} onChange={size("w")} />
        <LengthField label="Depth" value={item.d} min={limits.piece[0]} max={turned ? plan.w : plan.d} onChange={size("d")} />
        <LengthField label="Height" value={item.h} min={1} max={plan.h} onChange={size("h")} />
      </div>
      <Position item={item} room={room} />
      <div className="actions">
        <button type="button" className="btn" onClick={room.turnIt}>
          <RotateCw {...icon} />
          <span>Turn</span>
        </button>
        <button type="button" className="btn" onClick={room.duplicate}>
          <Copy {...icon} />
          <span>Duplicate</span>
        </button>
        <button type="button" className="btn" onClick={room.remove}>
          <Trash2 {...icon} />
          <span>Remove</span>
        </button>
      </div>
      <label className="field">
        <span>Name</span>
        <input
          type="text"
          data-field="name"
          value={item.name ?? ""}
          placeholder={t(titleOf(item.kind))}
          maxLength={limits.name}
          onChange={(event) => {
            const name = event.currentTarget.value;
            change(({ name: _, ...one }) => (name.trim() ? { ...one, name } : one), "name");
          }}
          data-user-content=""
        />
      </label>
      <Colors label={t("Colour: {name}", { name: t(nameOfColor(item.color)) })} value={item.color} colors={colors} onChange={(color) => change((one) => ({ ...one, color }), "color")} />
      {item.kind !== "Wall block" && (
        <label className="check">
          <input
            type="checkbox"
            checked={Boolean(item.have)}
            onChange={(event) => {
              const have = event.currentTarget.checked;
              change(({ have: _, ...one }) => (have ? { ...one, have } : one));
            }}
          />
          <span>I already have this</span>
        </label>
      )}
      {sunny(item.kind) && (
        <button type="button" className="sun-line" onClick={onSun} data-user-content="">
          <i aria-hidden="true" />
          <span>{spans.length ? t("In the sun from {times}", { times: spansText(spans) }) : t("No direct sun on this day")}</span>
        </button>
      )}
    </>
  );
}

const sideNames: Record<Side, string> = { top: "Upper wall", right: "Right wall", bottom: "Lower wall", left: "Left wall" };

function OpeningPanel({ opening, room }: { opening: Opening; room: RoomState }) {
  useLocale();
  const { plan } = room;
  const change = (next: Partial<Opening>, label?: string) => room.changeHole(opening.id, next, label);
  const long = lengthOf(plan, opening.side);
  const level = opening.side === "top" || opening.side === "bottom";
  const single = opening.kind === "Door" || (opening.kind === "Glass door" && opening.w <= 115) || (opening.kind === "Window" && opening.w < 108);
  return (
    <>
      <div className="numbers two">
        <label className="field">
          <span>Kind</span>
          <select value={opening.kind} onChange={(event) => {
            const kind = event.currentTarget.value as OpeningKind;
            const { w, ...size } = newSize(kind, grid());
            change({ kind, w: Math.min(w, long), ...size, swing: openingSize[kind].swing });
          }}>
            {openingKinds.map((kind) => (
              <option key={kind} value={kind}>
                {t(kind)}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Wall</span>
          <select value={opening.side} onChange={(event) => change({ side: event.currentTarget.value as Side })}>
            {(["top", "right", "bottom", "left"] as const).map((side) => (
              <option key={side} value={side}>
                {t(sideNames[side])}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="numbers">
        <LengthField label="Width" value={opening.w} min={40} max={long} onChange={(w) => change({ w }, "size")} />
        <LengthField label="Height" value={opening.h} min={30} max={plan.h} onChange={(h) => change({ h }, "size")} />
        <LengthField label="Above the floor" value={opening.sill} min={0} max={plan.h - opening.h} onChange={(sill) => change({ sill }, "size")} />
      </div>
      <div className="numbers two">
        <LengthField long label={level ? "To the left wall" : "To the upper wall"} value={opening.at} min={0} max={long - opening.w} onChange={(at) => change({ at }, "move")} />
        <LengthField long label={level ? "To the right wall" : "To the lower wall"} value={long - opening.w - opening.at} min={0} max={long - opening.w} onChange={(value) => change({ at: long - opening.w - value }, "move")} />
      </div>
      {opening.kind !== "Doorway" && (
        <Pick
          label="Opens"
          value={opening.swing}
          options={[
            { value: "in", label: t("Into the room") },
            { value: "out", label: t("Outwards") },
            { value: "none", label: isWay(opening.kind) ? t("Slides") : t("Doesn’t open") },
          ]}
          onChange={(swing) => change({ swing })}
        />
      )}
      {opening.swing !== "none" && single && (
        <Pick
          label="Hinges"
          value={opening.hinge}
          options={[
            { value: "start", label: level ? t("On the left") : t("At the top") },
            { value: "end", label: level ? t("On the right") : t("At the bottom") },
          ]}
          onChange={(hinge) => change({ hinge })}
        />
      )}
      <div className="actions">
        <button type="button" className="btn" onClick={room.remove}>
          <Trash2 {...icon} />
          <span>Remove from the wall</span>
        </button>
      </div>
    </>
  );
}

export function PiecePanel({ room, spans, onSun }: { room: RoomState; spans: readonly Span[]; onSun: () => void }) {
  useLocale();
  const { item, opening } = room;
  if (item)
    return (
      <>
        <h2 data-user-content="">{nameOf(item)}</h2>
        <ItemPanel key={item.id} item={item} room={room} spans={spans} onSun={onSun} />
      </>
    );
  if (opening)
    return (
      <>
        <h2 data-user-content="">{`${t(opening.kind)}, ${pieceSize(opening.w, opening.h)}`}</h2>
        <OpeningPanel key={`o${opening.id}`} opening={opening} room={room} />
      </>
    );
  return (
    <>
      <h2>Nothing is selected</h2>
      <p>Pick a piece, a door or a window in the room to change its size, its place and its colour.</p>
      <p>To add something, click it in the row of furniture or drag it into the room.</p>
    </>
  );
}
