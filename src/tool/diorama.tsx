import { t } from "@/i18n";
import { type Item, type Plan, footprint } from "./plan";
type Block = {
  x: number;
  y: number;
  z: number;
  w: number;
  d: number;
  h: number;
  color: string;
};
type Vec = [number, number, number];
export function tint(value: string, n: number) {
  return (
    "#" +
    [1, 3, 5]
      .map((i) =>
        Math.round(
          n < 0
            ? (1 + n) * parseInt(value.slice(i, i + 2), 16)
            : 255 * n + (1 - n) * parseInt(value.slice(i, i + 2), 16),
        )
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")
  );
}
function blocks(i: Item): Block[] {
  const { color: c, kind, w, d, h, angle } = i;
  const wood = "#925e3d",
    linen = "#fcf9f0",
    dark = tint(c, -0.18),
    light = tint(c, 0.14);
  const out: Block[] = [];
  function box(
    a: number,
    b: number,
    z: number,
    u: number,
    v: number,
    t: number,
    color = c,
  ) {
    let x = a * w,
      y = b * d,
      width = u * w,
      depth = v * d;
    if (angle === 90) {
      x = d - (b + v) * d;
      y = a * w;
      width = v * d;
      depth = u * w;
    }
    if (angle === 180) {
      x = w - (a + u) * w;
      y = d - (b + v) * d;
    }
    if (angle === 270) {
      x = b * d;
      y = w - (a + u) * w;
      width = v * d;
      depth = u * w;
    }
    out.push({
      x: i.x + x,
      y: i.y + y,
      z: z * h,
      w: width,
      d: depth,
      h: t * h,
      color,
    });
  }
  function legs(end: number) {
    for (const x of [0.045, 0.895])
      for (const y of [0.09, 0.82]) box(x, y, 0, 0.06, 0.09, end, wood);
  }
  if (kind === "Bed") {
    box(0, 0, 0, 1, 1, 0.28, wood);
    box(0, 0, 0.28, 1, 0.05, 0.72, dark);
    box(0.02, 0.05, 0.28, 0.96, 0.94, 0.2, linen);
    box(0.01, 0.35, 0.48, 0.98, 0.64, 0.1);
    box(0.01, 0.37, 0.58, 0.98, 0.08, 0.025, light);
    for (const x of [0.06, 0.54]) box(x, 0.1, 0.48, 0.4, 0.18, 0.13, linen);
  } else if (kind === "Sofa" || kind === "Armchair") {
    const count = kind === "Sofa" ? 3 : 1;
    legs(0.15);
    box(0, 0, 0.12, 1, 1, 0.27, dark);
    box(0, 0, 0.39, 1, 0.17, 0.61);
    for (const u of [0, 0.89]) box(u, 0.17, 0.39, 0.11, 0.83, 0.35);
    for (let k = 0; k < count; k++)
      box(
        0.12 + (k * 0.77) / count,
        0.18,
        0.39,
        0.77 / count - 0.012,
        0.81,
        0.17,
        light,
      );
    box(0.15, 0.19, 0.56, 0.18, 0.16, 0.31, "#f1d9b7");
    if (count > 1) box(0.685, 0.19, 0.56, 0.16, 0.16, 0.34, "#eda15e");
  } else if (
    kind === "Desk" ||
    kind === "Table" ||
    kind === "Chair" ||
    kind === "Bench"
  ) {
    const chair = kind === "Chair",
      top = chair ? 0.49 : 1;
    legs(top - 0.1);
    box(0, 0, top - 0.1, 1, 1, 0.1);
    if (chair) box(0, 0, 0.49, 1, 0.11, 0.51);
    if (kind === "Desk") {
      box(0.3, 0.14, 1, 0.4, 0.05, 0.41, "#394445");
      box(0.34, 0.4, 1, 0.32, 0.2, 0.024, linen);
    }
    if (kind === "Table") {
      box(0.19, 0.24, 1, 0.33, 0.43, 0.06, "#39544d");
      box(0.21, 0.25, 1.06, 0.33, 0.4, 0.05, linen);
    }
  } else if (kind === "Shelf") {
    box(0, 0, 0, 1, 0.08, 1, dark);
    box(0, 0, 0, 0.045, 1, 1);
    box(0.955, 0, 0, 0.045, 1, 1);
    for (let j = 0; j < 5; j++) {
      box(0.045, 0, j * 0.24, 0.91, 1, 0.04);
      if (j < 4)
        for (let k = 0; k < 5; k++)
          box(
            0.09 + k * 0.126 + (j % 2) * 0.18,
            0.18,
            0.04 + j * 0.24,
            0.116,
            0.6,
            0.13 + 0.017 * ((j + k) % 4),
            ["#e0b27f", "#b66650", "#456c75", linen, "#ac9777"][(k + j) % 5],
          );
    }
  } else if (kind === "Plant") {
    box(0.19, 0.19, 0, 0.62, 0.62, 0.39, "#bc6b4c");
    box(0.14, 0.14, 0.33, 0.72, 0.72, 0.07, "#d28a5e");
    box(0.42, 0.42, 0.4, 0.16, 0.16, 0.43, wood);
    box(0.03, 0.08, 0.58, 0.49, 0.49, 0.34, dark);
    box(0.42, 0.35, 0.5, 0.57, 0.58, 0.31);
    box(0.25, 0.19, 0.75, 0.47, 0.49, 0.25, light);
  } else if (kind === "Rug") {
    box(0, 0, 0, 1, 1, 1);
    box(0.025, 0.04, 1, 0.95, 0.92, 0.05, dark);
    box(0.032, 0.05, 1.05, 0.936, 0.9, 0.05);
    for (const y of [0.13, 0.87]) box(0.04, y, 1.1, 0.92, 0.012, 0.05, light);
  } else if (kind === "Bath") {
    box(0, 0, 0, 1, 1, 0.96);
    box(0.07, 0.04, 0.96, 0.86, 0.92, 0.04, "#b2ccd3");
  } else if (kind === "Ottoman") {
    box(0.03, 0.03, 0, 0.94, 0.94, 0.72, dark);
    box(0, 0, 0.72, 1, 1, 0.28);
  } else {
    box(0, 0, 0, 1, 0.95, 0.97, dark);
    for (const x of [0.01, 0.51]) box(x, 0.95, 0.02, 0.48, 0.05, 0.94);
    box(0, 0, 0.97, 1, 1, 0.03, kind === "Kitchen" ? linen : light);
  }
  return out;
}
export function Diorama({
  room,
  deg,
  tilt,
  selected,
}: {
  room: Plan;
  deg: number;
  tilt: number;
  selected: number;
}) {
  const angle = (deg * Math.PI) / 180,
    c = Math.cos(angle),
    s = Math.sin(angle),
    a = (tilt * Math.PI) / 180,
    cos = Math.cos(a),
    sin = Math.sin(a);
  const xy = ([x, y, z]: Vec) => [
    x * c - y * s,
    (x * s + y * c) * sin - z * cos,
  ];
  const quad = (
    x: number,
    y: number,
    z: number,
    w: number,
    d: number,
  ): Vec[] => [
    [x, y, z],
    [x + w, y, z],
    [x + w, y + d, z],
    [x, y + d, z],
  ];
  const points = (vs: Vec[]) => vs.map((p) => xy(p).join(",")).join(" ");
  const draw = (b: Block, id: string) => {
    const { x, y, z, w, d, h, color } = b,
      xx = s >= 0 ? x + w : x,
      yy = c >= 0 ? y + d : y;
    return (
      <g
        key={id}
        stroke="#302016"
        strokeOpacity=".08"
        strokeWidth=".55"
        strokeLinejoin="round"
      >
        <polygon
          fill={tint(color, -0.25)}
          points={points(
            quad(xx, y, z, 0, d).map(([x1, y1, z1], i) => [
              x1,
              y1,
              i === 1 || i === 2 ? z1 + h : z1,
            ]),
          )}
        />
        <polygon
          fill={tint(color, -0.11)}
          points={points(
            quad(x, yy, z, w, 0).map(([x1, y1, z1], i) => [
              x1,
              y1,
              i > 1 ? z1 + h : z1,
            ]),
          )}
        />
        <polygon fill={color} points={points(quad(x, y, z + h, w, d))} />
      </g>
    );
  };
  const depth = (b: Block) =>
    s * (b.x + b.w / 2) + c * (b.y + b.d / 2) + b.z * 1.4;
  const { w, d, wall, floor } = room,
    h = 145;
  const furniture = room.items.map((item) => ({ item, parts: blocks(item) }));
  const tallest = Math.max(
    h,
    ...furniture.flatMap(({ parts }) => parts.map((part) => part.z + part.h)),
  );
  const corners = quad(0, 0, -10, w, d)
    .concat(quad(0, 0, tallest, w, d))
    .map(xy);
  const xs = corners.map((p) => p[0]),
    ys = corners.map((p) => p[1]),
    x = Math.min(...xs) - 20,
    y = Math.min(...ys) - 20;
  const sortItem = (i: Item) => {
    const r = footprint(i);
    return i.kind === "Rug" ? -1e5 : (i.x + r.w / 2) * s + (i.y + r.d / 2) * c;
  };
  return (
    <svg
      className="scene"
      role="img"
      aria-label={t("Three-dimensional room preview")}
      viewBox={[x, y, Math.max(...xs) - x + 20, Math.max(...ys) - y + 20].join(
        " ",
      )}
    >
      <g>
        {draw({ x: 0, y: 0, z: -10, w, d, h: 10, color: floor }, "floor")}
        {Array.from({ length: Math.floor(d / 25) }, (_, i) => (
          <polyline
            key={"line" + i}
            points={points([
              [0, (i + 1) * 25, 0],
              [w, (i + 1) * 25, 0],
            ])}
            stroke={tint(floor, -0.1)}
            strokeWidth=".8"
          />
        ))}
        {draw(
          { x: 0, y: c >= 0 ? -6 : d, w, d: 6, h, z: 0, color: wall },
          "wall-back",
        )}
        {draw(
          { x: s >= 0 ? -6 : w, y: 0, w: 6, d, h, z: 0, color: wall },
          "wall-side",
        )}
      </g>
      {furniture
        .sort((a, b) => sortItem(a.item) - sortItem(b.item))
        .map(({ item: i, parts }) => {
          const size = footprint(i);
          return (
            <g key={i.id} data-piece-id={i.id} style={{ cursor: "pointer" }}>
              <title>{t(i.kind)}</title>
              <polygon
                points={points(quad(i.x + 3, i.y + 3, 0.2, size.w, size.d))}
                fill="#221507"
                opacity=".14"
              />
              {parts
                .sort((a, b) => depth(a) - depth(b))
                .map((b, k) => draw(b, "block" + k))}
              {selected === i.id && (
                <polygon
                  data-guide=""
                  points={points(
                    quad(i.x - 2, i.y - 2, 1, size.w + 4, size.d + 4),
                  )}
                  stroke="#00765b"
                  strokeWidth="2"
                  strokeDasharray="6 4"
                  fill="none"
                />
              )}
            </g>
          );
        })}
    </svg>
  );
}
