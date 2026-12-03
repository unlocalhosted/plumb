// Code in the docs, coloured when the site is built (Shiki: the grammars VS Code uses), so the page ships no
// highlighter. The themes are GitHub's own light and dark: every grammar scope coloured, contrast tuned for reading.
// Each token carries both colours (--shiki-light, --shiki-dark) and the site's scheme picks one (globals.css).
import { createHighlighter } from 'shiki';

const THEMES = { light: 'github-light-default', dark: 'github-dark-default' };
const LANGS = ['shellscript', 'json', 'typescript', 'tsx', 'javascript', 'jsx', 'css', 'yaml'];
const ALIAS = { sh: 'shellscript', bash: 'shellscript', shell: 'shellscript', ts: 'typescript', js: 'javascript', yml: 'yaml' };
let highlighter;

/** The lines of `code` as tokens, each with its two colours as CSS variables, or undefined for a language not coloured. */
export async function tokensOf(code, lang) {
  const id = ALIAS[lang] ?? lang;
  if (!LANGS.includes(id)) return undefined;
  highlighter ??= createHighlighter({ themes: Object.values(THEMES), langs: LANGS });
  return (await highlighter).codeToTokens(code, { lang: id, themes: THEMES, defaultColor: false }).tokens;
}
