// The bedroom that the guide plans, in centimetres and in whole inches.
import { imperial } from "@/room/measure";
import { type Plan, planOf } from "@/room/plan";
import { sample } from "@/room/samples";
import { unit } from "@/settings";

export const bedroom = sample("Bedroom");
const rooms = { cm: planOf(bedroom), in: planOf(sample("Bedroom", undefined, "Bedroom", imperial)) };
/** The one in the units of the visitor. */
export const roomNow = (): Plan => rooms[unit()];
