import { Workspace } from "@/editor/Workspace";
import { metaOf } from "../meta";

export const metadata = metaOf("/editor/", "Editor", "Arrange a room to scale, set the time of day and see where the sun falls. Plan, 3D view, walkway widths, measured PDF and shopping list, in your browser.");

export default function Page() {
  return <Workspace />;
}
