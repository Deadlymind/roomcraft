import { describe, expect, it } from "vitest";
import { imperial, inch } from "./measure";
import { dragOpening, freeOpening, hits, leavesOf, lengthOf, newSize, placeOpening, swingsOf, zoneOf } from "./openings";
import { limits, type Opening, planOf, type Shell } from "./plan";
import { sample } from "./samples";

const room: Shell = { ...planOf(sample("Empty")), openings: [] };
const door: Opening = { id: 1, kind: "Door", side: "bottom", at: 60, w: 85, h: 205, sill: 0, hinge: "start", swing: "in" };

describe("doors and windows", () => {
  it("need the quarter circle that their leaves sweep", () => {
    const [swing] = swingsOf(door, room);
    expect(swing.hinge).toEqual([60, room.d]);
    expect(swing.open).toEqual([60, room.d - 85]);
    expect(swing.box).toEqual({ x: 60, y: room.d - 85, w: 85, d: 85 });
    // In the corner of the square, but outside the circle.
    expect(hits(swing, { x: 135, y: room.d - 85, w: 10, d: 10 })).toBe(false);
    expect(hits(swing, { x: 70, y: room.d - 40, w: 10, d: 10 })).toBe(true);
    expect(swingsOf({ ...door, swing: "out" }, room)).toEqual([]);
  });

  it("turn the other way when the hinge is at the other end", () => {
    const [swing] = swingsOf({ ...door, hinge: "end" }, room);
    expect(swing.hinge).toEqual([145, room.d]);
    expect(swing.closed).toEqual([60, room.d]);
  });

  it("have two leaves when they are wide", () => {
    expect(leavesOf({ kind: "Glass door", w: 160 })).toBe(2);
    expect(leavesOf({ kind: "Glass door", w: 90 })).toBe(1);
    expect(leavesOf({ kind: "Window", w: 60 })).toBe(1);
    expect(leavesOf({ kind: "Doorway", w: 160 })).toBe(0);
    const swings = swingsOf({ ...door, kind: "Glass door", w: 160 }, room);
    expect(swings.map((one) => one.hinge[0])).toEqual([60, 220]);
  });

  it("keep the floor in front of them free on every side", () => {
    expect(zoneOf(door, room, 60)).toEqual({ x: 60, y: room.d - 60, w: 85, d: 60 });
    expect(zoneOf({ ...door, side: "left" }, room, 60)).toEqual({ x: 0, y: 60, w: 60, d: 85 });
    expect(zoneOf({ ...door, side: "right" }, room, 60)).toEqual({ x: room.w - 60, y: 60, w: 60, d: 85 });
  });

  it("never overlap on a wall, and say so when it is full", () => {
    const wall: Shell = { ...room, openings: [door] };
    const next = freeOpening({ ...door, id: 2, at: 70 }, wall);
    expect(next?.at).toBe(150);
    expect(freeOpening({ ...door, id: 2, w: 400 }, wall)).toBeNull();
  });

  it("find a place of their own until there are twelve", () => {
    let now: Shell = room;
    for (let i = 0; i < limits.openings; i += 1) {
      const made = placeOpening(now, "Window");
      if (!made) break;
      expect(made.at + made.w).toBeLessThanOrEqual(lengthOf(now, made.side));
      now = { ...now, openings: [...now.openings, made] };
    }
    expect(new Set(now.openings.map((one) => one.id)).size).toBe(now.openings.length);
    expect(now.openings.length).toBeGreaterThan(6);
    expect(placeOpening({ ...now, openings: Array.from({ length: 12 }, (_, i) => ({ ...door, id: i + 1, w: 40 })) }, "Window")).toBeNull();
  });

  it("come in whole inches to whoever measures in them", () => {
    // 85 × 205 cm are 33.5 × 80.7 inches.
    const { w, h, sill } = newSize("Door", imperial);
    expect([w / inch, h / inch, sill].map((one) => Number(one.toFixed(3)))).toEqual([33, 81, 0]);
    expect(placeOpening(room, "Window", imperial)).toMatchObject({ w: 119.38, h: 124.46, sill: 88.9 });
    // Dragged by its middle to 101 cm it goes to the next line of two inches: 40.
    expect(dragOpening({ ...door, w: 83.82 }, { ...room, openings: [door] }, [101 + 20, room.d], 20, imperial).at).toBe(101.6);
  });

  it("move to the wall that they are dragged to", () => {
    const wall: Shell = { ...room, openings: [door] };
    const moved = dragOpening(door, wall, [room.w - 5, 100], 40);
    expect(moved).toMatchObject({ side: "right", at: 60 });
    // A little away from its own wall it stays on it.
    expect(dragOpening(door, wall, [200, room.d - 30], 40)).toMatchObject({ side: "bottom", at: 160 });
  });
});
