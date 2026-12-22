import "./not-found.css";

export const metadata = { title: { absolute: "Page not found · RoomCraft" }, robots: { index: false } };

export default function NotFound() {
  return (
    <article className="page lost">
      <div>
        <h1>Page not found</h1>
        <p>This door leads nowhere. The address may be mistyped, or the page has moved.</p>
        <a href="/editor/" className="btn solid">
          Open the editor
        </a>
      </div>
      {/* A door that stands ajar, with light behind it */}
      <svg viewBox="0 0 420 520" aria-hidden="true">
        <path className="lost-light" d="M96 420H262L404 520H10z" />
        <path className="lost-frame" d="M84 420V28H274V420H258V44H100V420z" />
        <path className="lost-glow" d="M100 44H258V420H100z" />
        <path className="lost-leaf" d="M100 44L206 78V476L100 420z" />
        <path className="lost-panel" d="M116 72L190 94V236L116 220zM116 252L190 270V442L116 406z" />
        <circle className="lost-knob" cx="193" cy="262" r="7" />
        <path className="lost-floor" d="M0 420H84M274 420H420" />
      </svg>
    </article>
  );
}
