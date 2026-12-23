import { afterEach, describe, expect, it } from "vitest";
import { setDictionary } from "@/i18n";
import { inch } from "@/room/measure";
import { adopt } from "@/settings";
import { about, area, bare, clock, digital, fieldText, length, mark, pieceSize, readLength, readTime, roomSize, scaleText, sizes, span, unitMark, way, wayMark } from "./units";

afterEach(() => {
  adopt({ unit: "cm" });
  setDictionary("en", {});
});

describe("lengths that people type", () => {
  const people = { min: 10, max: 720 };
  it.each([
    ["180", 180],
    ["180 cm", 180],
    ["180cm", 180],
    ["180.", 180],
    ["12.5", 12.5],
    ["12,50", 12.5],
    // Two decimals and what is far too small for a sofa are metres.
    ["1,80", 180],
    ["1.80 m", 180],
    ["1m80", 180],
    ["1.8", 180],
    ["2,00", 200],
    ["1800 mm", 180],
    ["1 800 mm", 180],
    ["1'800 mm", 180],
    ["1.800 mm", 180],
    ["180 cm.", 180],
    ["180 см", 180],
    ["١٨٠", 180],
    ["१८०", 180],
    // 6 × 12 + 2 = 74 inches of 2.54 cm
    [`6' 2"`, 187.96],
    [`6'2"`, 187.96],
    [`6'-2"`, 187.96],
    ["6′ 2″", 187.96],
    ["6’ 2”", 187.96],
    ["6 ft 2 in", 187.96],
    ["6 feet 2 inches", 187.96],
    [`74"`, 187.96],
    ["74 in", 187.96],
    [`6' 2½"`, 189.23],
    [`74 1/2"`, 189.23],
    ["5 ft", 152.4],
    ["5'", 152.4],
  ])("%s is read where centimetres are shown", (text, cm) => {
    expect(readLength(text, { ...people, unit: "cm" })).toBe(cm);
  });

  it.each([
    ["74", 187.96],
    [`74"`, 187.96],
    [`6' 2"`, 187.96],
    ["6'2", 187.96],
    ["6 2", 187.96],
    // 33.5 and 33.375 inches
    ["33½", 85.09],
    ["33 1/2", 85.09],
    ["33.5", 85.09],
    [`33 3/8"`, 84.77],
    // Nothing here is 2½ inches wide, so these are feet.
    ["2.5", 76.2],
    ["180 cm", 180],
    ["1.80 m", 180],
    // One foot and 800 millimetres would be 110.5.
    ["1 800 mm", 180],
    ["1’800 mm", 180],
  ])("%s is read where inches are shown", (text, cm) => {
    expect(readLength(text, { ...people, unit: "in" })).toBe(cm);
  });

  it("understand the size of a room", () => {
    const room = { min: 150, max: 1200 };
    expect(["12", "12'", `12' 6"`, "12 6", "150"].map((text) => readLength(text, { ...room, unit: "in" }))).toEqual([365.76, 365.76, 381, 381, 381]);
    expect(["4", "4.5", "4,5 m", "450"].map((text) => readLength(text, { ...room, unit: "cm" }))).toEqual([400, 450, 450, 450]);
  });

  it.each(["", " ", "abc", "-5", "1:2", "3 pieces", "1 80", "6 2", "180 x 90", "1/0", "1.2.3"])("%s is not a length", (text) => {
    expect(readLength(text, { ...people, unit: "cm" })).toBeNull();
  });

  it.each(["en", "ar", "bn", "de", "hi", "ja", "ru", "tr", "ur"])("come back as they were written in %s", (lang) => {
    setDictionary(lang, {});
    for (const unit of ["cm", "in"] as const) {
      adopt({ unit });
      for (const cm of [12.5, 180, 296.5, 33.5 * inch, 74 * inch, 33.375 * inch])
        for (const long of [true, false]) {
          const shown = fieldText(cm, long);
          const back = readLength(shown, people);
          // What is not a round number of eighths of an inch is shown to the next half.
          expect(Math.abs((back ?? 0) - cm), `${shown} for ${cm}`).toBeLessThanOrEqual(unit === "cm" ? 0.051 : 0.64);
        }
    }
  });
});

describe("lengths as they are shown", () => {
  it("are centimetres and metres", () => {
    expect(pieceSize(215, 92)).toBe("215 × 92 cm");
    expect(roomSize(720, 440)).toBe("720 × 440 cm");
    expect(sizes(215, 92.5, 80)).toBe("215 × 92.5 × 80");
    expect([length(296), mark(296), span(720), area(316_800)]).toEqual(["296 cm", "296", "7.2 m", "31.7 m²"]);
    expect(bare(187.96)).toBe(187.96);
  });

  it("have the unit of the language beside them in a field, where it is as short", () => {
    const marks = { ru: "{size} см", de: "{size} cm", ja: "{size}cm", zh: "{size} 厘米", ur: "{size} سینٹی میٹر" };
    const seen = Object.entries(marks).map(([lang, words]) => {
      setDictionary(lang, { "{size} cm": words });
      return unitMark();
    });
    expect(seen).toEqual(["см", "cm", "cm", "cm", "cm"]);
  });

  it("are inches for furniture, and feet and inches for rooms", () => {
    adopt({ unit: "in" });
    // 215 cm are 84.65 inches and 92 cm are 36.22: to half an inch.
    expect(pieceSize(215, 92)).toBe('84½" × 36"');
    // 720 cm are 283.46 inches, 440 cm 173.23.
    expect(roomSize(720, 440)).toBe(`23' 7½" × 14' 5"`);
    expect([length(296), mark(296), span(720)]).toEqual([`9' 8½"`, `9' 8½"`, `23' 7½"`]);
    // 31.68 m² are 341 square feet.
    expect(area(316_800)).toBe("341 sq ft");
    expect([bare(215), bare(74 * inch)]).toEqual([84.5, 74]);
  });

  it("keep the inches that somebody typed", () => {
    adopt({ unit: "in" });
    expect([74, 33.375, 0.5, 24, 24.25, 11.875].map((one) => length(Number((one * inch).toFixed(2))))).toEqual([`6' 2"`, `2' 9 3/8"`, '½"', "2'", `2' 0¼"`, '11 7/8"']);
    expect(fieldText(188, false)).toBe('74"');
  });

  it("never make a narrow way look wide enough, or a wide one too narrow", () => {
    expect([59.99, 60, 62.7].map(way)).toEqual(["59 cm", "60 cm", "63 cm"]);
    adopt({ unit: "in" });
    // 59.9 cm are 23.6 inches, and so are 60.
    expect([59.9, 60, 60.96, 62.7].map(wayMark)).toEqual(['23½"', '24"', '24"', '24½"']);
    expect(about(60, 24)).toBe('24"');
  });

  it("name the scale as it is printed on a ruler", () => {
    expect(scaleText(50)).toBe("1:50");
    adopt({ unit: "in" });
    expect([12, 16, 24, 32, 48, 64, 96, 128, 192].map(scaleText)).toEqual(["1", "3/4", "1/2", "3/8", "1/4", "3/16", "1/8", "3/32", "1/16"].map((one) => `${one}" = 1'`));
  });

  it("stay in order in a sentence from right to left", () => {
    adopt({ unit: "in" });
    setDictionary("ar", {});
    expect(length(74 * inch)).toBe(`\u20666' 2"\u2069`);
  });
});

describe("times that people type", () => {
  it.each([
    ["15:50", 950],
    ["1550", 950],
    ["9:05", 545],
    ["905", 545],
    ["15.50", 950],
    ["15 50", 950],
    ["15h50", 950],
    ["15", 900],
    ["7", 420],
    ["0:00", 0],
    ["23:59", 1439],
    ["24:00", 1439],
    ["24", 1439],
    [" 3:50 pm ", 950],
    ["3.50 p.m.", 950],
    ["12 am", 0],
    ["12:30 pm", 750],
    ["8AM", 480],
    ["١٥:٥٠", 950],
    ["१५:५०", 950],
  ])("%s is read", (text, minutes) => {
    expect(readTime(text)).toBe(minutes);
  });

  it.each(["", "noon", "24:01", "25:00", "24 pm", "12:60", "13 pm", "0 am", "1:2:3", "123456", "-3", "15:5"])("%s is not a time", (text) => {
    expect(readTime(text)).toBeNull();
  });

  it("come back as they were written", () => {
    for (let minutes = 0; minutes < 1440; minutes += 7) expect(readTime(digital(minutes))).toBe(minutes);
    expect(digital(545)).toBe("09:05");
    expect(clock(545)).toBe("9:05");
  });

  it.each(["ar", "bn", "de", "hi", "id", "ko", "ur", "zh"])("are shown with 24 hours in %s, so that they can be typed again", (lang) => {
    const times = [0, 545, 950, 1439];
    setDictionary(lang, {});
    const shown = times.map((one) => clock(one));
    expect(shown.map((one) => readTime(one))).toEqual(times);
  });
});
