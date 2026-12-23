import { describe, expect, it } from "vitest";
import { catalog, kinds } from "./catalog";
import { floors, nameOfColor, paintsFor, walls } from "./colors";
import { csv, listOf, separatorFor } from "./list";
import { piece, planOf } from "./plan";
import { sample } from "./samples";
import { barLength, pointsPerCm, rulers, scaleFor } from "./scale";

describe("the list of furniture", () => {
  it("puts equal pieces on one line and leaves out walls", () => {
    const rows = listOf([...planOf(sample("Kitchen")).items, piece("Wall block", 90, 0, 0)]);
    expect(rows.find((one) => one.kind === "Chair")?.ids).toHaveLength(4);
    expect(rows.some((one) => one.kind === "Wall block")).toBe(false);
    expect(rows.reduce((sum, one) => sum + one.ids.length, 0)).toBe(planOf(sample("Kitchen")).items.length);
  });

  it("keeps apart what differs in size, colour, name or owner", () => {
    const chair = piece("Chair", 1, 0, 0);
    expect(listOf([chair, { ...chair, id: 2, w: 50 }, { ...chair, id: 3, color: "#000000" }, { ...chair, id: 4, name: "Throne" }, { ...chair, id: 5, have: true }])).toHaveLength(5);
  });
});

describe("the shopping list as a file", () => {
  it("quotes what needs it", () => {
    expect(csv([["Name", "Size"], ['A "good" chair', 46], ["one,two", 1]])).toBe('\uFEFFName,Size\r\n"A ""good"" chair",46\r\n"one,two",1\r\n');
    expect(csv([["a;b", "c,d"]], ";")).toBe('\uFEFF"a;b";c,d\r\n');
  });

  it("writes numbers with a comma where the columns are parted by semicolons", () => {
    expect(csv([["Sofa", 84.5, 36]], ";")).toBe("\uFEFFSofa;84,5;36\r\n");
    expect(csv([["Sofa", 84.5, 36]])).toBe("\uFEFFSofa,84.5,36\r\n");
  });

  it("does not let a name act as a formula", () => {
    expect(csv([["=HYPERLINK(1)", -5]])).toBe("\uFEFF'=HYPERLINK(1),-5\r\n");
  });

  it("uses semicolons where the comma is the decimal sign", () => {
    expect(separatorFor("en")).toBe(",");
    expect(separatorFor("de")).toBe(";");
    expect(separatorFor("fr")).toBe(";");
    expect(separatorFor("ja")).toBe(",");
  });
});

describe("the scale of a drawing", () => {
  it("is the largest one from a ruler at which the room fits", () => {
    const space = { w: 700, h: 420 };
    const room = (w: number, d: number) => () => ({ w, d });
    expect(scaleFor(room(720, 440), space)).toBe(50);
    expect(scaleFor(room(150, 150), space)).toBe(20);
    expect(scaleFor(room(1200, 1200), space)).toBe(100);
    // Letters and lines around the room need 110 points on every side, at any scale.
    expect(scaleFor((unit) => ({ w: 150 + 220 * unit, d: 150 + 220 * unit }), space)).toBe(25);
    expect(400 * pointsPerCm(50)).toBeCloseTo(226.8, 1);
  });

  it("comes with a bar of a round length", () => {
    expect(barLength(720)).toBe(200);
    expect(barLength(150)).toBe(50);
    expect(barLength(1200)).toBe(300);
  });

  it("is one of an architect's scale for feet and inches", () => {
    const space = { w: 700, h: 420 };
    // 720 cm are 23.62 feet: at 3/8 inch to the foot 8.86 inches or 638 points, at 1/2 inch 850.
    expect(scaleFor(() => ({ w: 720, d: 440 }), space, rulers.in)).toBe(32);
    expect(scaleFor(() => ({ w: 1200, d: 1200 }), space, rulers.in)).toBe(96);
    // Whole feet of paper inches: 1 inch, 3/4, 1/2, 3/8, 1/4, 3/16, 1/8, 3/32 and 1/16 to the foot.
    expect(rulers.in.scales.map((one) => 12 / one)).toEqual([1, 0.75, 0.5, 0.375, 0.25, 0.1875, 0.125, 0.09375, 0.0625]);
    expect(barLength(720, rulers.in) / 30.48).toBeCloseTo(5, 6);
    expect(barLength(300, rulers.in) / 30.48).toBeCloseTo(3, 6);
  });
});

describe("colours", () => {
  it("all have a name", () => {
    for (const color of [...floors, ...walls, ...kinds.flatMap(paintsFor), ...kinds.map((kind) => catalog[kind].color)]) expect(nameOfColor(color), color).not.toMatch(/^#/);
    expect(nameOfColor("#123456")).toBe("#123456");
  });

  it("begin with the one a piece comes with", () => {
    for (const kind of kinds) {
      expect(paintsFor(kind)[0]).toBe(catalog[kind].color);
      expect(new Set(paintsFor(kind)).size).toBe(paintsFor(kind).length);
    }
  });
});
