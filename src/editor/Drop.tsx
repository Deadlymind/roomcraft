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
  children: (close: () => void) => React.ReactNode;
};

export function Drop({ name, icon, quiet = false, className = "btn", sheetClass = "", children }: Props) {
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
    const below = box.bottom + 8 + height <= tall;
    element.style.top = `${Math.max(8, below ? box.bottom + 8 : box.top - 8 - height)}px`;
    // Aligned with the side of the button that is nearer to the edge.
    const wanted = box.left + box.width / 2 > wide / 2 ? box.right - width : box.left;
    element.style.left = `${Math.min(Math.max(8, wanted), wide - width - 8)}px`;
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
