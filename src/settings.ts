// What a visitor measures in, what they print on and which city they plan in. The clock of the device says
// where they live and gives a first guess. What somebody chooses stays in this browser.
import { type Grid, imperial, metric } from "./room/measure";
import { cityNamed, cityOf, guessPlace } from "./room/places";
import type { Place } from "./room/plan";

export type Unit = "cm" | "in";
export type Paper = "a4" | "letter";
type Settings = { unit: Unit; paper: Paper };

const names = { unit: "roomcraft.units", paper: "roomcraft.paper", city: "roomcraft.city" } as const;
const changed = "roomcraft-settings";

/** Where people measure in feet and inches: the clocks of the United States. A browser set to American English is no sign, half the world has one. */
const feet = /^(America\/(Adak|Anchorage|Atka|Boise|Chicago|Denver|Detroit|Fort_Wayne|Indiana\/\w+|Indianapolis|Juneau|Kentucky\/\w+|Knox_IN|Los_Angeles|Louisville|Menominee|Metlakatla|New_York|Nome|North_Dakota\/\w+|Phoenix|Puerto_Rico|Shiprock|Sitka|St_Thomas|Virgin|Yakutat)|Navajo|Pacific\/(Guam|Honolulu|Johnston|Pago_Pago|Saipan)|US\/[\w-]+)$/;
/** Where printers hold Letter although people measure in centimetres. */
const letter = /^(America\/(Bogota|Cancun|Caracas|Chihuahua|Ciudad_Juarez|Costa_Rica|Edmonton|El_Salvador|Ensenada|Guatemala|Halifax|Hermosillo|Managua|Matamoros|Mazatlan|Merida|Mexico_City|Moncton|Monterrey|Montreal|Ojinaga|Panama|Punta_Arenas|Regina|Santiago|Santo_Domingo|St_Johns|Tijuana|Toronto|Vancouver|Whitehorse|Winnipeg|Yellowknife)|Asia\/Manila|Canada\/\w+)$/;

export function guess(zone: string): Settings {
  const unit = feet.test(zone) ? "in" : "cm";
  return { unit, paper: unit === "in" || letter.test(zone) ? "letter" : "a4" };
}

/** Pages are built for centimetres and A4, and a browser starts from there too, so that both make the same page. */
let now: Settings = { unit: "cm", paper: "a4" };
export const unit = (): Unit => now.unit;
export const paper = (): Paper => now.paper;
/** Both in one word, which is another one after every change. */
export const both = (): string => `${now.unit} ${now.paper}`;
export const atFirst = (): string => "cm a4";
/** What things are placed on in this unit. */
export const grid = (): Grid => (now.unit === "in" ? imperial : metric);

/** For tests, and for what somebody has just chosen. */
export function adopt(next: Partial<Settings>): void {
  now = { ...now, ...next };
}

function kept(name: keyof typeof names): string | null {
  try {
    return localStorage.getItem(names[name]);
  } catch {
    return null;
  }
}
function keep(name: keyof typeof names, value: string): void {
  try {
    localStorage.setItem(names[name], value);
  } catch {
    // Without a place for it the choice holds until the page is closed.
  }
}

let looked = false;
function look(): void {
  looked = true;
  const { unit: its, paper: sheet } = guess(Intl.DateTimeFormat().resolvedOptions().timeZone);
  const [own, page] = [kept("unit"), kept("paper")];
  adopt({ unit: own === "cm" || own === "in" ? own : its, paper: page === "a4" || page === "letter" ? page : sheet });
}

/** Calls back when something is chosen here or in another tab. The first look at this visitor happens then too. */
export function listen(fn: () => void): () => void {
  if (!looked) look();
  const other = (event: StorageEvent) => {
    if (event.key !== names.unit && event.key !== names.paper) return;
    look();
    fn();
  };
  window.addEventListener(changed, fn);
  window.addEventListener("storage", other);
  return () => {
    window.removeEventListener(changed, fn);
    window.removeEventListener("storage", other);
  };
}

export function choose(next: Partial<Settings>): void {
  adopt(next);
  if (next.unit) keep("unit", next.unit);
  if (next.paper) keep("paper", next.paper);
  window.dispatchEvent(new Event(changed));
}

/** The city that was chosen last, or the one of this device's clock. */
export const homePlace = (): Place => cityNamed(kept("city") ?? "") ?? guessPlace();
export const chooseCity = (place: Place): void => keep("city", cityOf(place));
