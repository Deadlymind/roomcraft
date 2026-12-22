import type { Point } from "@/room/geometry";
import { measure } from "./walls";

type Props = { from: Point; to: Point; text: string; /** Centimetres of the drawing in one pixel. */ unit: number; className?: string; /** 1 writes above the line, -1 below it. */ away?: 1 | -1 };

export function Dimension({ from, to, text, unit, className = "", away = 1 }: Props) {
  const line = measure(from, to, text, unit, away);
  return (
    line && (
      <g className={`dimension ${className}`}>
        <path d={line.d} />
        <text transform={`translate(${line.x} ${line.y}) rotate(${line.turn})`} fontSize={line.size} textAnchor="middle" direction="ltr">
          {text}
        </text>
      </g>
    )
  );
}
