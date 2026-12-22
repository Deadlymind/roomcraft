"use client";
// The workspace: the room large, the plan beside it, the sun on the sill and the furniture on its shelf.
import { Armchair, ArrowLeftRight, List, Plus, Scan, Sun as SunIcon } from "lucide-react";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { clock } from "@/drawing/units";
import { t } from "@/i18n";
import { type Command, toast, useCommands, useIntake } from "@/kit";
import { sunny } from "@/room/catalog";
import { inspect } from "@/room/checks";
import { parseRoom, RoomError } from "@/room/doc";
import { keepLayout } from "@/room/edit";
import { patchesOf, sunAt, sunOn } from "@/room/sun";
import { useLocale } from "@/use-locale";
import { Compare } from "./Compare";
import { Frieze } from "./Frieze";
import { ListPanel } from "./ListPanel";
import { Note } from "./Note";
import { PiecePanel } from "./PiecePanel";
import { PlanView } from "./PlanView";
import { RoomPanel } from "./RoomPanel";
import { Rooms } from "./Rooms";
import { type Locate, RoomView } from "./RoomView";
import { Sill, useDayPlayer } from "./Sill";
import { Stage } from "./Stage";
import { SunPanel } from "./SunPanel";
import { Toolbar } from "./Toolbar";
import { useFiles } from "./useFiles";
import { orbitBy, useLook } from "./useLook";
import { useRoom } from "./useRoom";
import "./editor.css";

const icon = { size: 21, strokeWidth: 1.75, "aria-hidden": true } as const;
const tabs = [
  { id: "add", name: "Add", icon: <Plus {...icon} /> },
  { id: "piece", name: "Piece", icon: <Armchair {...icon} /> },
  { id: "room", name: "Room", icon: <Scan {...icon} /> },
  { id: "sun", name: "Sun", icon: <SunIcon {...icon} /> },
  { id: "list", name: "List", icon: <List {...icon} /> },
] as const;
type Tab = (typeof tabs)[number]["id"];

/** Keys with a meaning of their own stay with the control that has the focus. */
const keepKeys = (event: React.KeyboardEvent) => {
  const { target, key } = event;
  if (!(target instanceof HTMLInputElement) || event.ctrlKey || event.metaKey || key === "Escape" || key === "?") return;
  // A slider or a box needs only a few keys, a field for writing needs all of them.
  if (!/^(range|radio|checkbox|color)$/.test(target.type) || /^(Arrow|Home|End|Page| )/.test(key)) event.stopPropagation();
};

export function Workspace() {
  useLocale();
  const room = useRoom();
  const { doc, plan, time, setTime, item, opening, edit, history, choose, visit } = room;
  const look = useLook(plan);
  const files = useFiles(room, look);
  const [tab, setTab] = useState<Tab>("piece");
  const [showWays, setShowWays] = useState(false);
  const [comparing, setComparing] = useState(false);
  const [rooms, setRooms] = useState(false);
  const [problem, setProblem] = useState<{ text: string } | null>(null);
  const locate: Locate = useRef(null);
  const both = comparing && doc.layouts.length > 1;

  const sun = useMemo(() => sunAt(doc.sky, time), [doc.sky, time]);
  const patches = useMemo(() => patchesOf(doc.shell, sun.toward), [doc.shell, sun]);
  const settled = useDeferredValue(plan);
  const found = useMemo(() => inspect(settled), [settled]);
  const [laterItem, laterSky] = [useDeferredValue(item), useDeferredValue(doc.sky)];
  const spans = useMemo(() => (laterItem && sunny(laterItem.kind) ? sunOn(settled, laterSky, laterItem) : []), [settled, laterSky, laterItem]);
  const [playing, setPlaying] = useDayPlayer(doc.sky, time, setTime);

  // Another room was opened: look at it from its best side, or walk in.
  const { show, reset } = look;
  /** The browser can't draw in 3D. */
  const flat = useRef(false);
  const seen = useRef(0);
  useEffect(() => {
    if (visit.count === seen.current) return;
    seen.current = visit.count;
    setComparing(false);
    reset();
    if (visit.inside && !flat.current) show("inside");
  }, [visit, show, reset]);

  // Without 3D the plan is the view to work in, so it takes the large place.
  const fallBack = () => {
    if (flat.current) return;
    flat.current = true;
    show("plan");
  };

  // While a sheet is open, Escape closes it and does nothing else.
  useEffect(() => {
    const only = (event: KeyboardEvent) => {
      if (event.key === "Escape" && document.querySelector(":popover-open")) event.stopPropagation();
    };
    window.addEventListener("keydown", only, true);
    return () => window.removeEventListener("keydown", only, true);
  }, []);

  const read = async (file: File) => {
    try {
      room.open(parseRoom(await file.text()));
      setRooms(false);
    } catch (error) {
      const [what, why] = [t("{name} can’t be opened", { name: file.name }), error instanceof RoomError ? t(error.message) : t("The browser could not read the file. Choose it again.")];
      if (rooms) setProblem({ text: `${what}. ${why}` });
      else toast.error(what, { description: why });
    }
  };
  const intake = useIntake({ accept: ".json,application/json", dropText: t("Drop to open the room"), onFiles: ([file]) => void read(file) });

  const measureTape = () => {
    if (room.tape) {
      room.setTape(null);
      return;
    }
    // It lies across the middle of the room at first, where both ends are in view.
    room.setTape({ a: [Math.round(plan.w * 0.3), Math.round(plan.d * 0.62)], b: [Math.round(plan.w * 0.7), Math.round(plan.d * 0.62)] });
  };
  /** Opens the panel where a new piece gets its name and size. */
  const name = () => {
    setTab("piece");
    requestAnimationFrame(() => document.querySelector<HTMLInputElement>('[data-field="name"]')?.select());
  };
  const own = () => {
    if (room.add("Box", { name: t("My piece") })) name();
  };

  const picked = Boolean(item || opening);
  const arrow = (id: string, keys: string, title: string, dx: number, dy: number): Command[] => {
    const which = room.choice;
    const step = (far: number) => () => {
      if (which && picked) room.nudge(which, dx * far, dy * far);
      else if (look.view === "inside") {
        if (dx) look.turnHead(dx * 6, 0);
        else look.stride(-dy * 25);
      } else if (look.view === "room") look.setOrbit((before) => orbitBy(before, dx * 5, -dy * 4));
    };
    const group = t("Move and look");
    return [
      { id, title, group, keys, run: step(1), onlyKeys: true },
      { id: `${id}-far`, title, group, keys: `shift+${keys}`, run: step(10), onlyKeys: true, when: picked },
    ];
  };
  const [file, change, view] = [t("Room"), t("Change"), t("View")];
  useCommands([
    { id: "pdf", title: t("Download PDF"), group: file, keys: "mod+s", run: files.pdf },
    { id: "picture", title: t("Download picture"), group: file, run: files.picture, also: "png image" },
    { id: "model", title: t("Download 3D model"), group: file, run: files.model, also: "glb gltf blender" },
    { id: "list", title: t("Download shopping list"), group: file, run: files.list, also: "csv table" },
    { id: "file", title: t("Download room file"), group: file, run: files.room, also: "json save" },
    { id: "link", title: t("Copy link"), group: file, run: files.link, also: "share address" },
    { id: "open", title: t("Open a room file"), group: file, keys: "mod+o", run: intake.pick },
    { id: "rooms", title: t("Rooms"), group: file, run: () => setRooms(true), also: "samples start new" },
    { id: "undo", title: t("Undo"), group: change, keys: "mod+z", run: history.undo, when: history.canUndo },
    { id: "redo", title: t("Redo"), group: change, keys: ["mod+shift+z", "mod+y"], run: history.redo, when: history.canRedo },
    { id: "turn", title: t("Turn by 90°"), group: change, keys: "r", run: room.turnIt, when: Boolean(item) },
    { id: "copy", title: t("Duplicate piece"), group: change, keys: "mod+d", run: room.duplicate, when: Boolean(item) },
    { id: "remove", title: t("Remove what is selected"), group: change, keys: ["delete", "backspace"], run: room.remove, when: picked },
    { id: "own", title: t("Add your own piece"), group: change, run: own },
    { id: "none", title: t("Select nothing"), group: change, keys: "escape", run: () => choose(null), when: picked },
    { id: "swap", title: t("Swap the room and the plan"), group: view, keys: "v", run: look.swap },
    { id: "inside", title: t("Walk in"), group: view, run: () => look.show("inside") },
    { id: "play", title: playing ? t("Stop the day") : t("Play the day"), group: view, keys: "space", run: () => setPlaying(!playing) },
    { id: "tape", title: t("Measure a distance on the floor"), group: view, run: measureTape },
    { id: "ways", title: t("Walkways: show how wide the ways are"), group: view, run: () => setShowWays(!showWays) },
    { id: "compare", title: t("Compare the two layouts"), group: view, run: () => setComparing(!comparing), when: doc.layouts.length > 1 },
    { id: "reset", title: t("Reset view"), group: view, keys: "home", run: look.reset },
    ...arrow("left", "arrowleft", t("Move the piece, or look, to the left"), -1, 0),
    ...arrow("right", "arrowright", t("Move the piece, or look, to the right"), 1, 0),
    ...arrow("up", "arrowup", t("Move the piece, or look, up"), 0, -1),
    ...arrow("down", "arrowdown", t("Move the piece, or look, down"), 0, 1),
  ]);

  const switchTab = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    event.stopPropagation();
    const shown = [...event.currentTarget.querySelectorAll<HTMLButtonElement>("[role=tab]")].filter((one) => one.offsetParent);
    const forward = getComputedStyle(event.currentTarget).direction === "rtl" ? -step : step;
    const next = shown[(shown.findIndex((one) => one === document.activeElement) + forward + shown.length) % shown.length];
    next.focus();
    next.click();
  };

  const { savedAt, refused } = room.draft;
  const smallPlan = look.view !== "plan";
  // The Tab key goes through the large view only.
  const second = { ...room.hold, key: undefined };
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: it only keeps keys from travelling on
    <div className="studio" data-tab={tab} onKeyDown={keepKeys}>
      {intake.field}
      <Toolbar room={room} files={files} comparing={both} onCompare={setComparing} onRooms={() => setRooms(true)} />
      {both ? (
        <Compare
          doc={doc}
          sun={sun}
          look={look}
          onEdit={(active) => {
            choose(null);
            edit((from) => ({ ...from, active }), "layout");
            setComparing(false);
          }}
          onKeep={(at) => {
            choose(null);
            edit((from) => keepLayout(from, at));
            setComparing(false);
            toast.success(t("Kept layout {letter}", { letter: at ? "B" : "A" }), { action: { label: t("Undo"), onClick: history.undo } });
          }}
        />
      ) : (
        <Stage room={room} look={look} sun={sun} patches={patches} ways={found.passages} showWays={showWays} onWays={setShowWays} onMeasure={measureTape} locate={locate} onBroken={fallBack} />
      )}
      <Sill sky={doc.sky} time={time} onTime={setTime} sunny={spans} onDay={() => setTab("sun")} playing={playing} onPlay={setPlaying} />
      <Frieze onAdd={(kind) => room.add(kind)} onOpening={(kind) => room.addHole(kind)} onOwn={own} onOwned={name} carry={room.bring} locate={locate} />
      <aside className="side" aria-label={t("Measures and settings")}>
        {!both && (
          <div className={smallPlan ? "second second-plan" : "second second-room"}>
            {smallPlan ? (
              <PlanView small plan={plan} patches={patches} room={room} hold={second} ways={found.passages} showWays={false} stand={look.view === "inside" ? look.stand : null} />
            ) : (
              <RoomView plan={plan} sun={sun} look={look} room={room} hold={second} ways={[]} showWays={false} label={t("Room with furniture to move")} onBroken={fallBack} />
            )}
            <button type="button" className="swap" onClick={look.swap} aria-label={smallPlan ? t("Show the plan large") : t("Show the room large")} title={smallPlan ? t("Show the plan large") : t("Show the room large")}>
              <ArrowLeftRight size={19} strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>
        )}
        <Note
          found={found}
          onChoose={(choice) => {
            choose(choice);
            setTab("piece");
          }}
        />
        <div className="tabs" role="tablist" aria-label={t("Settings")} onKeyDown={switchTab}>
          {tabs.map(({ id, name, icon: sign }) => (
            <button key={id} type="button" role="tab" id={`tab-${id}`} aria-selected={tab === id} aria-controls="panel" tabIndex={tab === id ? 0 : -1} className={`tab-${id}`} onClick={() => setTab(id)}>
              {sign}
              <span>{name}</span>
            </button>
          ))}
        </div>
        <div className="panel" role="tabpanel" id="panel" aria-labelledby={`tab-${tab}`} tabIndex={-1}>
          {tab === "room" ? (
            <RoomPanel room={room} comparing={both} onCompare={setComparing} onOpening={() => setTab("piece")} />
          ) : tab === "sun" ? (
            <SunPanel room={room} sun={sun} />
          ) : tab === "list" ? (
            <ListPanel room={room} onDownload={files.list} />
          ) : (
            <PiecePanel room={room} spans={spans} onSun={() => setTab("sun")} />
          )}
          <output className="kept" data-user-content="">
            {refused ? t("This browser doesn’t keep drafts. Download the room file before you leave.") : savedAt ? t("Kept on this device at {time}", { time: clock(new Date(savedAt).getHours() * 60 + new Date(savedAt).getMinutes()) }) : ""}
          </output>
        </div>
      </aside>
      <p className="unseen" aria-live="polite" data-user-content="">
        {room.said}
      </p>
      <Rooms
        open={rooms}
        problem={problem}
        onClose={() => {
          setRooms(false);
          setProblem(null);
        }}
        onStart={(name) => {
          room.start(name);
          setRooms(false);
        }}
        onOpen={(saved) => {
          room.open(saved);
          setRooms(false);
        }}
        onFile={intake.pick}
        current={{ doc, time }}
      />
    </div>
  );
}
