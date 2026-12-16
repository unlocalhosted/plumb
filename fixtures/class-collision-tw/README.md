# class-collision-tw

Tailwind 4, the same faults as `class-collision` in a Tailwind app.

- `src/styles.css` is the Tailwind entry and an @import barrel: it pulls in `globals.css` and then the Spend page's
  own `pages/spend.css`. Both load on every page; the page's unscoped `.bar` (a chart bar) still gets the global
  `.bar`'s sticky top, height and z-index. Caught.
- `<span class="chip bg-emerald-100 px-2.5">`: the global `.chip` is outside any layer, so it beats the utilities
  (Tailwind 4 keeps them in `@layer utilities`); the tag stays grey with the global padding. Caught on the element.

Quiet on purpose: `.tag` is inside `@layer components`, so `bg-sky-100` wins; `.pill` sets only the colour, and the
element's utility sets the background; `!bg-rose-100` is marked important and wins.
