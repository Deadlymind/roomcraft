import { metaOf, site } from "../meta";
import { Corner } from "./Corner";
import { questions } from "./questions";
import "./faq.css";

export const metadata = metaOf("/faq/", "FAQ", "How exact the sunlight is, why 60 centimetres matter, how to plan a room that is no rectangle, and where your rooms are kept.");

const data = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: questions.map(({ ask, answer }) => ({ "@type": "Question", name: ask, acceptedAnswer: { "@type": "Answer", text: answer.join(" ") } })),
};

export default function Page() {
  return (
    <article className="faq">
      <script type="application/ld+json">{JSON.stringify(data)}</script>
      <h1>Questions about planning a room</h1>
      {questions.map(({ ask, answer, corner }) => (
        <section key={ask}>
          <h2>{ask}</h2>
          <div>
            {answer.map((one) => (
              <p key={one}>{one}</p>
            ))}
            {corner && <Corner />}
          </div>
        </section>
      ))}
      <p className="faq-more">
        <a href={`${site.source}/issues`}>Ask something else on GitHub</a>
      </p>
    </article>
  );
}
