import { Card } from './Card.jsx';
import { Footer } from './Footer.jsx';

const COUNTS = [
  { label: 'Plots walked', value: '36', note: 'six more than last week' },
  { label: 'Birds logged', value: '412', note: 'most of them finches' },
  { label: 'Nests found', value: '19', note: 'four by the old wall' },
  { label: 'Hours out', value: '27', note: 'two of them in the rain' },
];

// a survey's weekly page, as a model writes it: a heading, a line under it, four counts in a grid, a note, a footer
export function Page() {
  return (
    <main className="mx-auto max-w-4xl px-s6 py-s10 font-sans text-gray-900">
      <h1 className="mb-s2 text-title font-semibold">Field notes</h1>
      <p className="mb-s6 text-body text-gray-600">What the team counted on the north meadow this week.</p>
      <div className="grid grid-cols-4 gap-s4">
        {COUNTS.map((c) => <Card key={c.label} {...c} />)}
      </div>
      <p className="mt-s6 text-body text-gray-700">The counts go to the county record on Friday, with the notes beside each plot.</p>
      <Footer />
    </main>
  );
}
