"use client";
// How a room is planned, shown on one bedroom that gets further with every step.
import { useMemo, useState } from "react";
import type { Choice } from "@/drawing/hold";
import { about, length, pieceSize, way } from "@/drawing/units";
import { t } from "@/i18n";
import { Keys } from "@/kit";
import { inspect } from "@/room/checks";
import { near } from "@/room/measure";
import type { Plan } from "@/room/plan";
import { grid } from "@/settings";
import { useLocale } from "@/use-locale";
import { roomNow } from "./bedroom";
import { Figure } from "./Figure";
import { Morning } from "./Morning";
import "./guide.css";

const wardrobeOf = (room: Plan) => room.items.find((one) => one.kind === "Wardrobe");
const chosenIn = (room: Plan): Choice | null => ({ type: "item", id: wardrobeOf(room)?.id ?? 0 });

/** One wardrobe, any depth: the way beside the bed gets narrower as it grows. */
function Ways() {
  useLocale();
  const room = roomNow();
  const { step } = grid();
  const [wanted, setDepth] = useState(80);
  const depth = near(wanted, step);
  const plan = useMemo<Plan>(() => ({ ...room, items: room.items.map((one) => (one.kind === "Wardrobe" ? { ...one, d: depth } : one)) }), [room, depth]);
  const { passages } = useMemo(() => inspect(plan), [plan]);
  const beside = passages.find((one) => one.a.kind === "Wardrobe" || (typeof one.b !== "string" && one.b.kind === "Wardrobe"));
  return (
    <section className="step" aria-labelledby="ways-title">
      <div className="step-words">
        <h2 id="ways-title">Keep the ways clear</h2>
        <p data-user-content="">{t("Red marks a way that is narrower than {clear}. This wardrobe is too deep for the place beside the bed. Make it shallower until the mark is gone.", { clear: about(60, 24) })}</p>
        <div className="step-try">
          <label htmlFor="depth">Depth of the wardrobe</label>
          <input id="depth" type="range" min={Math.ceil(45 / step)} max={Math.floor(95 / step)} value={Math.round(depth / step)} onChange={(event) => setDepth(Number(event.currentTarget.value) * step)} aria-valuetext={pieceSize(depth)} data-user-content="" />
          <output data-value="" htmlFor="depth">
            {pieceSize(depth)}
          </output>
        </div>
        <p className={beside?.narrow ? "step-found red" : "step-found"} data-user-content="" aria-live="polite">
          {beside ? (beside.narrow ? t("{width} are left beside the bed. A person needs {clear}.", { width: way(beside.width), clear: about(60, 24) }) : t("{width} are left beside the bed. That is enough.", { width: way(beside.width) })) : ""}
        </p>
        <p>Doors count as well. Whatever stands in the quarter circle of a door is named, and so is a bed that nobody can get to.</p>
      </div>
      <Figure plan={plan} first={1.2} measures="all" choice={chosenIn(plan)} ways={passages} />
    </section>
  );
}

const forms = [
  ["PDF", "The plan to scale on A4 or US Letter, the list of all pieces and a view of the room. Printed at full size it can be measured with a ruler.", ".pdf"],
  ["Picture", "What you see at that moment: the room from outside, the view from inside, or the plan.", ".png"],
  ["3D model", "For Blender and other 3D programs. It is in metres, and every piece is an object with its name.", ".glb"],
  ["Shopping list", "A table with the sizes and colours of all pieces, and which of them you already have.", ".csv"],
  ["Room file", "Everything, to go on with later or on another device.", ".json"],
  ["Link", "The whole room in one address. Whoever opens it gets a copy to change.", ""],
] as const;

const keys = (): [name: string, keys: string[]][] => [
  [t("Go from piece to piece"), ["tab"]],
  [t("Move the selected piece by {step}", { step: length(grid().step) }), ["arrowleft", "arrowup", "arrowdown", "arrowright"]],
  [t("Move it by {step}", { step: length(grid().leap) }), ["shift+arrowright"]],
  [t("Turn it by 90°"), ["r"]],
  [t("Duplicate it"), ["mod+d"]],
  [t("Remove it"), ["delete"]],
  [t("Swap the room and the plan"), ["v"]],
  [t("Let the day pass"), ["space"]],
  [t("Undo"), ["mod+z"]],
  [t("Redo"), ["mod+shift+z"]],
  [t("Download PDF"), ["mod+s"]],
  [t("Show all keys"), ["?"]],
];

export function Guide() {
  useLocale();
  const room = roomNow();
  return (
    <article className="guide">
      <header className="guide-head">
        <h1>How to plan a room</h1>
        <p>Here is one bedroom, from the bare walls to the light of a June morning. Yours goes the same way.</p>
      </header>

      <section className="step" aria-labelledby="walls-title">
        <div className="step-words">
          <h2 id="walls-title">Draw the walls</h2>
          <p>Measure from wall to wall just above the skirting board, and from the floor to the ceiling. Those three numbers go under Room, in centimetres or in feet and inches.</p>
          <p>Then add the doors and windows and drag them along the walls. The quarter circle is the floor that a door needs to open.</p>
        </div>
        <Figure plan={{ ...room, items: [] }} first={1.2} measures="all" />
      </section>

      <section className="step" aria-labelledby="furniture-title">
        <div className="step-words">
          <h2 id="furniture-title">Put in the furniture</h2>
          <p>Click a piece in the row below the room, or drag it to its place. All of them come in a common size. Type the size of the one you have, or of the one you want.</p>
          <p>The lines at the edge say how far the selected piece stands from every wall. If something is missing, add a piece of your own with a name and a size.</p>
        </div>
        <Figure plan={room} first={1.2} measures="all" choice={chosenIn(room)} />
      </section>

      <Ways />

      <Morning />

      <section className="limits" aria-labelledby="limits-title">
        <h2 id="limits-title">What is calculated, and what is not</h2>
        <dl>
          <div>
            <dt>The sun</dt>
            <dd>
              <p>Its place in the sky follows from the day, the time and the city, with summer time included. It is right to about one degree, and sunrise to a few minutes. The light is cut off by the edges of the window, by the thickness of the wall and by the furniture.</p>
              <p>Clouds, trees, curtains and the house across the street are not part of it. When a piece gets 300 hours of sun in a year, that is a year without clouds.</p>
            </dd>
          </div>
          <div>
            <dt>The ways</dt>
            <dd>
              <p data-user-content="">{t("{clear} let a person walk without turning sideways. A main way feels better at {wide}, and a wheelchair needs at least that.", { clear: about(60, 24), wide: about(90, 36) })}</p>
              <p data-user-content="">{t("Between a sofa and its table {legs} are enough, and chairs may stand under a table. Two pieces less than {gap} apart count as standing together, because nobody walks there.", { legs: about(30, 12), gap: about(25, 10) })}</p>
            </dd>
          </div>
          <div>
            <dt>The picture</dt>
            <dd>
              <p>Furniture is drawn with its real width, depth and height, and its shadows fall where they should. How bright the room looks is a painter’s choice and not a measurement.</p>
            </dd>
          </div>
        </dl>
      </section>

      <section className="take" aria-labelledby="take-title">
        <h2 id="take-title">Take it with you</h2>
        <table>
          <tbody>
            {forms.map(([name, about, ending]) => (
              <tr key={name}>
                <th scope="row">{name}</th>
                <td>{about}</td>
                <td translate="no">{ending}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="hands" aria-labelledby="hands-title">
        <h2 id="hands-title">Without the mouse</h2>
        <dl>
          {keys().map(([name, all]) => (
            <div key={all[0]}>
              <dt data-user-content="">{name}</dt>
              <dd>
                {all.map((one) => (
                  <Keys key={one} combination={one} />
                ))}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <p className="guide-end">
        <a className="btn solid" href="/editor/#start=Bedroom">
          Step into this bedroom
        </a>
      </p>
    </article>
  );
}
