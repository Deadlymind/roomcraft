import { metaOf } from "../meta";
import Tool from "../../tool";

export const metadata = metaOf("/editor/", "Editor");

export default function Page() {
  return <Tool />;
}
