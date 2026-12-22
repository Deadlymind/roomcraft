"use client";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <article className="page">
      <h1>This page has stopped working</h1>
      <p>Your last saved room is still in this browser. Try again, and if it happens once more, start with a sample room.</p>
      <button type="button" className="btn solid" onClick={reset}>
        Try again
      </button>
    </article>
  );
}
