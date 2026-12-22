"use client";
// The room somebody works on: what is in it, what is selected, and everything that can happen to it.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Choice, Hold, Tape } from "@/drawing/hold";
import { cm } from "@/drawing/units";
import { t } from "@/i18n";
import { toast, useDraft, useHistory } from "@/kit";
import type { Kind } from "@/room/catalog";
import { pack, parseRoom, readSaved, type Saved } from "@/room/doc";
import { addItem, addOpening, changeItem, changeOpening, copyItem, type Made, removeItem, removeOpening, type Resized, resizeOn } from "@/room/edit";
import { clamp } from "@/room/geometry";
import { fromHash, hasRoom } from "@/room/link";
import { dragOpening, lengthOf } from "@/room/openings";
import { guessPlace } from "@/room/places";
import { type Doc, fit, type Item, limits, type Opening, type OpeningKind, type Plan, planOf, settle, type Shell, turn } from "@/room/plan";
import { sample, type SampleName, sampleNames } from "@/room/samples";
import { useLocale } from "@/use-locale";
import { draftKey, oldDraft, shelve } from "./shelf";

const arrows: Record<string, readonly [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
const firstTime = 950;

export type RoomState = ReturnType<typeof useRoom>;

/** Counts the rooms that were opened, so that the view can follow. */
type Visit = { count: number; /** Come in through the door instead of looking from outside. */ inside: boolean };

export function useRoom() {
  const locale = useLocale();
  const history = useHistory<Doc>(() => sample("Lounge"), 100);
  /** The room while something is being dragged. It becomes one step when it is let go. */
  const [live, setLive] = useState<Doc | null>(null);
  const moving = useRef<Doc | null>(null);
  const [time, setTimeNow] = useState(firstTime);
  const [choice, choose] = useState<Choice | null>({ type: "item", id: 4 });
  const [snap, setSnap] = useState(true);
  const [tape, setTape] = useState<Tape | null>(null);
  /** Whether there is anything worth keeping. A sample that nobody touched is not. */
  const [worth, setWorth] = useState(false);
  const [said, say] = useState("");
  const [visit, setVisit] = useState<Visit>({ count: 0, inside: false });

  const now = history.value;
  const doc = live ?? now;
  const plan = useMemo(() => planOf(doc), [doc]);
  const item = choice?.type === "item" ? plan.items.find((one) => one.id === choice.id) : undefined;
  const opening = choice?.type === "opening" ? plan.openings.find((one) => one.id === choice.id) : undefined;

  const edit = useCallback(
    (change: (doc: Doc) => Doc, label?: string) => {
      setWorth(true);
      history.set(change, label);
    },
    [history],
  );
  const setTime = useCallback((next: number) => {
    setWorth(true);
    setTimeNow(clamp(Math.round(next), 0, 1439));
  }, []);

  const taken = useRef(false);
  /** Opens another room. The one before stays on the shelf, and one step back as well. */
  const open = useCallback(
    (saved: Saved, { fresh = false, inside = false } = {}) => {
      taken.current = true;
      if (worth) void shelve({ doc: now, time }).catch(() => undefined);
      if (fresh) history.reset(saved.doc);
      else history.set(saved.doc);
      setTimeNow(saved.time);
      choose(null);
      setTape(null);
      setWorth(true);
      setVisit((before) => ({ count: before.count + 1, inside }));
    },
    [history, now, time, worth],
  );
  const start = useCallback((name: SampleName) => open({ doc: sample(name, guessPlace(), t(name)), time: firstTime }), [open]);

  /** Whether the address brings a room along. For a link that is only known once it has been unpacked. */
  const arriving = useRef<Promise<boolean>>(Promise.resolve(false));
  // Work from the last visit. When a link comes first, it goes on the shelf. The version of another
  // tab, which the kit offers afterwards, opens in any case.
  const resume = async (value: unknown) => {
    let saved: Saved;
    try {
      saved = readSaved(value);
    } catch {
      return;
    }
    const late = await arriving.current;
    arriving.current = Promise.resolve(false);
    if (late) {
      await shelve(saved).then(
        () => toast.success(t("Your last room is kept under “Rooms”.")),
        () => undefined,
      );
      return;
    }
    history.reset(saved.doc);
    setTimeNow(saved.time);
    choose(null);
    setTape(null);
    setWorth(true);
    setVisit((before) => ({ count: before.count + 1, inside: false }));
  };
  const draft = useDraft(draftKey, useMemo(() => (worth ? pack({ doc: now, time }) : null), [worth, now, time]), (value) => void resume(value));

  const openRef = useRef(open);
  useEffect(() => {
    openRef.current = open;
  });
  useEffect(() => {
    const unpack = async (hash: string) => {
      try {
        const saved = await fromHash(hash);
        if (saved) openRef.current(saved, { fresh: true });
        return Boolean(saved);
      } catch (error) {
        toast.error(t("The room in this link can’t be opened"), { description: error instanceof Error ? t(error.message) : undefined });
        return false;
      }
    };
    /** Opens what the address names, and says whether it names anything. */
    const read = (): boolean => {
      const { hash } = window.location;
      const name = sampleNames.find((one) => hash === `#start=${one}`);
      if (!name && !hasRoom(hash)) return false;
      // The address goes back to normal, so that a reload shows the work and not the link again.
      window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
      if (name) openRef.current({ doc: sample(name, guessPlace(), t(name)), time: firstTime }, { fresh: true, inside: name !== "Empty" });
      arriving.current = name ? Promise.resolve(true) : unpack(hash);
      return true;
    };
    const came = read();
    // Rooms of the previous version were kept for as long as the tab was open.
    try {
      const old = window.sessionStorage.getItem(oldDraft);
      if (old && !came) openRef.current(parseRoom(old), { fresh: true });
      window.sessionStorage.removeItem(oldDraft);
    } catch {
      // Nothing usable in it.
    }
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);

  // Until somebody changes something, the first room lies where the visitor lives and is named in their language.
  const { reset } = history;
  // biome-ignore lint/correctness/useExhaustiveDependencies: the name depends on the language
  useEffect(() => {
    if (!worth && !taken.current) reset(sample("Lounge", guessPlace(), t("Lounge")));
  }, [locale, worth, reset]);

  const make = (step: (doc: Doc) => Made | null, type: Choice["type"], refusal: string) => {
    const made = step(now);
    if (!made) {
      toast.error(refusal);
      return null;
    }
    edit(() => made.doc);
    choose({ type, id: made.id });
    return made;
  };
  const full = () => t("A room holds up to {count} pieces. Remove one to add another.", { count: limits.items });
  const add = (kind: Kind, more?: Partial<Item>) => make((from) => addItem(from, kind, more), "item", full());
  const addHole = (kind: OpeningKind) => make((from) => addOpening(from, kind), "opening", t("There is no space left on the walls. Make the room larger or remove a door or window."));
  const duplicate = () => {
    if (choice?.type === "item") make((from) => copyItem(from, choice.id), "item", full());
  };
  const remove = () => {
    if (!choice) return;
    const { type, id } = choice;
    edit((from) => (type === "item" ? removeItem(from, id) : removeOpening(from, id)));
    choose(null);
  };
  const turnIt = () => {
    if (!item) return;
    edit((from) => changeItem(from, item.id, turn));
    if (turn(item, plan) === item) toast.error(t("This piece is too long to turn it in this room."));
  };

  const resized = useRef<Resized | null>(null);
  const resize = (size: Partial<Pick<Shell, "w" | "d" | "h">>) => {
    const next = resizeOn(resized.current, now, size);
    resized.current = next;
    edit(() => next.after, "room size");
    if (next.after.shell.openings.length < now.shell.openings.length) toast(t("A door or a window no longer fits and was left out. It comes back when the room gets larger again."), { id: "left-out" });
  };
  const changeHole = (id: number, next: Partial<Opening>, label?: string) => {
    const step = (from: Doc) => changeOpening(from, id, (one) => ({ ...one, ...next }));
    if (step(now) === now) toast.error(t("There is no space for that on this wall. Move or remove what is beside it first."), { id: "full-wall" });
    else edit(step, label && `${label} opening ${id}`);
  };

  const nudge = (which: Choice, dx: number, dy: number) => {
    const next = (from: Doc) =>
      which.type === "item"
        ? changeItem(from, which.id, (one, room) => fit({ ...one, x: one.x + dx, y: one.y + dy }, room))
        : changeOpening(from, which.id, (one, room) => ({ ...one, at: clamp(one.at + (one.side === "top" || one.side === "bottom" ? dx : dy), 0, lengthOf(room, one.side) - one.w) }));
    edit(next, `move ${which.type} ${which.id}`);
    const { items, openings }: Plan = planOf(next(now));
    const moved = items.find((one) => which.type === "item" && one.id === which.id);
    const slid = openings.find((one) => which.type === "opening" && one.id === which.id);
    say(moved ? t("{left} cm from the left wall, {top} cm from the upper wall", { left: moved.x, top: moved.y }) : slid ? t("{at} cm from the corner", { at: slid.at }) : "");
  };

  const hold: Hold = {
    choose,
    drag: (grip, x, y, from) => {
      if (grip.type === "tape") {
        if (!tape) return;
        const spot = [clamp(Math.round(x), 0, plan.w), clamp(Math.round(y), 0, plan.d)] as const;
        const { a, b }: Tape = grip.end === "a" ? { a: spot, b: tape.b } : { a: tape.a, b: spot };
        setTape({ a, b });
        say(cm(Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]))));
        return;
      }
      const base = moving.current ?? now;
      // On its way past a short wall a wide opening gets narrower, but only as long as it is there.
      const wide = now.shell.openings.find((one) => one.id === grip.id)?.w;
      const next = grip.type === "item" ? changeItem(base, grip.id, (one, room) => settle(one, room, x - from[0], y - from[1], snap)) : changeOpening(base, grip.id, (one, room) => dragOpening({ ...one, w: wide ?? one.w }, room, [x, y], from[0]));
      moving.current = next;
      setLive(next);
    },
    drop: () => {
      const next = moving.current;
      moving.current = null;
      setLive(null);
      if (next) edit(() => next);
    },
    key: (event, which) => {
      const way = arrows[event.key];
      if (!way || event.ctrlKey || event.metaKey || event.altKey) return;
      event.preventDefault();
      event.stopPropagation();
      const step = event.shiftKey ? 10 : 1;
      nudge(which, way[0] * step, way[1] * step);
    },
  };

  /** A piece that is being carried in from the catalogue. */
  const carry = useRef<{ base: Doc; id: number } | null>(null);
  const bring = {
    /** Shows the new piece with its middle at a point of the room, or takes it away again. */
    to: (kind: Kind, spot: readonly [number, number] | null, more?: Partial<Item>) => {
      if (!spot) {
        if (carry.current) choose(null);
        carry.current = null;
        moving.current = null;
        setLive(null);
        return;
      }
      if (!carry.current) {
        const made = addItem(now, kind, more);
        if (!made) return;
        carry.current = { base: made.doc, id: made.id };
        choose({ type: "item", id: made.id });
      }
      const { base, id } = carry.current;
      const next = changeItem(base, id, (one, room) => settle(one, room, spot[0] - one.w / 2, spot[1] - one.d / 2, snap));
      moving.current = next;
      setLive(next);
    },
    drop: () => {
      if (!carry.current && plan.items.length >= limits.items) toast.error(full());
      carry.current = null;
      hold.drop();
    },
  };

  return { doc, plan, now, history, edit, time, setTime, choice, choose, item, opening, snap, setSnap, tape, setTape, open, start, add, addHole, changeHole, resize, duplicate, remove, turnIt, nudge, hold, bring, draft, said, visit };
}
