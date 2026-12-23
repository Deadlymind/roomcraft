// The room as a PDF: the plan as a vector drawing at a scale that is printed on a ruler,
// the list of furniture beside or below it, and the view in 3D on a second page.
import type { PDFFont, PDFImage, PDFPage, Color } from "pdf-lib";
import { rtl } from "@/i18n";
import { barLength, pointsPerCm, rulers, scaleFor } from "@/room/scale";
import { lettersFor, tileOf } from "./letters";
import { ink, listColumns, type Sheet, table } from "./sheet";

type PdfRow = { number: string; name: string; size: string; count: string };
type PdfContent = {
  lang: string;
  title: string;
  paper: keyof typeof papers;
  /** What the room is measured in. It decides which ruler the scale is on. */
  unit: keyof typeof rulers;
  /** Lines under the title: size of the room, floor, time of the sun. */
  facts: string[];
  /** For a scale such as 1:50, given as 50. */
  scaleText: (scale: number) => string;
  /** For the length of the scale bar in centimetres. */
  barText: (cm: number) => string;
  north: { /** Degrees clockwise from the top of the plan. */ turn: number; letter: string };
  heads: { name: string; size: string; count: string };
  rows: PdfRow[];
  empty: string;
  /** The width of the room, for a scale bar that suits it. */
  wide: number;
  sheet: (unit: number) => Sheet;
  /** A picture of the room as JPEG, when the browser can make one. */
  view: { image: Blob; width: number; height: number; text: string } | null;
};

/** Sheets on their side, in points. */
const papers = { a4: { w: 841.89, h: 595.28 }, letter: { w: 792, h: 612 } } as const;
const margin = 34;
const muted = "#5b6f67";
const hair = "#b9c4be";

export async function pdf(content: PdfContent): Promise<Blob> {
  const { PDFDocument, PDFHexString, PDFName, PDFOperator, PDFOperatorNames, StandardFonts, degrees, endMarkedContent, rgb } = await import("pdf-lib");
  const page = papers[content.paper];
  const ruler = rulers[content.unit];
  const doc = await PDFDocument.create();
  doc.setTitle(content.title);
  doc.setLanguage(content.lang);
  doc.setCreator("RoomCraft");
  doc.setProducer("RoomCraft");
  const fonts: [regular: PDFFont, bold: PDFFont] = [await doc.embedFont(StandardFonts.Helvetica), await doc.embedFont(StandardFonts.HelveticaBold)];
  const known = new Set(fonts[0].getCharacterSet());
  /** Without the marks that keep numbers in order in a sentence from right to left. A size alone needs none. */
  const plain = (text: string): string => text.replace(/[\u2066\u2069]/g, "");
  const written = (text: string): boolean => Array.from(plain(text)).every((char) => known.has(char.codePointAt(0) ?? 0));
  const color = (value: string): Color => rgb(Number.parseInt(value.slice(1, 3), 16) / 255, Number.parseInt(value.slice(3, 5), 16) / 255, Number.parseInt(value.slice(5, 7), 16) / 255);

  /** Texts in scripts that the letters of a PDF don't have, as pictures that can still be copied as text. */
  const tiles = new Map<string, { image: PDFImage; width: number; height: number; baseline: number }>();
  const prepare = async (texts: readonly { text: string; bold: boolean; color: string }[]) => {
    const missing = texts.filter(({ text }) => !written(text));
    if (!missing.length) return;
    await lettersFor(missing.map(({ text }) => text));
    for (const one of missing) {
      const key = `${one.text}|${one.bold}|${one.color}`;
      if (tiles.has(key)) continue;
      const { png, ...tile } = await tileOf(one.text, one.bold, one.color);
      tiles.set(key, { ...tile, image: await doc.embedPng(await png.arrayBuffer()) });
    }
  };

  type Ink = { bold?: boolean; color?: string };
  const widthOf = (text: string, size: number, { bold = false, color: tone = ink }: Ink = {}): number => (written(text) ? fonts[bold ? 1 : 0].widthOfTextAtSize(plain(text), size) : (tiles.get(`${text}|${bold}|${tone}`)?.width ?? 0) * size);
  /** Writes a line from its left end, turned around that point. Coordinates are those of the PDF: y goes up. */
  const write = (on: PDFPage, text: string, x: number, y: number, size: number, look: Ink = {}, turn = 0) => {
    const { bold = false, color: tone = ink } = look;
    if (written(text)) {
      on.drawText(plain(text), { x, y, size, font: fonts[bold ? 1 : 0], color: color(tone), rotate: degrees(turn) });
      return;
    }
    const tile = tiles.get(`${text}|${bold}|${tone}`);
    if (!tile) return;
    const angle = (turn * Math.PI) / 180;
    const drop = (tile.height - tile.baseline) * size;
    on.pushOperators(PDFOperator.of(PDFOperatorNames.BeginMarkedContentSequence, [PDFName.of("Span"), doc.context.obj({ ActualText: PDFHexString.fromText(text) }).toString()]));
    on.drawImage(tile.image, { x: x + Math.sin(angle) * drop, y: y - Math.cos(angle) * drop, width: tile.width * size, height: tile.height * size, rotate: degrees(turn) });
    on.pushOperators(endMarkedContent());
  };
  /** A cell of a table. Tables run from the right in languages that do. */
  const cell = (on: PDFPage, text: string, frame: { x: number; w: number }, at: { from: number; w: number; end?: boolean }, y: number, size: number, look: Ink = {}) => {
    const long = widthOf(text, size, look);
    const fit = Math.min(1, at.w / Math.max(1, long));
    const mirrored = rtl();
    const left = mirrored ? frame.x + frame.w - at.from - at.w : frame.x + at.from;
    const atRight = Boolean(at.end) !== mirrored;
    write(on, text, atRight ? left + at.w - long * fit : left, y, size * fit, look);
  };

  // The plan
  const space = { w: page.w - margin * 2, h: page.h - margin * 2 - 74 };
  const scale = scaleFor((unit) => content.sheet(unit).box, space, ruler, (drawn) => listColumns(space, drawn, content.rows.length).length > 0);
  const cm = pointsPerCm(scale);
  const bar = barLength(content.wide, ruler);
  const sheet = content.sheet(1 / cm);
  const drawn = { w: sheet.box.w * cm, h: sheet.box.d * cm };
  const columnsHere = listColumns(space, drawn, content.rows.length);
  /** Pages run from the right in languages that do. */
  const across = (from: number, w: number): number => (rtl() ? page.w - margin - from - w : margin + from);

  await prepare([
    ...sheet.marks.flatMap((one) => (one.type === "text" ? [{ text: one.text, bold: Boolean(one.bold), color: one.color }] : [])),
    { text: content.title, bold: true, color: ink },
    { text: content.north.letter, bold: true, color: ink },
    ...[content.scaleText(scale), content.barText(bar), ...content.facts, content.heads.name, content.heads.size, content.heads.count, content.empty, content.view?.text ?? ""].map((text) => ({ text, bold: false, color: muted })),
    ...content.rows.flatMap((row) => [row.name, row.size, row.count, row.number].map((text) => ({ text, bold: false, color: ink }))),
  ]);

  const first = doc.addPage([page.w, page.h]);
  const top = page.h - margin;
  const left = across(0, drawn.w);
  // From centimetres of the room to points of the page.
  const px = (x: number) => left + (x - sheet.box.x) * cm;
  const py = (y: number) => top - (y - sheet.box.y) * cm;
  for (const mark of sheet.marks) {
    if (mark.type === "path") {
      const { d, at = [0, 0, 0], fill, stroke, width = 0, dash } = mark;
      first.drawSvgPath(d, { x: px(at[0]), y: py(at[1]), rotate: degrees(-at[2]), scale: cm, color: fill ? color(fill) : undefined, borderColor: stroke ? color(stroke) : undefined, borderWidth: stroke ? width : 0, borderDashArray: dash ? [...dash] : undefined });
      continue;
    }
    const size = mark.size * cm;
    const turn = -(mark.turn ?? 0);
    const half = widthOf(mark.text, size, { bold: mark.bold, color: mark.color }) / 2;
    const angle = (turn * Math.PI) / 180;
    write(first, mark.text, px(mark.x) - Math.cos(angle) * half, py(mark.y) - Math.sin(angle) * half, size, { bold: mark.bold, color: mark.color }, turn);
  }

  // The title block. At its end stands the scale, with the arrow to the north beside whatever is wider: the bar or the words.
  const foot = margin + 46;
  const whole = { x: margin, w: space.w };
  const scaled = Math.max(bar * cm, Math.min(widthOf(content.scaleText(scale), 8.5, { color: muted }), space.w * 0.4));
  const rule = (on: PDFPage, x: number, w: number, y: number, tone = ink, thick = 1) => on.drawLine({ start: { x, y }, end: { x: x + w, y }, thickness: thick, color: color(tone) });
  rule(first, margin, space.w, foot, ink, 1.4);
  cell(first, content.title, whole, { from: 0, w: space.w * 0.42 }, foot - 24, 21, { bold: true });
  content.facts.forEach((text, index) => {
    cell(first, text, whole, { from: 0, w: space.w - scaled - 70 }, foot - 38 - index * 11.5, 8.5, { color: muted });
  });
  const barX = rtl() ? margin : page.w - margin - bar * cm;
  for (let i = 0; i < 4; i += 1) first.drawRectangle({ x: barX + (i * bar * cm) / 4, y: foot - 16, width: (bar * cm) / 4, height: 4, color: color(i % 2 ? "#ffffff" : ink), borderColor: color(ink), borderWidth: 0.6 });
  cell(first, content.barText(bar), { x: barX, w: bar * cm }, { from: 0, w: bar * cm, end: true }, foot - 27, 8.5, { color: muted });
  cell(first, content.scaleText(scale), whole, { from: space.w - scaled, w: scaled, end: true }, foot - 40, 8.5, { color: muted });

  // So low that its letter stays clear of the line above when north is at the top.
  const arrow = { x: across(space.w - scaled - 34, 0), y: foot - 29 };
  first.drawCircle({ ...arrow, size: 14, borderColor: color(ink), borderWidth: 0.8, color: color("#ffffff") });
  first.drawSvgPath("M0 -13L4.6 6L0 3L-4.6 6z", { ...arrow, rotate: degrees(-content.north.turn), color: color(ink) });
  const north = (content.north.turn * Math.PI) / 180;
  write(first, content.north.letter, arrow.x + Math.sin(north) * 21 - widthOf(content.north.letter, 9, { bold: true }) / 2, arrow.y + Math.cos(north) * 21 - 3, 9, { bold: true });

  // The list
  /** The sizes get as much room as the longest of them and what stands above them, so that both stay as large as the names. */
  const wanted = Math.max(80, widthOf(content.heads.size, 8), ...content.rows.map((row) => widthOf(row.size, 9)));
  const columns = (w: number) => {
    const size = Math.min(wanted + 1, w * 0.42);
    return { number: { from: 0, w: 16 }, name: { from: 19, w: w - size - 51 }, count: { from: w - size - 29, w: 21, end: true }, size: { from: w - size, w: size, end: true } };
  };
  const list = (on: PDFPage, { from, down, w }: { from: number; down: number; w: number }, rows: readonly PdfRow[]): void => {
    const box = { x: across(from, w), w };
    const head = top - down;
    const at = columns(w);
    cell(on, content.heads.name, box, at.name, head - 9, 8, { color: muted });
    cell(on, content.heads.count, box, at.count, head - 9, 8, { color: muted });
    cell(on, content.heads.size, box, at.size, head - 9, 8, { color: muted });
    rule(on, box.x, box.w, head - table.head, ink, 0.8);
    rows.forEach((row, index) => {
      const y = head - table.head - table.line * (index + 1) + 4.4;
      cell(on, row.number, box, at.number, y, 9);
      cell(on, row.name, box, at.name, y, 9);
      cell(on, row.count, box, at.count, y, 9);
      cell(on, row.size, box, at.size, y, 9);
      rule(on, box.x, box.w, y - 4.4, hair, 0.4);
    });
    if (!rows.length) cell(on, content.empty, box, { from: 0, w }, head - 28, 9, { color: muted });
  };
  const rest = [...content.rows];
  for (const column of columnsHere) list(first, column, rest.splice(0, column.lines));

  // The view, and whatever of the list is left over
  if (content.view) {
    const second = doc.addPage([page.w, page.h]);
    const { image, width, height, text } = content.view;
    const wide = Math.min(space.w, ((space.h + 40) * width) / height);
    const tall = (wide * height) / width;
    second.drawImage(await doc.embedJpg(await image.arrayBuffer()), { x: (page.w - wide) / 2, y: top - tall, width: wide, height: tall });
    cell(second, text, whole, { from: 0, w: space.w }, top - tall - 16, 9.5, { color: muted });
  }
  while (rest.length) {
    const more = doc.addPage([page.w, page.h]);
    const w = (space.w - table.gap) / 2;
    const lines = Math.floor((page.h - margin * 2 - table.head) / table.line);
    for (const from of [0, w + table.gap]) if (rest.length) list(more, { from, down: 0, w }, rest.splice(0, lines));
  }
  return new Blob([new Uint8Array(await doc.save())], { type: "application/pdf" });
}
