import { metaOf } from "../meta";

export const metadata = metaOf("/guide/", "How it works");

export default function Page() {
  return (
    <article className="page">
      <h1>How it works</h1>
      <p>Give the room its size, put in its doors and windows, then move the furniture until you can walk through and the sun falls where you want it.</p>
    </article>
  );
}
