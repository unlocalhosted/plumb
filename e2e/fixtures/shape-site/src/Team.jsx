const PEOPLE = [
  ['Ada Brandt', 'Dispatch lead'],
  ['Jonas Weil', 'Routes'],
  ['Mia Okafor', 'Drivers'],
  ['Luca Ferri', 'Support'],
];

// the team: each name with its role, the role set small in capitals on purpose, the same for every person
export function Team() {
  return (
    <section>
      <h1 className="mb-3 text-3xl font-semibold">Team</h1>
      <p className="mb-8 text-base">Four people keep the vans moving, from the depot and from home.</p>
      {PEOPLE.map(([name, role]) => (
        <div key={name} className="border-b border-gray-200 py-3">
          <p className="text-base font-medium">{name}</p>
          <p className="mt-1 text-xs uppercase tracking-wide text-gray-500">{role}</p>
        </div>
      ))}
    </section>
  );
}
