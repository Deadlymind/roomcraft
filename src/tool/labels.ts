import { rtl, t } from "@/i18n";

// The width always comes first, even in a right-to-left label.
export function measurements(lang: string) {
  const numbers = new Intl.NumberFormat(lang, { useGrouping: false });
  const areas = new Intl.NumberFormat(lang, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const direction = rtl() ? "rtl" : "ltr";
  const dimensions = (...sides: number[]) => {
    const text = sides.map(numbers.format).join(" × ");
    return direction === "rtl" ? `\u2066${text}\u2069` : text;
  };
  return {
    lang,
    direction,
    number: numbers.format,
    dimensions,
    cm: (...sides: number[]) => t("{size} cm", { size: dimensions(...sides) }),
    area: (w: number, d: number) =>
      t("{area} m²", { area: areas.format((w * d) / 10000) }),
  } as const;
}

export const labelFont = '"Loadout Script", Arial, sans-serif';

// Leave room for wider CJK glyphs without counting combining marks as letters.
export function labelSize(name: string, w: number, d: number) {
  let width = 0;
  for (const char of name) {
    if (/\p{Mark}/u.test(char)) continue;
    width += /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(
      char,
    )
      ? 1
      : 0.65;
  }
  return Math.min(14, (w * 0.88) / Math.max(1, width), d * 0.27);
}
