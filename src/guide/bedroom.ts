// The bedroom that the guide plans.
import { planOf } from "@/room/plan";
import { sample } from "@/room/samples";

export const bedroom = sample("Bedroom");
export const room = planOf(bedroom);
