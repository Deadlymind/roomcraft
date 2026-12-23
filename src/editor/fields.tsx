"use client";
// The controls of the inspector.
import { useEffect, useId, useRef, useState } from "react";
import { digital, fieldText, length, pieceSize, readLength, readTime, unitMark } from "@/drawing/units";
import { t } from "@/i18n";
import { toast } from "@/kit";
import { nameOfColor } from "@/room/colors";
import { clamp } from "@/room/geometry";
import { beyond, inch, tidy } from "@/room/measure";
import { grid, unit as unitNow } from "@/settings";
import { useLocale } from "@/use-locale";

type Range = { label: string; value: number; min: number; max: number; onChange: (value: number) => void };
type NumberProps = Range & { step?: number; unit?: string; quiet?: boolean; className?: string };

/** Whether somebody is typing, as opposed to pressing the arrows of the field. */
const typed = (event: Event): boolean => event instanceof InputEvent && /^(insertText|insertComposition|insertFromPaste|delete)/.test(event.inputType);

/** A number that takes effect as soon as the typing stops: "21" on the way to "215" is not a size. */
export function NumberField({ label, value, min, max, step = 1, unit = "", quiet = false, onChange, className = "" }: NumberProps) {
  useLocale();
  const id = useId();
  const [text, setText] = useState<string | null>(null);
  const pause = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(pause.current), []);
  const take = (written: string) => {
    const number = Number(written);
    if (written.trim() && Number.isFinite(number) && number >= min && number <= max && number !== value) onChange(step < 1 ? number : Math.round(number));
  };
  return (
    <div className={`number ${className}`}>
      <label htmlFor={id} className={quiet ? "unseen" : undefined}>
        {label}
      </label>
      <span className="number-box">
        <input
          id={id}
          type="number"
          inputMode={step < 1 || min < 0 ? "text" : "numeric"}
          min={min}
          max={max}
          step={step}
          value={text ?? String(value)}
          onChange={(event) => {
            const written = event.currentTarget.value;
            setText(written);
            clearTimeout(pause.current);
            if (typed(event.nativeEvent)) pause.current = setTimeout(() => take(written), 550);
            else take(written);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.currentTarget.blur();
          }}
          onBlur={() => {
            clearTimeout(pause.current);
            // What was out of range becomes the nearest possible number.
            if (text?.trim() && Number.isFinite(Number(text))) take(String(clamp(Number(text), min, max)));
            setText(null);
          }}
        />
        {unit && <i aria-hidden="true">{unit}</i>}
      </span>
    </div>
  );
}

/** Three ways to write a length, the usual one first. */
const ways = (feet: boolean) => (feet ? { first: "74\"", second: "6' 2\"", third: "188 cm" } : { first: "188 cm", second: "1.88 m", third: "6' 2\"" });

type LengthProps = Range & { /** Shown in feet and inches where a piece of furniture has only inches. */ long?: boolean; quiet?: boolean; className?: string };

/**
 * A length, written as people write it: 180, 1,80 m, 6' 2" or 74 in, whichever unit is shown. It takes effect
 * as soon as the typing stops, and the arrow keys go to the next whole centimetre or inch.
 */
export function LengthField({ label, value, min, max, long = false, quiet = false, onChange, className = "" }: LengthProps) {
  useLocale();
  const id = useId();
  const [text, setText] = useState<string | null>(null);
  const pause = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(pause.current), []);
  const shown = fieldText(value, long);
  const feet = unitNow() === "in";
  const inWords = long ? length : pieceSize;
  const take = (cm: number) => {
    const next = tidy(clamp(cm, min, max));
    if (next !== value) onChange(next);
  };
  const leave = () => {
    clearTimeout(pause.current);
    setText(null);
    if (!text?.trim() || text === shown) return;
    const cm = readLength(text, { min, max });
    if (cm === null) toast.error(t("“{text}” isn’t a length. Write it like {first}, {second} or {third}.", { text, ...ways(feet) }), { id: "length" });
    else {
      // The last half inch or centimetre is lost in what the field itself says is possible.
      if (cm < min - 0.7 || cm > max + 0.7) toast(t("{name}: from {least} to {most} is possible here.", { name: label, least: inWords(min), most: inWords(max) }), { id: "length" });
      take(cm);
    }
  };
  return (
    <div className={`number ${className}`}>
      <label htmlFor={id} className={quiet ? "unseen" : undefined}>
        {label}
      </label>
      <span className={feet ? "number-box signed" : "number-box"} data-user-content="">
        <input
          id={id}
          type="text"
          role="spinbutton"
          inputMode={feet ? "text" : "decimal"}
          autoComplete="off"
          spellCheck={false}
          dir="ltr"
          maxLength={20}
          aria-valuenow={tidy(value)}
          aria-valuemin={tidy(min)}
          aria-valuemax={tidy(max)}
          aria-valuetext={inWords(value)}
          value={text ?? shown}
          onFocus={(event) => event.currentTarget.select()}
          onChange={(event) => {
            const written = event.currentTarget.value;
            setText(written);
            clearTimeout(pause.current);
            // Feet take longer to write than a number alone.
            pause.current = setTimeout(
              () => {
                const cm = readLength(written, { min, max });
                if (cm !== null && cm >= min && cm <= max) take(cm);
              },
              feet ? 900 : 550,
            );
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.currentTarget.blur();
            const way = { ArrowUp: 1, ArrowDown: -1 }[event.key];
            if (!way || event.ctrlKey || event.metaKey || event.altKey) return;
            event.preventDefault();
            clearTimeout(pause.current);
            const from = text === null ? value : (readLength(text, { min, max }) ?? value);
            setText(null);
            const { step, leap } = grid();
            take(event.shiftKey ? from + way * leap : beyond(from, step, way));
          }}
          onBlur={leave}
        />
        {!feet && <i aria-hidden="true">{unitMark()}</i>}
      </span>
    </div>
  );
}

/** A length as a slider, with a field beside it. */
export function LengthSlider({ label, value, min, max, onChange }: Range) {
  useLocale();
  const id = useId();
  const line = unitNow() === "in" ? inch : 1;
  return (
    <div className="slider">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type="range"
        min={Math.ceil(min / line)}
        max={Math.floor(max / line)}
        value={Math.round(value / line)}
        onChange={(event) => onChange(tidy(Number(event.currentTarget.value) * line))}
        aria-valuetext={length(value)}
        data-user-content=""
      />
      <LengthField label={label} value={value} min={min} max={max} long quiet onChange={onChange} />
    </div>
  );
}

/** A time of day, written as people write it. It counts as soon as the field is left or Enter is pressed. */
export function TimeField({ label, value, onChange, className = "" }: { label: string; value: number; onChange: (minutes: number) => void; className?: string }) {
  useLocale();
  const [text, setText] = useState<string | null>(null);
  return (
    <input
      type="text"
      autoComplete="off"
      dir="ltr"
      className={className}
      aria-label={label}
      title={t("Type a time, or use the up and down arrow keys")}
      maxLength={9}
      value={text ?? digital(value)}
      // Under a finger come the keys with digits.
      onPointerDown={(event) => {
        event.currentTarget.inputMode = event.pointerType === "touch" ? "numeric" : "";
      }}
      onFocus={(event) => event.currentTarget.select()}
      onChange={(event) => setText(event.currentTarget.value)}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
        const way = { ArrowUp: 1, ArrowDown: -1 }[event.key];
        if (!way) return;
        event.preventDefault();
        setText(null);
        onChange((value + way * (event.shiftKey ? 60 : 5) + 1440) % 1440);
      }}
      onBlur={() => {
        const time = text === null ? null : readTime(text);
        if (time !== null) onChange(time);
        setText(null);
      }}
    />
  );
}

/** A slider with its number beside it. */
export function Slider({ label, value, min, max, step = 1, unit, onChange }: NumberProps) {
  useLocale();
  const id = useId();
  return (
    <div className="slider">
      <label htmlFor={id}>{label}</label>
      <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(event) => onChange(Number(event.currentTarget.value))} />
      <NumberField label={label} value={value} min={min} max={max} step={step} unit={unit} quiet onChange={onChange} />
    </div>
  );
}

/** Paint chips, and a last one for any other colour. */
export function Colors({ label, value, colors, onChange }: { label: string; value: string; colors: readonly string[]; onChange: (color: string) => void }) {
  useLocale();
  const name = useId();
  const own = !colors.includes(value);
  return (
    <fieldset className="colors">
      <legend data-user-content="">{label}</legend>
      <div>
        {colors.map((color) => (
          <label key={color} className="chip" style={{ background: color }}>
            <input type="radio" name={name} checked={color === value} onChange={() => onChange(color)} aria-label={t(nameOfColor(color))} title={t(nameOfColor(color))} />
          </label>
        ))}
        <label className={own ? "chip any own" : "chip any"} style={own ? { background: value } : undefined}>
          <input type="color" value={value} onChange={(event) => onChange(event.currentTarget.value)} aria-label="Another colour" />
        </label>
      </div>
    </fieldset>
  );
}

type Option<T extends string> = { value: T; label: string; icon?: React.ReactNode };

/** A few answers of which one is chosen. */
export function Pick<T extends string>({ label, value, options, onChange, quiet = false, className = "" }: { label: string; value: T; options: readonly Option<T>[]; onChange: (value: T) => void; quiet?: boolean; className?: string }) {
  useLocale();
  const name = useId();
  return (
    <fieldset className={`pick ${className}`}>
      <legend className={quiet ? "unseen" : undefined}>{label}</legend>
      <div>
        {options.map((one) => (
          <label key={one.value}>
            <input type="radio" name={name} checked={one.value === value} onChange={() => onChange(one.value)} />
            <span>
              {one.icon}
              {one.label}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
