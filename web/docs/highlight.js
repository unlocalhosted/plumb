// Code in the docs, coloured when the site is built (Shiki: the grammars VS Code uses), so the page ships no
// highlighter. The theme is CSS variables (--code-*, globals.css), each one of the site's hues mixed toward ink, so
// light and dark follow the site's own switch and every colour is ours.
import { createCssVariablesTheme, createHighlighter } from 'shiki';

const theme = createCssVariablesTheme({ name: 'plumber', variablePrefix: '--code-', fontStyle: true });
const LANGS = ['shellscript', 'json', 'typescript', 'tsx', 'javascript', 'jsx', 'css', 'yaml'];
const ALIAS = { sh: 'shellscript', bash: 'shellscript', shell: 'shellscript', ts: 'typescript', js: 'javascript', yml: 'yaml' };
let highlighter;

/** The lines of `code` as tokens, each with its colour (a var(--code-…)), or undefined for a language not coloured. */
export async function tokensOf(code, lang) {
  const id = ALIAS[lang] ?? lang;
  if (!LANGS.includes(id)) return undefined;
  highlighter ??= createHighlighter({ themes: [theme], langs: LANGS });
  return (await highlighter).codeToTokens(code, { lang: id, theme: 'plumber' }).tokens;
}
