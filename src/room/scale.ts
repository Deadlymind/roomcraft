// Drawings are only useful at a scale that is printed on a ruler.
export const scales = [10, 20, 25, 50, 75, 100, 150, 200] as const;

/** Points of a PDF page for one centimetre in the room at 1:`scale`. */
export const pointsPerCm = (scale: number): number => (72 / 2.54) / scale;

/**
 * The largest standard scale at which a drawing fits a space in points. Letters and the distance of the measures
 * keep their size on paper, so the drawing is made at every scale: `unit` is what one point of the paper covers.
 */
export function scaleFor(drawing: (unit: number) => { w: number; d: number }, space: { w: number; h: number }): number {
  const fits = (scale: number): boolean => {
    const cm = pointsPerCm(scale);
    const { w, d } = drawing(1 / cm);
    return w * cm <= space.w && d * cm <= space.h;
  };
  return scales.find(fits) ?? scales[scales.length - 1];
}

/** A round length for a scale bar that takes about a quarter of the drawing. */
export const barLength = (w: number): number => [50, 100, 200, 300, 500].findLast((one) => one <= w / 3) ?? 50;
