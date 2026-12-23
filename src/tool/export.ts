import type { PDFImage, PDFPage } from "pdf-lib";
import { t } from "@/i18n";
import { labelFont, type measurements } from "./labels";
import type { Plan } from "./plan";
import { download, raster, svgImage } from "./util";

type Units = ReturnType<typeof measurements>;

// Standalone SVG images cannot see the page's fonts, and PDF's built-in
// Helvetica only supports WinAnsi. Shape those labels in the browser first.
function textTile(text: string, units: Units, outlined = false) {
  const canvas = document.createElement("canvas");
  canvas.lang = units.lang;
  const ctx = canvas.getContext("2d")!;
  const em = 64;
  const font = `${outlined ? 600 : 400} ${em}px ${labelFont}`;
  ctx.font = font;
  ctx.direction = units.direction;
  ctx.textAlign = "center";
  const metrics = ctx.measureText(text);
  const pad = 12;
  const extent = Math.max(
    metrics.width / 2,
    metrics.actualBoundingBoxLeft,
    metrics.actualBoundingBoxRight,
  );
  canvas.width = Math.ceil(2 * (extent + pad));
  const baseline = pad + metrics.actualBoundingBoxAscent;
  canvas.height = Math.ceil(baseline + metrics.actualBoundingBoxDescent + pad);
  // Resizing clears the canvas state, including the font and direction.
  ctx.font = font;
  ctx.direction = units.direction;
  ctx.textAlign = "center";
  if (outlined) {
    ctx.strokeStyle = "white";
    ctx.lineJoin = "round";
    ctx.lineWidth = 10;
    ctx.strokeText(text, canvas.width / 2, baseline);
  }
  ctx.fillStyle = "#243531";
  ctx.fillText(text, canvas.width / 2, baseline);
  return {
    url: canvas.toDataURL("image/png"),
    width: canvas.width / em,
    height: canvas.height / em,
    baseline: baseline / em,
  };
}

function embedPlanLabels(svg: SVGSVGElement, units: Units) {
  // Replace in place so the text on a rug stays under the furniture.
  const tiles = new Map<string, ReturnType<typeof textTile>>();
  for (const node of svg.querySelectorAll("text")) {
    const text = node.textContent || "";
    const piece = node.hasAttribute("stroke");
    const size = Number(
      node.getAttribute("font-size") ??
        node.parentElement?.getAttribute("font-size"),
    );
    const tile = tiles.get(text) ?? textTile(text, units, piece);
    tiles.set(text, tile);
    const image = document.createElementNS("http://www.w3.org/2000/svg", "image");
    image.setAttribute("href", tile.url);
    image.setAttribute("width", String(size * tile.width));
    image.setAttribute("height", String(size * tile.height));
    const x = Number(node.getAttribute("x")) - (size * tile.width) / 2;
    const y =
      Number(node.getAttribute("y")) -
      size * (piece ? tile.height / 2 : tile.baseline);
    image.setAttribute("x", String(x));
    image.setAttribute("y", String(y));
    const transform = node.getAttribute("transform");
    if (transform) image.setAttribute("transform", transform);
    node.replaceWith(image);
  }
}

function inventory(room: Plan, units: Units) {
  return {
    title: "RoomCraft   /   " + units.cm(room.w, room.d),
    heading: t("Pieces"),
    legend: t("Width × Depth × Height (cm)"),
    empty: t("No pieces in this room"),
    rows: room.items.map((item, index) => ({
      name: `${units.number(index + 1)}. ${t(item.kind)}`,
      size: units.dimensions(item.w, item.d, item.h),
    })),
  };
}

async function savePdf(
  img: Blob,
  list: ReturnType<typeof inventory>,
  units: Units,
) {
  const {
    PDFDocument,
    PDFHexString,
    PDFName,
    PDFOperator,
    PDFOperatorNames,
    StandardFonts,
    endMarkedContent,
  } = await import("pdf-lib");
  const doc = await PDFDocument.create();
  doc.setLanguage(units.lang);
  doc.setTitle(list.title);
  doc.setSubject(list.heading + " / " + list.legend);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const available = new Set(font.getCharacterSet());
  const plan = await doc.embedPng(await img.arrayBuffer());
  const fit = Math.min(540 / plan.width, 510 / plan.height);
  const rtl = units.direction === "rtl";
  type Tile = Omit<ReturnType<typeof textTile>, "url"> & { image: PDFImage };
  const tiles = new Map<string, Tile>();

  async function label(
    page: PDFPage,
    text: string,
    x: number,
    y: number,
    width: number,
    size: number,
  ) {
    if (Array.from(text).every((char) => available.has(char.codePointAt(0)!))) {
      const length = font.widthOfTextAtSize(text, size);
      page.drawText(text, {
        font,
        size: size * Math.min(1, width / length),
        x: rtl ? x + width - Math.min(length, width) : x,
        y,
      });
      return;
    }
    let tile = tiles.get(text);
    if (!tile) {
      const { url, ...metrics } = textTile(text, units);
      tile = { ...metrics, image: await doc.embedPng(url) };
      tiles.set(text, tile);
    }
    const scale = Math.min(size, width / tile.width);
    const w = tile.width * scale;
    // Keep the original Unicode string available to readers that support
    // PDF replacement text, even when the visible glyphs need a bitmap.
    const props = doc.context.obj({ ActualText: PDFHexString.fromText(text) });
    page.pushOperators(
      PDFOperator.of(PDFOperatorNames.BeginMarkedContentSequence, [
        PDFName.of("Span"),
        props.toString(),
      ]),
    );
    page.drawImage(tile.image, {
      x: rtl ? x + width - w : x,
      y: y - (tile.height - tile.baseline) * scale,
      width: w,
      height: tile.height * scale,
    });
    page.pushOperators(endMarkedContent());
  }

  const left = rtl ? 278 : 24;
  const table = rtl ? 24 : 584;
  for (let start = 0; start < Math.max(1, list.rows.length); start += 31) {
    const page = doc.addPage([842, 595]);
    await label(page, list.title, left, 550, 540, 17);
    page.drawImage(plan, {
      x: left + (540 - plan.width * fit) / 2,
      y: 22 + (510 - plan.height * fit) / 2,
      width: plan.width * fit,
      height: plan.height * fit,
    });
    await label(page, list.heading, table, 556, 234, 13);
    await label(
      page,
      list.rows.length ? list.legend : list.empty,
      table,
      539,
      234,
      10,
    );
    for (const [i, item] of list.rows.slice(start, start + 31).entries()) {
      const y = 518 - i * 16;
      await label(page, item.name, table + (rtl ? 104 : 0), y, 130, 10);
      await label(page, item.size, table + (rtl ? 0 : 138), y, 96, 10);
    }
  }
  download(
    new Blob([new Uint8Array(await doc.save())], { type: "application/pdf" }),
    "roomcraft.pdf",
  );
}

export async function exportView(
  original: SVGSVGElement,
  room: Plan,
  units: Units,
  format: "png" | "pdf",
) {
  // Capture both the drawing and its translated inventory before yielding.
  const svg = original.cloneNode(true) as SVGSVGElement;
  const list = format === "pdf" ? inventory(room, units) : null;
  svg.querySelectorAll("[data-guide]").forEach((e) => e.remove());
  const box = original.viewBox.baseVal;
  const scale = Math.min(2300 / box.width, 3200 / box.height);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(box.width * scale);
  canvas.height = Math.round(box.height * scale);
  svg.setAttribute("lang", units.lang);
  svg.setAttribute("width", String(canvas.width));
  svg.setAttribute("height", String(canvas.height));
  if (["ar", "ur", "bn", "hi"].includes(units.lang)) {
    const sample = [svg.textContent, list?.heading, list?.legend].join(" ");
    await document.fonts.load(`16px ${labelFont}`, sample).catch(() => []);
    embedPlanLabels(svg, units);
  }
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#f4f2ed";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(await svgImage(new XMLSerializer().serializeToString(svg)), 0, 0);
  const img = await raster(canvas);
  if (list) await savePdf(img, list, units);
  else download(img, "roomcraft.png");
}
