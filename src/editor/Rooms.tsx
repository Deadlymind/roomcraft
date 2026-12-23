"use client";
// Other rooms: the ones to start from, the ones on this device, and files.
import { FolderOpen, Trash2, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { scaleFor } from "@/drawing/around";
import { PlanDrawing } from "@/drawing/PlanDrawing";
import { dayAndTime, roomSize } from "@/drawing/units";
import { plural, t } from "@/i18n";
import { toast } from "@/kit";
import type { Saved } from "@/room/doc";
import { type Doc, planOf } from "@/room/plan";
import { sample, type SampleName, sampleNames } from "@/room/samples";
import { grid } from "@/settings";
import { useLocale } from "@/use-locale";
import { discard, type Kept, shelf, shelve } from "./shelf";

/** A plan small enough for a card. */
function Thumbnail({ doc }: { doc: Doc }) {
  const plan = useMemo(() => planOf(doc), [doc]);
  return (
    <span className="room-thumb">
      <PlanDrawing plan={plan} scale={scaleFor(plan, 244, 156, "none")} labels={false} title={t("Floor plan, {size}", { size: roomSize(plan.w, plan.d) })} />
    </span>
  );
}

/** Its size and how much is in it. On a narrow card the line breaks between the two. */
function Facts({ doc }: { doc: Doc }) {
  useLocale();
  return (
    <span className="room-facts" data-user-content="">
      <span>{roomSize(doc.shell.w, doc.shell.d)},</span> <span>{plural(doc.layouts[doc.active].length, "{count} piece", "{count} pieces")}</span>
    </span>
  );
}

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

type Props = { open: boolean; onClose: () => void; onStart: (name: SampleName) => void; onOpen: (saved: Saved) => void; onFile: () => void; current: Saved; /** This browser stores nothing. */ refused: boolean };

function Contents({ onClose, onStart, onOpen, onFile, current, refused }: Omit<Props, "open">) {
  useLocale();
  const [kept, setKept] = useState<Kept[] | null>(null);
  const load = () =>
    shelf()
      .then(setKept)
      .catch(() => setKept([]));
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, when the dialog opens
  useEffect(() => {
    void load();
  }, []);
  const ruler = grid();
  const samples = useMemo(() => sampleNames.map((name) => ({ name, doc: sample(name, undefined, name, ruler) })), [ruler]);

  /** Changes what is on the shelf and shows it. Says so when this browser doesn't store anything. */
  const change = async (step: () => Promise<void>, then?: () => void) => {
    try {
      await step();
      await load();
      then?.();
    } catch {
      toast.error(t("This browser doesn’t allow storing anything here. Download the room file instead."));
    }
  };
  const keep = () => change(() => shelve(current), () => toast.success(t("Kept a copy on this device")));
  const remove = ({ id, at, saved }: Kept) =>
    change(
      () => discard(id),
      () => toast(t("Removed {name}", { name: saved.doc.title || t("Room without a name") }), { action: { label: t("Undo"), onClick: () => void change(() => shelve(saved, at)) } }),
    );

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
                <Facts doc={doc} />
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
        {refused ? (
          <p>This browser doesn’t allow storing anything here. Download the room file instead.</p>
        ) : (
          kept && !kept.length && <p>No other rooms yet. When you open another room, the one you were working on is kept here.</p>
        )}
        {kept && kept.length > 0 && (
          <ul className="room-cards">
            {kept.map((one) => (
              <KeptRoom key={one.id} one={one} onOpen={onOpen} onRemove={() => void remove(one)} />
            ))}
          </ul>
        )}
      </section>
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
