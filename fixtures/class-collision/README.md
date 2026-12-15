# class-collision

Old global classes meeting new page styles, rebuilt from a design-system team's round-8 report (we never saw their
code) and from plumber's own changelog chart. Each collision broke a page while plumber ran clean.

Caught:
- `.bar`: globals.css makes it the sticky top bar; the Spend page reuses `bar` for chart bars and keeps the bar's
  height, top and z-index. (Also plumber's own changelog chart, 2026-12-12.)
- `.chip`: globals.css paints it grey; the Rules page's tags reuse `chip`, set their own padding and corners, and stay grey.
- `.vd`: globals.css draws a dot before it; the Rules page uses `vd` for something else and gets stray dots.

Quiet (near misses):
- `.toolbar .btn { margin-left: auto }`: places a shared button, changes nothing it draws.
- `.btn-group .btn { border-radius: 0 }`: joins buttons, one edge property.
- `.chip.active`, `.chip:hover`, `.dark .chip`, a `@media` rule: modifiers and states of the same class.
- `.card` in one file only: no second stylesheet.
- From neon's review: `.banner .btn` re-skinning a shared button (background and colour), `.drawer .btn` going from
  inline-flex to flex, `.sidebar .card` with its own padding and background, dark-theme rules
  (`:root[data-scheme="dark"] .chip`, `html.dark .btn`), and a CSS Module's own `.card`.
