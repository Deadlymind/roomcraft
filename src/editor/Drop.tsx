"use client";
// A button with a sheet that opens beside it and closes with Escape or a click elsewhere.
import { useId, useRef } from "react";

type Props = {
  /** What the button is called. It is written on it unless `quiet`. */
  name: string;
  icon?: React.ReactNode;
  quiet?: boolean;
  className?: string;
  sheetClass?: string;
  /** Opens the sheet to the side where there is room, so that it covers less of what it changes. */
  beside?: boolean;
  children: (close: () => void) => React.ReactNode;
};

export function Drop({ name, icon, quiet = false, className = "btn", sheetClass = "", beside = false, children }: Props) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const sheet = useRef<HTMLDivElement>(null);

  // Below the button when there is room, above it when there is not, and never outside the window.
  const place = () => {
    const box = button.current?.getBoundingClientRect();
    const element = sheet.current;
    if (!box || !element) return;
    const { offsetWidth: width, offsetHeight: height } = element;
    const [wide, tall] = [document.documentElement.clientWidth, window.innerHeight];
    const put = (left: number, top: number) => {
      element.style.left = `${Math.min(Math.max(8, left), wide - width - 8)}px`;
      element.style.top = `${Math.min(Math.max(8, top), Math.max(8, tall - height - 8))}px`;
    };
    const far = box.left + box.width / 2 > wide / 2;
    const aside = far ? box.left - 8 - width : box.right + 8;
    if (beside && aside >= 8 && aside + width <= wide - 8) {
      put(aside, box.top);
      return;
    }
    // Aligned with the side of the button that is nearer to the edge.
    put(far ? box.right - width : box.left, box.bottom + 8 + height <= tall ? box.bottom + 8 : box.top - 8 - height);
  };

  return (
    <>
      <button ref={button} type="button" className={className} popoverTarget={id} aria-label={quiet ? name : undefined} title={quiet ? name : undefined}>
        {icon}
        {quiet ? null : <span>{name}</span>}
      </button>
      <div ref={sheet} id={id} popover="auto" className={`drop ${sheetClass}`} onToggle={(event) => (event.newState === "open" ? place() : undefined)}>
        {children(() => sheet.current?.hidePopover())}
      </div>
    </>
  );
}
