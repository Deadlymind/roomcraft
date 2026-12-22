"use client";
// What is in the way in this room. The first thing is always written out.
import { Check, TriangleAlert } from "lucide-react";
import type { Choice } from "@/drawing/hold";
import { whole } from "@/drawing/units";
import { plural, t } from "@/i18n";
import type { Findings } from "@/room/checks";
import { useLocale } from "@/use-locale";
import { choiceOf, sentenceOf } from "./checks";
import { Drop } from "./Drop";

export function Note({ found, onChoose }: { found: Findings; onChoose: (choice: Choice) => void }) {
  useLocale();
  const { checks, passages } = found;
  const [first, ...more] = checks;
  if (!first) {
    const [narrowest] = passages;
    return (
      <p className="note fine" data-user-content="">
        <Check size={19} strokeWidth={2} aria-hidden="true" />
        <span>{narrowest ? t("Nothing is in the way. The narrowest way is {width} cm wide.", { width: whole(narrowest.width) }) : t("Nothing is in the way.")}</span>
      </p>
    );
  }
  return (
    <div className="note" data-user-content="" aria-live="polite">
      <button type="button" className="note-first" onClick={() => onChoose(choiceOf(first))}>
        <TriangleAlert size={19} strokeWidth={2} aria-hidden="true" />
        <span>{sentenceOf(first)}</span>
      </button>
      {more.length > 0 && (
        <Drop name={plural(more.length, "{count} more", "{count} more")} className="note-more" sheetClass="note-sheet">
          {(close) => (
            <ul>
              {checks.map((one) => (
                <li key={one.key}>
                  <button
                    type="button"
                    onClick={() => {
                      onChoose(choiceOf(one));
                      close();
                    }}
                  >
                    {sentenceOf(one)}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Drop>
      )}
    </div>
  );
}
