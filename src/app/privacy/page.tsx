import { metaOf } from "../meta";

export const metadata = metaOf("/privacy/", "Privacy");

export default function Page() {
  return (
    <article className="page">
      <h1>Privacy</h1>
      <p>Your rooms are drawn on your own device. There is no account and no server that could keep them.</p>
    </article>
  );
}
