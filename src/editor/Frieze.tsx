"use client";
// The catalogue: every piece as a drawing, all to one scale, standing on one floor.
import { useEffect, useRef, useState } from "react";
import { OpeningFront, Silhouette } from "@/drawing/pieces";
import { pieceSize } from "@/drawing/units";
import { t } from "@/i18n";
import { catalog, type Group, groups, type Kind, kinds, titleOf } from "@/room/catalog";
import type { Point } from "@/room/geometry";
import { newSize } from "@/room/openings";
import { fresh, type OpeningKind, openingKinds } from "@/room/plan";
import { grid } from "@/settings";
import { useLocale } from "@/use-locale";
import type { Locate } from "./RoomView";

/** Pixels for one centimetre. */
const scale = 0.36;
/** The highest thing in the catalogue: a glass door. */
const tallest = 215;
const building: Group = "Doors, windows, walls";

type Props = {
  onAdd: (kind: Kind) => void;
  onOpening: (kind: OpeningKind) => void;
  /** Adds a piece that the visitor names, and what follows when one was dragged into the room instead. */
  onOwn: () => void;
  onOwned: () => void;
  /** Where the piece would stand while it is carried, or null outside the room. */
  carry: { to: (kind: Kind, spot: Point | null, more?: { name: string }) => void; drop: () => void };
  locate: Locate;
};

/** How large something is when it is added. */
function sizeOf(kind: Kind): string {
  const { w, d, h } = fresh(kind, 0, grid());
  return pieceSize(w, d, h);
}
function openingOf(kind: OpeningKind): string {
  const { w, h } = newSize(kind, grid());
  return pieceSize(w, h);
}

const isRtl = (element: Element): boolean => getComputedStyle(element).direction === "rtl";

export function Frieze({ onAdd, onOpening, onOwn, onOwned, carry, locate }: Props) {
  useLocale();
  const row = useRef<HTMLDivElement>(null);
  const [here, setHere] = useState<Group>(groups[0]);
  /** The piece that the Tab key reaches. The arrow keys go on from there. */
  const [reached, setReached] = useState<string>("Sofa");
  const [ghost, setGhost] = useState<{ kind: Kind; x: number; y: number } | null>(null);
  /** The click that ends a drag must not add a second piece. */
  const dragged = useRef(false);

  const go = (group: Group) => {
    const list = row.current;
    const first = list?.querySelector(`[data-group="${group}"] li`);
    if (!list || !first) return;
    const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const [a, b] = [list.getBoundingClientRect(), first.getBoundingClientRect()];
    list.scrollBy({ left: isRtl(list) ? b.right - a.right : b.left - a.left, behavior: smooth ? "smooth" : "auto" });
  };

  useEffect(() => {
    const list = row.current;
    if (!list) return;
    // The name of the group that is in view is marked.
    const follow = () => {
      const box = list.getBoundingClientRect();
      const rtl = isRtl(list);
      let best: Group = groups[0];
      for (const group of groups) {
        const part = list.querySelector(`[data-group="${group}"] li`)?.getBoundingClientRect();
        if (part && (rtl ? part.right >= box.right - box.width * 0.3 : part.left <= box.left + box.width * 0.3)) best = group;
      }
      const atEnd = Math.abs(list.scrollLeft) + list.clientWidth >= list.scrollWidth - 4;
      setHere(atEnd ? groups[groups.length - 1] : best);
    };
    // A mouse wheel turns only one way, and the row runs the other.
    const wheel = (event: WheelEvent) => {
      if (Math.abs(event.deltaY) <= Math.abs(event.deltaX) || event.ctrlKey) return;
      event.preventDefault();
      list.scrollLeft += isRtl(list) ? -event.deltaY : event.deltaY;
    };
    list.addEventListener("scroll", follow, { passive: true });
    list.addEventListener("wheel", wheel, { passive: false });
    return () => {
      list.removeEventListener("scroll", follow);
      list.removeEventListener("wheel", wheel);
    };
  }, []);

  const lift = (kind: Kind) => (event: React.PointerEvent<HTMLButtonElement>) => {
    dragged.current = false;
    if (event.button !== 0) return;
    const target = event.currentTarget;
    const { pointerId, clientX, clientY } = event;
    const move = (next: PointerEvent) => {
      if (next.pointerId !== pointerId) return;
      if (!dragged.current) {
        if (Math.hypot(next.clientX - clientX, next.clientY - clientY) < 8) return;
        dragged.current = true;
        target.setPointerCapture(pointerId);
      }
      const spot = locate.current?.(next.clientX, next.clientY) ?? null;
      carry.to(kind, spot, kind === "Box" ? { name: t("My piece") } : undefined);
      setGhost(spot ? null : { kind, x: next.clientX, y: next.clientY });
    };
    const end = (next: PointerEvent) => {
      if (next.pointerId !== pointerId) return;
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      setGhost(null);
      if (!dragged.current) return;
      // No click follows when the browser takes the finger over for scrolling.
      if (next.type === "pointercancel") dragged.current = false;
      if (next.type === "pointerup" && locate.current?.(next.clientX, next.clientY)) {
        carry.drop();
        if (kind === "Box") onOwned();
      } else carry.to(kind, null);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
  };

  const walk = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step && event.key !== "Home" && event.key !== "End") return;
    event.preventDefault();
    event.stopPropagation();
    const all = [...event.currentTarget.querySelectorAll<HTMLButtonElement>("button")];
    const at = all.findIndex((one) => one === document.activeElement);
    const next = event.key === "Home" ? 0 : event.key === "End" ? all.length - 1 : at + (step ?? 0) * (isRtl(event.currentTarget) ? -1 : 1);
    const button = all[Math.min(all.length - 1, Math.max(0, next))];
    setReached(button.dataset.kind ?? "Sofa");
    button.focus();
    button.scrollIntoView({ block: "nearest", inline: "nearest" });
  };

  return (
    <>
      <section className="frieze" aria-label="Furniture">
        <div className="frieze-groups">
          {groups.map((group) => (
            <button key={group} type="button" aria-current={here === group ? "true" : undefined} onClick={() => go(group)}>
              {group}
            </button>
          ))}
        </div>
        <div className="frieze-row" ref={row} role="toolbar" aria-label={t("Pieces to add")} aria-orientation="horizontal" tabIndex={-1} onKeyDown={walk}>
          <ul>
            <li>
              <button
                type="button"
                data-kind="Box"
                tabIndex={reached === "Box" ? 0 : -1}
                title={t("Add a piece with your own name and size")}
                onPointerDown={lift("Box")}
                onClick={() => {
                  if (!dragged.current) onOwn();
                  dragged.current = false;
                }}
              >
                <span className="frieze-stand" style={{ height: tallest * scale }}>
                  <svg className="own-piece" width="40" height="36" viewBox="0 0 40 36" aria-hidden="true">
                    <path d="M1 36V1H39V36" strokeDasharray="5 4" />
                    <path d="M20 11V26M12.5 18.5H27.5" />
                  </svg>
                </span>
                <span>Your own piece</span>
              </button>
            </li>
          </ul>
          {groups.map((group) => (
            <ul key={group} data-group={group} aria-label={t(group)}>
              {group === building &&
                openingKinds.map((kind) => (
                  <li key={kind}>
                    <button type="button" data-kind={kind} tabIndex={reached === kind ? 0 : -1} title={`${t(kind)}, ${openingOf(kind)}`} onClick={() => onOpening(kind)}>
                      <span className="frieze-stand" style={{ height: tallest * scale }}>
                        <OpeningFront kind={kind} scale={scale} />
                      </span>
                      <span>{kind}</span>
                    </button>
                  </li>
                ))}
              {kinds
                .filter((kind) => catalog[kind].group === group && kind !== "Box")
                .map((kind) => (
                  <li key={kind}>
                    <button
                      type="button"
                      data-kind={kind}
                      tabIndex={reached === kind ? 0 : -1}
                      title={`${t(titleOf(kind))}, ${sizeOf(kind)}`}
                      onPointerDown={lift(kind)}
                      onClick={() => {
                        if (!dragged.current) onAdd(kind);
                        dragged.current = false;
                      }}
                    >
                      <span className={kind === "Hanging lamp" ? "frieze-stand hangs" : "frieze-stand"} style={{ height: tallest * scale }}>
                        <Silhouette kind={kind} scale={scale} />
                      </span>
                      <span>{titleOf(kind)}</span>
                    </button>
                  </li>
                ))}
            </ul>
          ))}
        </div>
      </section>
      {ghost && (
        <div className="ghost" style={{ left: ghost.x, top: ghost.y }}>
          <Silhouette kind={ghost.kind} scale={0.6} />
        </div>
      )}
    </>
  );
}
