// What a docs page says about itself in a search result: its own first sentences, read when the site is built. A page
// that is drawn from data (the checks) has none in its file, so its concern's words are used.
import { readFile } from 'node:fs/promises';
import path from 'node:path';

const PAGES = path.join(process.cwd(), 'docs/pages');
const MOST = 158;
const CHECKS = {
  'checks-system': 'Finds values, classes, and UI pieces that stray from your design system, and shows what React Plumber suggests in their place.',
  'checks-craft': 'Covers the visual details that make an interface look polished, and how React Plumber inspects each one across your pages.',
  'checks-access': 'Inspects contrast, missing names, focus, and target sizes in your running app.',
  'checks-slop': 'The visual habits that make a page look generated, and how React Plumber spots them on yours.',
  'checks-words': 'Reviews UI copy across labels, error messages, and empty states.',
  'checks-states': 'Flags screens that are missing a loading, empty, or error state.',
};
const plain = (md) => md.replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*_`]/g, '').replace(/\s+/g, ' ').trim();

export async function firstWords(slug) {
  if (CHECKS[slug]) return CHECKS[slug];
  const text = await readFile(path.join(PAGES, `${slug}.mdx`), 'utf8');
  const start = text.split(/\n\s*\n/).find((block) => /^[A-Za-z`*[]/.test(block.trim()) && !/^(import|export)\s/.test(block.trim()));
  if (!start) return undefined;
  let out = '';
  for (const sentence of plain(start).split(/(?<=[.!?])\s+/)) { if (out && out.length + sentence.length + 1 > MOST) break; out = out ? `${out} ${sentence}` : sentence; }
  return out.length <= MOST ? out : `${out.slice(0, MOST - 1).replace(/\s+\S*$/, '').replace(/[.,;:]$/, '')}…`;
}
