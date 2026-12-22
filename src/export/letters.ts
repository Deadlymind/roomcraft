// Text for pictures and for the PDF, set in the typeface of the page.
import { locale, rtl } from "@/i18n";

/** The typefaces of the page by their real names, which the font loader makes up. */
export const family = (): string => getComputedStyle(document.body).fontFamily;

/** Waits until the letters of these texts are there. Without that a picture would show another typeface. */
export async function lettersFor(texts: readonly string[]): Promise<void> {
  const sample = [...new Set(texts.join(""))].join("");
  await Promise.all([400, 500].map((weight) => document.fonts.load(`${weight} 16px ${family()}`, sample))).catch(() => undefined);
}

export function set(context: CanvasRenderingContext2D, size: number, bold = false): void {
  context.font = `${bold ? 500 : 400} ${size}px ${family()}`;
  context.direction = rtl() ? "rtl" : "ltr";
}

export type Tile = { /** Width, height and the distance from the top to the baseline, for a letter size of 1. */ width: number; height: number; baseline: number; png: Blob };

/** A line of text as a picture, for scripts that the letters of a PDF don't cover. */
export async function tileOf(text: string, bold: boolean, color: string): Promise<Tile> {
  const em = 72;
  const pad = 6;
  const canvas = document.createElement("canvas");
  canvas.lang = locale();
  const context = canvas.getContext("2d");
  if (!context) throw new Error("No canvas");
  set(context, em, bold);
  context.textAlign = "center";
  const box = context.measureText(text);
  const half = Math.max(box.width / 2, box.actualBoundingBoxLeft, box.actualBoundingBoxRight);
  const baseline = Math.ceil(box.actualBoundingBoxAscent) + pad;
  canvas.width = Math.ceil(2 * half) + 2 * pad;
  canvas.height = baseline + Math.ceil(box.actualBoundingBoxDescent) + pad;
  // A new size clears everything that was set.
  set(context, em, bold);
  context.textAlign = "center";
  context.fillStyle = color;
  context.fillText(text, canvas.width / 2, baseline);
  return { width: canvas.width / em, height: canvas.height / em, baseline: baseline / em, png: await blobOf(canvas) };
}

export function blobOf(canvas: HTMLCanvasElement, type = "image/png", quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("The picture could not be made."))), type, quality);
  });
}
