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
