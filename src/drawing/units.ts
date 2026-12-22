// Numbers as they are written in the visitor's language.
import { locale, rtl, t } from "@/i18n";

/** "215 × 92". The width always comes first, even in a right-to-left sentence. */
export function sizes(...sides: number[]): string {
  const numbers = new Intl.NumberFormat(locale(), { useGrouping: false, maximumFractionDigits: 1 });
  const text = sides.map((one) => numbers.format(one)).join(" × ");
  return rtl() ? `\u2066${text}\u2069` : text;
}
export const cm = (...sides: number[]): string => t("{size} cm", { size: sizes(...sides) });
export const whole = (value: number): string => new Intl.NumberFormat(locale(), { useGrouping: false, maximumFractionDigits: 0 }).format(value);
export const metres = (value: number): string => t("{length} m", { length: new Intl.NumberFormat(locale(), { maximumFractionDigits: 2 }).format(value / 100) });
/** Square centimetres as square metres. */
export const area = (value: number): string => t("{area} m²", { area: new Intl.NumberFormat(locale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(value / 10_000) });

/** The site is written in British English, so its dates and times are British too. */
const region = (): string => (locale() === "en" ? "en-GB" : locale());

/** Minutes after midnight as a time of day. */
export function clock(minutes: number): string {
  const inside = Math.min(1439, Math.max(0, Math.round(minutes)));
  return new Intl.DateTimeFormat(region(), { hour: "numeric", minute: "2-digit", timeZone: "UTC" }).format(new Date(Date.UTC(2027, 0, 1, 0, inside)));
}
/** Minutes after midnight as a clock without a face shows them, for fields that people type into. */
export const digital = (minutes: number): string => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

/** The value of a digit in any script. They all come in rows of ten. */
const digitOf = (char: string): string => {
  let value = 0;
  while (value < 9 && /\p{Nd}/u.test(String.fromCodePoint((char.codePointAt(0) ?? 0) - value - 1))) value += 1;
  return String(value);
};
/** Reads "15:50", "1550", "3.50 pm" or "15" as minutes after midnight. Null when it is no time. */
export function readTime(text: string): number | null {
  const found = /^(\d{1,2})(?:\s*[:.,h\s]\s*|(?=\d\d(?!\d)))?(\d{2})?\s*([ap])?\.?\s*m?\.?$/i.exec(text.trim().replace(/\p{Nd}/gu, digitOf));
  if (!found) return null;
  const [, hour, minute = "0", half] = found;
  const [hours, minutes] = [Number(hour), Number(minute)];
  if (minutes > 59 || hours > 23 || (half && (hours < 1 || hours > 12))) return null;
  return (half ? (hours % 12) + (half.toLowerCase() === "p" ? 12 : 0) : hours) * 60 + minutes;
}
/** A moment in this visitor's time, such as "8 October at 15:50". */
export const dayAndTime = (at: number): string => new Intl.DateTimeFormat(region(), { day: "numeric", month: "long", hour: "numeric", minute: "2-digit" }).format(at);
/** A day of the year, such as "8 October". */
export const calendarDay = (day: number): string => new Intl.DateTimeFormat(region(), { day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2027, 0, day)));
export const monthName = (month: number, long = false): string => new Intl.DateTimeFormat(region(), { month: long ? "long" : "short", timeZone: "UTC" }).format(new Date(Date.UTC(2027, month, 1)));

/** "9:00 to 10:20 and 13:05 to 14:00". */
export const together = (parts: readonly string[]): string => new Intl.ListFormat(region(), { type: "conjunction" }).format(parts);

/** The largest type, in centimetres of the plan, in which a name fits a piece. Marks above letters take no room. */
export function labelSize(name: string, w: number, d: number): number {
  let width = 0;
  for (const char of name) {
    if (/\p{Mark}/u.test(char)) continue;
    width += /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(char) ? 1 : 0.56;
  }
  return Math.min((w * 0.86) / Math.max(1, width), d * 0.34);
}
