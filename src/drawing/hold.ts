// What the plan and the picture of a room have in common when somebody takes hold of something in it.
import type { Point } from "@/room/geometry";

export type Choice = { type: "item" | "opening"; id: number };
export type Tape = { a: Point; b: Point };
export type Grip = Choice | { type: "tape"; end: "a" | "b" };

export type Hold = {
  choose: (choice: Choice | null) => void;
  /** The point of the room under the pointer, and how far that was from the corner when the thing was taken hold of. */
  drag: (grip: Grip, x: number, y: number, from: Point) => void;
  drop: () => void;
  /** Without it things can be dragged, but the Tab key passes them by: a second view of the same room needs no second set of buttons. */
  key?: (event: React.KeyboardEvent, choice: Choice) => void;
};
