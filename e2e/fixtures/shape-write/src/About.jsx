import { Note } from './Note.jsx';

// The about page: running text, and the same note as the settings page, the only small text here
export function About() {
  return (
    <main className="mx-auto max-w-2xl px-6 py-10 font-sans text-gray-900">
      <h1 className="mb-3 text-3xl font-semibold">About</h1>
      <p className="mb-4 text-base">Every order gets a route the moment it is placed, and the route changes when the weather does.</p>
      <p className="mb-4 text-base">Drivers see one list. Dispatch sees the same list, with the reasons beside each stop.</p>
      <p className="mb-4 text-base">Customers get a window of an hour, and a message when the van is two stops away.</p>
      <Note>Saved automatically</Note>
    </main>
  );
}
