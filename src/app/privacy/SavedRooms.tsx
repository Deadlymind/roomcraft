"use client";
// The rooms that are kept in this browser, read from where they are kept, and a button that clears them.
import { Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { scaleFor } from "@/drawing/around";
import { PlanDrawing } from "@/drawing/PlanDrawing";
import { dayAndTime, sizes } from "@/drawing/units";
import { clearRooms, current, draftKey, type Kept, shelf } from "@/editor/shelf";
import { t } from "@/i18n";
import { planOf } from "@/room/plan";
import { useLocale } from "@/use-locale";

function Row({ one: { at, saved }, inEditor }: { one: Kept; inEditor: boolean }) {
  useLocale();
  const plan = planOf(saved.doc);
  return (
    <li>
      <span className="saved-plan">
        <PlanDrawing plan={plan} scale={scaleFor(plan, 92, 66, "none")} labels={false} title={t("Floor plan, {size} cm", { size: sizes(plan.w, plan.d) })} />
      </span>
      <span data-user-content="">
        <strong>{saved.doc.title || t("Room without a name")}</strong>
        <span>{inEditor ? t("In the editor, last changed {when}", { when: dayAndTime(at) }) : t("Last changed {when}", { when: dayAndTime(at) })}</span>
      </span>
    </li>
  );
}

export function SavedRooms() {
  useLocale();
  const [rooms, setRooms] = useState<Kept[] | null>(null);
  const [refused, setRefused] = useState(false);
  /** Puts back what was cleared a moment ago. */
  const [back, setBack] = useState<(() => Promise<void>) | null>(null);

  const load = useCallback(async () => {
    try {
      const [now, others] = await Promise.all([current(), shelf()]);
      setRooms(now ? [now, ...others] : others);
    } catch {
      setRefused(true);
      setRooms([]);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const clear = async () => {
    const restore = await clearRooms();
    setBack(() => restore);
    await load();
  };
  const undo = async () => {
    await back?.();
    setBack(null);
    await load();
  };

  return (
    <div className="saved">
      {rooms && rooms.length > 0 && (
        <ul>
          {rooms.map((one) => (
            <Row key={one.id} one={one} inEditor={one.id === draftKey} />
          ))}
        </ul>
      )}
      <div className="saved-line">
        <button type="button" className="btn" onClick={() => void clear()} disabled={!rooms?.length} aria-describedby="saved-state">
          <Trash2 size={20} strokeWidth={1.75} aria-hidden="true" />
          <span>Clear saved work</span>
        </button>
        <p id="saved-state" role="status" data-user-content="">
          {refused ? t("This browser doesn’t allow storing anything here, so there is nothing to clear.") : back ? t("Your rooms are gone from this browser.") : rooms && !rooms.length ? t("No room is kept here at the moment.") : ""}
          {back && (
            <button type="button" onClick={() => void undo()}>
              {t("Undo")}
            </button>
          )}
        </p>
      </div>
    </div>
  );
}
