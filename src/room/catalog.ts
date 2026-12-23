// The furniture: what there is, how big it is, and how it behaves in a room.
export const groups = ["Living", "Eating", "Sleeping", "Working", "Bathroom", "Doors, windows, walls"] as const;
export type Group = (typeof groups)[number];

/**
 * How a piece takes part in the walkways:
 *   flat      lies on the floor or hangs from the ceiling, nobody bumps into it
 *   seat      needs leg room to a table
 *   chair     is pulled out and pushed under a table
 *   table     what people sit at
 *   beside    stands right next to a seat or a bed and leaves no passage there
 */
type Role = "flat" | "seat" | "chair" | "table" | "beside";

type Spec = {
  group: Group;
  /** What people read, where the name of the kind has a second meaning. */
  title?: string;
  /** Width, depth and height in centimetres. */
  size: readonly [w: number, d: number, h: number];
  color: string;
  role?: Role;
  /** Seen from above it is an oval that fills its width and depth. */
  round?: true;
  /** People have to get to it, so there should be a way from the door. */
  visit?: "front" | "around";
  /** The height that the sun has to reach to be felt, when it is not the top. */
  rest?: number;
};

const specs = {
  Sofa: { group: "Living", size: [215, 92, 80], color: "#1f5b49", role: "seat", visit: "front", rest: 46 },
  Armchair: { group: "Living", size: [85, 86, 78], color: "#c98b12", role: "seat", visit: "front", rest: 46 },
  Ottoman: { group: "Living", size: [60, 60, 44], color: "#b9654a", role: "chair", round: true },
  Table: { group: "Living", size: [105, 55, 44], color: "#b98354", role: "table" },
  "Side table": { group: "Living", size: [45, 45, 52], color: "#8a5a3c", role: "beside", round: true },
  Console: { group: "Living", size: [155, 40, 55], color: "#c79a6b" },
  Shelf: { group: "Living", size: [120, 32, 190], color: "#c79a6b", visit: "front" },
  "Floor lamp": { group: "Living", size: [42, 42, 155], color: "#f0d9a8", role: "beside", round: true },
  "Hanging lamp": { group: "Living", size: [50, 50, 110], color: "#f0d9a8", role: "flat" },
  Plant: { group: "Living", size: [55, 55, 120], color: "#3f7a5c", role: "beside" },
  Rug: { group: "Living", size: [200, 140, 2], color: "#e6bfa8", role: "flat" },
  "Dining table": { group: "Eating", size: [180, 90, 75], color: "#c79a6b", role: "table", visit: "around" },
  "Round table": { group: "Eating", size: [110, 110, 75], color: "#f4e9de", role: "table", visit: "around", round: true },
  Chair: { group: "Eating", size: [46, 52, 82], color: "#2f6f5b", role: "chair", rest: 46 },
  Bench: { group: "Eating", size: [132, 42, 46], color: "#8a5a3c", role: "seat" },
  Kitchen: { group: "Eating", title: "Kitchen units", size: [200, 60, 90], color: "#8fae9b", visit: "front" },
  Fridge: { group: "Eating", size: [60, 66, 185], color: "#f7f1ea", visit: "front" },
  Bed: { group: "Sleeping", size: [160, 205, 95], color: "#8fb09c", role: "seat", visit: "around", rest: 52 },
  Nightstand: { group: "Sleeping", size: [45, 40, 48], color: "#c79a6b", role: "beside" },
  Wardrobe: { group: "Sleeping", size: [150, 60, 210], color: "#dba793", visit: "front" },
  "Chest of drawers": { group: "Sleeping", size: [100, 45, 85], color: "#d3a04a", visit: "front" },
  Desk: { group: "Working", size: [140, 65, 74], color: "#b98354", role: "table", visit: "around" },
  Piano: { group: "Working", size: [150, 60, 125], color: "#234c40", visit: "front" },
  Bath: { group: "Bathroom", size: [80, 170, 57], color: "#f7f1ea", visit: "around" },
  Shower: { group: "Bathroom", size: [90, 90, 205], color: "#dfe7e0", visit: "around" },
  Washbasin: { group: "Bathroom", size: [70, 48, 86], color: "#8fae9b", visit: "front" },
  Toilet: { group: "Bathroom", size: [38, 68, 80], color: "#f7f1ea", visit: "front" },
  "Washing machine": { group: "Bathroom", size: [60, 60, 85], color: "#f7f1ea", visit: "front" },
  "Wall block": { group: "Doors, windows, walls", size: [60, 60, 260], color: "#f9efea" },
  Box: { group: "Doors, windows, walls", size: [80, 60, 75], color: "#c79a6b" },
} as const satisfies Record<string, Spec>;

export type Kind = keyof typeof specs;
export const catalog: Record<Kind, Spec> = specs;
export const kinds = Object.keys(specs) as Kind[];
export const isKind = (name: unknown): name is Kind => typeof name === "string" && Object.hasOwn(specs, name);
export const roleOf = (kind: Kind): Role | undefined => catalog[kind].role;
/** The English name of a kind, which is also the key of its translations. */
export const titleOf = (kind: Kind): string => catalog[kind].title ?? kind;
/** Pieces for which it matters when the sun reaches them. */
export const sunny = (kind: Kind): boolean => roleOf(kind) !== "flat" && kind !== "Floor lamp" && kind !== "Wall block";
