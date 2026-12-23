// What pieces are called on a drawing, and which of them lies on top.
import { t } from "@/i18n";
import { roleOf, titleOf } from "@/room/catalog";
import type { Item } from "@/room/plan";

export const nameOf = (item: Pick<Item, "name" | "kind">): string => item.name || t(titleOf(item.kind));

/** A lamp that hangs over a table would only cover its name, walls have none, and one sees what a plant is. */
export const isNamed = ({ kind, name }: Pick<Item, "name" | "kind">): boolean => kind !== "Hanging lamp" && kind !== "Wall block" && (kind !== "Plant" || Boolean(name));

/** The order in which pieces lie on top of each other. */
export const stacked = (items: readonly Item[]): Item[] => {
  const level = (item: Item) => (item.kind === "Hanging lamp" ? 1e4 : roleOf(item.kind) === "flat" ? -1 : item.h);
  return [...items].sort((a, b) => level(a) - level(b));
};

/** Names for a menu: "Chair 2" when there are several with the same one. */
export function numbered(items: readonly Item[]): { id: number; name: string }[] {
  const names = items.map(nameOf);
  return items.map(({ id }, index) => {
    const same = names.filter((one) => one === names[index]).length;
    return { id, name: same > 1 ? `${names[index]} ${names.slice(0, index + 1).filter((one) => one === names[index]).length}` : names[index] };
  });
}
