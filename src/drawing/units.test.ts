import { describe, expect, it } from "vitest";
import { setDictionary } from "@/i18n";
import { clock, digital, readTime } from "./units";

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
    setDictionary("en", {});
    expect(shown.map((one) => readTime(one))).toEqual(times);
  });
});
