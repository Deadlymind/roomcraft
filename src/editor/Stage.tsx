"use client";
// The large view with its tools, and what one can do with the piece that is selected.
import { ArrowDown, ArrowUp, Copy, DoorOpen, House, MoveHorizontal, PencilRuler, Rotate3d, RotateCcw, RotateCw, Ruler, Trash2, Undo, Redo } from "lucide-react";
import { nameOf } from "@/drawing/names";
import { cm } from "@/drawing/units";
import { t } from "@/i18n";
import type { Patch, Sun } from "@/room/sun";
import type { Passage } from "@/room/walk";
import { useLocale } from "@/use-locale";
import { Drop } from "./Drop";
import { Pick, Slider } from "./fields";
import { PlanView } from "./PlanView";
import { type Locate, RoomView } from "./RoomView";
import { type LookState, orbitBy, pitches, type View, zooms } from "./useLook";
import type { RoomState } from "./useRoom";

const icon = { size: 20, strokeWidth: 1.75, "aria-hidden": true } as const;

/** The angle of the view in numbers, for hands that can't drag and for eyes that want it exact. */
function LookSheet({ look }: { look: LookState }) {
  useLocale();
  const { orbit, setOrbit, stand, put } = look;
  return (
    <>
      {look.solid === "inside" && stand ? (
        <>
          <Slider label="Direction" value={Math.round(stand.turn)} min={0} max={359} unit="°" onChange={(turn) => put({ ...stand, turn })} />
          <Slider label="Up and down" value={Math.round(stand.tilt)} min={-55} max={55} unit="°" onChange={(tilt) => put({ ...stand, tilt })} />
        </>
      ) : (
        <>
          <Slider label="Round the room" value={Math.round(orbit.yaw)} min={-180} max={180} unit="°" onChange={(yaw) => setOrbit((before) => ({ ...before, yaw }))} />
          <Slider label="From above" value={Math.round(orbit.pitch)} min={pitches[0]} max={pitches[1]} unit="°" onChange={(pitch) => setOrbit((before) => orbitBy({ ...before, pitch }, 0, 0))} />
          <Slider label="Zoom" value={Math.round(orbit.zoom * 100)} min={zooms[0] * 100} max={zooms[1] * 100} unit="%" onChange={(zoom) => setOrbit((before) => ({ ...before, zoom: zoom / 100 }))} />
        </>
      )}
      <button type="button" className="btn" onClick={look.reset}>
        <RotateCcw {...icon} />
        <span>Reset view</span>
      </button>
    </>
  );
}

/** Steps for people who can't or don't want to drag and tap. */
function Steps({ look }: { look: LookState }) {
  useLocale();
  const step = (name: string, sign: React.ReactNode, run: () => void) => (
    <button type="button" className="icon-button" aria-label={name} title={name} onClick={run}>
      {sign}
    </button>
  );
  return (
    <div className="steps" dir="ltr">
      {step(t("Turn left"), <Undo {...icon} />, () => look.turnHead(-15, 0))}
      {step(t("Step forwards"), <ArrowUp {...icon} />, () => look.stride(35))}
      {step(t("Step back"), <ArrowDown {...icon} />, () => look.stride(-35))}
      {step(t("Turn right"), <Redo {...icon} />, () => look.turnHead(15, 0))}
    </div>
  );
}

type Props = { room: RoomState; look: LookState; sun: Sun; patches: readonly Patch[]; ways: readonly Passage[]; showWays: boolean; onWays: (on: boolean) => void; onMeasure: () => void; locate: Locate };

export function Stage({ room, look, sun, patches, ways, showWays, onWays, onMeasure, locate }: Props) {
  useLocale();
  const { plan, item, opening, tape, hold } = room;
  const { view } = look;
  const hint = tape
    ? t("Drag the two ends of the tape.")
    : view === "inside"
      ? t("Drag to look round. Tap the floor to walk there.")
      : view === "plan"
        ? t("Drag a piece, a door or a window. Pick one to see its measures.")
        : t("Drag a piece to move it. Drag beside it to turn the room.");
  return (
    <section className={`stage ${view}`} aria-label={t("Your room")}>
      {view === "plan" ? (
        <PlanView plan={plan} patches={patches} room={room} hold={hold} ways={ways} showWays={showWays} locate={locate} stand={look.solid === "inside" ? look.stand : null} />
      ) : (
        <RoomView plan={plan} sun={sun} look={look} room={room} hold={hold} ways={ways} showWays={showWays} locate={locate} label={t("Room with furniture to move")} />
      )}
      <div className="stage-top">
        <Pick<View>
          label="View"
          quiet
          className="views"
          value={view}
          options={[
            { value: "room", label: t("Room"), icon: <House {...icon} /> },
            { value: "plan", label: t("Plan"), icon: <PencilRuler {...icon} /> },
            { value: "inside", label: t("Walk in"), icon: <DoorOpen {...icon} /> },
          ]}
          onChange={look.show}
        />
        <div className="stage-tools">
          <button type="button" className="tool" aria-pressed={Boolean(tape)} onClick={onMeasure} title={t("Measure a distance on the floor")}>
            <Ruler {...icon} />
            <span>Measure</span>
          </button>
          <button type="button" className="tool" aria-pressed={showWays} onClick={() => onWays(!showWays)} title={t("Show how wide the ways between the furniture are")}>
            <MoveHorizontal {...icon} />
            <span>Walkways</span>
          </button>
          {view !== "plan" && (
            <Drop name={t("Angle")} icon={<Rotate3d {...icon} />} className="tool" sheetClass="look-sheet">
              {() => <LookSheet look={look} />}
            </Drop>
          )}
        </div>
      </div>
      {view === "inside" && <Steps look={look} />}
      <div className="stage-foot">
        {item || opening ? (
          <>
            <p data-user-content="">
              <strong>{item ? nameOf(item) : opening && t(opening.kind)}</strong>
              <span>{item ? cm(item.w, item.d, item.h) : opening && cm(opening.w, opening.h)}</span>
            </p>
            {item && (
              <>
                <button type="button" className="icon-button" onClick={room.turnIt} aria-label={t("Turn by 90°")} title={t("Turn by 90°")}>
                  <RotateCw {...icon} />
                </button>
                <button type="button" className="icon-button" onClick={room.duplicate} aria-label={t("Duplicate piece")} title={t("Duplicate piece")}>
                  <Copy {...icon} />
                </button>
              </>
            )}
            <button type="button" className="icon-button" onClick={room.remove} aria-label={item ? t("Remove piece") : t("Remove from the wall")} title={item ? t("Remove piece") : t("Remove from the wall")}>
              <Trash2 {...icon} />
            </button>
          </>
        ) : (
          <p className="stage-hint" data-user-content="">
            {hint}
          </p>
        )}
      </div>
    </section>
  );
}
