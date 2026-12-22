"use client";
// How a room is planned, shown on one bedroom that gets further with every step.
import { useMemo, useState } from "react";
import { scaleFor } from "@/drawing/around";
import type { Choice } from "@/drawing/hold";
import { PlanDrawing } from "@/drawing/PlanDrawing";
import { clock, cm, sizes, whole } from "@/drawing/units";
import { t } from "@/i18n";
import { Keys } from "@/kit";
import { inspect } from "@/room/checks";
import { type Plan, planOf } from "@/room/plan";
import { sample } from "@/room/samples";
import { dayOf, patchesOf, sunAt } from "@/room/sun";
import { clearWidth } from "@/room/walk";
import { useSize } from "@/scene/RoomPicture";
import { useLocale } from "@/use-locale";
import "./guide.css";

const bedroom = sample("Bedroom");
const room = planOf(bedroom);
const bare: Plan = { ...room, items: [] };
const wardrobe = room.items.find((one) => one.kind === "Wardrobe");
const chosen: Choice | null = wardrobe ? { type: "item", id: wardrobe.id } : null;
/** The longest day, on which the light begins on the floor beside the wardrobe and ends at the window. */
const midsummer = { ...bedroom.sky, day: dayOf(6, 21) };
const mornings = [480, 540, 600, 690];

type FigureProps = Omit<React.ComponentProps<typeof PlanDrawing>, "scale" | "margin" | "title"> & { /** The scale until the real width is known. */ first: number };

/** The plan as wide as its column. */
function Figure({ plan, measures = "none", first, ...rest }: FigureProps) {
  useLocale();
  const [frame, size] = useSize<HTMLDivElement>();
  return (
    <div className="guide-plan" ref={frame}>
      <PlanDrawing plan={plan} measures={measures} scale={size ? scaleFor(plan, size.width, Number.POSITIVE_INFINITY, measures) : first} title={t("Floor plan, {size} cm", { size: sizes(plan.w, plan.d) })} {...rest} />
    </div>
  );
}

/** One wardrobe, any depth: the way beside the bed gets narrower as it grows. */
function Ways() {
  useLocale();
  const [depth, setDepth] = useState(80);
  const plan = useMemo<Plan>(() => ({ ...room, items: room.items.map((one) => (one.id === wardrobe?.id ? { ...one, d: depth } : one)) }), [depth]);
  const { passages } = useMemo(() => inspect(plan), [plan]);
  const beside = passages.find((one) => one.a.kind === "Wardrobe" || (typeof one.b !== "string" && one.b.kind === "Wardrobe"));
  return (
    <section className="step" aria-labelledby="ways-title">
      <div className="step-words">
        <h2 id="ways-title">Keep the ways clear</h2>
        <p>Red marks a way that is narrower than 60 cm. This wardrobe is too deep for the place beside the bed. Make it shallower until the mark is gone.</p>
        <div className="step-try">
          <label htmlFor="depth">Depth of the wardrobe</label>
          <input id="depth" type="range" min={45} max={95} step={1} value={depth} onChange={(event) => setDepth(Number(event.currentTarget.value))} aria-valuetext={cm(depth)} />
          <output data-value="" htmlFor="depth">
            {cm(depth)}
          </output>
        </div>
        <p className={beside?.narrow ? "step-found red" : "step-found"} data-user-content="" aria-live="polite">
          {beside ? (beside.width < clearWidth ? t("{width} cm are left beside the bed. A person needs {clear}.", { width: whole(beside.width), clear: clearWidth }) : t("{width} cm are left beside the bed. That is enough.", { width: whole(beside.width) })) : ""}
        </p>
        <p>Doors count as well. Whatever stands in the quarter circle of a door is named, and so is a bed that nobody can get to.</p>
      </div>
      <Figure plan={plan} first={1.2} measures="all" choice={chosen} ways={passages} />
    </section>
  );
}

const forms = [
  ["PDF", "The plan to scale on A4, the list of all pieces and a view of the room. Printed at full size it can be measured with a ruler.", ".pdf"],
  ["Picture", "What the stage shows at that moment: the room from outside, the view from inside, or the plan.", ".png"],
  ["3D model", "For Blender and other 3D programs. It is in metres, and every piece is an object with its name.", ".glb"],
  ["Shopping list", "A table with the sizes and colours of all pieces, and which of them you already have.", ".csv"],
  ["Room file", "Everything, to go on with later or on another device.", ".json"],
  ["Link", "The whole room in one address. Whoever opens it gets a copy to change.", ""],
] as const;

const keys = [
  ["Go from piece to piece", ["tab"]],
  ["Move the selected piece by 1 cm", ["arrowleft", "arrowup", "arrowdown", "arrowright"]],
  ["Move it by 10 cm", ["shift+arrowright"]],
  ["Turn it by 90°", ["r"]],
  ["Duplicate it", ["mod+d"]],
  ["Remove it", ["delete"]],
  ["Swap the room and the plan", ["v"]],
  ["Let the day pass", ["space"]],
  ["Undo", ["mod+z"]],
  ["Redo", ["mod+shift+z"]],
  ["Download PDF", ["mod+s"]],
  ["Show all keys", ["?"]],
] as const;

export function Guide() {
  useLocale();
  return (
    <article className="guide">
      <header className="guide-head">
        <h1>How to plan a room</h1>
        <p>Here is one bedroom, from the bare walls to the light of a June morning. Yours goes the same way.</p>
      </header>

      <section className="step" aria-labelledby="walls-title">
        <div className="step-words">
          <h2 id="walls-title">Draw the walls</h2>
          <p>Measure from wall to wall just above the skirting board, and from the floor to the ceiling. Those three numbers go under Room.</p>
          <p>Then add the doors and windows and drag them along the walls. The quarter circle is the floor that a door needs to open.</p>
        </div>
        <Figure plan={bare} first={1.2} measures="all" />
      </section>

      <section className="step" aria-labelledby="furniture-title">
        <div className="step-words">
          <h2 id="furniture-title">Put in the furniture</h2>
          <p>Click a piece in the row below the room, or drag it to its place. All of them come in a common size. Type the size of the one you have, or of the one you want.</p>
          <p>The lines at the edge say how far the selected piece stands from every wall. If something is missing, add a piece of your own with a name and a size.</p>
        </div>
        <Figure plan={room} first={1.2} measures="all" choice={chosen} />
      </section>

      <Ways />

      <section className="morning" aria-labelledby="morning-title">
        <div className="morning-words">
          <h2 id="morning-title">Follow the sun</h2>
          <p>Turn the ring with the N until it matches your room, then choose the nearest city and a day. From then on the light on the floor lies where it would really be at that hour. Here it is the 21st of June.</p>
        </div>
        <ol className="morning-hours">
          {mornings.map((time) => (
            <li key={time}>
              <Figure plan={room} first={0.66} labels={false} patches={patchesOf(room, sunAt(midsummer, time).toward)} />
              <span data-user-content="">{clock(time)}</span>
            </li>
          ))}
        </ol>
      </section>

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
              <p>Sixty centimetres let a person walk without turning sideways. A main way feels better at 90, and a wheelchair needs at least that.</p>
              <p>Between a sofa and its table 30 cm are enough for the legs, and chairs may stand under a table. Two pieces less than 25 cm apart count as standing together, because nobody walks there.</p>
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
          {keys.map(([name, all]) => (
            <div key={name}>
              <dt>{name}</dt>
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
