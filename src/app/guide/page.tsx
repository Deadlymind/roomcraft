import { Guide } from "@/guide/Guide";
import { metaOf } from "../meta";

export const metadata = metaOf("/guide/", "How it works", "How to measure a room, place doors, windows and furniture, keep the ways clear and see where the sun falls. With what RoomCraft calculates and what it leaves out.");

export default function Page() {
  return <Guide />;
}
