"use client";
// What is in the room and what still has to be bought.
import { ShoppingBasket } from "lucide-react";
import { nameOf } from "@/drawing/names";
import { Silhouette } from "@/drawing/pieces";
import { pieceSize, whole } from "@/drawing/units";
import { plural, t } from "@/i18n";
import { withItems } from "@/room/edit";
import { listOf } from "@/room/list";
import { planOf } from "@/room/plan";
import { useLocale } from "@/use-locale";
import type { RoomState } from "./useRoom";

export function ListPanel({ room, onDownload }: { room: RoomState; onDownload: () => void }) {
  useLocale();
  const { plan, edit, choice } = room;
  const rows = listOf(plan.items);
  const missing = rows.reduce((sum, row) => sum + (row.have ? 0 : row.ids.length), 0);
  const own = (ids: readonly number[], have: boolean) =>
    edit((from) =>
      withItems(
        from,
        planOf(from).items.map((one) => {
          if (!ids.includes(one.id)) return one;
          const { have: _, ...rest } = one;
          return have ? { ...rest, have } : rest;
        }),
      ),
    );
  return (
    <>
      <h2 data-user-content="">{missing ? plural(missing, "{count} piece to buy", "{count} pieces to buy") : rows.length ? t("Nothing left to buy") : t("No pieces in this room")}</h2>
      {rows.length === 0 && <p>Whatever you put into the room is listed here with its size.</p>}
      <ul className="list">
        {rows.map((row) => (
          <li key={row.ids.join("-")} className={choice?.type === "item" && row.ids.includes(choice.id) ? "chosen" : ""}>
            <button type="button" className="list-piece" onClick={() => room.choose({ type: "item", id: row.ids[0] })} data-user-content="">
              <span className="list-picture">
                <Silhouette kind={row.kind} color={row.color} size={[row.w, row.d, row.h]} scale={Math.min(44 / row.w, 40 / row.h, 0.4)} />
              </span>
              <span>
                <strong>{row.ids.length > 1 ? t("{count} × {name}", { count: whole(row.ids.length), name: nameOf(row) }) : nameOf(row)}</strong>
                <span>{pieceSize(row.w, row.d, row.h)}</span>
              </span>
            </button>
            <label className="check">
              <input type="checkbox" checked={row.have} onChange={(event) => own(row.ids, event.currentTarget.checked)} aria-label={t("I already have this: {name}", { name: nameOf(row) })} />
              <span>Have it</span>
            </label>
          </li>
        ))}
      </ul>
      {rows.length > 0 && (
        <button type="button" className="btn" onClick={onDownload}>
          <ShoppingBasket size={20} strokeWidth={1.75} aria-hidden="true" />
          <span>Download shopping list</span>
        </button>
      )}
    </>
  );
}
