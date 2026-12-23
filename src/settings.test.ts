import { describe, expect, it } from "vitest";
import { guess } from "./settings";

describe("the first guess", () => {
  it.each([
    ["America/New_York", "in", "letter"],
    ["America/Los_Angeles", "in", "letter"],
    ["America/Indiana/Knox", "in", "letter"],
    ["America/North_Dakota/New_Salem", "in", "letter"],
    ["Pacific/Honolulu", "in", "letter"],
    ["US/Central", "in", "letter"],
    // Letter in the printer, but centimetres on the ruler
    ["America/Toronto", "cm", "letter"],
    ["America/Mexico_City", "cm", "letter"],
    ["Asia/Manila", "cm", "letter"],
    ["America/Sao_Paulo", "cm", "a4"],
    ["Europe/London", "cm", "a4"],
    ["Europe/Paris", "cm", "a4"],
    ["Asia/Tokyo", "cm", "a4"],
    ["Australia/Sydney", "cm", "a4"],
    ["UTC", "cm", "a4"],
    ["", "cm", "a4"],
  ] as const)("in %s is %s on %s", (zone, unit, paper) => {
    expect(guess(zone)).toEqual({ unit, paper });
  });
});
