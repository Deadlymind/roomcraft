// Drawings are only useful at a scale that is printed on a ruler.
export const scales = [10, 20, 25, 50, 75, 100, 150, 200] as const;

/** Points of a PDF page for one centimetre in the room at 1:`scale`. */
export const pointsPerCm = (scale: number): number => (72 / 2.54) / scale;

/** The largest standard scale at which something of this size, in centimetres, fits a space in points. */
export function scaleFor(w: number, d: number, space: { w: number; h: number }): number {
  return scales.find((scale) => w * pointsPerCm(scale) <= space.w && d * pointsPerCm(scale) <= space.h) ?? scales[scales.length - 1];
}

/** A round length for a scale bar that takes about a quarter of the drawing. */
export const barLength = (w: number): number => [50, 100, 200, 300, 500].findLast((one) => one <= w / 3) ?? 50;
