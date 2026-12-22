// The room's own colours in the light and in the dark theme.
import { shellColors } from "./painter";
import { rgb } from "./shapes";
import type { ShellColors } from "./shell";

/** On a dark page the cut walls are lighter than the page, so that the room keeps its outline. */
const dark: ShellColors = { ...shellColors, cut: rgb("#3d6b5a") };
export const colorsFor = (night: boolean): ShellColors => (night ? dark : shellColors);
