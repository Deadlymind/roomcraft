// Drawings are only useful at a scale that is printed on a ruler.
import { inch } from "./measure";

/** The scales of a metric ruler, and those of an architect's scale: from 1 inch to the foot down to a sixteenth. The bars are round lengths too. */
export const rulers = {
  cm: { scales: [10, 20, 25, 50, 75, 100, 150, 200], bars: [50, 100, 200, 300, 500] },
  in: { scales: [12, 16, 24, 32, 48, 64, 96, 128, 192], bars: [1, 2, 3, 5, 10, 15].map((feet) => feet * 12 * inch) },
} as const;
type Ruler = (typeof rulers)[keyof typeof rulers];

/** Points of a PDF page for one centimetre in the room at 1:`scale`. */
export const pointsPerCm = (scale: number): number => (72 / inch) / scale;

/**
 * The largest scale of a ruler at which a drawing fits a space in points. Letters and the distance of the measures
 * keep their size on paper, so the drawing is made at every scale: `unit` is what one point of the paper covers.
 * `rest` says whether everything else finds its place beside a drawing of that size. If only that asks for a smaller
 * scale, the drawing gives way, but not by more than a third.
 */
export function scaleFor(drawing: (unit: number) => { w: number; d: number }, space: { w: number; h: number }, { scales }: Ruler = rulers.cm, rest: (drawn: { w: number; h: number }) => boolean = () => true): number {
  const sizeAt = (scale: number) => {
    const cm = pointsPerCm(scale);
    const { w, d } = drawing(1 / cm);
    return { w: w * cm, h: d * cm };
  };
  const fits = (scale: number): boolean => {
    const { w, h } = sizeAt(scale);
    return w <= space.w && h <= space.h;
  };
  const largest = scales.find(fits) ?? scales[scales.length - 1];
  return scales.find((scale) => scale >= largest && scale <= largest * 1.5 && rest(sizeAt(scale))) ?? largest;
}

/** A round length for a scale bar that takes about a quarter of the drawing. */
export const barLength = (w: number, { bars }: Ruler = rulers.cm): number => bars.findLast((one) => one <= w / 3) ?? bars[0];
