// Rooms to start from. Each one is tidy: nothing overlaps, every door opens and every way is wide enough.
import type { Kind } from "./catalog";
import { dayOf } from "./sun";
import { placeOf } from "./places";
import { type Doc, type Item, type Opening, type Pattern, piece, type Place } from "./plan";

export const sampleNames = ["Lounge", "Kitchen", "Bedroom", "Bathroom", "Office", "Empty"] as const;
export type SampleName = (typeof sampleNames)[number];

type Entry = [kind: Kind, x: number, y: number, angle?: number, more?: Partial<Item>];
type Room = { size: [w: number, d: number, h: number]; floor: string; pattern: Pattern; wall: string; north: number; day: number; openings: Omit<Opening, "id">[]; items: Entry[] };

const glazing = (side: Opening["side"], at: number, w: number, h = 125, sill = 90, swing: Opening["swing"] = "in"): Omit<Opening, "id"> => ({ kind: "Window", side, at, w, h, sill, hinge: "start", swing });
const door = (side: Opening["side"], at: number, hinge: Opening["hinge"], swing: Opening["swing"] = "in", w = 85): Omit<Opening, "id"> => ({ kind: "Door", side, at, w, h: 205, sill: 0, hinge, swing });
const autumn = dayOf(10, 8);

const rooms: Record<SampleName, Room> = {
  Lounge: {
    size: [720, 440, 280],
    floor: "#d9a878",
    pattern: "herringbone",
    wall: "#f9efea",
    north: 180,
    day: autumn,
    openings: [glazing("top", 352, 300, 160, 78, "none"), { kind: "Glass door", side: "right", at: 60, w: 170, h: 225, sill: 0, hinge: "start", swing: "out" }, door("left", 335, "end", "in", 90)],
    items: [
      ["Rug", 76, 126, 0, { w: 260, d: 180 }],
      ["Sofa", 46, 12],
      ["Table", 102, 146],
      ["Armchair", 296, 156, 90],
      ["Floor lamp", 284, 16],
      ["Shelf", 0, 176, 270],
      ["Round table", 486, 226],
      ["Chair", 518, 184, 0],
      ["Chair", 444, 258, 270],
      ["Chair", 586, 258, 90],
      ["Plant", 660, 4],
    ],
  },
  Kitchen: {
    size: [480, 400, 260],
    floor: "#cfc4b4",
    pattern: "tiles",
    wall: "#f9efea",
    north: 90,
    day: autumn,
    openings: [glazing("top", 60, 150, 105, 105), { kind: "Glass door", side: "right", at: 130, w: 160, h: 215, sill: 0, hinge: "start", swing: "out" }, door("left", 112, "end")],
    items: [
      ["Kitchen", 0, 0, 0, { w: 300 }],
      ["Fridge", 300, 0],
      ["Rug", 146, 158, 0, { w: 250, d: 180 }],
      ["Dining table", 180, 204],
      ["Chair", 208, 162, 0],
      ["Chair", 284, 162, 0],
      ["Chair", 208, 284, 180],
      ["Chair", 284, 284, 180],
      ["Hanging lamp", 245, 224],
      ["Plant", 420, 340],
    ],
  },
  Bedroom: {
    size: [430, 390, 260],
    floor: "#d9a878",
    pattern: "boards",
    wall: "#f3ddd2",
    north: 0,
    day: autumn,
    openings: [glazing("right", 90, 160, 130, 90), door("bottom", 290, "end")],
    items: [
      ["Rug", 75, 120, 0, { w: 260, d: 160 }],
      ["Bed", 125, 0],
      ["Nightstand", 76, 0],
      ["Nightstand", 289, 0],
      ["Wardrobe", 0, 122, 270],
      ["Armchair", 8, 296, 270],
      ["Chest of drawers", 385, 136, 90],
      ["Hanging lamp", 180, 236, 0, { h: 70 }],
      ["Plant", 372, 2],
    ],
  },
  Bathroom: {
    size: [300, 260, 250],
    floor: "#c3cfc6",
    pattern: "tiles",
    wall: "#f9efea",
    north: 200,
    day: autumn,
    openings: [glazing("top", 112, 96, 105, 110, "none"), door("bottom", 30, "start", "out")],
    items: [
      ["Bath", 220, 0],
      ["Washbasin", 0, 60, 270],
      ["Toilet", 112, 0],
      ["Washing machine", 240, 200, 90],
      ["Rug", 130, 110, 0, { w: 80, d: 60, color: "#d58f76" }],
    ],
  },
  Office: {
    size: [420, 370, 260],
    floor: "#cda274",
    pattern: "boards",
    wall: "#f9efea",
    north: 270,
    day: autumn,
    openings: [glazing("top", 130, 190, 145, 85, "none"), door("bottom", 305, "end")],
    items: [
      ["Desk", 155, 0, 0, { w: 160, d: 70 }],
      ["Chair", 212, 60, 180],
      ["Shelf", 0, 14, 270, { w: 150 }],
      ["Piano", 0, 176, 270],
      ["Rug", 140, 170, 0, { w: 180, d: 130 }],
      ["Armchair", 334, 140, 90],
      ["Side table", 370, 88],
      ["Floor lamp", 374, 232],
      ["Plant", 360, 4],
    ],
  },
  Empty: { size: [400, 350, 260], floor: "#d9a878", pattern: "boards", wall: "#f9efea", north: 180, day: autumn, openings: [glazing("top", 140, 120), door("bottom", 60, "start")], items: [] },
};

const paris = placeOf("Europe/Paris") as Place;

/** A starting room. South of the equator it is turned round, so that the same light comes in. */
export function sample(name: SampleName, place = paris, title: string = name): Doc {
  const { size, floor, pattern, wall, north, day, openings, items } = rooms[name];
  return {
    title,
    shell: { w: size[0], d: size[1], h: size[2], floor, pattern, wall, openings: openings.map((one, index) => ({ ...one, id: index + 1 })) },
    sky: { north: place.lat < 0 ? (north + 180) % 360 : north, day, place },
    layouts: [items.map(([kind, x, y, angle = 0, more = {}], index) => piece(kind, index + 1, x, y, angle, more))],
    active: 0,
  };
}
