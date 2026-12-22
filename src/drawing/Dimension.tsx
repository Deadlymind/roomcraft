// A dimension line as architects draw it: a thin line, slashes at its ends and the number along it.
import type { Point } from "@/room/geometry";

export function Dimension({ from, to, text, unit, className = "", away = 1 }: { from: Point; to: Point; text: string; /** Centimetres of the drawing in one pixel. */ unit: number; className?: string; /** 1 writes above the line, -1 below it. */ away?: 1 | -1 }) {
  const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
  const long = Math.hypot(dx, dy);
  if (long < 0.5) return null;
  let angle = (Math.atan2(dy, dx) * 180) / Math.PI;
  // Numbers are read from below or from the right, never upside down.
  if (angle > 90 || angle <= -90) angle += 180;
  const [mx, my] = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
  const [wx, wy] = [(dx / long) * 4 * unit, (dy / long) * 4 * unit];
  const slash = ([x, y]: Point) => `M${x - wx + wy} ${y - wy - wx}L${x + wx - wy} ${y + wy + wx}`;
  // A number that is longer than its line moves off it.
  const tight = long / unit < text.length * 8 + 6;
  const lift = (tight ? 15 : 5) * unit * away;
  return (
    <g className={`dimension ${className}`}>
      <path d={`M${from[0]} ${from[1]}L${to[0]} ${to[1]}${slash(from)}${slash(to)}`} />
      <text transform={`translate(${mx} ${my}) rotate(${angle})`} y={away > 0 ? -lift : -lift + 9 * unit} fontSize={13 * unit} textAnchor="middle" direction="ltr">
        {text}
      </text>
    </g>
  );
}
