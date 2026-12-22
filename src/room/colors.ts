// Paints and materials, with the names one would say in a shop.
import { catalog, type Kind } from "./catalog";

const names: Record<string, string> = {
  "#1f5b49": "Bottle green",
  "#234c40": "Fir",
  "#2f6f5b": "Emerald",
  "#8fb09c": "Sage",
  "#8fae9b": "Sage",
  "#c98b12": "Mustard",
  "#d3a04a": "Honey",
  "#b9654a": "Brick",
  "#dba793": "Blush",
  "#e6bfa8": "Apricot",
  "#f4e9de": "Cream",
  "#f7f1ea": "White",
  "#f0d9a8": "Linen",
  "#c79a6b": "Oak",
  "#b98354": "Teak",
  "#8a5a3c": "Walnut",
  "#2b3d36": "Charcoal green",
  "#3f7a5c": "Leaf green",
  "#d9a878": "Oak",
  "#cda274": "Beech",
  "#a9744a": "Cherry",
  "#cfc4b4": "Limestone",
  "#c3cfc6": "Celadon",
  "#e8ddd0": "Sand",
  "#7d8a83": "Slate",
  "#f9efea": "Chalk",
  "#efd3c7": "Plaster",
  "#f3ddd2": "Rose",
  "#dfe7e0": "Mist",
  "#a9c0b1": "Eucalyptus",
  "#e9cf9c": "Straw",
  "#d58f76": "Terracotta",
  "#5f7f70": "Moss",
};
/** The name of a colour, or its code when it has none. */
export const nameOfColor = (color: string): string => names[color.toLowerCase()] ?? color;

const paints = ["#1f5b49", "#8fb09c", "#c98b12", "#b9654a", "#dba793", "#f4e9de", "#c79a6b", "#8a5a3c", "#2b3d36"];
/** The colour a piece comes with, and others that go with this room. */
export const paintsFor = (kind: Kind): string[] => [...new Set([catalog[kind].color, ...paints])].slice(0, 9);
export const floors: readonly string[] = ["#d9a878", "#cda274", "#a9744a", "#8a5a3c", "#cfc4b4", "#c3cfc6", "#e8ddd0", "#7d8a83"];
export const walls: readonly string[] = ["#f9efea", "#efd3c7", "#f3ddd2", "#dfe7e0", "#a9c0b1", "#e9cf9c", "#d58f76", "#5f7f70"];
