"use client";
// The controls of the inspector.
import { useEffect, useId, useRef, useState } from "react";
import { digital, readTime } from "@/drawing/units";
import { t } from "@/i18n";
import { nameOfColor } from "@/room/colors";
import { clamp } from "@/room/geometry";
import { useLocale } from "@/use-locale";

type NumberProps = { label: string; value: number; min: number; max: number; step?: number; unit?: string; quiet?: boolean; onChange: (value: number) => void; className?: string };

/** Whether somebody is typing, as opposed to pressing the arrows of the field. */
const typed = (event: Event): boolean => event instanceof InputEvent && /^(insertText|insertComposition|insertFromPaste|delete)/.test(event.inputType);

/** A number that takes effect as soon as the typing stops: "21" on the way to "215" is not a size. */
export function NumberField({ label, value, min, max, step = 1, unit = "cm", quiet = false, onChange, className = "" }: NumberProps) {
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

/** A time of day, written as people write it. It counts as soon as the field is left or Enter is pressed. */
export function TimeField({ label, value, onChange, className = "" }: { label: string; value: number; onChange: (minutes: number) => void; className?: string }) {
  useLocale();
  const [text, setText] = useState<string | null>(null);
  return (
    <input
      type="text"
      inputMode="numeric"
      autoComplete="off"
      dir="ltr"
      className={className}
      aria-label={label}
      title={t("Type a time, or use the up and down arrow keys")}
      maxLength={9}
      value={text ?? digital(value)}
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
export function Slider({ label, value, min, max, step = 1, unit, onChange, text }: NumberProps & { /** The value in words. */ text?: string }) {
  useLocale();
  const id = useId();
  return (
    <div className="slider">
      <label htmlFor={id}>{label}</label>
      <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(event) => onChange(Number(event.currentTarget.value))} aria-valuetext={text} />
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
