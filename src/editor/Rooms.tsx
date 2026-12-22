"use client";
// Other rooms: the ones to start from, the ones on this device, and files.
import { FolderOpen, Trash2, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { scaleFor } from "@/drawing/around";
import { PlanDrawing } from "@/drawing/PlanDrawing";
import { dayAndTime, sizes } from "@/drawing/units";
import { plural, t } from "@/i18n";
import type { Saved } from "@/room/doc";
import { type Doc, planOf } from "@/room/plan";
import { sample, type SampleName, sampleNames } from "@/room/samples";
import { useLocale } from "@/use-locale";
import { discard, type Kept, shelf, shelve } from "./shelf";

/** A plan small enough for a card. */
function Thumbnail({ doc }: { doc: Doc }) {
  const plan = useMemo(() => planOf(doc), [doc]);
  return (
    <span className="room-thumb">
      <PlanDrawing plan={plan} scale={scaleFor(plan, 244, 156, "none")} labels={false} title={t("Floor plan, {size} cm", { size: sizes(plan.w, plan.d) })} />
    </span>
  );
}

const about = (doc: Doc): string => `${t("{size} cm", { size: sizes(doc.shell.w, doc.shell.d) })}, ${plural(doc.layouts[doc.active].length, "{count} piece", "{count} pieces")}`;

/** A room on this device, with a button to take it away. */
function KeptRoom({ one: { at, saved }, onOpen, onRemove }: { one: Kept; onOpen: (saved: Saved) => void; onRemove: () => void }) {
  useLocale();
  const name = saved.doc.title || t("Room without a name");
  return (
    <li>
      <button type="button" onClick={() => onOpen(saved)}>
        <Thumbnail doc={saved.doc} />
        <strong data-user-content="">{name}</strong>
        <span data-user-content="">{t("Last changed {when}", { when: dayAndTime(at) })}</span>
      </button>
      <button type="button" className="icon-button" aria-label={t("Remove {name} from this device", { name })} title={t("Remove")} onClick={onRemove}>
        <Trash2 size={19} strokeWidth={1.75} aria-hidden="true" />
      </button>
    </li>
  );
}

type Props = { open: boolean; onClose: () => void; onStart: (name: SampleName) => void; onOpen: (saved: Saved) => void; onFile: () => void; /** Why the last file could not be opened. */ problem: { text: string } | null; current: Saved };

function Contents({ onClose, onStart, onOpen, onFile, problem, current }: Omit<Props, "open">) {
  useLocale();
  const [kept, setKept] = useState<Kept[] | null>(null);
  /** What just happened. It stands in the dialog, because nothing outside of it can be clicked meanwhile. */
  const [said, setSaid] = useState<{ text: string; bad?: boolean; undo?: () => void } | null>(null);
  const load = () =>
    shelf()
      .then(setKept)
      .catch(() => setKept([]));
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, when the dialog opens
  useEffect(() => {
    void load();
  }, []);
  useEffect(() => {
    if (problem) setSaid({ ...problem, bad: true });
  }, [problem]);
  const samples = useMemo(() => sampleNames.map((name) => ({ name, doc: sample(name) })), []);

  /** Changes what is on the shelf, shows it, and says what happened. */
  const change = async (step: () => Promise<void>, then: typeof said) => {
    try {
      await step();
      await load();
      setSaid(then);
    } catch {
      setSaid({ text: t("This browser doesn’t allow storing anything here. Download the room file instead."), bad: true });
    }
  };
  const keep = () => change(() => shelve(current), { text: t("Kept a copy on this device") });
  const remove = ({ id, at, saved }: Kept) =>
    change(() => discard(id), {
      text: t("Removed {name}", { name: saved.doc.title || t("Room without a name") }),
      undo: () => void change(() => shelve(saved, at), null),
    });

  return (
    <>
      <header>
        <h2>Rooms</h2>
        <button type="button" className="icon-button" aria-label="Close" onClick={onClose}>
          <X size={22} strokeWidth={1.75} aria-hidden="true" />
        </button>
      </header>
      <section aria-labelledby="rooms-start">
        <h3 id="rooms-start">Start with</h3>
        <ul className="room-cards">
          {samples.map(({ name, doc }) => (
            <li key={name}>
              <button type="button" onClick={() => onStart(name)}>
                <Thumbnail doc={doc} />
                <strong>{t(name)}</strong>
                <span data-user-content="">{about(doc)}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="rooms-kept">
        <div className="rooms-line">
          <h3 id="rooms-kept">On this device</h3>
          <button type="button" className="btn" onClick={() => void keep()}>
            Keep a copy of this room
          </button>
          <button type="button" className="btn" onClick={onFile}>
            <FolderOpen size={20} strokeWidth={1.75} aria-hidden="true" />
            <span>Open a room file</span>
          </button>
        </div>
        {kept && !kept.length && <p>No other rooms yet. When you open another room, the one you were working on is kept here.</p>}
        {kept && kept.length > 0 && (
          <ul className="room-cards">
            {kept.map((one) => (
              <KeptRoom key={one.id} one={one} onOpen={onOpen} onRemove={() => void remove(one)} />
            ))}
          </ul>
        )}
      </section>
      <div className="rooms-said" role="status">
        {said && (
          <p className={said.bad ? "bad" : ""} data-user-content="">
            <span>{said.text}</span>
            {said.undo && (
              <button type="button" onClick={said.undo}>
                {t("Undo")}
              </button>
            )}
          </p>
        )}
      </div>
    </>
  );
}

export function Rooms({ open, ...props }: Props) {
  useLocale();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    if (open && !element?.open) element?.showModal();
    if (!open && element?.open) element.close();
  }, [open]);
  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: Escape closes a dialog without any help
    <dialog
      ref={dialog}
      className="rooms"
      aria-label={t("Rooms")}
      onClose={props.onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) props.onClose();
      }}
    >
      {open && <Contents {...props} />}
    </dialog>
  );
}
