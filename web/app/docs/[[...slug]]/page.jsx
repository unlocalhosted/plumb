import Link from 'next/link';
import { notFound } from 'next/navigation';
import { SECTIONS, PAGES } from '../../../docs/manifest.js';
import { firstWords } from '../../../docs/first-words.js';
import { Toy } from '../../../site/Toy.jsx';
import { SmTitle } from '../../../docs/sm.jsx';

const HUE = { Start: ['mint', 'direction'], 'What it checks': ['pink', 'search'], Concepts: ['lilac', 'layer'], Guides: ['sky', 'position'], Reference: ['butter', 'table'], State: ['coral', 'switch'] };
const find = (slug) => PAGES.find((p) => p.slug === (slug?.[0] ?? PAGES[0].slug) && p.load);

export function generateStaticParams() { return [{ slug: [] }, ...PAGES.filter((p) => p.load).map((p) => ({ slug: [p.slug] }))]; }
export async function generateMetadata({ params }) {
  const { slug } = await params, page = find(slug);
  if (!page) return { title: 'Docs' };
  // /docs opens the first page, which has an address of its own: that one is the page's name everywhere
  return { title: page.search ?? `${page.title} · Docs`, description: await firstWords(page.slug), alternates: { canonical: slug?.[0] ? './' : `/docs/${page.slug}` } };
}

export default async function Docs({ params }) {
  const page = find((await params).slug);
  if (!page) notFound();
  const { default: Body } = await page.load();
  const at = PAGES.filter((p) => p.load).indexOf(page), ready = PAGES.filter((p) => p.load);
  const before = ready[at - 1], after = ready[at + 1];
  const [hue, toy] = HUE[page.section] ?? HUE.Start;
  return (
    <main className="docs">
      <nav className="side" aria-label="Docs">
        {SECTIONS.map((s) => (
          <div key={s.title}>
            <b><Toy name={(HUE[s.title] ?? HUE.Start)[1]} size={20} />{s.title}</b>
            {s.pages.map((p) => p.load
              ? <Link key={p.slug} href={`/docs/${p.slug}`} aria-current={p.slug === page.slug ? 'page' : undefined}>{p.title}</Link>
              : <span key={p.slug} className="planned">{p.title}</span>)}
          </div>
        ))}
      </nav>
      <article className="prose" data-hue={hue}>
        <p className="over"><Toy name={toy} size={22} />{page.section}</p>
        {/* sm is its own product: its name is set as sm sets it (docs/sm.jsx) */}
        <h1>{page.look === 'sm' ? <SmTitle /> : page.title}</h1>
        <Body />
        <footer className="turn">
          {before ? <Link className="s-btn q" href={`/docs/${before.slug}`}><span>← {before.title}</span></Link> : <span />}
          {after && <Link className="s-btn" href={`/docs/${after.slug}`}><span>{after.title} →</span></Link>}
        </footer>
      </article>
    </main>
  );
}
