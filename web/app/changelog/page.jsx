import { readChangelog, KINDS } from '../../site/changelog/parse.js';
import { Changelog } from '../../site/changelog/Changelog.jsx';
import { Toy } from '../../site/Toy.jsx';
import diffs from '../../site/changelog/diffs.json';
import '../../site/changelog/changelog.css';

export const metadata = { title: 'Changelog', description: 'What changed in each release of React Plumber.' };

// the toys are the product's own strings, drawn here on the server and handed to the page by kind
const toys = Object.fromEntries(KINDS.map((k) => [k.id, <Toy key={k.id} name={k.toy} size={22} />]));

export default async function Page() {
  const releases = await readChangelog();
  const latest = releases[0];
  return (
    <main className="wrap log">
      <div className="page-title"><Toy name="list" size={56} /><h1>Changelog</h1></div>
      <p className="lede">What changed in each release of React Plumber. The newest is <b>{latest.version}</b>, out on {new Date(latest.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' })}.</p>
      <Changelog releases={releases} kinds={KINDS} toys={toys} diffs={diffs} />
    </main>
  );
}
