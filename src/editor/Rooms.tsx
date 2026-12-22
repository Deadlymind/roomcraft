"use client";
// Other rooms: the ones to start from, the ones on this device, and files.
import { FolderOpen, Trash2, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { PlanDrawing } from "@/drawing/PlanDrawing";
import { sizes } from "@/drawing/units";
import { plural, t } from "@/i18n";
import { toast } from "@/kit";
import type { Saved } from "@/room/doc";
import { type Doc, planOf } from "@/room/plan";
import { sample, type SampleName, sampleNames } from "@/room/samples";
import { useLocale } from "@/use-locale";
import { discard, type Kept, shelf, shelve } from "./shelf";

/** A plan small enough for a card. */
function Thumbnail({ doc }: { doc: Doc }) {
  const plan = useMemo(() => planOf(doc), [doc]);
  const scale = Math.min(196 / (plan.w + 28), 132 / (plan.d + 28));
  return (
    <span className="room-thumb">
      <PlanDrawing plan={plan} scale={scale} labels={false} title={t("Floor plan, {size} cm", { size: sizes(plan.w, plan.d) })} />
    </span>
  );
}

const about = (doc: Doc): string => `${t("{size} cm", { size: sizes(doc.shell.w, doc.shell.d) })}, ${plural(doc.layouts[doc.active].length, "{count} piece", "{count} pieces")}`;

type Props = { open: boolean; onClose: () => void; onStart: (name: SampleName) => void; onOpen: (saved: Saved) => void; onFile: () => void; current: Saved };

function Contents({ onClose, onStart, onOpen, onFile, current }: Omit<Props, "open">) {
  const locale = useLocale();
  const [kept, setKept] = useState<Kept[] | null>(null);
  const load = () =>
    shelf()
      .then(setKept)
      .catch(() => setKept([]));
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, when the dialog opens
  useEffect(() => {
    void load();
  }, []);
  const samples = useMemo(() => sampleNames.map((name) => ({ name, doc: sample(name) })), []);
  const when = new Intl.DateTimeFormat(locale === "en" ? "en-GB" : locale, { day: "numeric", month: "long", hour: "numeric", minute: "2-digit" });

  const keep = async () => {
    try {
      await shelve(current);
      await load();
      toast.success(t("Kept a copy on this device"));
    } catch {
      toast.error(t("This browser doesn’t allow storing anything here. Download the room file instead."));
    }
  };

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
            {kept.map(({ id, at, saved }) => (
              <li key={id}>
                <button type="button" onClick={() => onOpen(saved)}>
                  <Thumbnail doc={saved.doc} />
                  <strong data-user-content="">{saved.doc.title || t("Room without a name")}</strong>
                  <span data-user-content="">{t("Last changed {when}", { when: when.format(at) })}</span>
                </button>
                <button
                  type="button"
                  className="icon-button"
                  aria-label={t("Remove {name} from this device", { name: saved.doc.title || t("Room without a name") })}
                  title={t("Remove")}
                  onClick={() => {
                    void discard(id)
                      .then(load)
                      .then(() => toast(t("Removed {name}", { name: saved.doc.title || t("Room without a name") }), { action: { label: t("Undo"), onClick: () => void shelve(saved).then(load) } }));
                  }}
                >
                  <Trash2 size={19} strokeWidth={1.75} aria-hidden="true" />
                </button>
              </li>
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
