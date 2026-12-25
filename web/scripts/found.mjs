// After `npm run export`: tells search engines which pages there are. Writes out/sitemap.xml and out/robots.txt from the
// files that were really exported, so a page can't be forgotten or listed in vain. A page's date is the last commit
// that touched its own files. It is left out when git can't say, because made-up dates get a site's dates ignored.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const web = path.resolve(import.meta.dirname, '..'), out = path.join(web, 'out'), SITE = 'https://react-plumber.com';
// the public file that lets Footfall tell Bing when a page changes (IndexNow)
const NOTICE = '6c954d5ab97e030f8c42eb17c5e6ce75';

const own = (route) => {
  const [, section, name] = route.split('/');
  if (route === '/') return ['site/Homepage.jsx', 'site/Floor.jsx', 'site/Proof.jsx', 'site/pile.js'];
  if (route === '/changelog') return ['../CHANGELOG.md'];
  if (section === 'docs') return name.startsWith('checks-') ? [`docs/pages/checks/${name.slice(7)}.mdx`, 'docs/checks.jsx'] : [`docs/pages/${name}.mdx`];
  if (section === 'design') return name ? [`design/parts/${name}.js`, `design/molecules/${name}.js`] : ['design/registry.js', 'app/design/page.jsx'];
  return [];
};
const whole = (() => { try { return execFileSync('git', ['rev-parse', '--is-shallow-repository'], { cwd: web, encoding: 'utf8' }).trim() === 'false'; } catch { return false; } })();
const dateOf = (route) => {
  const files = own(route).filter((f) => existsSync(path.join(web, f)));
  return whole && files.length ? execFileSync('git', ['log', '-1', '--format=%cs', '--', ...files], { cwd: web, encoding: 'utf8' }).trim() : '';
};

const routes = readdirSync(out, { recursive: true }).map(String).filter((f) => f.endsWith('.html') && !/^(404|_not-found|engine|media|docs\/media)/.test(f)).filter((f) => {
  const html = readFileSync(path.join(out, f), 'utf8'), route = f === 'index.html' ? '/' : `/${f.slice(0, -5)}`;
  // a page that names another address, or asks not to be listed, isn't listed
  const named = html.match(/<link rel="canonical" href="([^"]*)"/)?.[1];
  return named?.replace(/\/$/, '') === `${SITE}${route}`.replace(/\/$/, '') && !/<meta name="robots" content="[^"]*noindex/.test(html);
}).map((f) => (f === 'index.html' ? '/' : `/${f.slice(0, -5)}`)).sort();
if (routes.length < 20) throw new Error(`only ${routes.length} pages name their own address: look at the canonical links in out/`);

const dated = routes.map((route) => [route, dateOf(route)]);
writeFileSync(path.join(out, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${dated.map(([route, date]) => `  <url><loc>${SITE}${route}</loc>${date ? `<lastmod>${date}</lastmod>` : ''}</url>`).join('\n')}\n</urlset>\n`);
writeFileSync(path.join(out, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`);
writeFileSync(path.join(out, `${NOTICE}.txt`), NOTICE);
console.log(`sitemap.xml: ${routes.length} pages, ${dated.filter(([, date]) => date).length} dated`);
