# feedback-r8

A small app rebuilt from a design-system team's round-8 report (we never read their code). Each place is one thing
they said plumber got wrong or said for nothing, plus controls plumber must still catch.

- `.chart` gap 1px, `.bar` corner 1px, `.seam` margin -1px: hairlines, left alone.
- `--radius-card: var(--radius-md)` and `--color-focus: var(--color-accent)`: aliases. Direct uses of `--radius-md`
  and `--color-accent` stay fine.
- `--color-blue-600` under `--color-brand`: a real palette step behind a named colour; a direct use is still caught.
- `--size-7: 28px` read in a `gap`: a token definition, never called hard-coded on its own line.
- `--leading-loose`: an unused step of a used scale, kept quietly. `--old-hero-gap`: a one-off leftover, still noted.
- Controls: `.odd { padding: 13px }` and `.wash { background: #f3f4f6 }` are hard-coded and still caught.
