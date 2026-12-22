// The list of pieces: what to buy, how large it is and how many of it.
import type { Kind } from "./catalog";
import { catalog } from "./catalog";
import type { Item } from "./plan";

export type Row = { ids: number[]; kind: Kind; name?: string; w: number; d: number; h: number; color: string; have: boolean };

/** Pieces that are alike share a line. Walls are not furniture. */
export function listOf(items: readonly Item[]): Row[] {
  const rows = new Map<string, Row>();
  for (const item of items) {
    if (item.kind === "Wall block") continue;
    const { kind, name, w, d, h, color, have = false } = item;
    const key = JSON.stringify([kind, name, w, d, h, color, have]);
    const row = rows.get(key);
    if (row) row.ids.push(item.id);
    else rows.set(key, { ids: [item.id], kind, name, w, d, h, color, have });
  }
  return [...rows.values()];
}

/** The pieces in the order of the numbers on the plan. */
export const furniture = (items: readonly Item[]): Item[] => items.filter((one) => catalog[one.kind].group !== "Building" || one.kind === "Box");

/** Spreadsheets run text that starts like a formula, so that is taken as text. */
const cell = (value: string | number, separator: string): string => {
  const text = typeof value === "string" && /^[=+\-@\t]/.test(value) ? `'${value}` : String(value);
  return text.includes(separator) || /["\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

/** A table as CSV that spreadsheet programs open with the right letters. */
export function csv(rows: readonly (readonly (string | number)[])[], separator = ","): string {
  return `\uFEFF${rows.map((row) => row.map((value) => cell(value, separator)).join(separator)).join("\r\n")}\r\n`;
}

/** Where the comma is the decimal sign, spreadsheets expect semicolons between the columns. */
export const separatorFor = (lang: string): string => (new Intl.NumberFormat(lang).formatToParts(1.5).some((part) => part.type === "decimal" && part.value !== ".") ? ";" : ",");
