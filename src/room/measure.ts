// Lengths are centimetres with two decimals at most. Whole centimetres stay whole, and feet and inches keep
// the size that was typed: 25 inches are 63.5 cm, and four of them fill a wall of 100 inches.
export const inch = 2.54;

/** To a hundredth of a centimetre. Every length that is stored goes through this. */
export const tidy = (cm: number): number => Math.round(cm * 100) / 100 + 0;
/** Less than anybody can measure: two edges that are this close stand in the same place. */
export const hair = 0.05;

/** How finely things are placed. `fine` is what a length is rounded to that nobody typed, `pull` the step of a piece that is dragged, `step` and `leap` what an arrow key moves alone and with Shift. */
export type Grid = { fine: number; pull: number; step: number; leap: number };
export const metric: Grid = { fine: 1, pull: 5, step: 1, leap: 10 };
export const imperial: Grid = { fine: inch / 2, pull: 2 * inch, step: inch, leap: 6 * inch };

/** The line of a ruler that is nearest to a length. */
export const near = (cm: number, line: number): number => tidy(Math.round(cm / line) * line);

/** The next line of a ruler in one direction. What already stands on a line leaves it. */
export const beyond = (cm: number, line: number, way: number): number => tidy((way > 0 ? Math.floor(cm / line + 0.02) + 1 : Math.ceil(cm / line - 0.02) - 1) * line);

/** Half of a difference. Whole centimetres stay whole: `up` says which way the odd half goes. */
export function halved(cm: number, up: boolean): number {
  const [half, part] = [cm / 2, Number.isInteger(cm) ? 1 : 0.01];
  return tidy((up ? Math.ceil(half / part - 1e-6) : Math.floor(half / part + 1e-6)) * part);
}
