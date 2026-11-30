/**
 * The module paths a file names in `import … from 'x'`, `import 'x'`, `export … from 'x'` and `import('x')`, read
 * without parsing it.
 *
 * A full parse to read a file's imports cost more memory than everything else at start-up: oxc hands every syntax tree
 * over as one long text, the caller reads only the import list, and the texts wait to be collected. Choosing the
 * default source files of Twenty (about 9,000 modules) lifted the process by 1.85 GB for that alone (2026-11-30).
 * This reads the text once, skipping comments, strings, template literals and regular expressions, so a path inside
 * any of them is never taken for an import. Over-reading is the safe side here: a callers' walk that follows one
 * extra path keeps a file it could have left out, never drops one it needs.
 */
export function importSpecifiers(text: string): string[] {
  const found: string[] = [];
  const n = text.length;
  let i = 0, previous = ''; // the last significant character outside comments, strings and templates
  const word = (at: number) => { let end = at; while (end < n && /[\w$]/.test(text[end]!)) end++; return text.slice(at, end); };
  const space = (at: number) => {
    for (;;) {
      while (at < n && /\s/.test(text[at]!)) at++;
      if (text.startsWith('//', at)) { const end = text.indexOf('\n', at); at = end < 0 ? n : end; continue; }
      if (text.startsWith('/*', at)) { const end = text.indexOf('*/', at + 2); at = end < 0 ? n : end + 2; continue; }
      return at;
    }
  };
  const quoted = (at: number): [value: string, end: number] | undefined => {
    const quote = text[at];
    if (quote !== '"' && quote !== "'") return undefined;
    let value = '', j = at + 1;
    for (; j < n && text[j] !== quote; j++) { if (text[j] === '\\') j++; else if (text[j] === '\n') return undefined; else value += text[j]; }
    return j < n ? [value, j + 1] : undefined;
  };
  const skipString = (at: number) => { const quote = text[at]; let j = at + 1; for (; j < n && text[j] !== quote; j++) { if (text[j] === '\\') j++; else if (text[j] === '\n') break; } return j + 1; };
  const skipTemplate = (at: number): number => {
    let j = at + 1;
    while (j < n && text[j] !== '`') {
      if (text[j] === '\\') { j += 2; continue; }
      if (text.startsWith('${', j)) { j = skipBraces(j + 2); continue; }
      j++;
    }
    return j + 1;
  };
  // code inside `${…}` until its closing brace: strings, templates and comments in it are skipped too
  const skipBraces = (at: number): number => {
    let depth = 1, j = at, last = '(';
    while (j < n && depth) {
      const c = text[j]!;
      if (/\s/.test(c)) { j++; continue; }
      if (c === '"' || c === "'") { j = skipString(j); last = '"'; continue; }
      if (c === '`') { j = skipTemplate(j); last = '`'; continue; }
      if (text.startsWith('//', j) || text.startsWith('/*', j)) { j = space(j); continue; }
      if (c === '/') { j = /[(,=:[!&|?{};+\-*%<>~^]/.test(last) ? skipRegex(j) : j + 1; last = '/'; continue; }
      if (c === '{') depth++; else if (c === '}') depth--;
      last = c; j++;
    }
    return j;
  };
  const skipRegex = (at: number) => {
    let j = at + 1, inClass = false;
    for (; j < n && text[j] !== '\n'; j++) {
      const c = text[j];
      if (c === '\\') { j++; continue; }
      if (c === '[') inClass = true; else if (c === ']') inClass = false; else if (c === '/' && !inClass) break;
    }
    j++;
    while (j < n && /[a-z]/i.test(text[j]!)) j++;
    return j;
  };
  while (i < n) {
    const c = text[i]!;
    if (/\s/.test(c)) { i++; continue; }
    if (text.startsWith('//', i) || text.startsWith('/*', i)) { i = space(i); continue; }
    if (c === '"' || c === "'") { i = skipString(i); previous = '"'; continue; }
    if (c === '`') { i = skipTemplate(i); previous = '`'; continue; }
    // a slash starts a regular expression where a value is expected (after an operator, a bracket, a keyword or nothing)
    if (c === '/') { if (previous === '' || /[(,=:[!&|?{};+\-*%<>~^]/.test(previous) || previous === 'k') { i = skipRegex(i); previous = '/'; } else { i++; previous = '/'; } continue; }
    if (/[A-Za-z_$]/.test(c)) {
      const name = word(i), before = text[i - 1];
      const member = before === '.' && text[i - 2] !== '.'; // `x.import` is a property, never the keyword
      if (!member && (name === 'import' || name === 'export')) {
        let j = space(i + name.length);
        if (name === 'import' && text[j] === '(') { const q = quoted(space(j + 1)); if (q) found.push(q[0]); }
        else if (name === 'import' && text[j] !== '.') {
          const direct = quoted(j);
          if (direct) found.push(direct[0]);
          else {
            // the clause runs to `from 'x'` before the statement ends
            for (let k = j, depth = 0; k < n; ) {
              k = space(k);
              const d = text[k];
              if (d === '{') depth++; else if (d === '}') depth--;
              else if (depth === 0 && (d === ';' || d === '(' || d === '=')) break;
              if (depth === 0 && text.startsWith('from', k) && !/[\w$]/.test(text[k + 4] ?? '')) { const q = quoted(space(k + 4)); if (q) found.push(q[0]); break; }
              k += /[\w$]/.test(d ?? '') ? Math.max(1, word(k).length) : 1;
            }
          }
        } else if (name === 'export') {
          // `export [type] * [as name] from 'x'` and `export [type] { … } from 'x'`; a declaration names no path
          let k = j;
          if (text.startsWith('type', k) && !/[\w$]/.test(text[k + 4] ?? '')) k = space(k + 4);
          if (text[k] === '*') { k = space(k + 1); if (text.startsWith('as', k) && !/[\w$]/.test(text[k + 2] ?? '')) { k = space(k + 2); k = space(k + Math.max(1, word(k).length)); } }
          else if (text[k] === '{') { const close = text.indexOf('}', k); k = close < 0 ? n : space(close + 1); }
          else k = n;
          if (k < n && text.startsWith('from', k) && !/[\w$]/.test(text[k + 4] ?? '')) { const q = quoted(space(k + 4)); if (q) found.push(q[0]); }
        }
        i += name.length; previous = 'k'; continue;
      }
      i += name.length;
      previous = ['return', 'typeof', 'case', 'do', 'else', 'in', 'of', 'new', 'delete', 'void', 'throw', 'yield', 'await'].includes(name) ? 'k' : 'w';
      continue;
    }
    previous = c; i++;
  }
  return [...new Set(found)];
}
