"use client";
import {
  useEffect,
  useRef,
  useState,
  type PointerEvent,
  type KeyboardEvent,
} from "react";
import {
  Box,
  PanelsTopLeft,
  RotateCw,
  Copy,
  Trash2,
  Undo2,
  Redo2,
  Save,
  FolderOpen,
  ImageDown,
  FileDown,
  Plus,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowDown,
  RotateCcw,
} from "lucide-react";
import {
  type Item,
  type Plan,
  fit,
  turn,
  overlaps,
  readRoom,
  footprint,
  place,
  sample,
  names,
  catalog,
} from "./plan";
import { Diorama, tint } from "./diorama";
import { clamp, download, raster, svgImage } from "./util";
import "./studio.css";

function NumberBox({
  title,
  value,
  set,
  min = 0,
  max,
}: {
  title: string;
  value: number;
  set: (v: number) => void;
  min?: number;
  max: number;
}) {
  const [draft, write] = useState<string | null>(null);
  return (
    <label>
      {title}
      <input
        className="field"
        type="number"
        value={draft ?? value}
        min={min}
        max={max}
        onChange={(e) => write(e.target.value)}
        onBlur={() => {
          if (draft && Number.isFinite(Number(draft)))
            set(clamp(Math.round(Number(draft)), min, max));
          write(null);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
        }}
      />
    </label>
  );
}
function grid(room: Plan) {
  const m = Math.max(room.w, room.d) * 0.105;
  return { m, font: m * 0.27 };
}
type Snapshot = { room: Plan; id: number };
const draftKey = "roomcraft.draft.v1";
export default function RoomCraft() {
  const [room, set] = useState(() => sample()),
    [id, select] = useState(0),
    [three, view] = useState(true),
    [yaw, spin] = useState(34),
    [elev, tilt] = useState(34);
  const [snap, toggle] = useState(true),
    [msg, notify] = useState(""),
    [busy, working] = useState(false);
  const [past, back] = useState<Snapshot[]>([]),
    [future, next] = useState<Snapshot[]>([]);
  const [ready, setReady] = useState(false);
  const [draftAvailable, setDraftAvailable] = useState(true);
  const [moving, setMoving] = useState(false);
  const revision = useRef(0);
  const group = useRef("");
  const inspector = useRef<HTMLSelectElement>(null);
  const file = useRef<HTMLInputElement>(null),
    stage = useRef<HTMLElement>(null);
  const drag = useRef<{
    pointer: number;
    startX: number;
    startY: number;
    seed: Plan;
    item: Item;
    x: number;
    y: number;
    source: SVGSVGElement;
    changed: boolean;
  } | null>(null);
  const orbit = useRef<{
    x: number;
    y: number;
    a: number;
    b: number;
    pointer: number;
    moved: boolean;
    target: number;
  } | null>(null);
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(draftKey);
      if (raw) set(readRoom(raw));
    } catch {
      setDraftAvailable(false);
    }
    setReady(true);
  }, []);
  useEffect(() => {
    if (!ready || moving) return;
    try {
      sessionStorage.setItem(draftKey, JSON.stringify(room));
      setDraftAvailable(true);
    } catch {
      setDraftAvailable(false);
    }
  }, [ready, room, moving]);
  const item = room.items.find((i) => i.id === id),
    size = item && footprint(item);
  const collisions = room.items
    .filter((i) => room.items.some((j) => overlaps(i, j)))
    .map((i) => i.id);
  function remember(seed: Plan, key = "") {
    revision.current++;
    if (!key || group.current !== key)
      back((xs) => [...xs.slice(-39), { room: seed, id }]);
    group.current = key;
    next([]);
    notify("");
  }
  function commit(p: Plan, key = "") {
    if (JSON.stringify(p) === JSON.stringify(room)) return;
    remember(room, key);
    set(p);
  }
  function patch(values: Partial<Item>, key = "") {
    if (!item) return;
    commit(
      {
        ...room,
        items: room.items.map((i) =>
          i.id === id ? fit({ ...item, ...values }, room) : i,
        ),
      },
      key,
    );
  }
  function add(kind: Item["kind"], copy?: Item) {
    if (room.items.length >= 80) {
      notify("This plan can hold up to 80 pieces.");
      return;
    }
    const piece = place(room, kind, copy);
    select(piece.id);
    commit({ ...room, items: [...room.items, piece] });
    if (!copy && (piece.w !== catalog[kind][0] || piece.d !== catalog[kind][1]))
      notify("This piece was resized to fit the room. Check its dimensions.");
  }
  function restore(snapshot: Snapshot) {
    revision.current++;
    group.current = "";
    notify("");
    set(snapshot.room);
    select(snapshot.id);
  }
  function undo() {
    const prior = past.at(-1);
    if (prior) {
      next([...future, { room, id }]);
      back(past.slice(0, -1));
      restore(prior);
    }
  }
  function redo() {
    const prior = future.at(-1);
    if (prior) {
      back([...past, { room, id }]);
      next(future.slice(0, -1));
      restore(prior);
    }
  }
  function resize(p: Partial<Plan>) {
    const target = { ...room, ...p };
    if (
      target.items.some(
        (i) => footprint(i).w > target.w || footprint(i).d > target.d,
      )
    ) {
      notify("A piece is larger than that room. Resize it first.");
      return;
    }
    commit({ ...target, items: room.items.map((i) => fit(i, target)) });
  }
  function coord(svg: SVGSVGElement, x: number, y: number) {
    return new DOMPoint(x, y).matrixTransform(svg.getScreenCTM()!.inverse());
  }
  function move(e: PointerEvent<SVGSVGElement>) {
    const begin = drag.current;
    if (!begin || begin.pointer !== e.pointerId) return;
    if (
      !begin.changed &&
      Math.hypot(e.clientX - begin.startX, e.clientY - begin.startY) < 3
    )
      return;
    const point = coord(begin.source, e.clientX, e.clientY),
      inc = snap ? 5 : 1;
    const x =
        Math.abs(e.clientX - begin.startX) < 2
          ? begin.item.x
          : Math.round((point.x - begin.x) / inc) * inc,
      y =
        Math.abs(e.clientY - begin.startY) < 2
          ? begin.item.y
          : Math.round((point.y - begin.y) / inc) * inc;
    const moved = fit({ ...begin.item, x, y }, begin.seed);
    begin.changed = moved.x !== begin.item.x || moved.y !== begin.item.y;
    set({
      ...begin.seed,
      items: begin.seed.items.map((i) => (i.id === moved.id ? moved : i)),
    });
  }
  function finishDrag(pointer: number, cancel = false) {
    const begin = drag.current;
    if (!begin || begin.pointer !== pointer) return;
    drag.current = null;
    setMoving(false);
    if (cancel) set(begin.seed);
    else if (begin.changed) remember(begin.seed);
  }
  function rotate() {
    if (!item) return;
    const t = turn(item, room);
    if (t === item) notify("This piece is too long to rotate.");
    else patch(t);
  }
  function remove() {
    if (!item) return;
    commit({ ...room, items: room.items.filter((i) => i.id !== id) });
    select(0);
    stage.current?.focus({ preventScroll: true });
  }
  function resetView() {
    spin(34);
    tilt(34);
  }
  function shortcuts(e: KeyboardEvent<HTMLElement>) {
    if (
      e.altKey ||
      e.nativeEvent.isComposing ||
      (e.target instanceof HTMLInputElement && e.target.type === "number")
    )
      return;
    const key = e.key.toLowerCase();
    if (drag.current) {
      if (key === "escape") finishDrag(drag.current.pointer, true);
      return;
    }
    if (orbit.current) return;
    if (e.ctrlKey || e.metaKey) {
      if (key === "z" && !e.shiftKey) undo();
      else if (key === "y" || key === "z") redo();
      else return;
    } else {
      if (e.target !== stage.current) return;
      const dx = Number(key === "arrowright") - Number(key === "arrowleft");
      const dy = Number(key === "arrowdown") - Number(key === "arrowup");
      if (key === "escape") select(0);
      else if (key === "home" && three) resetView();
      else if (key === "r" && item && !e.repeat) rotate();
      else if (key === "delete" && item) remove();
      else if (dx || dy) {
        if (three) {
          spin((yaw + dx * 5 + 360) % 360);
          tilt(clamp(elev - dy * 5, 15, 80));
        } else if (item) {
          const step = e.shiftKey ? 10 : 1;
          patch({ x: item.x + dx * step, y: item.y + dy * step }, "nudge" + id);
        } else return;
      } else return;
    }
    e.preventDefault();
  }
  async function open(f: File) {
    const ticket = ++revision.current;
    try {
      if (f.size > 200000) {
        notify("Choose a RoomCraft JSON plan up to 200 KB.");
        return;
      }
      const plan = readRoom(await f.text());
      if (ticket !== revision.current) return;
      notify("");
      commit(plan);
      select(0);
    } catch {
      if (ticket === revision.current)
        notify("Choose a RoomCraft JSON plan with valid dimensions.");
    }
  }
  async function output(format: string) {
    working(true);
    notify("");
    try {
      const original = stage.current!.querySelector("svg")!;
      const cloned = original.cloneNode(true) as SVGSVGElement;
      cloned.querySelectorAll("[data-guide]").forEach((e) => e.remove());
      const box = original.viewBox.baseVal,
        w = 2300,
        h = Math.round((w * box.height) / box.width);
      const scale = Math.min(1, 3200 / h),
        c = document.createElement("canvas");
      c.width = Math.round(w * scale);
      c.height = Math.round(h * scale);
      cloned.setAttribute("width", String(c.width));
      cloned.setAttribute("height", String(c.height));
      const ctx = c.getContext("2d")!;
      ctx.fillStyle = "#f4f2ed";
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(
        await svgImage(new XMLSerializer().serializeToString(cloned)),
        0,
        0,
      );
      const img = await raster(c);
      if (format === "png") {
        download(img, "roomcraft.png");
        return;
      }
      const { PDFDocument } = await import("pdf-lib");
      const doc = await PDFDocument.create(),
        plan = await doc.embedPng(await img.arrayBuffer()),
        page = doc.addPage([842, 595]);
      const ratio = Math.min(580 / c.width, 510 / c.height),
        dw = c.width * ratio,
        dh = c.height * ratio;
      page.drawText("RoomCraft   /   " + room.w + " x " + room.d + " cm", {
        x: 24,
        y: 550,
        size: 17,
      });
      page.drawImage(plan, {
        x: 24 + (580 - dw) / 2,
        y: 22 + (510 - dh) / 2,
        width: dw,
        height: dh,
      });
      for (let j = 0; j < Math.max(1, Math.ceil(room.items.length / 31)); j++) {
        const p = j ? doc.addPage([842, 595]) : page;
        p.drawText("Pieces   /   W x D x H in cm", {
          x: 624,
          y: 550,
          size: 12,
        });
        room.items
          .slice(j * 31, j * 31 + 31)
          .forEach((i, k) =>
            p.drawText(
              j * 31 +
                k +
                1 +
                ". " +
                i.kind +
                "     " +
                i.w +
                " x " +
                i.d +
                " x " +
                i.h,
              { x: 624, y: 522 - 16 * k, size: 10 },
            ),
          );
      }
      download(
        new Blob([new Uint8Array(await doc.save())], {
          type: "application/pdf",
        }),
        "roomcraft.pdf",
      );
    } catch {
      notify(
        "Unable to save this view. Try a smaller room or switch to plan view.",
      );
    } finally {
      working(false);
    }
  }
  const { w, d } = room,
    { m, font } = grid(room);
  return (
    <section
      className="roomcraft"
      onKeyDown={shortcuts}
      onKeyUp={() => {
        group.current = "";
      }}
      onBlur={() => {
        group.current = "";
      }}
    >
      <div className="intro">
        <div>
          <h1>Room planner</h1>
          <p>Arrange furniture to scale, then inspect your layout in 3D.</p>
        </div>
        <div className="tools">
          <button
            type="button"
            className="btn"
            onClick={() => file.current?.click()}
          >
            <FolderOpen />
            Open
          </button>
          <input
            hidden
            type="file"
            ref={file}
            accept=".json"
            onChange={(e) => {
              if (e.target.files?.[0]) open(e.target.files[0]);
              e.target.value = "";
            }}
          />
          <button
            type="button"
            className="btn"
            onClick={() => download(JSON.stringify(room), "roomcraft.json")}
          >
            <Save />
            Save plan
          </button>
          <button
            type="button"
            className="btn"
            disabled={busy}
            onClick={() => output("png")}
          >
            <ImageDown />
            PNG
          </button>
          <button
            type="button"
            className="btn primary"
            disabled={busy}
            onClick={() => output("pdf")}
          >
            <FileDown />
            Export PDF
          </button>
        </div>
      </div>
      {!draftAvailable && (
        <p className="message" role="status">
          Draft storage is unavailable. Save a plan before leaving.
        </p>
      )}
      {msg && (
        <p role="status" className="message">
          {msg}
        </p>
      )}
      <div className="deck">
        <div className="stack">
          <div className="card">
            <div className="bar">
              <div className="panes">
                <button
                  type="button"
                  aria-pressed={three}
                  onClick={() => view(true)}
                >
                  <Box />
                  3D view
                </button>
                <button
                  type="button"
                  aria-pressed={!three}
                  onClick={() => view(false)}
                >
                  <PanelsTopLeft />
                  Floor plan
                </button>
              </div>
              <div className="tools">
                <span className="code">{((w * d) / 10000).toFixed(2)} m²</span>
                <button
                  type="button"
                  className="tool"
                  disabled={!past.length}
                  aria-label="Undo"
                  title="Undo (Ctrl+Z)"
                  onClick={undo}
                >
                  <Undo2 />
                </button>
                <button
                  type="button"
                  className="tool"
                  disabled={!future.length}
                  aria-label="Redo"
                  title="Redo (Ctrl+Shift+Z)"
                  onClick={redo}
                >
                  <Redo2 />
                </button>
              </div>
            </div>
            <section
              className="stage"
              tabIndex={0}
              aria-label={three ? "3D view" : "Floor plan"}
              aria-describedby="room-shortcuts"
              ref={stage}
              onPointerDown={(e) => {
                if (!e.isPrimary || e.button !== 0 || orbit.current) return;
                e.currentTarget.focus({ preventScroll: true });
                if (!three) return;
                e.currentTarget.setPointerCapture(e.pointerId);
                orbit.current = {
                  x: e.clientX,
                  y: e.clientY,
                  a: yaw,
                  b: elev,
                  pointer: e.pointerId,
                  moved: false,
                  target: Number(
                    (e.target as Element)
                      .closest("[data-piece-id]")
                      ?.getAttribute("data-piece-id") ?? 0,
                  ),
                };
              }}
              onPointerMove={(e) => {
                const p = orbit.current;
                if (!p || !three || p.pointer !== e.pointerId) return;
                const dx = e.clientX - p.x,
                  dy = e.clientY - p.y;
                if (!p.moved && Math.hypot(dx, dy) < 4) return;
                p.moved = true;
                spin(((Math.round(p.a - dx * 0.45) % 360) + 360) % 360);
                tilt(clamp(Math.round(p.b - dy * 0.35), 15, 80));
              }}
              onPointerUp={(e) => {
                const p = orbit.current;
                if (!p || p.pointer !== e.pointerId) return;
                if (!p.moved) select(p.target);
                orbit.current = null;
              }}
              onLostPointerCapture={(e) => {
                if (orbit.current?.pointer === e.pointerId)
                  orbit.current = null;
              }}
              onPointerCancel={(e) => {
                if (orbit.current?.pointer === e.pointerId)
                  orbit.current = null;
              }}
            >
              {three ? (
                <Diorama room={room} deg={yaw} tilt={elev} selected={id} />
              ) : (
                <svg
                  className="scene"
                  role="img"
                  aria-label="Room plan in centimetres"
                  viewBox={[-m, -m, w + 2 * m, d + 2 * m].join(" ")}
                  onPointerMove={move}
                  onPointerUp={(e) => finishDrag(e.pointerId)}
                  onPointerCancel={(e) => finishDrag(e.pointerId, true)}
                  onLostPointerCapture={(e) => finishDrag(e.pointerId, true)}
                >
                  <pattern
                    id="grid-plan"
                    width="25"
                    height="25"
                    patternUnits="userSpaceOnUse"
                  >
                    <path
                      d="M0 25V0H25"
                      fill="none"
                      stroke="#1c2525"
                      strokeOpacity=".18"
                      strokeWidth=".6"
                    />
                  </pattern>
                  <rect
                    width={w}
                    height={d}
                    fill={room.floor}
                    stroke="#35403c"
                    strokeWidth={m * 0.1}
                  />
                  <rect
                    width={w}
                    height={d}
                    fill="url(#grid-plan)"
                    onPointerDown={(e) => {
                      if (e.isPrimary && e.button === 0 && !drag.current)
                        select(0);
                    }}
                  />
                  <g
                    fontFamily="Arial,sans-serif"
                    fontSize={font}
                    textAnchor="middle"
                    fill="#35403c"
                  >
                    <text x={w / 2} y={-m * 0.32}>
                      {w} cm
                    </text>
                    <text
                      transform={
                        "translate(" + -m * 0.32 + " " + d / 2 + ") rotate(-90)"
                      }
                    >
                      {d} cm
                    </text>
                  </g>
                  {[...room.items]
                    .sort(
                      (a, b) =>
                        Number(b.kind === "Rug") - Number(a.kind === "Rug"),
                    )
                    .map((i) => {
                      const f = footprint(i);
                      return (
                        <g
                          key={i.id}
                          transform={"translate(" + i.x + " " + i.y + ")"}
                          data-piece={i.kind}
                          onPointerDown={(e) => {
                            if (!e.isPrimary || e.button !== 0 || drag.current)
                              return;
                            const svg = e.currentTarget.ownerSVGElement!,
                              p = coord(svg, e.clientX, e.clientY);
                            svg.setPointerCapture(e.pointerId);
                            revision.current++;
                            setMoving(true);
                            select(i.id);
                            drag.current = {
                              pointer: e.pointerId,
                              startX: e.clientX,
                              startY: e.clientY,
                              seed: room,
                              item: i,
                              x: p.x - i.x,
                              y: p.y - i.y,
                              source: svg,
                              changed: false,
                            };
                          }}
                        >
                          <title>
                            {i.kind + " " + f.w + " × " + f.d + " cm"}
                          </title>
                          <rect
                            width={f.w}
                            height={f.d}
                            fill={i.color}
                            stroke={tint(i.color, -0.42)}
                            strokeWidth="1"
                            rx={i.kind === "Plant" ? f.w / 2 : 4}
                          />
                          <g
                            transform={
                              "translate(" +
                              f.w / 2 +
                              " " +
                              f.d / 2 +
                              ") rotate(" +
                              i.angle +
                              ")"
                            }
                          >
                            <rect
                              x={-i.w * 0.38}
                              y={-i.d * 0.43}
                              width={i.w * 0.76}
                              height={i.d * 0.075}
                              fill={tint(i.color, -0.18)}
                              rx="1"
                            />
                          </g>
                          <text
                            x={f.w / 2}
                            y={f.d / 2}
                            fontFamily="Arial"
                            fontWeight="600"
                            textAnchor="middle"
                            dominantBaseline="central"
                            fontSize={Math.min(
                              14,
                              (f.w * 1.43) / i.kind.length,
                              f.d * 0.27,
                            )}
                            stroke="white"
                            fill="#243531"
                            strokeWidth="2.4"
                            paintOrder="stroke"
                          >
                            {i.kind}
                          </text>
                          {(i.id === id || collisions.includes(i.id)) && (
                            <rect
                              data-guide=""
                              stroke={
                                collisions.includes(i.id)
                                  ? "#b83225"
                                  : "#087a69"
                              }
                              strokeWidth="3"
                              width={f.w}
                              height={f.d}
                              fill="none"
                              rx="4"
                            />
                          )}
                        </g>
                      );
                    })}
                </svg>
              )}
            </section>
            <div className="bar">
              {three ? (
                <>
                  <label className="check">
                    Orbit{" "}
                    <input
                      type="range"
                      min={0}
                      max={359}
                      value={yaw}
                      onChange={(e) => spin(+e.target.value)}
                    />
                  </label>
                  <label className="check">
                    Tilt
                    <input
                      type="range"
                      min={15}
                      max={80}
                      value={elev}
                      onChange={(e) => tilt(+e.target.value)}
                    />
                  </label>
                  <button
                    type="button"
                    className="tool"
                    aria-label="Reset view"
                    title="Reset view"
                    onClick={resetView}
                  >
                    <RotateCcw />
                  </button>
                </>
              ) : (
                <>
                  <p className="hint">
                    Drag pieces to move them. Grid squares are 25 cm.
                  </p>
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={snap}
                      onChange={(e) => toggle(e.target.checked)}
                    />
                    Snap to 5 cm
                  </label>
                </>
              )}
              {item && (
                <button
                  type="button"
                  className="subtle"
                  onClick={() => {
                    inspector.current?.focus({ preventScroll: true });
                    inspector.current?.scrollIntoView({ block: "start" });
                  }}
                >
                  {item.kind} · {size?.w} × {size?.d} cm ↓
                </button>
              )}
              <p id="room-shortcuts" className="hint full">
                {three
                  ? "Drag or use the arrow keys to orbit. Home resets the view."
                  : "Arrow keys move 1 cm. Hold Shift for 10 cm. R rotates the selected piece."}
              </p>
            </div>
          </div>
          {collisions.length > 0 && (
            <p className="message" role="status">
              {collisions.length} pieces overlap. Check the red outlines in the
              floor plan.
            </p>
          )}
          <div className="card controls">
            <div className="tools end">
              <h2>Furniture</h2>
              <span className="hint">Select a piece to add it</span>
            </div>
            <div className="inventory">
              {names.map((n) => (
                <button
                  type="button"
                  key={n}
                  className="btn"
                  onClick={() => add(n)}
                  aria-label={"Add " + n}
                >
                  <span style={{ background: catalog[n][3] }} />
                  {n}
                  <Plus />
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="card controls">
          <div className="part">
            <h2>Room dimensions</h2>
            <div className="split">
              <NumberBox
                title="Width (cm)"
                value={w}
                min={150}
                max={1200}
                set={(v) => resize({ w: v })}
              />
              <NumberBox
                title="Depth (cm)"
                value={d}
                min={150}
                max={1200}
                set={(v) => resize({ d: v })}
              />
            </div>
            <div className="tools end">
              {(["floor", "wall"] as const).map((k) => (
                <label key={k} className="check">
                  <input
                    type="color"
                    value={room[k]}
                    onChange={(e) =>
                      commit({ ...room, [k]: e.target.value }, k)
                    }
                  />
                  {k === "floor" ? "Floor" : "Walls"}
                </label>
              ))}
            </div>
          </div>
          <div className="part">
            <label>
              Selected piece
              <select
                ref={inspector}
                className="field"
                value={id}
                onChange={(e) => select(+e.target.value)}
              >
                <option value={0}>
                  Choose from {room.items.length} pieces
                </option>
                {room.items.map((i, k) => (
                  <option key={i.id} value={i.id}>
                    {k + 1}. {i.kind} · {i.w} × {i.d}
                  </option>
                ))}
              </select>
            </label>
            {item && size ? (
              <div className="part" key={id}>
                <div className="tools end">
                  <input
                    aria-label="Furniture colour"
                    type="color"
                    value={item.color}
                    onChange={(e) =>
                      patch({ color: e.target.value }, "color" + id)
                    }
                  />
                  <div className="tools">
                    <button
                      type="button"
                      className="tool"
                      aria-label="Rotate piece"
                      title="Rotate piece"
                      onClick={rotate}
                    >
                      <RotateCw />
                    </button>
                    <button
                      type="button"
                      className="tool"
                      aria-label="Duplicate piece"
                      title="Duplicate piece"
                      onClick={() => add(item.kind, item)}
                    >
                      <Copy />
                    </button>
                    <button
                      type="button"
                      className="tool remove-piece"
                      aria-label="Remove piece"
                      title="Remove piece"
                      onClick={remove}
                    >
                      <Trash2 />
                    </button>
                  </div>
                </div>
                <div className="thirds">
                  {(["w", "d", "h"] as const).map((k, i) => (
                    <NumberBox
                      key={k}
                      title={["Width", "Depth", "Height"][i]}
                      value={item[k]}
                      min={i === 2 ? 1 : 10}
                      max={
                        i === 2
                          ? 260
                          : k === "w"
                            ? item.angle % 180
                              ? d
                              : w
                            : item.angle % 180
                              ? w
                              : d
                      }
                      set={(v) => patch({ [k]: v })}
                    />
                  ))}
                </div>
                <div className="split">
                  <NumberBox
                    title="Left (cm)"
                    value={item.x}
                    max={w - size.w}
                    set={(x) => patch({ x })}
                  />
                  <NumberBox
                    title="Top (cm)"
                    value={item.y}
                    max={d - size.d}
                    set={(y) => patch({ y })}
                  />
                </div>
                <div className="tools end">
                  {[
                    [0, -1],
                    [-1, 0],
                    [1, 0],
                    [0, 1],
                  ].map(([x, y], k) => {
                    const Icon = [ArrowUp, ArrowLeft, ArrowRight, ArrowDown][k];
                    return (
                      <button
                        type="button"
                        key={x + "-" + y}
                        className="tool"
                        title={"Move " + ["up", "left", "right", "down"][k]}
                        aria-label={
                          "Move " + ["up", "left", "right", "down"][k]
                        }
                        onClick={() =>
                          patch({
                            x: item.x + x * (snap ? 5 : 1),
                            y: item.y + y * (snap ? 5 : 1),
                          })
                        }
                      >
                        <Icon />
                      </button>
                    );
                  })}
                  <span className="code">{item.angle}°</span>
                </div>
                <p className="hint">
                  {size.w} × {size.d} cm · → {w - size.w - item.x} cm · ↓{" "}
                  {d - size.d - item.y} cm
                </p>
                <button
                  type="button"
                  className="subtle"
                  onClick={() => {
                    stage.current?.focus({ preventScroll: true });
                    stage.current?.scrollIntoView({ block: "center" });
                  }}
                >
                  ↑ {three ? "3D view" : "Floor plan"}
                </button>
              </div>
            ) : (
              <p className="hint">
                Pick a piece in the scene to adjust its position, size, colour
                and rotation. Drag the scene to change your viewpoint.
              </p>
            )}
          </div>
          <div className="part">
            <h2>Starting layouts</h2>
            <div className="split">
              {["Lounge", "Bedroom", "Office", "Empty"].map((name) => (
                <button
                  type="button"
                  className="btn"
                  key={name}
                  onClick={() => {
                    commit(sample(name));
                    select(0);
                  }}
                >
                  {name}
                </button>
              ))}
            </div>
            <p className="hint">
              All sizes are in centimetres. Check actual clearances before
              buying furniture. The 3D view uses low cutaway walls.
            </p>
            {ready && draftAvailable && (
              <p className="hint">
                This tab keeps a draft on reload. Use Save plan to keep a file.
              </p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
