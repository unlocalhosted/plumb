# Changelog

## 0.16.0 · 2027-01-02

- **One bar, three tabs.** Alt+B opens plumber: *Fix*, *Shape* and *Break it*, in one place, one open at a time. Press 1, 2
  or 3 to switch. Alt+D and Alt+S still open their own tab, and breaking a request (Alt+R) is also under Break it.
- **Fix opens on what matters.** *Start here* names the three worst things on the page in plain words: what is broken now,
  then what shuts someone out, then what is off your system. It used to open on a count, ordered by how often a thing
  appears. Point at a line to light it on the page.
- **The other tabs are counted while you're in Fix.** Shape and Break it show how much they'd find before you open them.
  The page's worst misalignment gets its own line in Start here.
- **Breaking a request is part of the same bar.** It used to have its own, at the top of the page.
- **Fixed:** Break it's bar was white on dark apps that write their colours in `oklch`. A line of Start here no longer
  blinks away while a page animates.
- **Shape names the thing that's off:** "“Reports” starts 2px left of the 4 other labels in its list". Its views that did
  another tab's job are gone from the page; `plumber shape --live` keeps them all.
- **Holding Alt says one thing** and has one button. The help lists the few keys that work where you are.
- **Fixed:** letters typed into your page's own fields no longer switch Shape's views. Break it no longer passes a check it
  could not run.
- **Break it has two new stops.** *Missing values* takes away each number, date and field a person sees, one at a time,
  and says what your code does then: a blank page, "NaN%", "1 January 1970", or something only a screen reader hears. It
  tries them in a hidden copy, so a crash never reaches your page. *Pictures fail* shows the page with no pictures: a
  button that was only an icon, or space that closes up.
- **Lists tries two items alike** in everything but their id, and says when React can't tell them apart.
- **Labels cut with no "…" are found,** in Break it and as a new check. A centred label loses both ends, and a flex box that
  asks for a "…" never draws one.
- **A label cut while its row has room** is a new check. Its fix lifts the cap.
- **Broken values are found in more places:** "Invalid Date", what only a screen reader gets, a drawing with no size, and
  half of an emoji.
- **Things only a mouse can press** are found by their click handler, charts and swatches included. It used to need a hand cursor.
- **Return pressed while a word is still being composed** (Japanese, Chinese, Korean) is found in your text fields' code.
  Plumber's own fields had the fault too, and it's fixed there.
- **Fixed:** in Chrome 159 and later, an icon sitting above its title's capitals was no longer found, and Shape's editor misread
  how a row is aligned. Those Chromes report `flex-start` under a new name.
- **Fixed:** closing History, the key list or your setup steps puts the keyboard back on the bar. It used to be lost.

## 0.15.0 · 2026-12-31

- **`plumber shape --write` fixes two more things.** Values nobody can tell apart (two near-identical greys, 11.5px
  beside 11px) now have a file and line and are written like any other edit. So is an icon drawn a size smaller than
  the ones it's listed with, which pushes its label off the line: plumber finds the icon's own tag and changes its size.
- **An edit never trades a better name for a worse one.** Your own token beats the framework's class, and either beats a
  value written by hand, however many things wear the other. `bg-gray-100` becomes your `bg-sunken`, never the reverse.
- **Drawings of a product are left out.** A screen drawn in HTML on a landing page, where nothing can be pressed and the
  text is smaller than the page's own, is no longer judged as part of the page. The report says how many it left out.
- **`plumber shape --live` opens on what to fix,** not on the lines the page keeps.
- **Edits it isn't sure of are listed again.** `--verbose` names them with their odds, and `--site` proposes them on its proof page.

## 0.14.0 · 2026-12-29

- **`plumber shape` says what to fix, in a few lines.** It used to print over a hundred lines of measurements, and its
  advice could disagree with what `--write` then wrote. Now it prints the list `--write` works from: each value that
  sits next to one the page already uses, where it is, and the file and line. It adds pairs of values nobody can tell
  apart, which `--write` doesn't change yet. A page with nothing wrong says so in one line. `--verbose` prints the
  full reading.
- **Fewer wrong findings.** Tried on seventeen live sites and judged by eye. A red badge is no longer told to turn grey, a
  card's fill isn't folded into the surface under it, a tag stays in the size its sibling tags have, a large corner on
  a large box is left alone, and the report, `--write` and `--site --write` now offer an edit at the same odds.
- **The main button is read right.** A button painted with a gradient counts, and a see-through fill is judged by how
  it looks on its background.
- **A label off its list's line.** In a menu or list, a label that starts a pixel or more off the others is found,
  and the icon that pushed it there is named.
- **An installed Chrome or Edge is used** when Playwright's own browser is missing, for every command that opens a page.

## 0.13.0 · 2026-12-19

- **One class name styled by two stylesheets.** Plumber names both rules and what leaks from one into the other. It
  sees the pairs that meet only after a click (one page's stylesheet still loaded on the next), works out which rule
  wins after layers, specificity and `!important`, catches a plain rule beating a Tailwind class, and follows
  `@import`. This was the bug that broke three of a team's pages and plumber's own changelog.
- **Broken values on screen.** "$NaN", "Page 1 of undefined" and "[object Object]" are found where a person would
  read them.
- **A coloured stripe down one side.** A card, callout or list marked by a coloured left or right edge
  (`border-l-4 border-blue-500`) is a new generated-look note. It reads the edge however it's drawn: a border, an inset
  shadow, a `::before` bar or an empty child. A chosen item's edge, a quote and a grey rule are left alone.
- **Twelve more habits of generated pages,** borrowed from impeccable's detector: headings barely bigger than the
  words, cards inside a card, a fake blinking cursor, a coloured haze behind a section, a row that scrolls by itself,
  "Not a tool. A teammate." copy, a whole sentence filling the first screen, stripes or graph paper behind words, text
  too small to read, a section on the first screen that never appears, grey words on a coloured fill, and sentences
  spaced out letter by letter. Gradient text, glows, labels over a heading and stock words each catch more cases.
- **Tokens are judged where they are set.** A raw value read inside `calc()`, a font list or a colour function
  (`rgb(var(--x) / .5)`) is judged at its definition. A variable read as two properties is judged on both. Every raw
  colour in a gradient or a light/dark pair is named in one finding.
- **Fewer findings that are true and worth nothing.** 1px hairlines, aliased tokens, a theme's own steps, the spare
  steps of a scale you use, and removed tokens are quiet. Unused tokens are set aside as steps of a scale only when
  they sit on a real ladder. A design system published from inside a monorepo, or through a wildcard CSS export,
  keeps its tokens out of "never used".
- **A page check that came back short says so.** A page whose questions to the dev server got no answer, or that lost
  a view its checks need (larger text, dark, a phone scrolled), is reported as not finished and exits with 2.
- **Fixed.** "Did you mean" suggestions came back for a misspelt variable and a misspelt utility of your own. A
  `vendor/` folder's stylesheet is judged again. `ledger --record` no longer saves broken styles as debt, and the
  summary after setup no longer calls those broken styles "new since you set up". A setup that fails writes nothing
  into the cache folder. A dev server's first read after an edit no longer fails with "started over by a newer
  edit". A class that renders nothing is no longer offered a token kept for another job (`bg-on-accent` for
  `bg-white`): it's named, and the theme is told to add one for fills. A colour group's places each take the token for
  their own property. `plumber decisions` fits 80 columns. Piped, a slow run's progress lines start with "Checking the project…", never a step before it. The report schema accepts every field the report sends.

## 0.12.0 · 2026-12-12

- **`plumber system`.** `system --state` says whether your spacing, type, colours, corners, motion and layers hold
  together. `system --align` offers two or three systems fitted to your app, ranked by how little moves, written into
  your theme with one undo. A system that already holds together is never replaced.
- **Layered design systems are read as they're built.** On a system like MetalUI's (namespaced variables,
  colourways, per-component recipes, a hub page that reads everything), plumber reads each token's owner from its
  name, keeps a component's or group's values to the files that use them, and rates the system on its shared steps
  only. It never offers a single colour for a shadow or a gradient.
- **Tokens are offered for the job they do.** Plumber knows whether a token is for words, a fill or an edge:
  `bg-white` gets your surface, not the colour of the words on your brand button. New checks catch a border colour
  used on words, words that don't go with their fill, and one component's private token read in another file.
- **A published library's tokens are its API.** A package that ships the file defining them no longer hears "never
  used in your source" for each one.
- **Upgrading doesn't turn a clean check red.** Places a newer plumber finds on lines nobody has touched since the
  ledger was written are counted apart, with the reason. They never fail the check, and `ledger --record` keeps them.
- **Plumber reads the right part of a value.** An outline's width is no longer a raw colour, a gradient token read
  whole is on tokens, a fully clear colour is no colour, and a design system's named springs aren't raw. A class
  nothing styles is a leftover to tidy, never a broken style, and `init` and `check` count broken places the same way.
- **Composition is not an override.** Inside a published library, a block clearing a part's padding, background or
  shadow (`px-0`, `bg-transparent`, `shadow-none`) or applying a plain `@utility` the library makes is composing on
  purpose. A part given the same corners as the element it sits in is matched to its track. A new value of its own,
  a shared token on a part, and a cleared focus ring are still reported.
- **Markup you escaped is not called unsafe HTML.** The check follows imports into your own files, counts an imported
  asset (`?raw`, `.svg`, `.json`) as fixed, and counts a helper as escaping when everything it returns went through
  an escape of every `<`.
- **Page checks on phones.** A gap that closes only on a phone is found where a title meets a painted control (a
  switch's pill, a chip), with both pictures taken at that width. What draws nothing (a transparent radio) no longer
  counts as content. Parts an installed package draws with its own internal components are left out.
- **Fewer taste notes that aren't faults.** Continuous corners are suggested only where your page already shapes
  corners somewhere (the `strict` preset asks everywhere). A heading may track to −0.03em. A busy card counts greys
  by level and skips the words in its controls. Slightly tightened body text isn't called squeezed. A palette opened
  by a shortcut is judged by when it can be read; how long its spring takes to settle no longer counts.
- **Faster, and honest when it isn't done.** A check added in rc.11 took exponential time on long class names; it is
  linear again. The first page load after the dev server starts does its scale work in about half the time. A fix
  that times out can't write later, and a page that wasn't read to the end says so.

## 0.11.1 · 2026-12-11

- **Upgrading keeps your recorded debt.** When a new version renames, splits or merges a check, debt recorded under
  the old name for the same line still counts as known, so CI doesn't fail with no code change. `ledger --record`
  rewrites the line under the new name. Exceptions keep the check they were written about.
- **`fix` never leaves a job half done.** It doesn't write a file marked as generated ("do not edit",
  `*.generated.*`), and names it instead. A file it may not edit, such as a stylesheet that defines the theme, is
  named and passed over while the rest of the group is written. If a write fails, the files already written are put
  back.
- **`fix` writes what `check --agent` says it can.** A stylesheet line the agent list called "keeps every value as it
  is" was refused by `fix`. Both now judge the whole line.
- **`check --json` keeps only what `--family`, `--rule`, `--file`, `--new`, `--debt` and `--broken` name,** on every
  run. A second run used to return everything from the cache.
- **Installed components keep their variants** when the package keeps its types in a folder of their own (`types`,
  `typings`, or a `types` condition in `exports`).
- **A part that takes its text colour from where it sits can be given one.** Setting `color` on a part whose own
  styles set it only to `inherit` or `currentColor`, or that paints no background, isn't an override. A part that
  paints a background still owns the text on it.
- **A component's private tokens are found from its stylesheets too,** so a token one component reads in its own CSS
  is never suggested for another component's line.
- **A rules file for one package stays with that package.** A CSS guide at the top of a repository that names another
  package, and never this app, isn't turned on for this app by `init`.
- **`ledger --record` leaves out lines that belong to a linked package with its own config,** as `--migrate` does.
- **An override of a component from a linked package names it by its package** (`@acme/ui/src/Button.tsx`), not by a
  path climbing out of the project.

## 0.11.0 · 2026-12-10

- **Plumber learns how your project is laid out.** `init` finds components kept outside `src/components` (from how
  the folders are imported, not their names), and a design system installed from npm as compiled JavaScript. It
  turns on the CSS habits your team already wrote down (in `AGENTS.md`, a CSS guide, cursor rules or a lint script,
  with the line it read) and the ones your code already keeps almost everywhere.
- **"Your project's shape".** `check` says where the code and the config disagree, with the line that shows it:
  component folders the config doesn't name, a design system installed from npm, a prefix most unstyled class names
  share, findings in generated files, findings piled in one file of variables, and an exception accepted three times
  or more. It only warns. `check --agent` hands these to the coding agent as questions for you.
- **What couldn't be judged is said apart.** Values and class names built at runtime, and variables with no value in
  your CSS, are counted on their own line instead of as debt or as raw values. Runtime values stay in the ledger.
- **Fewer wrong findings on design systems.** A local name for a token (`--raise: var(--mu-raise)`) counts as the
  token in every colourway. Rings drawn with `box-shadow` are one finding that says how many widths are in use. A
  shadow is one finding, not one more for its colour. A Tailwind name your theme sets itself is yours, not Tailwind's
  default. Recorded debt follows a finding to its new rule.
- **The page check presses Tab.** `check --page` walks each page with the keyboard and reports any place where focus
  shows nothing, and offers the ring your other controls already use. Where a field or card draws the ring for what it
  holds, it says so and prints the `plumber ledger accept` command for the code check's outline finding there.
- **A retry that comes late is waited for.** When a request fails and your page says nothing and nothing is busy,
  the bar watches 6 seconds more for a second try ("No message yet. Watching 6 s more…", with Judge now) before
  it says nobody was told. A page that showed an error is still judged as soon as it is quiet.
- **Suggestions keep up with a page that is still loading.** They are read again while they are up, so a main
  button drawn after Alt+R ("New Task") becomes the first suggestion, with its mark. The one you have chosen stays.
- **The right file on apps built with styled components.** With React 18, a button's place is the line where your
  code writes it (`CommandMenuButton.tsx:36`), read from React itself. A wrapper's file is never given: when the
  place is not known, the Component line is left out. A button drawn twice, once off screen, is found on screen.
- **A failure nobody was told about is not "handled".** "Handled well" now needs an alert, a toast or words that
  say it failed, or a retry that got through. A page that only changed gets "Nothing told the person the delete
  failed", with Try again and Save probe.
- **Issues and probes name the right component.** A button inside a measuring or layout wrapper is placed where
  it is used, by the component that made it, and step 2 of an issue names the fault you armed ("Fail 4 in a row").
- **Suggestions start with your page's own button.** New, Add, Create, Save and Delete in the page come before a
  side bar's "New chat", and the count on the bar is the count of marks.
- **A recording keeps the setup your page asked for once.** Answers from before Record go with the recording as
  soon as it is on, up to 512 KB each (it was 256 KB), so a plan saved after a reload still has them.
- **A broken request gets one verdict, when the page is quiet.** The bar waits until nothing is out, nothing new has
  been sent for 1.5 seconds, and anything left busy has stayed busy 6 seconds more (the times `sm fault` uses), so an
  app that tries again after a few seconds is mint and never coral first. "Fail 4 in a row" is judged when the app
  gives up, even after two failures: a toast with the button left disabled is a bug, and the toast is quoted. Copy
  issue is on coral only; a verdict that could not tell has Try again.
- **Esc is your page's key first.** While a fault is armed, Esc closes your menu or panel and the fault stays. Let go
  is a button on the bar. A press on React Plumber no longer closes your page's menu or drops its selection.
- **"Whatever your next press saves" catches more.** A row in a menu drawn with divs, and a field that saves after
  you stop typing. Trackers and event streams are not suggested and not caught; links are never marked; a button gets
  one mark; New, Add, Create, Save, Delete, Submit and Invite buttons are suggested before they have been pressed.
- **Recording keeps what the page asked for before Record was on,** in memory only until you save. Save says how many.
- **A saved probe carries its page.** Its own `url`, something to wait for (`ready`), the control's `label`, `times`
  for four in a row, and a `file` and `line` even when the button is a styled or library component. Needs an `sm`
  that reads these fields (after 0.14.0).
- **Alt+R picks what to break, and says what happened.** Up to three requests worth breaking are marked on the
  buttons that send them, with the fault to try beside the first; Enter arms it. A GraphQL request is named by its
  operation, so a fault hits `CreateOneTask` and not whatever `/graphql` comes next. A fault can wait for one button's
  next press and stays armed while you walk to it through a menu. After it fires, one bar says what the page did:
  coral for a bug you can see (a button left stuck), butter for worth a look, mint for handled, which includes an app
  that tried again. Copy issue puts it on your clipboard as Markdown; Save probe keeps it for `sm fault run`.
- **Recorded answers are kept per request.** Up to five answers for each request, in order, with the GraphQL
  operation on each, where one answer per address was kept before.
- **Break one request on your own page (Alt+R).** Pick a request the page has sent and one thing to go wrong: the
  next one fails, answers 3 seconds late, answers after the one that follows it, or is sent by a button pressed
  twice. A press-twice never sends a second copy: the first is held before it leaves, and you choose whether it goes.
  A mark at the top of the page says what is armed and what happened. Esc lets go of everything held.
- **Record a page's answers and replay them with no backend.** Record answers (on the same card) keeps each answer the
  page reads, with secrets taken out by `sm`'s scrubber before anything is written. Save writes them to
  `.state/fault/plan.json`, the plan `sm fault run` answers a page from. A fault you tried on the page can be saved
  into the same plan, so `sm fault run` tries it again. Needs an `sm` with `sm fault scrub` (after 0.14.0); with an
  older one nothing is recorded, and the card says so.
- **One place replaces the page's `fetch`.** Break it's action toy and the states row now share one interceptor. A
  request the states row holds or slows is rejected when your app stops it, as `fetch` does. With
  `globalThis.__plumbInterceptOff` set before the page's scripts, React Plumber replaces nothing (`sm fault` sets it).

## 0.10.0 · 2026-12-03

- **Edit on the page (M).** Press M in `plumber shape`'s live view and drag a part's padding, gaps and sizes; each value
  snaps to your tokens, the values the page already uses and the lines it keeps. W writes it where the class is
  defined: this one, every copy, or the token. Every part is named the way a designer would name it (Stat card,
  Figure, Eyebrow, Badge); hold Shift over a part to hear what it is.
- **Three layouts for a card (G).** Point at a card, a row or a header: three layouts built from the page's own
  columns, steps and type, judged on every copy, played in place, written on W; Esc leaves the page as it was.
- **The whole site tidied in one change.** `plumber shape --site --write` tidies every route of an app, writes only
  what it is sure of, lists the rest with reasons, makes a before/after page, and one undo takes it all back.
- **What breaks, before a person meets it.** `plumber shape --changes` and H in the live view push each component with
  a phone's width, larger text and its own content, and say what held and what broke.
- **Fixes for apps styled with styled components.** In an app styled with styled-components, Emotion or Linaria,
  any class fix Plumber suggests is written as the CSS it stands for, into the styled block that draws the element:
  in the same file, the file it is imported from, or at the root of the component you used. States and screen sizes
  (`hover:`, `md:`) become nested rules. A length or a colour you have a token for is written as that token, the
  way your files already reach it (`${theme.spacing[1]}`), and a colour is only ever matched to a token made for the
  same job. On Twenty's people page, all 13 offered fixes were written.
- **A faster page check on a big app.** Dark mode, larger text and other data are read on the open page instead of
  opening it again, and the files behind a burst of questions are checked once. On Twenty: 44-46 s for a warm check
  instead of 61-64 s, and 62-70 s for the first check after the dev server starts instead of 117 s.
- **The setup list comes back at once after you edit a component.** The answer already made is shown and a new one
  is worked out behind it; an edit to a stylesheet, a config or a package still waits for a fresh one.
- **`plumber fix` answers in seconds on a big app.** The picture after a fix is taken in the background, and the
  command ends as soon as it has answered: 3.3 s on cal.com instead of 13.8 s.
- **Next.js setup says to clear the build cache.** After installing into a Next app, restart the dev server with
  `.next` cleared: an old Turbopack cache could miss Plumber's loader.
- **Blueprint shows the page's problems after an edit and its undo.** With Blueprint open, editing a file and putting
  it back left the page with no problems shown, where it had 150.
- **A page's first reads are never judged on nothing.** On a page that asked about its elements before telling
  Plumber which files it uses, the answers were empty and stayed empty until the file changed: a label lost its
  off-scale size mark, and the type proposal had nothing to write.

## 0.9.0 · 2026-12-02

- **Every state of a component, on your page.** Hold Alt over a component and a row of its states sits beside it:
  its own (Idle, Copied, Sending, a theme's Dark and Light), its data (Loading, Nothing yet, Couldn't load, Slow, and
  one request failing alone), and what a press sends (Sending, Couldn't send). Pick one and the component is put in
  that state on your page; Esc puts it back. The row says what a person would trip on: a failure that looks like it
  worked, a component that vanishes when its data fails, a wait that says there is nothing, an answer that pushes the
  page down as it lands, a button that can be pressed twice while it sends, a failed send nobody is told about.
  Requests held or failed by the row never leave the page. Vite and Next.js.
- **Nine commands.** `plumber` (`--status`), `init`, `install`, `check` (`--page`, `--stdin`, `--trend`), `why`,
  `system`, `ledger`, `fix` and `shape`, each one job. The thirty older names still run, so CI files and agent
  instructions written with them keep working.
- **Your first pull request with Plumber passes.** The ledger it adds is the baseline, said once for a reviewer to
  look over, instead of thousands of findings. From the next change on, the ledger may only shrink.
- **The report reads the way your work went.** Debt you fixed is said as fixed, with the command that records it;
  a token family `init` left alone is one setup gap under Fix first.
- **Clearer fixes.** A fix that adds a class says "Added", not "Changed"; a class written as an arbitrary property is
  said as the CSS it sets; one written class after Sync is one row with one Undo; on a crowded page the chooser draws
  small rather than cover the words around it. The X-ray card names a CSS module's rule as written in its file.
- **Setup that reads more configs.** `plumber --status` and `install --overlay --write` read a Vite config written as
  a function and a plugin list with a spread; the page Plumber's server shows names its commands the way your project
  runs them; `init` names your components' folder instead of an import alias.
- **Faster on big apps.** Plumber reads what the open page needs first, its server on a large app holds under 1 GB
  instead of 3.4, a page's questions go in batches, and the X-ray card fills in within a second. Next.js monorepos on
  React 18 run it.

- **`plumber shape`.** It reads one page of your running app the way a designer looks at it, with no setup. It
  finds the lines, spaces and sizes the page keeps and lists what misses them, each with how likely it is a slip. It
  says how busy the page is, what its looks are made from (typefaces, sizes, weights, colours), and where the eye is
  pulled on the first screen. `--narrow` reads the page again at a second width. It judges nothing: every miss is
  worth a look. `--live` opens the page in a window with its own lines drawn over it and the first miss lit; the
  arrow keys walk the rest and Enter plays the fix as a preview. Where one declaration puts a miss right, the
  reading names it and the rule that wrote it, and the preview sets that declaration. It names the roles a page's
  text plays (headings by level, body, links, controls) and puts the eye's first stops in them, and `--text-size`
  reads the page again at a larger text size and says when a heading no longer reads as one. Given several routes,
  it reads the pages of one site together and says where they draw a heading level or their header differently.
  It finds the step or ratio a page counts its type sizes in, and in `--live` pointing at text shows its role.
  `--system` writes the page's own design system as CSS custom properties, named by role, with colours named by
  their job, each style a role is drawn in, and the looks drawn once or twice proposed as folds. Over several routes
  it writes one sheet for the site and names the pages that depart from it. The reading also finds the page's main
  action (the labelled button that stands out most) and says whether the eye goes to it. In `--live`, T shows the
  page drawn with its tidier system and E numbers where the eye goes; L shows it with larger text and rings the
  headings that stop reading as headings, N at a phone's width, C rings text too faint to read, S rings spaces
  off the page's step, and R shows every role in its own colour. `--tokens` writes the system as a W3C Design Tokens
  file. Each proposed fold names the rule that sets the
  value now and the token to write. The sheet also writes the code's spacing
  step, shadows, motion, corner radii and typefaces as tokens, says each text role's contrast against WCAG 1.4.3, and the reading names the main action of each screen down the page. A page is
  read as soon as it stops drawing, and not while it says it is loading.

- **Nothing on your page at rest.** Plumber's mark is out of sight until you hold Alt, while it starts, when it
  stops, or while one of its tools is open. **Alt + D** opens the page's shape in the bar at the bottom: the lines
  it keeps, its roles, its tidier system, faint text and stray spaces, one key each. It and Blueprint never show at
  once, and while either is open nothing else of Plumber is on the page.

## 0.8.0 · 2026-11-28

- **The page check reads your page in more conditions.** Besides the main read, it now reads the page at four window
  sizes (full HD, a laptop, an iPhone and a large Samsung phone), with a larger default text size set in the browser,
  and with other data: bigger numbers, more rows, longer words in cards and list rows. A layout that holds in one of
  these and breaks in another is found, and the finding says where it was seen.
- **New checks.** It now checks scroll snapping; scrolling that runs on into the page from a list, a dialog or a side column;
  native controls; dead strips between menu rows; a tooltip cut off by the screen; menus that move the page;
  columns that move when the data changes; and nine checks from CSS Protips. A tooltip's fix is written on its own
  line, and three checks that only gave advice now write their fix.
- **One finding for a habit, with one fix.** When the same thing is done in many places, plumber gives one finding,
  and its fix writes every place at the line where its class really is. A place it can't write gets a reason.
- **Wrong findings fixed on three real apps.** Plumber was measured against about 1,480 places judged by hand on three
  real apps, and the causes of its wrong findings were fixed: shapes and words in SVG drawings are the drawing's,
  what nobody sees isn't judged for looks, glows and pictures drawn at a scale are left alone, and a pulsing status
  dot is not a page still loading. It now keeps 98 to 100% of the right findings on each app, and most of the wrong
  ones are gone. The same page gives the same findings run after run.
- **Source lines on React 17 and 18.** On React 17 and 18, a component used from another package of a monorepo,
  or from a file another tool rewrote first, is placed at the line that uses it. On Twenty, 255 of 400 elements on a
  settings page have their line, up from 1.
- **A faster page check.** Its waits used to run to their limit on any app with plumber installed, because
  plumber's own open connection kept the page from ever looking idle. It also downloaded your app's code again
  for every way it opened the page; now it downloads it once per run.
  On crafting-ui a page check takes 18 s where it took 25 s, with the same findings; on Twenty, 140 s where it took 167 s.
- **`craft --only <check>`.** It runs the named checks alone, with only the readings they need, for a quick look while
  you work on one thing.
- **Break it, step by step.** Its bar counts each stop before you go there, a stop waits for a still page before it
  measures, and Longer words says what lost its place.
- **`plumber apply` and `plumber undo`.** An agent (or a person) takes a whole problem group from `check --agent` in
  one command; the list shows the line on every group plumber can write. It writes with the fix bar's writer and
  guards, asks for `--token` when several tokens fit, and refuses what needs a person. `plumber undo` puts the files
  back while nothing has changed them since. The page check (`craft --url`) does the same for the fixes it can
  write itself: each ends with an `Apply:` line, and `--json` carries the fix as `apply`.
- **Notes for your agent are saved in the project.** A note written in the X-ray (↵, then ⌘↵) is copied and also
  saved. `plumber notes` lists them with each element's file and line, `--done <id>` clears one, and `check --agent` says
  when one is waiting.
- **`plumber craft` without `--url` or setup.** With no `--url`, it checks the dev server running in the project.
  Where plumber isn't wired into that server, the check brings its own copy into its own browser. Applying a page
  fix prints a picture of the element before and after.
- **Commands in a project without plumber installed.** In a project without plumber, every command it prints (and the agent loop's) starts
  with `npx -p @unlocalhosted/react-plumber plumber`, because plain `npx plumber` fetches an unrelated npm package.
  The agent instructions say plumber works in any React app with no setup. `install --agent` works without the
  package and skips the check after each edit until it's installed, and says why. `--changed` outside a git
  repository says that it needs one.
- **Fixes on plain-CSS pages.** On a page styled with `.css` files, the fix bar used to add Tailwind classes
  that did nothing there. It now writes the fix into the stylesheet rule that styles the element (`column-gap: 8px`
  in `.row`), names the CSS it sets, and Undo takes it back out of the file. A fix that only gives advice, or changes
  structure, still can't be written into a stylesheet.
- **Fixes that caused a new finding.** A size fix no longer offers a class that doesn't exist (`text-2xl--line-height` for a 34px
  text size). A fix is tried against every check about what it changes, so plumber no longer offers "Use weight 800"
  and then flags the extra-heavy weight it wrote. Shadow levels a hair apart are told to take the page's most-used
  level at once, instead of one step at a time, each fix making the next finding. A page-wide warning (a font with no
  `font-display`, a page with no h1) no longer holds back an unrelated fix, and the fix bar no longer flashes "can't
  write this change" before offering a fix it can write.
- **Suggestions for a missing class.** `animate-out` was offered as `animate-pulse`, with its variant written twice.
  Only a typo or a step of the same scale is offered now, and two letters typed in the wrong order (`bg-brnad`) count
  as one typo. A missing `bg-white` is offered the theme's white and nothing else; it used to be offered an amber
  `bg-warning` as well.
- **Wrong findings on gradients, white and carousels.** Words drawn in a gradient or a fill colour are judged in that ink, not read as grey or as
  zero contrast. White is fine where the theme's surface is white. A carousel's track inside a sideways scroller
  isn't told to wrap.
- **Tabular figures for live numbers.** A running timer or a live counter whose digits jump as it changes is told to
  use tabular figures, as numbers in a table or a list already were.
- **Unsynced changes in the X-ray card are kept.** Changes waiting for Sync (sizes, spacing, and a picked shadow, move or
  layout) survive a reload, a fix taken elsewhere, and closing Blueprint. A drag keeps its change when you let go. Sync writes a picked
  step by its own name (`rounded-card`), not Tailwind's class of the same size. The card no longer covers the element
  it describes, and its pills can be read in the dark scheme.
- **Enter and Esc.** Enter takes the fix the bar shows, even while the X-ray card has a change waiting,
  and only the thing Enter will act on shows ↵. In the X-ray card, the first Esc puts your changes back and the
  second closes the card.
- **The terminal report at 80 columns.** In a project without plumber installed, the longer command start pushed
  lines past the edge of an 80-column terminal and cut the "Fix first" labels to "✗ 4 brok…". Each row now keeps its
  label and its reason, with the command whole on the line under them, continued with a `\` when it is wider than
  the terminal. Two messages that still said plain `npx plumber` use the longer start too, and a warning about a
  ledger entry names the entry instead of printing its JSON.
- **Next.js start-up and saves.** On Next 15, plumber hears your saves again. On Next 15 and 16 it is ready in under a
  second instead of 10, so `plumber craft` and checks no longer wait ten seconds per page.
- **Wording.** Plumber says "hard-coded" and "off your tokens" everywhere it used to say "typed by hand" and "off
  the scale". After `plumber init` it names the one step left (adding it to your dev server), and `init` says what
  `--force` replaces. Double-clicking a button's words says to hold Alt to edit them, instead of doing nothing.
- **`check --agent` lists the ten most urgent problems first.** First what draws nothing, then what one edit settles,
  and then how many are left; `--top <n>` or `--top all` shows more.
- **When plumber's reading thread stops.** If the thread stops (say its files vanish during a reinstall), plumber
  tries again on its own, and the dock says "Plumber stopped." with the cause, a
  countdown to the next try, Try now, and "Back" when it is. It used to say "Checking your project…" forever. A failure
  in your code names the cause and waits for your fix. A long start says why it may take a while, and a lost dev
  server is named after 30 seconds.
- **An undo that met another write.** An undo made while another write to the same files arrived could, on a busy machine,
  put one file back and stop with an error. It now goes back whole or not at all.
- **Reading the page again after a big write.** Mapping compiled CSS back to its source works each stylesheet out once
  instead of once per declaration.

## 0.7.0 · 2026-11-23

0.6.1 was tagged on GitHub but never published to npm, so its one fix ships here too.

- **Changes to an element happen in the X-ray card.** Alt+click an element and open Measurements to change it there:
  pick one of your shadow tokens, each drawn as it looks; pick a move that suits the element (a press on what can be
  pressed, a focus ring on what takes focus), each playing on the element as you point at it; or lay out its parts
  stacked, side by side, in two columns, lined up or as many as fit. On a grid, each column is a chip you can resize,
  + and − add and remove columns, and the column lines can be dragged on the page. Every change waits for Sync, which
  writes it where that element's classes are written, and Esc puts it back. The old element card is gone, and with it
  "Tidy this card" and its size handles.
- **Light and dark colour pairs become colour roles.** `plumber propose --family color` lists each pair written by
  hand with `dark:`, the role it would become and how many places it covers. `plumber propose --roles` writes each
  role into your theme with its dark value and moves every place onto it (`text-zinc-900 dark:text-zinc-100` becomes
  `text-fg`). Pairs that drifted a little apart fold into the one used most, and a fold that would make words harder
  to read is never made. Clean up's colour pass offers the same step: each role with its light and dark swatch, every
  file written at once, and one Undo for all of it. Renaming colour tokens by their job can be reached from that bar
  again.
- **Plumber's errors inside your app.** A typo in `plumber.config` no longer breaks every file of a Vite app: the
  file is served as written and the terminal says why. On Next, an overlay that can't load is a console warning
  instead of an error in your app, and only one overlay loads. The overlay's requests no longer go through your
  page's `fetch`, so one that failed can't show in Next's error dialog when a browser extension wraps `fetch`, and
  server components no longer set off failed requests for files on disk (80 on one page before, none now).
- **Editing words on the page.** Words beside other elements (a paragraph with a bold word in it) are edited on the
  page itself, so the caret sits where you click and Backspace takes the letter beside it. Text that can't be edited
  says why: it is outside your editable files, drawn by a library, still loading, or has no file to trace to, as with
  MDX.
- **Padding changes from the visual editor.** It used to be refused as if your code had a style
  attribute there.
- **Fixes on elements a condition adds a class to** (from 0.6.1). When one line of code draws several elements and a class
  is added only to some of them by a condition, the finding is shown, and its fix written, on the elements that carry
  the class.

## 0.6.1 · 2026-11-21

- **Fixes on elements a condition adds a class to.** When one line of code draws several elements and a class is added only
  to some of them by a condition (`status.id === 'review' && 'rounded-[10px]'`, a red date only on late cards), the
  finding was shown on the first element that line draws, and taking its fix was refused there ("This change can't
  be written as classes here"). It is now shown on the elements that carry the class, and the fix is written.

## 0.6.0 · 2026-11-20

- **Editing plain CSS and Sass.** When a value comes from a CSS rule (a `.card { padding: 12px }` in a stylesheet, a CSS module, a `.scss` file), the X-ray says which rule, which file and every element it reaches. A pick on the card, a drag on a spacing, size or layout handle, and Tidy all write that rule, with your token's variable and one Undo. A change inside a `@media` that is in force goes inside it. In Sass the change goes through your project's own `sass` and its source map, and a value that comes from a mixin is described but not written. It works on Vite and on Next (webpack and Turbopack). A Sync after the file changed underneath is refused instead of writing over it.
- **Renaming a token by its variable name.** `--brand-500` becomes `--accent` across CSS, Sass and code in one step, with Undo.
- **Motion recipes on plain CSS.** A recipe writes a `transition` and a `:hover` rule, or `@keyframes` and an `animation`, into your stylesheet.
- **Clean up on pages without utility classes.** Text styles are written into each element's own rule. Apply all writes every kept step as one change (one list of edits per file) and says what it left. You can go on from a preview without writing it, and each pass plays its change on the page.
- **About 150 new checks from Chrome's web guides.** They come in packs: accessibility (29), forms (33), components (37), HTML (34), and 17 that need the drawn page and that a linter can't see. A security pack reads your source for unsafe writes into the page.
- **Checks for screens that look generated.** Eleven marks of a generated screen, read off the drawn page, such as a small coloured label in capitals over a heading twice its size. A subtitle that only repeats its heading is judged by a model: Jev, with your key in `PLUMBER_JEV_KEY`, or a sentence-embedding service you run, at `PLUMBER_MEANING_URL`. With neither, that check is off. Your key stays on the dev server. Every finding says whether a rule or a model decided it.
- **A new order for the X-ray card.** It reads top to bottom: what the element is, what is wrong and what to do, then the part in hand. Many notes page sideways one at a time. Holding Alt shows the X-ray anywhere, and Alt+click pins it. The card grows out of the pill by the pointer and shrinks back into it.
- **Blueprint lists concerns.** The bar lists each concern with its count. Picking one lights its marks on the page and pins its notes, and quiets the rest. While you fix, the element has a ring, the fix bar sits beside it, and you choose the fix on the element itself. The count is in fixes and rolls down as fixes land.
- **Break it (Alt+S).** It stretches what can change on the page (longer words, narrower widths, bigger text, lists at none, one and a hundred, a failing or slow action, typing into fields) and shows what breaks. Press F on a note to see its fix on your page.
- **Classes in lookup tables, wrappers, defaults and `cva`.** A class kept in a lookup table (in this file or imported), passed through a local function or wrapper, set as a prop's default, or built by a `cva` recipe is located and written where it lives.
- **Start-up and response times on large apps.** On a 3,600-file app Plumber is ready about 34 seconds after the dev server starts, against 44 before: classes are collected on several threads, and each imported file is read once instead of once per importer. The whole-app list of findings builds in the background after start-up and after each edit, so pages answer in about 30 ms while it builds, and the bar on your page says "Reading your whole app…" until it is done. The results stay ready at rest instead of being let go after a quiet minute. A change near the top of a large app no longer runs it out of memory.
- **Findings that span a page's files.** Before the whole-app list is ready, a finding that spans the files on your page (one hard-coded value in two components) lists its places in every file on the page.
- **Token kinds.** Each token's kind is worked out from its value, its uses and its name, and `plumber decisions` and the config `init` writes say how each was read. Token files a script names by path are read.
- **The page `plumber` opens is turned off for now.** `plumber` with nothing after it prints your project in a few lines and the next step. The page that asked about your spacing, colours, text and corners is being rebuilt; `PLUMBER_ONBOARDING=1` turns it on. `plumber init` asks the same questions in the terminal.
- **Printed commands use your package manager.** Next steps, the setup panel's Copy and the report's fix table write the command the way your project runs it, from its lockfile (`pnpm exec plumber init`, `npx plumber check --broken`).
- **Setup starts with `plumber init`.** With no config, the setup panel's first step is "Choose your rules", which runs `plumber init`. The README's quick start is that path: `plumber init`, then `install --overlay --write`.
- **Smaller fixes.** A text shadow is no longer taken for a text size. A token whose value can't be worked out no longer stops the whole-app list. The first run no longer offers a token far from the value as "the closest". `--help` says where to start. `doctor` names the step when it can't read your Vite config. The config `init` writes lists the components it found in one line. A click on a Next.js page right after load finds the element by its stamp. An add into a component's own string says it lands on every use. Edits made before the whole-app list was built are no longer refused. The colour row reads `oklch`, so its sample and contrast are right. A spacing or radius under a pixel is left alone. History says where each change came from and what each Undo undoes.

## 0.5.0 · 2026-11-13

- **The X-ray (Alt+B).** Point at anything and see it whole: its padding, margin, gap, corners, width and height drawn on it in one colour each, and a card beside it with its name, its file and line, its type and colour, and whether each value is one of your theme's. Hold Shift over a part and drag it, or scroll with two fingers, and it snaps to your scale; the card's row chooses which sides move (one, a pair, all four) and where the change goes (just this one, all the copies here, everywhere the component is used). Changes collect; Enter syncs them to your code with Undo, Esc puts them back, and the X-ray says what it wrote, where, even after the page reloads. Enter with nothing to sync opens a note for your agent; Cmd+Enter copies it with the file and line. The list of problems is still there, and the problem in hand is X-rayed.
- **Changing a repeated part.** A list row or a card drawn many times by one line of your code is one change, written once on that line; the other copies are outlined while you work. Alt as you start changes just the one.
- **Changes to the class in force.** Padding, margin, gaps, layout and sizes were written into the base class even when a breakpoint or dark class was the one on screen, so a change made at a wide window also changed small screens. Now the class in force is the one edited (`md:p-6`, `dark:gap-4`), and every other class (other breakpoints, `hover:`, `focus:`, `dark:`) is left exactly as written. `hover:` and `focus:` are only touched while Plumber holds that state.
- **Resize an element by its edges.** A selected element has grips on its edges and corners. Dragging one draws a ruler across the page with every size your theme names; the edge snaps to them, and letting go writes that class, with Undo.
- **Big pages.** Judging the page runs in short slices between frames instead of one long block (the longest pause on a large page went from 1.8 s to 0.3 s), the page is measured again only when it moved, and a page is sent only what it draws (on a 16,000-element page, 811 MB of answers became 52 MB).
- **Nine passes in Clean up this page.** To text, spacing, colour and icons it adds corners, control sizes, shadows, timings and the disabled look. Each takes the value your theme names for the job: a card's corner, a button's height on your spacing unit, the shadow for something that floats, the speed your theme calls `fast`, one opacity for every disabled control. A pass proposes nothing your theme has no name for, and says why.
- **One reading of what each element is.** One reading (a button, a field, a tab, a link in a sentence or standing alone, a tag, a card, something over the page) is shared by every pass and craft rule, so a card gets a card's corner, shadow and padding, a tab bar is read as controls, and a linked card stays a card. A theme's tokens are read for their job the same way, by name.
- **Text styles by job.** A heading, words you read, a figure and a control's label each have their own ladder, so a 48px hero title and a 48px number are no longer the same style. Hero titles, large figures, captions and button labels join the system; two styles that come out looking the same are one style.
- **Spacing on your theme's own steps.** When your theme names a spacing scale (`--spacing-s4`), the spacing pass uses it, and padding and gaps in rows are put on it too.
- **Colours by job.** A colour used only for words is text, one only filled with is a surface, a fill darker than the page is sunken, and hover and press colours are read from where the code uses them. **Rename my colours…** moves your colour tokens to job names across the project in one step, with Undo, and won't rename two colours to the same name. One brand colour can generate the whole colour system, light and dark.
- **New craft checks.** Words that run into other words, a picture stretched instead of cropped, a picture pulled tall by its row, a background photo that tiles, text in a flex row that can't shrink, a grid cell held open, a set height on text that wraps, a scrollbar with nothing to scroll, a sticky column stretched to its row, a fixed column with no narrow form, a list row that can't wrap, parts kept apart only by left-over space, and words over a picture with nothing behind them. Every suggestion uses the value your page already uses for the same job.
- **`plumber craft` at four widths and on hover.** It reads each page at four window widths and with the pointer over things, so an overlap that only shows on a tablet or on hover is found. A finding says when it is true ("Seen in a window 768px wide").
- **Links from craft findings to their rules.** An "i" beside it in the fix panel, and a docs link in the CLI and `--json`.
- **A new look for the overlay.** Every panel uses the product's own colour and state names. The text card's size, style, case and colour are token pickers, and colour opens a picker that lists the nearest colours first, then every colour by role.
- **Locating after an edit on Next.js.** Right after you edit a file, Alt+click on what changed could refuse with "source changed" on Next's webpack dev server; it now finds the line.
- **Writes.** A rename and any undo read your project again once at the end (a rename's undo went from about 30 s to 7–13 s); a write answers in about 150 ms; two Applies never end each other's hold on hot updates; a file with many class swaps is no longer refused for its long history label.
- **Wrapping lists spread by left-over space.** One is found and offered `justify-start` with a gap.
- **Smaller fixes.** A finding comes back after you try its fix and put it back. An overlay file added after your dev server started is served, without a restart. `plumber` with nothing after it listens for Ctrl+C before telling you to press it. A craft fix on a list row says how many other places the same line draws.

## 0.4.0 · 2026-11-06

- **Alt+click finds the line on Next.js.** `withPlumb` now stamps every DOM tag of your JSX with its file, line and column in development, on webpack and Turbopack, server components included. On tailwindcss.com, found went from 40 % to 99.3 % (every judged answer exact, none in a wrong file), and server components from none to 98.9 %; on magicui from 17–43 % to 91–98 %.
- **Response times on large Next apps.** Next spends about 230 ms invoking any route handler on a large app, so after the first request the overlay talks to a small server React Plumber opens beside the route, on 127.0.0.1, for the page's origin and with the same token; a click on magicui went from 255 ms to 13 ms. Where the browser can't reach it, the route still answers.
- **Stamping is always on.** On Vite, `plumb()` after the plugin that compiles JSX stops the dev server and names the line to move. On Next, a config that keeps the loader out stops at config load with the fix. A page whose elements carry no stamp says so in the overlay ("Source stamping isn't running") and Plumber stops instead of guessing. `plumber doctor` exits 1 until it is fixed.
- **Stamps and libraries.** Only DOM tags get the attribute; component tags get nothing, so a component that rejects extra props (Headless UI's `Menu`) renders as it does without Plumber. The page with stamps is the page without them, apart from the attribute.
- **Elements a library drew point to your code.** An icon's `<svg>` and every `<path>` in it, a dialog in a portal, `next/link`'s `<a>`: the answer is the line where you used the component, with the props you can change there (`className`, `tone`, `variant`). It is accepted only on an exact JSX opening of that file version, never a nearby line; otherwise Plumber says the element is not in your code and which library drew it.
- **What counts as your code.** One rule decides what is yours: inside the repository and neither installed nor generated. Workspace packages linked through `node_modules`, tsconfig path aliases, `file:` and `link:` packages, vendored folders and a `src/features/build` folder are yours; installed packages, the pnpm store and Yarn's cache are not yours. Stamps name files from the repository root, so two apps sharing one `packages/ui` file write to one place.
- **Clicks right after a page loads.** The overlay is ready only once React has hydrated the page (and Next has synced), and a click before that waits, then answers; a page that never hydrates says "Still loading". A stamp that can't be resolved gives an error, never a guess.
- **Next 15 and monorepos.** Plumber's routes answer on Next 15 with webpack, including a `next.config` that exports a function. With no `source` configured, everything the rule calls yours is tracked, so a `components/` folder at the app root (as in many Next apps) is read and editable; `plumber init` no longer writes `source`.
- **Fixes without a page reload.** On Vite, every Apply reloaded the whole page, and what you were doing on it was lost; that was React Plumber's own doing (its change log, and a wrong guess about theme stylesheets). A fix now lands as a hot update on Vite with `react()` and on Next.js with webpack and Turbopack, server components included. On a Vite config with no React plugin there is nothing to take the update, so a fix reloads the page once; the overlay lists "Turn on React Fast Refresh" as a setup step with the change ready to apply.
- **Text styles in a project below its repository's top.** In a project that is not at the top of its repository (a monorepo app, a folder in a repository), the styles kept from other pages were dropped and each page proposed its own ladder.
- **"N copies" counts in a monorepo.** A fix that changes a line drawn in several places counted its copies as NaN when the project sat below the repository's top.
- **Error codes.** Every error comes with a stable `code` beside its sentence (`stale-file`, `already-undone`, `changed-later`, `changed-by-hand`, `not-utf8`, `bad-request` and the rest of the list in `docs/invariants/api-contract.md`), so a script or an agent knows what to do without parsing words.
- **How files are written.** A file that is not UTF-8 is refused instead of rewritten, CRLF files stay CRLF, a byte-order mark is kept, and two dev processes on one project no longer mix up each other's undo history.
- **Writes during hot reload.** A write replaces the file whole through a temporary file, so a watcher never reads half of it; every write and undo checks the file first and refuses if your editor or formatter changed it; a retry after a dropped response returns the first result instead of writing twice; a question asked before a hot update is asked again after it, on Vite and Next; a dev server restart ends in a named error; Vite hears each write at once.
- **The page about your project.** It leads with what to stop first: the three biggest causes in the terminal's own words, with their places; the Specimen shows every size of your theme with the sizes typed by hand that should become it.
- **Craft.** `plumber craft --scope <selector>` reads one element the way Alt+click does. Optical centre, overshoot and icon-on-capitals give fixes you can take; colours in oklch, oklab and `color(srgb)` are read; fixes to concentric corners, card padding, trim leading, hairlines and the elevation ladder.
- **Compatibility and performance figures** from the locate bench are in the README.

### Upgrading from 0.3.0

- Remove `stamp: false` from `plumb()` and the second argument from `withPlumb()`; both are gone. Stamping is always on in development and never in production builds.
- On Vite, put `plumb()` before `react()` in `plugins` (`plumber install --overlay --write` does it).
- On Next, if your `next.config` sets `webpack`, it must be a function that returns the config it is given.

## 0.3.0 · 2026-11-04

- **Alt+click opens the element's card.** It reads only that element. Words open a value card with a spring drag and the hierarchy marked on the scale; layout and spacing are edited on the element itself; Shadow and Motion are shown as the element itself and tuned by handles. A fix is written the moment it is taken, with its own Undo, and only the fix in hand is lit. **Tidy this card** previews a card's hierarchy fixes at once and writes them in one go with one Undo.
- **Clean up this page.** The panel has four passes, for text, spacing, colour and icons. Each works inside the app's own scale and keeps what is already on it; refining the scale is opt-in. A write that partly lands is a step, kept with its Undo across its reload.
- **History is a timeline.** A tick per change and a segment per step; pointing at a change outlines its elements on the page; **Go back to here** undoes the rest in one write. Every change a write makes is traced, so any one change, or a group, can be undone on its own.
- **One bar for Blueprint**, each key on the action it presses; the dock at rest is its mark. Blueprint counts every place in the files the page renders, shown or not, and reads the page from source once to do it.
- **Causes.** Findings are grouped by what the author meant, across rules, in `check --json` and on the server. Every cause ends in an action: accept, adopt a default, or name the token that gives a value a class; `POST /__plumb/apply-all` takes a whole cause, written per file.
- **Recipes.** Shadow and motion values are read from any source into one model, mapped onto the project's own, and written in its idiom. A pick can add its class at a component usage that forwards `className`.
- **The type system a codebase reaches for.** Text is measured on every route; `POST /__plumb/system` proposes roles, bundles, cost and the write, and Blueprint offers the text styles the page reaches for. Colour is resolved by role on the signed-off colour system.
- **Libraries.** Base UI, Radix and shadcn adapters: their own variables are never dead or drift, portals, `asChild`, Slot and render props are followed, and declarations name the state they apply in. Detectors for Nx, Lerna, Deno, Turborepo, clsx, tailwind-merge, Ark UI and React Aria. styled-components, Emotion, StyleX and Linaria are named as unsupported; a mixed app still has its Tailwind judged.
- **Craft rules.** Every rule names the laws of UX it measures. New: an elevation ladder (a shadow a hair off a level the page uses more takes that level) and four spacing rules (heading lead, pair spacing, card optical padding).
- **CLI.** `npx plumber` opens a page about your project; with no browser it names the 3 biggest causes and one next step. `npx plumber --yes` sets up with no page and no question. A problem is one line for what is wrong and one for the fix; `plumber doctor` is three lines (`--verbose` keeps the detail). A finding line names the state it applies in.
- **Writes go where the classes are written**, never the shared component's line; a usage reaches its component through the project's own module resolution (barrels, aliases, re-exports). A Tailwind v4 `--spacing` multiplier gives the spacing scale its steps only when the project defines `--spacing` itself.

## 0.2.0 · 2026-10-28

- **The fix panel.** Blueprint (Alt+B) now shows only heat on the page; the panel docked at the bottom holds one cause at a time (a class under a rule, every place it is used) with its options drawn as what they are. ↑ ↓ try an option on every place at once, Enter takes it, A applies what was taken in one guarded write per file, Esc puts it down. The selection ring, the chooser card, the Changes sidebar and the first-use walkthrough are gone.
- **The craft engine.** Seventy-odd rules a good designer would check, measured on the running page: button sides, concentric corners, inner and outer spacing, opacity-faded text, APCA contrast, line length, tabular numbers, widows, hit targets, half pixels, hairlines, shadows, z-index, motion, and the page's own habits (weights, greys, rhythm). Each finding has a fix the engine has already tried on the page, or says why there is none. Advisory rules are notes, never failures.
- **Pairs, probes, structure, the judge.** The page is also read in dark mode, on touch, hovered, pressed, with a toggle flipped, a menu open, a tooltip shown, the keyboard used, a spinner running (`--no-pairs`, `--no-probe`, `--probe drag`, `--probe-budget`). The source index names each element's component, library and role, so a fix can be a prop (`delayDuration={500}`). `--judge` asks a vision model about findings a rule would not stand behind, and keeps every answer under `.plumber/judge`.
- **`plumber craft`.** The craft engine headless, over a dev server's routes: text, `--json`, `--sarif`, exit 1 on findings; for CI.
- **The craft spec and `plumber spec`.** Every rule reads its numbers from one standard. The `craft` config key sets a preset (strict, balanced, relaxed), values per principle and rule, rules on or off and their tier, and the token policy. `plumber spec` prints what is in effect and where each value came from.
- **New tokens from the page.** When the theme has no step that settles a rule, the fix is a new token named and valued from the spec; taking it writes the token into the theme (in its own shape: `@theme`, `@theme inline`, `:root`) and swaps the class, with two undo handles. `POST /__plumb/token`.
- **Onboarding.** `plumber state` names a project's starting point from evidence. `plumber propose` harvests the values in use, clusters them into scales, names the steps and shows what each takes over; `propose --write` writes them to the theme and imports a new file. `plumber init` asks one question per family, writes the theme first, then the config, then the baseline. `plumber propose --decline` keeps a value out of the proposal.
- **Reading and editing.** Alt+click reads an element; Alt+two-finger scroll walks the tree; double-click edits words in place and writes the string that renders them (`text-at`); inline style values get token edits; every write returns an undo handle, undone from the dock (`GET /history`, `POST /undo`); the element props API (`GET /props`, `POST /set`); one apply per element and per file (`POST /swaps`).
- **The look.** Registration: heat where the page is off, fixes that glide and snap, all-clear, magnetism; the pastel visual language with one meaning per colour and one pattern per building block; the chrome keeps clear of what you work on.
- **Hosts and performance.** The blueprint reads a view as one batch (`POST /batch`); the Next.js host keeps up on large pages; the demo site has `/?craft`, `/?rules`, `/?team` and the fix-in-place states sheet.
- **Guards.** A token value is one CSS value: nothing that could end the declaration, open a comment or leave a string open is written to a theme file.
- **Package.** `CHANGELOG.md` ships; `sideEffects: false`; `next`, `tailwindcss` and `playwright` are declared optional peers.

## 0.1.0 · 2026-10-14

First public release.

- **CLI.** `plumber` reports drift from a React and Tailwind v4 (or plain CSS) design system across spacing, colour, radius, type, motion, elevation and z-index, plus habits, ownership and imitation; `init`, `doctor`, `baseline`, `accept` and the ledger make CI fail only on new drift.
- **Symbolic inline reading.** Inline style values written in code are read, not just matched: constants fold across imports, finite outcomes are judged one by one, a token beside a runtime number is judged by the token, and a constant times a runtime number is judged by its step.
- **Overlay.** Hold Alt over any element of your running app for its reading; pick a token, preview it, and write it to source. Vite plugin, Next.js loader, and `plumber serve` for anything else.
- **Blueprint mode.** Alt+B turns the view into a wireframe of the running page: greeked words, token-named dimensions and rails, amber breaks with the nearest token ghosted beside them, a count per element, a red wash by distance from the system, a note on point, hold D for the view as designed, and a title block with the causes of the drift by count.
- **GitHub Action**, SARIF, agent surfaces and the packed walkthrough.
