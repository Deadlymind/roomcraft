"use client";
// The top of the workspace: which room this is, its two layouts, one step back, and the way out.
import { Box, ChevronDown, Columns2, Copy, FileDown, FolderOpen, Image, Link, PenTool, Redo2, ShoppingBasket, Undo2 } from "lucide-react";
import { t } from "@/i18n";
import { SendMenu } from "@/kit";
import { addLayout } from "@/room/edit";
import { limits } from "@/room/plan";
import { choose, type Paper, paper } from "@/settings";
import { useLocale } from "@/use-locale";
import { Drop } from "./Drop";
import { Pick } from "./fields";
import type { Files } from "./useFiles";
import type { RoomState } from "./useRoom";

const look = { size: 20, strokeWidth: 1.75, "aria-hidden": true } as const;

/** Two layouts of the furniture in the same room, and the button that shows both. */
export function Layouts({ room, comparing, onCompare }: { room: RoomState; comparing: boolean; onCompare: (on: boolean) => void }) {
  useLocale();
  const { doc, edit } = room;
  if (doc.layouts.length < 2)
    return (
      <button type="button" className="btn quiet" onClick={() => edit(addLayout)} title={t("Copies the furniture, so that you can try it another way")}>
        <Columns2 {...look} />
        <span>Try a second layout</span>
      </button>
    );
  return (
    <div className="layouts">
      <Pick
        label="Layout"
        quiet
        value={String(doc.active)}
        options={[
          { value: "0", label: t("Layout {letter}", { letter: "A" }) },
          { value: "1", label: t("Layout {letter}", { letter: "B" }) },
        ]}
        onChange={(value) => {
          room.choose(null);
          edit((from) => ({ ...from, active: Number(value) }), "layout");
        }}
      />
      <button type="button" className="btn quiet" aria-pressed={comparing} onClick={() => onCompare(!comparing)}>
        <Columns2 {...look} />
        <span>Compare</span>
      </button>
    </div>
  );
}

function Downloads({ files }: { files: Files }) {
  useLocale();
  const { busy } = files;
  return (
    <div className="downloads">
      <button type="button" className="btn solid" onClick={files.pdf} disabled={busy === "pdf"} aria-busy={busy === "pdf"}>
        <FileDown {...look} />
        <span>Download PDF</span>
      </button>
      <Drop name={t("More ways to save this room")} quiet icon={<ChevronDown {...look} />} className="btn solid" sheetClass="menu-sheet">
        {(close) => {
          const row = (icon: React.ReactNode, name: string, about: string, run: () => void, waiting = false) => (
            <button
              type="button"
              disabled={waiting}
              onClick={() => {
                close();
                run();
              }}
            >
              {icon}
              <span>
                <strong>{name}</strong>
                <small>{about}</small>
              </span>
            </button>
          );
          return (
            <>
              {row(<PenTool {...look} />, t("PDF"), t("The plan to scale, the list of pieces and a view of the room"), files.pdf, busy === "pdf")}
              <Pick<Paper>
                label="Paper of the PDF"
                value={paper()}
                options={[
                  { value: "a4", label: "A4" },
                  { value: "letter", label: "US Letter" },
                ]}
                onChange={(next) => choose({ paper: next })}
              />
              {row(<Image {...look} />, t("Picture"), t("The view you see now, as a PNG"), files.picture, busy === "picture")}
              {row(<Box {...look} />, t("3D model"), t("A GLB file for Blender and other 3D programs"), files.model, busy === "model")}
              {row(<ShoppingBasket {...look} />, t("Shopping list"), t("A CSV table with all sizes"), files.list)}
              {row(<Copy {...look} />, t("Room file"), t("To go on with later, on any device"), files.room)}
              {row(<Link {...look} />, t("Link to this room"), t("Copies an address that carries the room"), files.link)}
              <SendMenu like={files.toSend.like} make={files.toSend.make} className="send" />
            </>
          );
        }}
      </Drop>
    </div>
  );
}

type Props = { room: RoomState; files: Files; comparing: boolean; onCompare: (on: boolean) => void; onRooms: () => void };

export function Toolbar({ room, files, comparing, onCompare, onRooms }: Props) {
  useLocale();
  const { doc, edit, history } = room;
  // A room from the classic design has no name. Then the words that ask for one need the room.
  const ask = t("Name of the room");
  return (
    <div className="bar">
      <h1 className="unseen">Room editor</h1>
      <input
        type="text"
        className="bar-title"
        value={doc.title}
        style={{ inlineSize: `calc(${Math.min(26, Math.max(7, (doc.title || ask).length)) * 0.56}em + 26px)` }}
        placeholder={ask}
        aria-label={ask}
        maxLength={limits.title}
        onChange={(event) => {
          const title = event.currentTarget.value;
          edit((from) => ({ ...from, title }), "title");
        }}
        data-user-content=""
      />
      <button type="button" className="btn quiet rooms-button" onClick={onRooms}>
        <FolderOpen {...look} />
        <span>Rooms</span>
      </button>
      <Layouts room={room} comparing={comparing} onCompare={onCompare} />
      <span className="bar-gap" />
      <button type="button" className="icon-button" onClick={history.undo} disabled={!history.canUndo} aria-label={t("Undo")} title={history.canUndo ? t("Undo") : t("Nothing to undo")}>
        <Undo2 {...look} />
      </button>
      <button type="button" className="icon-button" onClick={history.redo} disabled={!history.canRedo} aria-label={t("Redo")} title={history.canRedo ? t("Redo") : t("Nothing to redo")}>
        <Redo2 {...look} />
      </button>
      <button type="button" className="btn quiet copy-link" title={t("Copy link")} onClick={files.link}>
        <Link {...look} />
        <span>Copy link</span>
      </button>
      <Downloads files={files} />
    </div>
  );
}
