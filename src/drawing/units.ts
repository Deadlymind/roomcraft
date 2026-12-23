// Numbers, lengths and times as they are written in the visitor's language and units.
import { locale, rtl, t } from "@/i18n";
import { inch, tidy } from "@/room/measure";
import { clearWidth } from "@/room/walk";
import { unit } from "@/settings";

export const whole = (value: number): string => new Intl.NumberFormat(locale(), { useGrouping: false, maximumFractionDigits: 0 }).format(value);
/** Centimetres, with a millimetre where there is one. */
const plain = (value: number): string => new Intl.NumberFormat(locale(), { useGrouping: false, maximumFractionDigits: 1 }).format(value);

/** Numbers with signs between them keep their order in a right-to-left sentence. */
const apart = (text: string): string => (rtl() ? `\u2066${text}\u2069` : text);

/** The typeface of the page has no slanted signs for feet and inches, and no eighths. The straight ones are also those on a keyboard. */
const parts = ["", " 1/8", "¼", " 3/8", "½", " 5/8", "¾", " 7/8"] as const;
/** Inches as on a folding rule. What was measured in whole centimetres comes to half an inch, what was typed in inches keeps its eighths. */
function inches(cm: number): number {
  const eighths = Math.round((cm / inch) * 8) / 8;
  return Math.abs(eighths * inch - cm) < 0.02 && !Number.isInteger(tidy(cm)) ? eighths : Math.round((cm / inch) * 2) / 2;
}
const inText = (value: number, least: 0 | "" = ""): string => {
  const rest = Math.round((value % 1) * 8);
  return `${Math.floor(value) || (rest ? least : 0)}${parts[rest]}"`.trim();
};
/** 85 cm are 33½". Furniture is sold like that. */
const asInches = (cm: number): string => inText(inches(cm));
/** 296 cm are 9' 8½". Rooms are measured like that. */
const asFeet = (cm: number): string => {
  const all = inches(cm);
  const feet = Math.floor(all / 12);
  if (!feet) return inText(all);
  return all % 12 ? `${feet}' ${inText(all % 12, 0)}` : `${feet}'`;
};
const inFeet = (): boolean => unit() === "in";

/** The sides of a piece without a unit, for a table whose head names it: "215 × 92 × 80", or "84½" × 36" × 31½"". The width always comes first. */
export const sizes = (...sides: number[]): string => apart(sides.map(inFeet() ? asInches : plain).join(" × "));
/** The size of a piece, a door or a window: "215 × 92 cm", or "84½" × 36"". */
export const pieceSize = (...sides: number[]): string => (inFeet() ? sizes(...sides) : t("{size} cm", { size: sizes(...sides) }));
/** The size of a room: "720 × 440 cm", or "23' 7½" × 14' 5"". */
export const roomSize = (...sides: number[]): string => (inFeet() ? apart(sides.map(asFeet).join(" × ")) : pieceSize(...sides));
/** A distance in a sentence: "296 cm", or "9' 8½"". */
export const length = (cm: number): string => (inFeet() ? apart(asFeet(cm)) : pieceSize(cm));
/** The same on a drawing in centimetres, where every number has the same unit: "296", or "9' 8½"". */
export const mark = (cm: number): string => (inFeet() ? length(cm) : plain(cm));
/** For fields that people type into, where the unit stands beside the number. Pieces are measured in inches, rooms in feet and inches. */
export const fieldText = (cm: number, long: boolean): string => (inFeet() ? (long ? asFeet(cm) : asInches(cm)) : plain(cm));
/** The unit beside the number in such a field: "cm", or what the language of the page calls it, where that is as short. */
export const unitMark = (): string => {
  const own = t("{size} cm", { size: "" }).trim();
  return /^[a-zа-я]{2}$/i.test(own) ? own : "cm";
};
/** One side of a piece as a number, for programs that calculate with it. */
export const bare = (cm: number): number => (inFeet() ? inches(cm) : tidy(cm));
/** Long distances: "7.2 m", or "23' 7½"". */
export const span = (cm: number): string => (inFeet() ? length(cm) : t("{length} m", { length: new Intl.NumberFormat(locale(), { maximumFractionDigits: 2 }).format(cm / 100) }));
/** Floor, from square centimetres: "31.7 m²", or "341 sq ft". */
export const area = (value: number): string =>
  inFeet() ? t("{area} sq ft", { area: whole(value / (12 * inch) ** 2) }) : t("{area} m²", { area: new Intl.NumberFormat(locale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(value / 10_000) });

/** What a person needs to walk, in inches. 60 cm are a little less, and nobody would say 23⅝. */
const clearInches = 24;
/** The width of a way on a drawing. What is too narrow is rounded down, so that it never reads like the width that would do. */
export function wayMark(width: number): string {
  const narrow = width < clearWidth;
  if (!inFeet()) return whole(narrow ? Math.floor(width) : width);
  return apart(inText(narrow ? Math.floor((width / inch) * 2) / 2 : Math.max(clearInches, inches(width))));
}
/** The same in a sentence: "63 cm", or "24½"". */
export const way = (width: number): string => (inFeet() ? wayMark(width) : t("{size} cm", { size: wayMark(width) }));
/** A round number in both units, for rules of thumb. */
export const about = (cm: number, inches: number): string => (inFeet() ? apart(`${inches}"`) : length(cm));

/** The scale of a drawing on paper: "1:50", or "1/4" = 1'". */
export function scaleText(scale: number): string {
  if (!inFeet()) return apart(`1:${whole(scale)}`);
  let [over, under] = [384 / scale, 32];
  while (over % 2 === 0 && under > 1) [over, under] = [over / 2, under / 2];
  return apart(`${under > 1 ? `${over}/${under}` : over}" = 1'`);
}

/** The site is written in British English, so its dates and times are British too. */
const region = (): string => (locale() === "en" ? "en-GB" : locale());

/** Every language gets 24 hours, like the field in which people type a time. */
const wholeDay = { hour: "numeric", minute: "2-digit", hourCycle: "h23" } as const;

/** Minutes after midnight as a time of day. */
export function clock(minutes: number): string {
  const inside = Math.min(1439, Math.max(0, Math.round(minutes)));
  return new Intl.DateTimeFormat(region(), { ...wholeDay, timeZone: "UTC" }).format(new Date(Date.UTC(2027, 0, 1, 0, inside)));
}
/** Minutes after midnight as a clock without a face shows them, for fields that people type into. */
export const digital = (minutes: number): string => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

/** The value of a digit in any script. They all come in rows of ten. */
const digitOf = (char: string): string => {
  let value = 0;
  while (value < 9 && /\p{Nd}/u.test(String.fromCodePoint((char.codePointAt(0) ?? 0) - value - 1))) value += 1;
  return String(value);
};
const latin = (text: string): string => text.replace(/\p{Nd}/gu, digitOf);

/** What units are called when somebody types them, behind their size in centimetres. */
const unitNames: [RegExp, number][] = [
  [/^(?:mm|мм|مم|毫米|millimet(?:er|re)s?)$/, 0.1],
  [/^(?:cm|см|سم|सेमी|সেমি|厘米|公分|センチ|센티|centimet(?:er|re)s?)$/, 1],
  [/^(?:m|м|م|मी|মি|米|met(?:er|re)s?)$/, 100],
  [/^(?:in|inch|inches|zoll)$/, inch],
  [/^(?:ft|foot|feet)$/, 12 * inch],
];
const vulgar: Record<string, string> = { "½": "1/2", "¼": "1/4", "¾": "3/4", "⅛": "1/8", "⅜": "3/8", "⅝": "5/8", "⅞": "7/8" };

/**
 * Reads a length the way people write it, as centimetres: "180", "180 cm", "1,80", "1.80 m", "1m80", "74 in",
 * "6' 2"", "6 ft 2 1/2". A bare number has the unit that is shown, unless only the next larger one makes sense
 * here: no room is 12 inches wide, and nobody writes 1,80 cm. Null when it is no length.
 */
export function readLength(text: string, { min, max, unit: shown = unit() }: { min: number; max: number; unit?: "cm" | "in" }): number | null {
  const clean = latin(text)
    .toLowerCase()
    .replace(/[½¼¾⅛⅜⅝⅞]/g, (one) => ` ${vulgar[one]}`)
    .replace(/[,٫]/g, ".")
    // "1 800 mm" and "1'800 mm" are one number.
    .replace(/(\d)['’\s](\d{3})(?!\d)/g, "$1$2")
    .replace(/["“”„″]|['‘’′]{2}/g, " in ")
    .replace(/['‘’′`´]/g, " ft ")
    .replace(/(ft|in)\s*(?:\.|-)/g, "$1 ")
    .replace(/[\s.]+$/, "");
  const amounts: { value: number; size: number | null; written: string }[] = [];
  const next = /\s*(?:(\d+)\s*\/\s*(\d+)|(\d+(?:\.\d*)?|\.\d+)(?:\s+(\d+)\s*\/\s*(\d+))?)\s*(\p{L}[\p{L}\p{M}]*)?/uy;
  while (next.lastIndex < clean.length) {
    const found = next.exec(clean);
    if (!found) return null;
    const [, over, under, number, upper, lower, name] = found;
    const value = over ? Number(over) / Number(under) : Number(number) + (upper ? Number(upper) / Number(lower) : 0);
    const known = name ? unitNames.find(([like]) => like.test(name)) : undefined;
    if (!Number.isFinite(value) || (name && !known)) return null;
    // Nobody measures a thousandth of a millimetre, so the point in "1.800 mm" is one between thousands.
    const thousands = known?.[1] === 0.1 && /\.\d{3}$/.test(number ?? "") ? 1000 : 1;
    amounts.push({ value: value * thousands, size: known ? known[1] : null, written: number ?? "" });
  }
  const [first, second, ...more] = amounts;
  if (!first || more.length) return null;
  if (second) {
    // "6 ft 2" goes on in inches and "1m80" in centimetres. "6 2" can only be feet and inches.
    const large = first.size ?? (shown === "in" ? 12 * inch : null);
    const small = second.size ?? (large === 12 * inch ? inch : large === 100 && second.written.length === 2 ? 1 : null);
    return large && small && large > small ? tidy(first.value * large + second.value * small) : null;
  }
  if (first.size) return tidy(first.value * first.size);
  const [near, far] = shown === "in" ? [inch, 12 * inch] : [1, 100];
  const fits = (cm: number): boolean => cm >= min - 0.5 && cm <= max + 0.5;
  const metres = shown === "cm" && /\.\d\d$/.test(first.written);
  return tidy(first.value * (fits(first.value * far) && (metres || !fits(first.value * near)) ? far : near));
}

/** Reads "15:50", "1550", "3.50 pm" or "15" as minutes after midnight, and "24:00" as the last minute of the day. Null when it is no time. */
export function readTime(text: string): number | null {
  const found = /^(\d{1,2})(?:\s*[:.,h\s]\s*|(?=\d\d(?!\d)))?(\d{2})?\s*([ap])?\.?\s*m?\.?$/i.exec(latin(text.trim()));
  if (!found) return null;
  const [, hour, minute = "0", half] = found;
  const [hours, minutes] = [Number(hour), Number(minute)];
  if (hours === 24 && !minutes && !half) return 1439;
  if (minutes > 59 || hours > 23 || (half && (hours < 1 || hours > 12))) return null;
  return (half ? (hours % 12) + (half.toLowerCase() === "p" ? 12 : 0) : hours) * 60 + minutes;
}
/** A moment in this visitor's time, such as "8 October at 15:50". */
export const dayAndTime = (at: number): string => new Intl.DateTimeFormat(region(), { day: "numeric", month: "long", ...wholeDay }).format(at);
/** A day of the year, such as "8 October". */
export const calendarDay = (day: number): string => new Intl.DateTimeFormat(region(), { day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2027, 0, day)));
export const monthName = (month: number, long = false): string => new Intl.DateTimeFormat(region(), { month: long ? "long" : "short", timeZone: "UTC" }).format(new Date(Date.UTC(2027, month, 1)));

/** "9:00 to 10:20 and 13:05 to 14:00". */
export const together = (parts: readonly string[]): string => new Intl.ListFormat(region(), { type: "conjunction" }).format(parts);
