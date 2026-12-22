export const metadata = { title: { absolute: "Page not found · RoomCraft" }, robots: { index: false } };

export default function NotFound() {
  return (
    <article className="page">
      <h1>Page not found</h1>
      <p>This door leads nowhere. The address may be mistyped, or the page has moved.</p>
      <a href="/editor/" className="btn solid">
        Open the editor
      </a>
    </article>
  );
}
