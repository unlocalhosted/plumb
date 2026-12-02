// one card, drawn four times from this one line: a label, its figure, and a line under it
export function Card({ label, value, note }) {
  return (
    <div className="rounded-lg border border-gray-200 p-s4">
      <p className="text-caption text-gray-500">{label}</p>
      <p className="mt-s2 text-display font-bold">{value}</p>
      <p className="mt-s2 text-caption text-gray-500">{note}</p>
    </div>
  );
}
