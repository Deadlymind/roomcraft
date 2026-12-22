import { metaOf } from "../meta";

export const metadata = metaOf("/faq/", "FAQ");

export default function Page() {
  return (
    <article className="page">
      <h1>Questions about planning a room</h1>
      <p>Your plan never leaves this browser unless you send it to somebody.</p>
    </article>
  );
}
