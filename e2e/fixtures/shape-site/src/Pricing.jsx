import { Note } from './Note.jsx';

// running text, and the same note as the home page, the only small text here
export function Pricing() {
  return (
    <section>
      <h1 className="mb-3 text-3xl font-semibold">Pricing</h1>
      <p className="mb-4 text-base">One price for every van on the road, billed by the month, with no charge for the drivers.</p>
      <p className="mb-4 text-base">Dispatch seats are free. Routes, messages and the weather come with every plan.</p>
      <p className="mb-4 text-base">Stop any month. Your routes and your history stay yours to download.</p>
      <Note>Prices without VAT</Note>
    </section>
  );
}
