// What is wrong with a plan, in words.
import type { Choice } from "@/drawing/hold";
import { nameOf } from "@/drawing/names";
import { whole } from "@/drawing/units";
import { t } from "@/i18n";
import type { Check } from "@/room/checks";

export function sentenceOf(check: Check): string {
  const a = nameOf(check.a);
  if (check.kind === "overlap") return t("{a} and {b} are in the same place.", { a, b: nameOf(check.b) });
  if (check.kind === "door") return check.opening.kind === "Glass door" ? t("{piece} stands in the way of the glass door.", { piece: a }) : t("{piece} stands in the way of a door.", { piece: a });
  if (check.kind === "reach") return t("There is no way from the door to this piece: {piece}.", { piece: a });
  if (check.kind === "window") return t("{piece} stops a window from opening.", { piece: a });
  const { b, width } = check.passage;
  return typeof b === "string" ? t("Only {width} cm between {a} and the wall.", { width: whole(width), a }) : t("Only {width} cm between {a} and {b}.", { width: whole(width), a, b: nameOf(b) });
}

export const choiceOf = (check: Check): Choice => ({ type: "item", id: check.a.id });
