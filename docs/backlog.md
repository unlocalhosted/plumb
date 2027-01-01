# Backlog

What React Plumber does not do yet, and the questions that are waiting for a decision. One list, kept up to date in
the same turn something is found, finished or decided. The story of how each was found is in
[journey.md](journey.md); this page is only where things stand.

- **Doesn't do yet:** said the way a person would meet it. When it is done, the line is deleted (the journey keeps
  the record).
- **Decided by Claude:** design and engineering calls made on the owner's behalf, each with its reason, so the owner
  can overturn one.
- **Open questions:** only what is destructive, outward-facing, costs money, or is taste the owner has reserved.

Last gone through: 2026-12-01.

## Triage (2026-12-01)

Sorted by the backlog rule: wrong writes and words that mislead first, then what every person meets, then rare cases;
impact over cost. Work another session has in hand is left to it: speed on big apps (page-first, round trips), the
dock's readiness question, the shape engine, the generator.

- **Done today:** Sync listing one written class once per side; a fix that only adds a class saying "Changed"; the
  button least-width question decided (journey 218). Doctor reading a Vite config written as a function (journey 219).
  The setup page at `/__plumb/system` naming `npx` whatever the package manager (journey 220).
- **Next, held for a reason:**
  1. A finding on a wrapped element names the component's line, not where it's used (Craft suggestions). Held while
     another session changes how an element's line is found (locate, for speed); take it when that lands.
  2. A text style written from source without a site reading gets inherited capitals wrong (Clean-up: text). A wrong
     write, but on the text clean-up, still a trial the owner hasn't taken into crafting-ui; it needs a site reading
     to reproduce. It should refuse, or read the parents.
- **Waiting on the owner:** the published package names a private app in code comments (13 files in 0.6.0; Tests,
  below). It is about what is published.
- Everything else stays where it is listed, below.

---

## Decided by Claude

The owner, 2026-11-12: "don't ask me for everything, take an educated opinion and intuition on what a principal design
engineer would do." These calls were open questions until then. Each is decided with its reason, and can be overturned.

| Call | Decision | Why |
|---|---|---|
| The shape engine's first build (2026-11-27) | Built on judgement, in the bench only, after the owner said to drive it to the end: six readings, firm findings kept apart from ones only worth a look | A doubtful reading stated as a fault costs more trust than a missed one. Journey entry 170 |
| A model to read which words matter most | Read on 40 screens without a key, 2026-11-28; reworked the same day, still a note only | The owner said "now add the model to read words". It runs in the bench's server, never sees how a page is drawn, costs about two cents a screen, keeps every answer and stops at two dollars. Journey entry 171. On its first run 23 of 41 pages "disagreed" and none was a fault, because a name or a heading is nearly always the loudest text; it needs judged screens before it can claim anything. Journey entry 172. Reworked so a label and the text under it are one thing and text in another drawn box is not ranked: 3 of 41 still differ. Open: the number for how much larger a label may be, ranking pictures and boxes, a full-page picture under the content, and a kept reading lost when a page's words change. Journey entry 173. A picture over the main text is now set against it: 6 of 41 pages have one, 3 are "worth a look", and one of those is the hero picture Rauno would remove. Corrected: the expert did fault a name louder than its sentence, twice, so there are two judged cases for that number and no number yet. Journey entry 174. Seven of those pictures were then looked at in the session, not blind: three are words, three show the person or the work, one says nothing, and that one is the hero picture he faulted. Open: the paid call that shows a picture to a model, a blind reading on pages nobody has judged, the words inside a picture joining the words read, and ranking boxes with words. Journey entry 175 |
| The page in a second state | First one built 2026-11-28: the page scrolled to its end. A note only | The owner said yes to reading a second state. The bench scrolls the page and asks whether the last screen has a link to another page of the site. Rauno's phone article is marked (nearest way on 14.2 screens up) and none of 41 home pages is. Open: a menu's contrast over the ground at the end (the judged page stops at its loader), the page pulled past its end, text selected, focus moved through the page, scrollbars always shown, and more long pages to test on. Journey entry 176 |
| The shape engine against the expert's 21 shape points | Scored 2026-11-29: 3 caught, 1 measured with no verdict, 3 no longer on their pages, 14 missed | The owner asked whether the work was still the shape engine. It had drifted into single checks from the expert's list, so the engine was scored for the first time. The misses by cause: 5 need a press, a hover or a page the set does not hold; 4 are about boxes, which are compared only by their frame and by whether they can be pressed; 3 are balance and proportion among unlike things; 1 is list numbers, which are not text of the page; 1 is a proposal. Next: boxes. Open after that: the states, balance, list numbers. Whether the engine's other findings are right needs a judge to mark the screens. Journey entry 177 |
| The shape engine's misses, by cause | Five fixed 2026-11-29: it now catches 8 of the 18 points a page still shows, where it caught 3 | Fixed: sets across sister groups, links that leave against links that stay, two lists drawn as one, a page read with one thing pressed, the hovered state read from style rules, and the place of list numbers and bullets. All five new catches are "worth a look". On 45 screens the reading for links that leave marks 10, three of them the expert's own points. The hover reading marks 4, one of them his. The readings for two lists drawn as one and for list numbers mark only the pages he faulted. No judge has looked at the other ten marks. Still missed, nine: three need a number for "nearly" at the size of whole blocks, which only marked screens can set; the others need the author's judgement, the pixels of pictures, a list tried with more entries, or are outside what a still page can say. Journey entry 178 |
| The shape engine, back on its first aim | Turned 2026-11-29. Three of eleven instruments built; the fourth has had one run | The owner said the work had drifted from mathematics that sees shape into catching one expert's points. The spec's new section 21 lists the eleven instruments compared on the first day and the order of what comes next. First: an edge judged against the gap beside it (the eye cannot see under 1/60 of the gap; under the gap divided by 1.5 it is seen and is no step; an offset the page repeats is its own step). One run on 45 saved screens marks 117 offsets that happen once, including the expert's "three boxes that share no edge". Open: nobody has looked at the 117, it is not in the bench's view, and the other seven instruments are not started. Journey entry 179. Then built properly the same day as "the page's own lines": a line is what chance could not have made, and a miss must be seen, be closer than chance would leave it, and be shorter to describe as a miss. 25 marks on 45 screens where the first run had 117; of three opened as pictures two are real (one is the expert's off-balance menu, not aimed at) and one is false from a wrong grouping. Open: the other 22 marks, and seven instruments. Journey entry 180. The page's steps and type sizes are read the same way, and the view reads out a page's recipe (entry 181): 219 steps and 19 spaces that miss one on 45 screens. Hierarchy as a count was tried and not built: the pairs it calls wrong are mostly tabs and small headings, because three ranks read from words have no place for a label. Open: opening every mark, judging type sizes, groups across every distance, what survives a change of width, cues added into one decision. Then the unit a page counts in and its columns (entry 182): a unit on 18 of 45 screens (8px on seven) and columns on 9, drawn over the page. Tried and not built: one of a kind with one thing off, which marks things that differ on purpose until it knows how big a difference is. Read on five pages of the owner's own app. Open: checking a found unit or grid against a page's source; the size of a difference. Then a page's own grain for type sizes, and two readings of a page at two widths compared for what it keeps (entry 183): 19 sizes marked on 45 screens; ten pages read wide and narrow. Open: the width comparison in the view, cues added into one decision, and a person looking at what all of this marks. A wider reading of the mathematics (entry 184) reordered what comes next: grouping as a probability, the seen and meant pictures as two graphs with a map between them, the recipe as repetition inside repetition, then crowding, clutter and gaze, fixes solved together. Grouping as a probability is built (entry 185): every gap gets the chance that it is a break, and the bench draws a page grouped that way. On one page the old flat list of 37 parts becomes its sections. Open: the owner looking at pages grouped this way; then moving the other readings onto it; one fault seen, a section's last link paired with the next heading (fixed, entry 186). Then looks against deeds as one comparison in bits, and copies compared part for part (entry 186): 82 looks leave something unsaid on 42 screens, and 8 of 341 copies are off. Open: a person judging either; a drifted page to try copies on. Then (entry 187): drawn together against built together as two trees that cross; one kind of thing drawn several ways; `node bench/judged/shape.mjs <address>` for any page; the two groupings scored against page structure, neither winning; crowding set aside. Run on five pages of the owner's own app: ten small marks. Then (entry 188): all 69 marks on 41 saved pages cut out as pictures and judged by our eye; six causes of false marks fixed in the instruments; 16 marks left there and 3 on the owner's app; misses put right together by trying each fix on a copy of the page (`mend.js`); the shapes a page keeps for its pictures; balance set aside. Open: the owner's judgement of the 16 and the 3; pages marked for what is missing; a page with many misses for the joint fix; moving the engine into plumber. Then (entry 189): where the eye is pulled on the first screen, from the pixels, by the published saliency model (`pull.js`); looked at on eight pages, sensible on six, no verdict. Open, the owner's call: a model trained on eye tracking of interfaces, which means downloading its weights. Then (entry 190): moved out of the bench into plumber as `plumber shape`; the reading of three pages is unchanged by the move. Owed before a release: the site's command reference and a spec test. Stops that change place between two looks a moment apart are now said not to hold Entry 191 (2026-11-29): a test for two steps too close to be two choices was built, looked at on 38 pages and taken out (it marked nothing a designer would point at); the reading now opens with a few lines in short and lists steps across and down apart. Owed: one scale across the kinds of reading, with a spec first. Entry 192 (2026-11-29): one scale. Every miss says the bits it adds and how likely it is a slip, and the reading orders all kinds by the two together (spec 21.23); 48 of 54 judged pairs in the right order against 47 before, by my eye. Owed: the owner's eye on the order, the whole page as one message (how busy it is), type sizes compared only among text drawn the same. Entry 193 (2026-11-29): the busy number. The bits it takes to write the page down with its own lines, spaces and looks, for one screen (spec 21.24); the four calmest and four busiest of 39 pages look right to my eye. Owed: people's own ranking of pages to hold it against, the paper's own measures once it can be read, a cost for a look itself. Entry 194 (2026-11-29): a type size is held only against text drawn the same in everything else (spec 21.25); the six old size marks on the saved pages are gone, one new one appears. Owed: pages marked for sizes that drifted, to learn what it misses. Entry 195 (2026-11-29): a part the page marks aria-hidden or inert, or draws at another size than it builds it, is read as a picture (spec 21.26); nothing inside is marked. Not caught: a mock built at full size with nothing said. Entry 196 (2026-11-29): a look costs a value from each of the page's palettes, the reading names the palettes, and the narrow width's misses are listed (spec 21.27). Entry 197 (2026-11-29): the eye's reading says how many places compete on the first screen (spec 21.28), in place of a hand-picked cut-off. Entry 198 (2026-11-29): a colour test among text drawn the same was built and taken out (spec 21.29): it can speak only in a narrow band and its one mark on 40 pages could not be judged. Entry 199 (2026-11-29): where the eye is pulled now counts the direction of edges (spec 21.30), from the paper the model points to. Entry 200 (2026-11-29): the reading names failed connections, waits for motion that will stop and counts what never stops (spec 21.31). Entry 201 (2026-11-29): the command is on the site's command page, in the agents' instructions and the changelog, and e2e/shape.test.mjs guards it (spec 21.32). Left: the older site's generated command table. Entry 202 (2026-11-29): where the reading should be felt (spec section 22): the page's own lines drawn over it, the one miss lit, the fix as a move. Not started: another session is in the overlay's files. Open: how a move becomes a line of code. Entry 203 (2026-11-29): the reading is drawn on the page (overlay/src/shape/onpage.js, through plumber shape --live): the page's lines, the first miss lit, the fix as a preview move. Not in the installed overlay yet; a move is not yet a line of code. Entry 204 (2026-11-29): a miss is asked of the page's code by trying declarations on the live element (spec section 23); found on every made page, on 2 of 12 real edge marks; elsewhere the reading says whether the boxes agree. Not done: writing to a file, causes inside a thing, spaces. Entry 205 (2026-11-29): roles (spec section 24): text named by its drawing, deed and markup; the eye's stops in roles; headings against their levels; --text-size finds headings that stop reading as headings (2 of 3 owner pages, 2 of 40 saved). Not done: one VI over every pair of views, roles for boxes and pictures, roles in the live view. Entry 206 (2026-11-29): several routes read together (spec section 25): heading levels and text in the same place on every page compared across pages. Not done: the recipe and palette across pages. Entry 207 (2026-11-29): the type scale (a step or ratio, by chance and bits; owner's app: eighths of a 17.6px root) and roles under the pointer in the live view (spec section 26). Entry 208 (2026-11-29): roles for boxes (button filled/outlined, card, panel) in the reading and the eye's stops; the type scale across pages; the scale's grain follows most sizes (spec section 27). Entry 209 (2026-11-29): a heading no nearer to what it heads than to what is before (spec section 28); 2 of 40 saved pages, none on the owner's; the line-under-a-heading case was tried and dropped. Entry 210 (2026-11-29): --system writes the page's system as CSS custom properties named by role, in rem of its root (spec section 29). Entries 213 to 216 (2026-11-29): colours named by their job; roles for fields, choices, buttons with no words and pictures; the page's main action against the eye (Fluent 2, Android TV buttons; spec 30); drawing against deed and level as shared information (spec 31); one sheet for several routes with its departures (spec 32); each style a role is drawn in gets tokens and one-off looks are proposed as folds, 98% of the owner's problems page drawn by the sheet (spec 33). Not done: colour weighed above other changes in a fold; the main action below the first screen; the owner's eye on any of it. Entries 217 and 218 (2026-11-30): --live gains T (the page drawn with the tidier sheet, put back exactly) and E (the eye's stops numbered, the main action outlined); the main action is the labelled button whose fill stands out most at 3:1 or more from what is behind it, checked by eye on six saved pages; a page is read once its element count holds (problems 12.2 s to under 11, system design 10.5 s to 7.4). Not done: the eye's own 0.7 s; the owner's eye on the modes. Entries 219 and 220 (2026-11-30): each fold names the rule that sets it and the token to write; --live gains L (larger text, headings under the body ringed) and N (a phone's width). Entries 221 and 222 (2026-11-30): spacing, shadow and motion tokens from the code; the main action of every screen; a page that says it is loading is waited for. Entry 223 (2026-11-30): contrast by role against WCAG 1.4.3, radius, typeface and weight tokens. Entry 224 (2026-11-30): --live gains C (faint text) and S (spaces off the step) and a key legend. Entry 225 (2026-11-30): --live R (roles in colour), --tokens (W3C Design Tokens), pages read past a content security policy, site departures for spacing step and root. Entry 226 (2026-11-30): one surface un-parked: the shape view is the one bar, Alt+D opens it in the overlay, nothing at rest until Alt. Entry 227 (2026-11-30): changes are a tab on the one bar; the first Alt's tip is the dock's line. Entry 228 (2026-11-30): everything above tried on 39 saved sites and the owner's 7 pages against bars set first; every measured bar met after six fixes (a mode left the page scrolled; a fold could add a look; ready() looped on a stopped engine; a role's example; the body named on pages without running text, now sentences or three-line pieces under 32px; a loader covering the window read as the page). Entry 229 (2026-12-01): the build swaps a finished dist in (never missing; was 6.5 s); unseen words left out; gradient text read by its stops; the bar's line drops whole parts; two pills alike are a set, not the main action. Entry 230 (2026-12-01): letters read by their fill (Framer), and T copies it; words in a canvas or with no ink not judged; the empirical check fixed five ways; on all 39 saved sites every piece reads as its pixels do, every mode puts the page back, every token colour is the browser's. Entry 231 (2026-12-01): noticeable steps for sizes and colours; folds decided from several signals with reasons; one ranked "What to fix first"; grids, mirrors, alternations and one component across a site's pages; `plumber shape --write` and W/U in the live view; the shape bar fits at every width. Not done: the text-edit tip is still a card; the readiness-panel and text-edit tests hover the dock at rest (another session's files); a badge covered by another layer is still read; the messy page folds a quarter of its one-offs; F needs `story.js` and `pull.js` served in `src/hosts/client.ts` (owner's call). Entries 232–238 (2026-12-01/02): the open items, then three layouts for a card (G), the whole site tidied in one touch with a proof page, editing on the page (M) with levels (this one / every copy / token), designer names, what survives a change (H, `--changes`), and the finish of the whole open list; one empirical pass on 40 pages and one full test run green. Left: the owner's judging of marks; a paid eye model; the smaller items in the journey's open gaps. Entry 246 (2026-12-03): the edges left after 238 closed (words over any picture judged on the texture under them, balance and hierarchy on most pages, marquee tiles and videos with no poster, a component rewritten to take the class it is passed, a stretched bottom), then one pass on 40 pages, the dashboard and crafting-ui: G's layouts 46 of 46 clean after fixing how far parts spill, parts placed by position and carousels; the site tidy reads a cold dev server right. A layout is written through a wrapper component (`Link`) into the place that drew it (after the owner's yes). |
| The footer's game | Only true findings on our homepage, none staged; false ones left out of the count | It is a public claim about an LLM-made page and a demo of the product: it has to hold when a visitor checks it (2026-11-22) |
| What react-plumber.com serves | A static export of a commit, without `web/public/research` | Every page pre-renders; the research is unlinked, partly about private apps, and bundles others' components without licences (2026-11-22) |
| A row's title in a softened colour | Leave it | It is a deliberate fourth level; lifting it is a redesign, not a tidy-up |
| A small heading in capitals ("Part 01") | A label | What the eye reads is an eyebrow; the tag is for structure, the style for the look |
| Unsure text places to a model's eye | Not yet | More signals first; a model is the last resort, not the first |
| A value hardcoded in many places for one job | It is a missing token: propose one and use it everywhere it is written | A token is a decision named once; the same decision made by hand 35 times is the drift. The job comes first, the count is only how it is found. Not built |
| Named spacing steps are the scale | Keep | The design system leads |
| A theme with only a few named spacing steps | Not a scale | Two or three names are sizes of things, not a rhythm |
| Corners in a theme named by size | Propose nothing | A size name says no job; naming by job belongs with creating a design system |
| Controls in one row, none on the unit | Say it, don't pick | No ground to choose one |
| Next primitive | Padding and gaps in rows | The largest hole in what the eye sees |
| The failing tests | Fix the two real bugs, update the noise check after a look, leave the flakes | A test is kept for what it protects |
| A fairer messy page | Use a real generated app when one is at hand | bench/messy was written knowing the rules |
| Two texts that touch, in one parent | A collision only when placed by hand (absolute) | The layout keeps flowed pieces apart on purpose (the parts of one number); nothing keeps placed ones apart |
| Which widths to read a page at | 1280, 1024, 768, 390 | Desktop, small laptop, tablet upright, phone: the sizes people use; the project's own breakpoints later |
| Which checks run in every state | Words meeting words only, for now | A full read per state takes minutes; this is the check that changes most with width and hover |
| What gets the pointer | Things with a React pointer handler or a Tailwind `group`, six per width | They say they answer the pointer; a hover presses nothing |
| A row of links with one painted | All of them are controls (a tab bar) | WAI-ARIA tabs: one is active, the rest are the same kind |
| A painted link holding lines of words | A card you can open, not a button | A button is one label on one line |
| When two durations are the same speed | Within a fifth of each other | People cannot tell them apart closer than that (Weber fraction for time, 5–20%) |
| One disabled opacity when the theme names none | Material's 38%, as `opacity-40` | A published system's value, on the step every Tailwind version has |
| The most impactful next piece | One shared reading of what each element is, used by every pass and craft rule | Seven places decide "is this a control" today; on four crafting-ui pages they disagree on 137 of 174 elements, 134 of them links |
| The four "proposed to drop" lines | Dropped | Not observed problems |
| Warm start: the check's kept result or the server's own | The server's own reading table and receipt | The check's has the ledger applied and is one 230 MB report; the server is asked per place (docs/briefs/server-warm-start.md, not signed off) |
| Warm start: trust it at once or watch it first | Check-only for days, then answer from it | A wrong finding shown confidently is worse than a 41 s wait |
| Where plumber's judging runs as it grows into an editor | In a worker, on a plain-data snapshot of the page; the main thread only reads, draws and answers the hand | An editor needs plumber's cost on the app's main thread near zero, and making that work merely quicker has a floor (docs/briefs/engine-foundations.md, not signed off) |
| Chrome's guidance: before or after packs | After | It adds a rule family; before packs exist every page would pay for it |
| Chrome's Modern Web Guidance: copy it or call it | Call their scanner and keep only a small index of their guides | Four browser teams update it weekly; a copy is stale the day it lands (docs/briefs/platform-guidance-lld.md, not signed off) |
| Which of its guides plumber uses | The 8 UI categories only | Plumber judges what is seen and touched; performance, security and the rest are another tool's job |
| A button's least width (2026-12-01) | No number of its own; the 24px hit-target check covers the harm | A least width needs a ground: the project's own buttons don't set one, and Material's 64px was an earlier version's. A two-letter button that is too small to hit is already caught |
| How many commands (2026-12-01) | Nine, one job each: `plumber` (`--status`), `init`, `install`, `check`, `why`, `system`, `ledger`, `fix`, `shape`; the thirty old names still run, unlisted | The owner: "these are too many lets converge them". Several did one job between them; old names keep CI files, agent instructions and scripts working. Journey 221 |
| Who replaces a hand-built widget with the browser's own | The coding agent, from a brief; plumber writes only one-class or one-attribute swaps | Plumber writes classes and proves them by re-reading; it does not rewrite event handlers |

## Open questions

None. (A call is brought here only when it is destructive, outward-facing, costs money, or is taste the owner has
reserved.)

---

## Doesn't do yet

- **A declared spacing scale beside a 1px ladder (2026-12-19, journey 298).** A project whose config says its spacing
  comes from a token file (`from: 'dtcg:tokens/*.json'`) but whose theme also sets `--spacing: 1px` is offered
  `--spacing-13` for `gap-[13px]`, the ladder's exact step, not the declared `step` (12px). Either the declared scale
  should win, or the ladder counts as declared too; that's a behaviour question for neon before any change. Seen in
  e2e/locate.test.mjs review 5, which now checks the token file is read again rather than what is offered.

- **impeccable's rules not built yet (2026-12-19, journey 297; notes in docs/research/impeccable-batch.md).**
  - The same words stamped three or more times inside one card (impeccable's repeated-container-text).
  - A photo buried under a near-opaque wash or set nearly invisible (buried-raster).
  - Section numbers past 09, and inline forms like "01. Title" (numbered-section-labels).
  - Cards and callouts with under 8px between words and edge; body text flush against the screen edge.
  - A thick top or bottom edge, or a grey side edge, on a rounded card (border-accent-on-rounded).
  - Script errors reported once per run, beside the findings (script-error).
  - The many-shades check anchors on the body's first child, which has no source line in a React app, so it may never
    speak in a headless run; move it to the first traced element like the new page-wide checks.
- **A design-system team's round 8 (2026-12-15): what is left after the fixes in journey 290.**
  - Global classes colliding with page styles: built (`cascade/class-collision`, `cascade/utility-beaten`, journey
    291 to 293, named layer order included). Still open: the after-a-click pass follows only the first route's own
    links (8 at most); the CLI reference (`web/docs/recordings/reference/rules.json`) doesn't list the two cascade
    checks until it is re-recorded.
  - The dev-server crash ("Converting circular structure to JSON") was not reproduced on our test apps. The likely
    place is fixed (journey 290); the full error line from the team names the object and would confirm it.
- **Neon's sweep of 2026-12-11: older faults on the token side** (neon turn 11; six of seven fixed or found done in
  journeys 294 and 295).
  - A one-component group of three tokens (`--color-interactive-*`) counts as one component's, which hides a raw
    primitive used directly; archetype names (Card, Button) do too. Not reproduced yet.
- **No suggestion for a typo in a side utility** (`bordre-t-primary`): the list of names plumber suggests from has
  `border-primary` but no `border-t-<colour>`, so the side forms are never offered (neon, turn 21).

- **A change in how plumber counts goes unannounced.** A headline share can move between releases with no change in
  the project: MetalUI's "% of motion on Tailwind's keys" went 7%, 49%, 17% across rc.6 to rc.8 because plumber
  counted 1,051, then 142, then 413 motion places. The upgrade notice covers new findings on untouched lines, but not a
  headline whose denominator plumber changed. ([journey 279](journey.md))

### Fitted design systems, after the first build (2026-12-11, journey 269)

- **A stricter scale reads as new drift on upgrade** (MetalUI's docs site, 2026-12-11): once component sizes left the
  spacing and corner scales, the site went from clean to 192 new findings (376 places) with no change to its code.
  They are real, but an upgrade should say so: release notes, or a first run after upgrade that counts "newly off
  the scale because it is stricter" apart from "new". **Built (journey 273):** places on lines unchanged since the ledger
  was written are counted apart and fail nothing. Open: a rule renamed or split by an upgrade still moves debt by
  key (`followedDebt`), not by line; and a project with no git gets no split.
- **A `--text-*` alias to a font shorthand collapses the type rating** (found while rebuilding MetalUI's rc.6 type
  item, 2026-12-11): `--text-ui: var(--mu-type-ui)` in `@theme` turns "15 type roles" into "1 token plumber can't
  measure". Not seen in a real app yet.
- **A one-off font isn't offered the role it nearly is** (2026-12-11): `font: 600 17px/22px var(--mu-sans)` is
  judged off the scale with no choices, though `--mu-type-*` roles hold whole shorthands. Offering the nearest role
  as one `font: var(--role)` edit needs choices to compare shorthands, not single sizes.
- **Built 2026-12-11 (aada53be), kept for the record. A size offered as a position** (MetalUI's docs site, 2026-12-11): `--spacing-folder-flap-height` is offered for
  `top: 110` in Folder's own docs page. The owner is right, the job isn't: a height or width token answers a size,
  not a top or left. Needs a spacing job (size, gap, inset) the way colours have fill, text and edge.
- **The result cache missed on MetalUI's library** in its fourth run (token-job 41.9s, check --all 35.7s after a check
  had just run), while the docs site reused it (1.8s). Cause not looked at.
- **Corners computed in drawing code** (MetalUI's docs site, 2026-12-11): `borderRadius: m.radius * S` in an x-ray
  drawing scales a component's corner; plumber judges the number it comes to (2px, 3px, 10px) against the scale. A
  value computed from a scale factor in script isn't a choice of corner.
- **Catch a custom property with no value** (MetalUI, 2026-12-11): MetalUI's generator wrote
  `--mu-r-file-card-tile-background:` with nothing after it, so the value ran on into the next declaration and that
  one was never set. A browser reads it the same way plumber did. A value that starts with `--name:` is almost always
  a missing value; worth its own check.
- **Words that only Tailwind's scanner turns into a class** (`term="ease-in"` on crafting-ui) count as a use: the
  rule ships in the CSS. Whether a prop that never reaches `className` should count is open.
- **Waits named by their state** are recognised by word (hold, idle, delay, copied, shown, visible). A wait named
  any other way is still offered as a motion's length.
- **A preview on the page.** The spec asks to see a fitted system on the running app before writing it. Putting the
  candidate's variables on the page shows nothing while no place reads them, so the preview needs its own design:
  which places it swaps, how before and after sit side by side.
- **Colour offers from the app's own pairs.** `system --propose --roles` finds light and dark pairs; the colour offer
  should start from those roles rather than from the brand and grey tint alone.
- **Hue names in init's colour ladder** (`src/decisions/ladder.ts`): a system written by `--align` names colours by
  job; the ladder still names them by hue. Retire them together, or say why not.
- **Offers for corners, motion and layers.** They are rated, not yet offered.
- **The thresholds are first guesses.** Each rule in `health.ts` was set on crafting-ui and one test app; MetalUI's
  run and more apps should move them.
- **After writing, the old tokens stay.** The kind still rates as not holding together until places move to the new
  tokens with `plumber fix`. Say so at write time, and offer the moves as one batch.
- **A shadcn colour offer** when the stack is shadcn (its own role names), in place of the flat roles.
- **Material 3's sources** stay leads until their pages are read.
- **Lenient on purpose, from neon's review** (2026-12-11): a chaotic 11-step type scale, spacing on a 2px grid, six
  whites a shade apart, or six corner sizes 2px apart still rate as holding together. Calling a good system broken
  pushes a replacement on it, which costs more than missing a weak one; tighten each with a real app that shows it.
- **Offers in `@theme inline` themes with dark mode:** literal values there can't be switched by `.dark`. Offers are
  light only and say so; a dark-aware write would put values in `:root` and bridge them as `--propose --write` does.
- **Colour cost** ignores each colour's job and leaves out see-through colours; spacing past 13 steps is named
  `step-16` rather than by size.

### From MetalUI's and neon's run of 0.11 (2026-12-11, journey 265)

- Spacing still counts every token as the scale, so a value one component's token holds passes (15px). The
  private-token fix may cover it; MetalUI's rerun decides. Waiting on: MetalUI's result.
- The type scale `init` infers has no sizes, and the motion check calls the system's named springs raw. Neither
  could be rebuilt from the report (named springs, composite tokens, `clamp()` sizes and `font` shorthands all read
  as tokens in a small app). Waiting on: the lines where MetalUI declares one type size and one spring, and a line
  that uses each.
- Re-recording put 429 library lines in the site's ledger. Recording now leaves out places in a linked package with
  its own config, but no small monorepo brought those places into a site's report, so the guard is unproven.
- `check --agent` and `check --sarif` ignore `--family`, `--rule` and `--file`; only text and JSON filter.
- Part-name detection (`markers`) needs 20 or more unstyled classes with one prefix, and the focus-ring fix misses
  a ring drawn by another component (neon: partly fixed).

- **Project shape: design systems and their consumers are misjudged (found 2026-12-10).** On MetalUI plumber judges
  the library's generated token files as consumers (1,738 wrong provenance findings), its public part names and test
  hooks as dead classes (857), its published tokens as unused (590), and the docs site's ledger holds 3,855 of the
  library's entries. Cause: every rule assumes one app that owns every file it reaches. MetalUI's second pass
  (2026-12-10) rated plumber 4/10 and found worse: `plumber fix` silently writes a token with a different value
  (13px became a 15px token) and can't pay down recorded debt. Planned in eleven layers, the fixer first, then the
  two parser bugs, then package boundaries (journey entry 253; design in `docs/research/project-shape/lld.md`,
  local). **Layers 0 and 0b shipped 2026-12-10 (entry 254):** the fixer writes by itself only a token that holds
  the value in every theme, takes debt with `--debt`, and says old → new; `check --agent` and `why` share keys;
  `--family` filters JSON; `PLUMBER=off` for test servers. Still open in this item: a component's private token
  can be the one exact match (`z-index: 30` → `--mu-r-mark-chip-z`), which layer 4 (token layers) settles.
  **Layers 1 and 2 shipped 2026-12-10 (entry 255):** `@utility` bodies, namespaced utilities traced through
  Tailwind's compiled value, `className` in props objects, records looked up by a prop, constants built from
  constants; a linked package with its own config is read and not judged, `ledger --migrate`; an app's overrides of
  its workspace design system are judged, with the slots the library itself fills from three or more files left
  open. Still open here: components of a library installed from npm (compiled JS, no JSX), and a component's private
  tokens set from an app's stylesheet (layer 4).
  **Also shipped 2026-12-10 (entries 255 to 257):** a component's own variables set from an app's stylesheet are
  overrides; private tokens (read in one file and named after it) are offered only there; `init` proposes a
  part-name marker from what nothing styles; an outline removal is covered when a ring is drawn for it from around
  it. Still open: layer 3 (an "unjudged" count and the shape check), layer 6 (aliases under every theme, rings,
  one finding per shadow), layer 8 (habits the project already follows: each habit has to count the places it
  applies to, not only its breaks, before `init` can propose by follow rate), layer 9 (pile-ups and
  NEEDS-DECISION), npm-installed libraries (compiled JS), and focus drawn from another component (needs the page).
  **Layers 3, 6, 8 and 9 shipped 2026-12-10 (entries 258 to 261):** a "not judged" line apart from debt, with
  runtime values kept in the ledger but not counted as debt; a shape check that only warns (component folders
  learned from imports, part-name prefixes, generated files, pile-ups, repeated exceptions), handed to the agent as
  NEEDS-DECISION; token aliases followed through every colourway; rings as one finding; one finding per shadow;
  debt carried across a rule that a finer one replaced; `init` habits from written rules and follow rates.
  **Closed 2026-12-10 (entries 262, 263):** npm design systems at `init` and in the shape check; focus drawn by
  another component, by a keyboard walk in `check --page`. The per-colourway alias gap was a guess: no unread
  variable on MetalUI or algorecall is a raw value set per colourway. Still open: the walk's evidence doesn't settle
  the code check's outline finding by itself (a person accepts it with the reason); the walk reaches only what Tab
  reaches on each route as it loads, not popups that open on demand; values computed from a variable
  (`oklch(from var(--face) …)`, 25 on algorecall) are counted as not judged.
- **The docs site has no form an agent reads cheaply (found 2026-12-08).** `/llms.txt` and `/docs.md` are 404, and a
  docs page is about 3.5 KB of words inside 80 KB of script. Plan: a step in `web/scripts/export.mjs` that turns each
  `out/docs/<page>.html` into `<page>.md` (the article only), and an `llms.txt` listing every page from
  `web/docs/manifest.js` with its title. Not built with the hook fix because proving it needs a full export of the
  site (journey entry 252).
- **The "tokens never used" group asks an agent to edit the config (found 2026-12-08).** Its fix says "mark them
  published: decisions.<family>.exported: true", and the agent loop's rules forbid editing the config. For an
  agent it should say NEEDS-DECISION, like the ledger groups. Its sites also count toward "N new", so a project that
  adds tokens it hasn't used yet never reaches "0 new" (journey entry 252).
- **Cursor's edit hook is checked against its docs only (2026-12-08).** `postToolUse` with the `Write` matcher and
  `additional_context` follow Cursor's documented contract; no Cursor session has run it (journey entry 252).

- ~~**Two flaky tests from the 0.9.0 release run (2026-12-02).**~~ Fixed the same day: both were a page read judged
  before the page named its files, cached empty (journey entry 236).

- ~~**The page check's own server starts from nothing on every run (2026-11-29).**~~ Fixed 2026-11-30: the server
  stays on for 5 minutes between checks (journey entry 213). Still open from it: the first check still pays the
  start (about 24 s on cal.com), and the four extra views share one slow Next dev server (37 s together).

- **A cold first load still costs about 4 seconds on a 300-component app (2026-12-12, journey 288).** MetalUI's round 7
  timed their first page load after a dev-server start at about 30 s at 100% CPU. On the generated app on vm-agent the
  page settles in 5.3 to 5.5 s with the plugin against 1.1 s without. What is left: the session's first read of the
  app's files in its worker (2.4 s for 302 files, most of it statting and hashing each once), which the setup check
  waits on; and nothing kept between starts, because a page-first session neither keeps its readings nor uses kept
  ones (`keepLater` and `checkKept` return early when a page is in focus). Next: let a page-first session keep and
  trust its readings across starts (the warm-start questions under Decided by Claude still apply), and let the setup
  check answer without waiting on the focus read. How much of MetalUI's 30 s is which part is a guess until their
  next round.
- **Page-first on apps whose pages need most of the code (2026-12-01).** Twenty's people page needs 78% of the app,
  so a page-first first check is slower (117 s against 95 s): the reading moves from start-up to the first visit.
  Reading the rest in a second worker beside the first was tried and gave nothing back (journey entry 215). A
  page-first start pays off where a page needs a small part of the app; deciding per app from the share a first
  page needs is open.
- **Plumber in a person's browser on a big app (2026-12-01).** Measured on Twenty and cal.com (journey entry 219,
  plan in `docs/briefs/big-app-release.md`): the dock's readiness question takes 24-38 s on every page load; cards
  fill in within a second on Twenty (entry 222); `plumber fix` now asks the running plumber (about 1 s, entry 224); a page check offers
  only fixes plumber can write (entry 225; cal.com 6 of 6 written, Twenty 2 of 3, one confirmed at the check and refused
  at the write); a styled component's fix is written as the class's exact CSS into the block that draws it, in any
  project file, with states and screen sizes as nested rules and lengths and colours as the app's tokens (entries
  226, 237, 239, 240; a translucent colour as drawn on its surface); not yet a page read in the dark scheme, a
  component whose root changes by condition, `css` helpers, or the page's fix panel for apps without Tailwind; and plumber adds about
  1.0 GB at rest and 2.0 GB at the peak to cal.com's dev server (entry 223; step 1's 2.7 to 5.5 GB compared rest with
  a peak), 0.76 GB of it in 8 more Turbopack loader processes. The readiness answer is now reused while nothing it reads
  has changed and reads the files the session knows (entries 220, 221); on a fresh start its setup list arrives
  behind the engine's first read (about a minute on Twenty). After installing plumber into a Next app that already
  has a dev build cache (`.next`), Turbopack could not find plumber's stamp loader in two of three runs on cal.com;
  with the cache moved aside it worked. Not explained yet.
- **Left from the big-app test (2026-12-03, journeys 244-245):** on cal.com, the link card failed once after a reload
  while the button card's questions were still open and the page was redirecting to its setup tab (it opens on a
  first visit); a first check after a fresh start can miss the missing-preconnect finding, judged from a font request
  the just-started dev server hasn't made; the setup list on a fresh start's first load is 4 s; `plumber fix` on
  Twenty is about 6 s (3.3 s on cal.com), most of it the styled write.
- Plumber on a Next app is slow to be ready (2026-12-02, journey 230): on terminal-dreams (Next 16, Turbopack) the
  overlay is ready 13.7s after the page loads warm (17.8s cold) and Alt+B settles in 24s warm (46s cold), against 1 to
  6s on crafting-ui (Vite).
- **A read on a big page still waits on round trips (2026-12-01).** Class and index questions now go in batches and
  the page's code is asked once at a time (journey entry 216): Twenty's people page reads in 19 s, not 26 s, with
  13.5 s of it waiting. Each element still asks in steps (where its stamp points, what's written there, its
  classes), so a read is many small batches (37 on cal.com). One question per element was built and measured on
  2026-12-01 and changed nothing (journey entry 217). The read had been held by a 10 s wait for elements React never
  drew, now gone (entry 218): Twenty's people page reads in 15-17 s, 6-7 s of it waiting on a server busy about that
  long. Grouping library-drawn elements by their use in code was weighed and not built: their own work is 0.3 s.
- **The dock asks for readiness on every page load (2026-11-30).** Its answer needs the whole-app report and runs on
  the dev server's own thread: on Twenty one took 165 s, every other question waited behind it, and the dev server's
  memory climbed to 4.7 GB. Page checks skip it; a person's own browser still asks. Ask it once the whole-app report
  is ready, and keep the answer small.

- **The shape engine, beyond its first build (2026-11-27).** In the bench and not in plumber. Not reached: the
  meaning of words (which thing matters most), the page in a second state (under the pointer, a tab pressed,
  scrolled), balance and proportion, a row cut off by the window, list bullets off the text's line, "nearly alike".
  No number is set against judged screens: there are seven with the owner's mark and about twenty more are needed.
  The spec (`docs/briefs/shape-engine.md`) is a draft.
- **Tells that need reading, the rest (2026-11-19).** The subtitle check is built (journey: "Subtitles that repeat the
  heading"). Still open: a label said twice (label, placeholder, helper text), a number said twice (a KPI and
  the sentence under it), slogans, most narrating captions, and an icon that says nothing its name does not (needs a
  model that embeds images and text together). The subtitle check misses generic lines that share no words with the
  heading ("Customize how the app looks" under "Appearance"), and a blurb under each item of a menu is not looked at.
- **The Jev key has to be in the dev server's environment (2026-11-19).** The subtitle check asks Jev when
  `PLUMBER_JEV_KEY` is set where the dev server starts; plumber does not read it from the Keychain or a config file,
  so an app started without it is silent on subtitles.
- **A badge drawn by a component (2026-11-19).** The real-state test reads the line a finding points at. A badge
  made by a component (`{deploy.isLive && <Badge>Live</Badge>}`) points inside the component, where there is no
  condition, so a badge bound to data is still flagged. The test runs in the CLI only; the overlay does not apply it
  yet.
- **The old failing tests, sorted (2026-11-18).** The 36 files that failed before 2026-11-17 all pass on main now; most
  were time-outs on a busy machine. A full run on vm-agent (214 files, 24.6 min, by mistake: the file list was lost on
  the way over SSH) failed 7 tests in 6 files. Sorted: `kept-check` was ours (the kept reading table was skipped while
  the whole-app report built in the background; fixed), `page-drawn`, `apply-all-hot` and `nested-root` passed when run
  again, `element-layout` passed on main (uncommitted work in the checkout touches it). Left: `hydration` fails on
  Next webpack on every run, also on the commit before the background build: right after load, a click finds the
  heading through the owner stack instead of its stamp, though the stamp resolves when asked a moment later.
  `npm run build` also failed on main at its last step (breakit.js not listed as a served overlay module; fixed).
  `hydration` fixed the same day: "page hydrated" meant any part of the page had a React fiber, and Next hydrates a
  page a part at a time, so a click at 270 ms read a heading React hadn't reached and answered from the owner stack.
  locate now waits, bounded, for the clicked element's own part. Passed 6 runs of 6 on vm-agent (failed about 1 in 3
  to 5 before).
- **A place's finding and other files' places (found and decided 2026-11-18).** A hard-coded value is one finding
  across files. Judged a file at a time, a finding carried only that file's places, and which answer a place got
  depended on whether the background report had finished (e2e/locate review 5). Decided with the owner: results are
  kept at rest (no letting go after a quiet minute), and a page read judges the route's files together, so a finding
  lists all its places on the page at once; places on other routes come with the whole-app report. An answer read
  before it says so (`scope: 'page' | 'file'`); the overlay doesn't show that yet.
- **Answers that depend on whether the whole-app report exists yet (2026-11-18).** Since start-up stopped judging,
  edits made before the report was built were refused ("Apply requires a tracked project source file": the editable
  files were filled only by the whole-app index; fixed).
- **recipes B7 fails only under the suite runner on vm-agent (2026-11-19).** Its undo answers 500 when run by
  scripts/test.mjs (twice, alone); the same file passes all 16 under node --test on vm-agent and on the laptop. Something
  the runner sets in the environment, not looked into yet.
- **Onboarding, tried from scratch on crafting-ui and algorecall (2026-11-19).** 19 gaps in docs/qa/onboarding-2026-11-19.md:
  3 blockers (the spacing step doesn't see Tailwind's spacing steps; "Set it up" fails after half of it is written;
  a text shadow written as a text size), 8 major, 8 minor. Being fixed in that order.
- **class-site, recipes and reading-cache, fixed (2026-11-19).** Correction: class-site and recipes were among the 36
  old failures, and the note that all 36 passed was wrong for them; they failed on every commit tried. Two were tests
  left behind by deliberate changes of 2026-11-15 (a plain string in a sum is where a class is written; a local
  component's usages are found without the overlay's chain). One was a bug from the same change: an add into a
  component's own string stopped saying it lands on every use once the usages were found, so a recipe wrote into the
  component (class-site B2, recipes N6). reading-cache checks the per-file path and now builds the whole-app report
  only when asked (`PLUMB_BACKGROUND=0`). The add refusal for a class that comes from a usage now names the use
  ("written where it's used, at the <Row> on line 21") instead of "Every class here is under a condition".
- **Component root ranges depend on build order (2026-11-17).** A component's root class ranges reach the session's
  cache only from a build that keeps the component in its graph; a component first found while building another file
  is missing them in every later graph. Which ones depends on file order. Recording them at discovery changed 77
  ownership findings on algorecall; the right answer needs a decision on what ownership should see, then that change
  with its own proof. See docs/briefs/analysis-memory.md, "Component discovery, first pass".
- **A large app's analysis holds 811 MB live (2026-11-17).** Measured after a forced collection. What is left is mostly the rows themselves, shared by the report, indexes and judgement; open-page-first layer 1 is built (556 MB released). Next: skip whole-app judging at start-up (peak and start time), then layer 2 (collect on demand). Provenance judges each input once (8.6 s to 7.0 s; the rest is per-row string keys). Next: number sites and contexts instead of string keys; expansion and existence once per class; component discovery (13.4 s) needs its own reading. Step 1 of `docs/briefs/analysis-memory.md` took the analysis worker's
  heap from 2.17 GB to 1.26 GB; the process rests at 2.46 GB. Step 2 lowered the heap it needs to start from 1.6–1.8 GB to 1.25–1.4 GB. Step 3 was measured and dropped (tens of MB). One copy of each text was tried and undone (texts are held once, at two bytes a character, kept alive by pieces of them in the results; up to about 125 MB if results held their own strings). Results now own their strings (worker at rest 1.24 GB, starts under 1.25 GB). Open: open-page-first analysis, which waits for the owner because the project-wide list would fill in later. Earlier note: On algorecall (3,662 source files) plumber now starts at node's
  default heap limit (it failed 3 of 3 before the module cache was capped) and rests at about 2.7 GB. The engine
  keeps syntax trees, string-keyed maps and per-file sets where small per-file facts would do. Memory also crept
  0.8 GB over 12 changes. The design is proposed in `docs/briefs/analysis-memory.md` (keep per-file facts, not
  trees; files as numbers; links in flat arrays; open page first), waiting for the owner's sign-off.

**Change the class in force (2026-11-13).** One rule (`overlay/src/variants.js`) for every class writer: breakpoints, dark and held states; the box edit, the layout card, Tidy and the shared reader use it. Still to do: a way for Plumber to hold hover/focus, the branch of a condition that is active, the text editor's text-size write, and a check on a running app with responsive classes. The plan is `docs/briefs/xray-propagation.md`.

**The X-ray is Alt+B (2026-11-13).** Blueprint without heat, with the X-ray showing the element under the pointer and the one the list puts in hand. Still to check: the full suite on it (about 40 test files open blueprint; the X-ray's card now appears in them). Earlier note, kept for what must carry over: **The X-ray isn't in Plumber yet (2026-11-13).** The X-ray of the element under the pointer is a working prototype on the design site, and it should replace Alt+B's heat. What must carry over as it is: point at a part and drag it where it is (no mode, nothing drawn on top of the element); the token picker row in the card, where two fingers choose which sides or the value (the direction locks to the swipe, and the thumb resists and then snaps); changes collect for one Sync, and Esc puts them back; Enter opens a note for your agent with the file and line. **A repeated part changes everywhere by default** (every element the same line of code draws, found by its stamp: `peersOf` in `overlay/src/xray.js`), with the other places outlined and "×N places" in the card; Alt as a change starts changes only the one. Sync must write the class at that one line, not once per place.

- **Resizing to a size that isn't one of yours.** A size drag always lands on the nearest step of your theme. Keeping an exact size (say 312px) as a new token through the naming flow isn't built yet; the likely gesture is holding ⌥ while dragging to turn snapping off, then naming the size on the element when you let go. (2026-11-13)
**The order** (decided 2026-11-12):

- **Now:** nothing of this session's.
- **Next:** the Next performance test · the tests that fail only under the full run's load.
- **Decided 2026-11-12:** shadows went ahead of padding-by-job. After padding is snapped to the scale, sibling cards on
  the messy page already agree, so reading padding by job has little to show yet; shadows were a missing primitive.
- **Done since:** a test for themes whose corners and shadows are named by size · the shared role layer · borders (the colour pass already decides them) · timings · the disabled look.
- **Decided 2026-11-12, padding by job:** not built. With no padding named for a job in the theme (a card's inset),
  the only way to pick a card's padding is to count what most cards use, and a count is not a reason
  (docs/PRINCIPLES.md). Padding stays snapped to the scale. Build it for a theme that names insets by job.
- **Decided 2026-11-12, layer order:** not built yet. A z-index move changes what covers what, so a pass may only
  rename a value that already equals its job's layer. crafting-ui names its layers by number (no job); algorecall
  names them by job but is not running here. Build it when an app with job-named layers is at hand.
- **Later:** hover and pressed states · surface levels · shadcn's foreground colours · growing hero
  titles · the speed items · the remaining defensive tips · the 80-column report · the flaky tests.

### State machines without a table (2026-11-29)

All 17 that `sm/implicit-machine` found are declared, and what converting them uncovered is fixed (journey, state
chapter, entries 8 to 10). `sm check` reports nothing and the baseline is empty, so anything new blocks the edit.

- Left as it is (the owner, 2026-11-29: "Leave it for now"): the spacing layer (`Spacing` in `layoutcard.js`) is
  created nowhere since the element card was retired, and it holds the owner's own uncommitted edits (spacing set in
  an element's own style). Later: remove it, or bring spacing drags to the X-ray card.
- Done (2026-11-29, the owner: "remove the retired reading card"): its code, styles and markup are out of
  `widget.js`, and the sm baseline is empty (journey, state chapter, entry 13).
- `e2e/text-edit.test.mjs` still asserts that no reading card is left open after a word edit. It always passes now;
  drop the line the next time that file is touched.
- Recorded runs (journey, state chapter, entry 14): no test run reaches Changes' Apply or the fix panel's write and
  undo, so those links are not yet checked against real runs; the engine's machines are not recorded.
- Tests chosen by the tables (2026-11-30, sm 19; journey, state chapter, entry 15): recorded runs now name their test
  file and the overlay modules each test loaded; `sm coverage` lists the edges no test takes and `sm affected` the
  tests a change needs. Wired (2026-11-30): `--changed` in `scripts/test.mjs` and `scripts/test-remote.sh` drops the
  browser files the test map (`.test-map/`, from the last recorded run of every browser file) shows a change cannot
  reach. Open: the map covers browser files only, so CLI and host files still go by area; it is refreshed only when
  someone runs `PLUMB_SM_TRACE=1 scripts/test-remote.sh browser`; an overlay change still picks about 40 of 46 files,
  because almost every page loads the whole overlay.
- Deferred from the same plan, each a task of its own: drafting tables from recorded runs (a sidecar-bound machine's
  writes are not recorded yet); reading `useReducer` and XState machines; conformance always on while developing,
  shown in the overlay; random walks through the model that drive the real app on a fixed time budget.
- The states row (2026-11-30, journey, state chapter, entry 19): Alt over a component shows its states and a click
  plays one on the person's page. Not yet: scrubbing by dragging across the row (each state but the start costs a page
  load, so a drag would reload once per chip); a judgement before both states of a pair have been played in this tab;
  showing the row without Alt; states an animation ends. A state's look is
  kept in the tab's session storage and goes stale if the code changes before it is played again.
- The states row's network states (2026-11-30, entry 20): Loading, Nothing yet and Couldn't load, from a script the
  Vite host puts first in the page. Not yet: the Next host (requests made on mount aren't seen there); Slow. (A press's
  request and one request failing alone: entry 227.)
- Fixes before the states row is pushed (2026-11-30, the owner: "note down all the fixes you have to do and do it
  first before pushing and do empirical testing"):
  1. An app can't cancel a timer plumber is holding: the held timer gets the id 0, so its clearTimeout does nothing and
     the callback runs anyway when the state is let go.
  2. A state's look is kept across reloads, so after a code change the row can judge against how it looked before.
  3. A state asked for stays asked for in the tab: open another page while one is held and plumber tries to play it
     there, and the request rule keeps applying.
  4. Esc does nothing while a state is still playing after a reload (that can take seconds), so there is no way out.
  5. A component claims every request made through a shared client it imports (one `api.ts` for the whole app), so
     every component would show every request's states.
  6. The Next host doesn't run the early script, so requests sent as the page loads aren't seen there.
  7. Not tried on real pages: an XMLHttpRequest, two components sharing a client, every state of every component on
     crafting-ui's pages, a Next app, and the test files these changes reach.
  All seven done the same day (journey, state chapter, entry 21), with three more the checks found: a page claimed its
  child's request, the row stayed on an outer component, and webpack's stack frames weren't read. Still open: the
  copy controls on crafting-ui fail in the colour of success (crafting-ui's to fix, not plumber's).
- States shown in place (2026-11-30, entry 22): set through the component's own hook setters; a state that isn't one
  named value is played once and its values kept. Not yet: a click's side effects (a timer, a request) are not started
  when a state is shown in place; flag and data states are only judged on opening once they have been played in the
  tab. A component drawn more than once has its data states replayed, not set in place (entry 226).
- Slow, and flag states checked (2026-12-01, entry 23): Slow answers a component's requests 3 s late and shows it a
  second into the wait; the row says how far the page below moved when the answer landed. A state made of flags is
  checked after it's played, against what sm's table says each flag holds. Not yet: Slow's 3 s and 1 s are
  fixed; two flags kept in one custom hook that always change together can't be told apart; state kept outside React
  (a store, a class) would need sm's recorder in the served code, which isn't built.
- One true/false state (2026-12-01, entries 228 and 229): fixed with sm's `singles` (committed in sm, not released);
  people get it with the next sm release and plumber's dependency on it.
- What a press sends (2026-12-01, entry 227): Sending and Couldn't send for each request a press sent in the tab,
  judged for a second press and for nothing shown; each request failing alone for a component that loads several; a
  state reached by reading an answer's status is played again with the answer an error. Not yet: a send is known
  only after the person pressed it; a press that sends two requests holds or fails only one; the error answer is a 500.
- The row stays off its neighbours (2026-12-01, entries 24 and 25): it picks the first spot by the component that
  covers nothing else on the page, its sentence picks its own spot by the row, and after each state lands the row
  moves if its spot has come to cover something (never from under the pointer). A spot with 6 px clear all round is
  taken first (entry 26); when every free spot is tight, the row comes closer to its component to share the space.
  Where no spot has room at full size the row draws small and picks again (entry 225).

### Blueprint

- A section that lives in its own file is not counted until it mounts: its problems join the count only once it is
  scrolled into view. (A test used to pin this as expected; it was removed on 2026-11-12 so fixing it fails nothing.)

### Behaviour with no test since 2026-11-12

Tests that only checked plumber's internal functions were removed. These behaviours now have no test of their own, and
should get one through the page (the clean-up's Preview and Apply) or the CLI when tests are next written. The colour
and icon passes' cases, and the palette after a write, were tested again through the page the same day:

- A theme whose corners and shadows are named by size gets no moves and is told why.
- One brand colour building the whole colour system, light and dark.
- Reads staying cheap: no full re-listing of the project on each read (only speed under load is still tested).

### Clean-up: text

- Figures have one step: numbers drawn at different sizes fold into one figure style (on crafting-ui a 31px "9:41"
  would go to 22px). A figure of 60px or more that is not a heading is still left out as a drawing (the messy page's "78%").
- A control's label takes its line height from the most common one among buttons, often 1; a button with a roomier
  line would be tightened (three more low-confidence places on crafting-ui).
- The release's test run on GitHub was never green from 0.13.0 to 0.15.0. Its three causes are fixed, and passed on vm-agent
  for 0.16.0. `locate` on Next 16 webpack gates on a few milliseconds and still fails now and then on a busy machine.
- Links in a nav are not read as control labels; only buttons, tabs, menu items, summaries and form labels are.
- A hero title written to grow with the screen stays in the ordinary display style (its drawn size is not read).
- The job is read only from the tag and "is it a sentence". What it sits inside, and its size against its
  neighbours, are not read. Only crafting-ui has been measured.
- Writing from source without a site reading gets inherited capitals wrong; it should refuse to write, or read the
  parents.
- The text step's "no site reading yet" screen has no skip; the pass names along the top are not clickable.

### Clean-up: spacing

- A size halfway between two steps goes to the wider one (20px → 24px in a theme of 16 and 24): the rule is "nearest by
  ratio". Not judged on a real app.
- Padding is not read by job (a card's padding, a control's sides): every padding is snapped to the scale alone.
- Padding and row gaps under a variant (`md:px-6`, `hover:`) are not read.
- A padding on one side alone (`pt-[5px]`) is treated as an adjustment and never judged, even when it is plain drift.
- With no scale named in the theme, only hand-written sizes (`p-[18px]`) are judged; a framework step that is rare in
  the app (`px-3.5`) is taken as fine.

### Clean-up: text (trial on crafting-ui branch plumber-text-roles)

- When a style's places share no size, the tie goes to the theme's own step nearest the middle: on crafting-ui a 28px
  struck-out price grows to 33px (still under the $99 beside it) and a 30px lesson title grows to 33px.
- The trial is not on crafting-ui's master: the owner decides.

### Clean-up: colour

- Surface levels (a card on a panel) are not read from nesting; no project at hand has two nested surface colours.
- On a page shown in dark mode the colour pass proposes nothing (the palette holds the light values): safe, but it
  does not tidy dark colours. Tidying a dark page would need the palette read in dark.

### Clean-up: icons

- A stroke passed as a prop goes through the same path as a size, untried. A size passed through more layers of
  components is untried.
- The step's count adds sizes and strokes together, so fixing one icon's size can read "10 → 10".

### Clean-up: corners

- Themes that name radii by size get no answer (decided: nothing is proposed).

### Clean-up: control sizes

- A theme's own control-size names are not read.
- The "one row, one height" rule has never fired on a real page (crafting-ui's one uneven row is a set of sizes
  shown on purpose), so it is unproven.
- A control whose classes are built in code cannot take a height class; it is listed as left.

### Clean-up: shadows

- A card that casts no shadow is never given one, and a bordered card beside shadowed ones is not flagged: mixing
  the two is left alone.
- Themes that name shadows by size (sm, md, lg) get no answer, as with corners.
- Nothing that floats (a menu, a dialog) was on the page it was proven on; that half is untried.

### Clean-up: timings

- A theme speed used nowhere is read from the stylesheet source on Vite (it serves files raw). On Next and other
  hosts only the speeds the page uses are seen.
- Easing, delays, staggers and keyframe animations are not decided; easing has craft rules only.
- A theme that names a speed twice (a class and a variable at two values) is said, not settled.

### Clean-up: the disabled look

- Hover and pressed looks are not decided (Material's state layers); only the disabled opacity.
- A disabled look drawn with muted colours instead of opacity is not read.

### Primitives with no clean-up pass

- Hover and pressed states, layer order, breakpoints and container widths.

### What an element is (the shared role layer)

- Done: the role file (overlay/src/roles.js) decides what an element is and what a theme's token is for; every
  pass, both text readers, the craft rules and the craft suggestion engine read from it.
- Borders: no pass of their own is needed; the colour pass decides a border's colour by job. A border's width is
  judged only by the hairline craft rule.
- Headings, figures and labels (the text jobs) are still decided by the text reader, from the role file's "is this a
  control's words".
- Later: unsure roles handed to a model.

### Craft suggestions

- The 23 test files that failed on main before 0.8.0 pass since 2026-11-29 (journey entry 177).
- Still wrong after journey entry 164 (2026-11-27): on crafting-ui, three lists fixed in the code read as lists that
  can grow and two ends of a scale (both need the source, which the page check cannot read), one sticker with a white
  cut line, one measuring guide in the hero, one fade caught part way; on cal.com, the larger-text check on a carousel
  track and on a description clamped to three lines on purpose.
- A page that never stops changing (a clock, a ticker, a looping placeholder) waits out the check's full limit, up to
  30 s, before it is read (since 2026-11-26, when "ready" became "still"). Runs on cal.com are steady now.
- Algorecall (2026-11-26, journey entry 149): the 22 wrong findings are fixed. Not measured by any check now: an icon a
  little off across stacked tiles (the problems page's topic tray, the All tile 1.4px low); 19 findings marked unsure
  were not judged again.
- craft/row-lines can't yet read Arc's rolling price digits: their text boxes don't sit where the digits are drawn
  (14px measured, about 4px by eye).
- A step suggestion prefers the theme step named for the job only by the words in its name (caps, label, display,
  body, button…). A theme that names its steps another way gets the step nearest the standard's number, as before.
- The craft rules about buttons and targets take the element's role from the role file; rules about type still
  name their own job (small capitals, big text).
- The same page gives different craft findings on a Mac and on Linux (two of them depend on the fonts' measurements).
- The suggestion engine's ranking and the standard's numbers name no source where they are defined
  (docs/PRINCIPLES.md, known debt).
- A finding on a wrapped element is reported at the component's line, not where it is used.

### Foundations for the editor, the layout generator and more scan modes

Design signed off 2026-11-13; only the first measurement is done: docs/briefs/engine-foundations.md.

- plumber thinks on the app's main thread: one read of a big page still blocks it for 4.7–7.4 s in total.
- Measured 2026-11-13: at rest plumber costs the app nothing measurable. Open, it took most of the frames; fixed the same day for scroll and pointer (crafting-ui 7 → 46 and 15 → 59 frames a second). Reading no longer freezes the page (judging in 8 ms slices; longest block 0.09 s on crafting-ui, 0.33 s on algorecall). (The 0.8 s and 2.5 s blocks once listed here were algorecall mounting itself, not plumber.) Not fixed: a 0.4 s frame on crafting-ui when scrolled mid-read; judging is still on the app's main thread (the snapshot and worker are not built). On a page with many marked elements in view, a covered element can keep a hit area for a moment after the page moves (a page with a few is exact in its first frame). Tested 2026-11-13 (e2e/page-drawn, e2e/blueprint-responsive); the full suite has not been run since.
- The measuring script is not in the repo yet; it joins it with the budget guard.
- The engine can only judge the live page, not a candidate layout.
- Every rule family is loaded whether or not it is on; there is no notion of a mode that runs on the server only.

### Speed as rules grow

Design written 2026-11-13, nothing built or measured: docs/briefs/engine-scaling.md.

- Every rule is called on every element; a new rule costs the whole page even where it could never apply.
- Any write or late fact re-judges the whole page.
- The command line loads a route once per width, view, hover and gesture, whether or not a rule will read it.
- Fixed 2026-11-13: a late fact judged the whole page again (four to six times a read); now only the elements that asked. Left: page-wide rules still run 2–3 times per element on a big page; the page is still handed over four to six times; no test covers any of it.
- A per-rule timer exists (off unless a page asks); nothing yet refuses a slow rule.
- Algorecall's full read took 30–52 s; now 15–17 s on a warm server (2026-11-13: 811 MB → 52 MB, 889 requests → 26 batches, 18 redraws → 3). Then 6–9 s once the server's 4-a-second file check was paced by its cost (2026-11-13). Not fixed: after a dev server restart plumber's server takes about 41 s to read algorecall before it answers. Cause found 2026-11-13: the server never reads the result `plumber check` keeps on disk (43 s first run, 6.8 s second), so every start redoes the analysis. Design signed off 2026-11-13 (docs/briefs/server-warm-start.md); measured: 0.9 s to check the receipt and 0.7 s to load on algorecall; two cold starts give byte-identical tables on crafting-ui and on algorecall (the latter on vm-agent). Layer 1 built 2026-11-13: the server keeps the table and a receipt after an analysis; nothing reads it back. Second pass the same day: 20.9 MB on algorecall (was 116), built in 30 ms slices (longest hold 0.07 s, was 5.7 s). Layer 2 built the same day: every start checks the kept table's receipt and compares the fresh table with it, answering nothing from it; matched on both apps once the comparison was made of content rather than bytes. Open before the answering layer: the check must run through days of ordinary work first (warm.jsonl beside the table); `plumber doctor --verbose` reports it since 2026-11-13 (starts checked, compared, differed); answers during the build took a median 0.30 s on algorecall with no baseline taken; the ledger regroups findings when it answers (60 vs 29 on one stylesheet), so answering from the table needs that step; the receipt records what every import resolved to since 2026-11-13 and the check re-asks each (algorecall: 60,989 imports, check 0.47–0.49 s, matched twice; its receipt is 15.5 MB of repeated full paths and should become tables before the answering layer reads it); the kept table and its check are tested since 2026-11-13 (e2e/kept-check.test.mjs, six tests). while it is starting the overlay asks for everything several times over; covered by e2e/page-drawn since. The 46 MB left was looked into the same day: one 42 MB answer of class traces, cut; the page is now sent 12 MB, half of it the same reading repeated (tables next).
- The engine fix's saving depends on how often the page is handed over: 2.1–3.1 s with 9–10 hand-overs, 7.5 s with 26.

### What the browser does now (platform guidance)

Design written 2026-11-13, not signed off, nothing built: docs/briefs/platform-guidance-lld.md.

- plumber never says "you built by hand what the browser gives you" (a div modal, a script-positioned tooltip, a max-height accordion).
- A suggestion that uses a modern CSS feature never checks whether the project's browsers have it.
- Read 2026-11-13 (docs/briefs/rule-packs.md §3): modern-web-guidance 1.0.0 has 208 guides; its index carries no triage or rubric as data; its scanner reaches 33 guides. Running the scanner needs the owner's permission (blocked in-session as downloaded code).
- The file lock can let two writers in (specs/lock/, 2026-11-14): needs two deaths and two racing waiters; found by model, never seen. Fixed on main (2e509d9d), model passes 5 processes / 3 deaths. Open: the progress-bar check in e2e/cli-progress.test.mjs ("analysis errors erase…") failed twice in about 20 runs: init reads the project twice and the second read restarts the stylesheet count, drawn only when a frame lands then (frames are 70 ms apart). Fixed 2026-11-14: a restarted count is shown as the step name alone until it passes what was shown; no test forces the timing; the sync form is still taken over while it works past the stale time (by design, said in the code); next models: two Applies at once, the kept analysis and its start-up check.
- Correctness of the checks and the engine (2026-11-14). Done: asked-by-kind equals asked-everywhere on nine real pages; plumber's lines right on one page; a near miss for every check (e2e/packs.test.mjs, 13 tests). "Taking the advice works" is done by hand-applied pages (e2e/packs.test.mjs, 18 tests); open there: advice is applied by my reading, not mechanically, and craft's own rules are not in it. Open, in order: (2) the kind index as a property on generated small pages, not nine real ones; (3) tla-ts (docs/references.md) for the server's state: ledger written by two processes, two Applies at once, kept analysis and its check; (4) a wider set of real apps, with every finding judged and the judgement kept.
- Experience pack (docs/briefs/rule-packs.md §4g): 17 page rules for what only the drawn page shows. Open: a control revealed only on hover is not built (the page cannot show that it also appears on focus without reading the stylesheet for it). The engine change (a loop keeps only what it moves from being judged) has been through the full suite (2026-11-14).
- `components/spinner-silent` now speaks (the engine judges what holds a loop); the older note below about it is out of date.
- Packs on algorecall (2026-11-14): 19 pages judged as a visitor, the inner ones with the copy's loading gate switched off. The cost seen there (296 ms on 15,951 elements) was every rule asked about every element; rules now say what they are about and the engine indexes them (overlay/src/kinds.js): 108 ms to 31 ms on 10,827 elements in a plain browser. Open: not measured inside plumber's own pass or on algorecall again; eleven pack rules are still asked about everything; craft's own rules could say their kind too. A member's own pages (data, onboarding) are not judged. The run used a plain browser with the rule files injected, not `plumber craft`, because the server copy had main's build of plumber.
- Pack tests (e2e/packs.test.mjs, now 7 tests, 128 of 135 checks proven at their line). Open: `components/spinner-silent` cannot speak: the engine skips every element that contains a looping animation (overlay/src/craft.js, `moving`), so neither the spinner nor any parent is judged; that rule of the engine also means one spinner on a page stops craft judging everything around it, which wants a look of its own. `html/hero-priority` and `html/img-oversized` need a real large image in a fixture. Running `node scripts/test.mjs e2e/packs.test.mjs` started the whole suite on the laptop (a file the runner does not know yet?); run it with `node --test` until that is understood.
- HTML pack (docs/briefs/rule-packs.md §4f): 34 page rules from Chrome's html guide. Open: no tests; 7 unproven because the test page cannot be that page (page-lang, viewport-meta, zoom-disabled, quirks-mode, lazy-above-fold, hero-priority, img-oversized); page-wide findings are said on the first judged element, which is an arbitrary place to draw them; the four packs together cost 113 ms on a 10,827-element page, not yet looked at for speed.
- Components pack (docs/briefs/rule-packs.md §4e): 37 page rules from Chrome's ui-components guides. Open: no tests; the spinner check never speaks through the engine (cause not found; it is said on the spinner's parent because animating elements are not judged); two dialog checks (aria-modal on a real modal, page locked with overflow hidden) need an opened modal and are unproven; toasts, hovercards, tours, drawers and the dark-mode toggle have no checks (their advice is behaviour over time, not a drawn state).
- Forms pack (docs/briefs/rule-packs.md §4d): 33 page rules from Chrome's forms guide. Open: no tests; never run on an app with real forms (algorecall's sign-in is the first to try); the 2 source items (paste blocked, Enter during composition) are not built because a pack is either page or source today; page language (`<html lang>`) belongs in the accessibility pack and is not built.
- Packs (docs/briefs/rule-packs.md §4b, §4c): 31 rules built from Chrome's guides, 24 accessibility (page) and 7 security (source). Open: no tests of any of them; source findings are not drawn on the page; the overlay shows accessibility findings as craft ones; on by default (owner's call whether new warnings may fail an existing project's check); about 80 accessibility items left that need source, a gesture or the document; next guides to sort: forms (129 items), ui-components (212), performance (109).
- Rules now come from these guides as packs (docs/briefs/rule-packs.md). Built: the pack seam, and an accessibility pack with one rule (`a11y/control-name`, from the accessibility guide §3). Open: the guide's other ~106 accessibility items; the overlay does not yet show packs apart; the CLI cannot run one pack alone; nothing tested.
- Method worth borrowing for our own rules: sort each by "can it be seen" and "how big is the change"; score a check on apps it was not written against.

### Defensive checks

- Seen catching slips only on pages we wrote; no real app with the mistakes has been read.
- One check's fix can raise another check's finding on the same element (a background makes a box count as a card).
- Of the 25 defensivecss.dev tips, 20 have a check; every check on the list is built. The rest are sorted in docs/research/defensive-tips.md:
  - The left-over-space check's second form (a wrapping list spread by justify-between, 2026-11-13) has never fired on
    a real app: crafting-ui's spread rows all hold a title and its controls, not a list. Proven on a list of tags put on
    a page by hand.
  - A button's least width: decided 2026-12-01, no number of its own (Decided by Claude).
  - Will not be checks (4): auto-fit vs auto-fill, CSS variable fallback, grouping vendor selectors, image maximum width.
  - The CSS behaviour each check rests on is to be re-read and linked when the check is built; only the tip pages were read.
- The list-wrap check finds one place on crafting-ui: the three figures on the templates page (styles, skills,
  scripts), mapped over a list written in the code. It fits at phone width; it is a fixed set the check cannot yet tell
  from a list. Its first version flagged 16 places, all wrong (see the journey).
- The left-over-space check fires on 5 places on crafting-ui (pattern pages' figure switch and hand-test header, the
  sheet demo's header, the swipe demo's header, the home page's slider end labels). In the sheet demo at phone width the
  title and the count touch; plumber's gap separated them by 16 px but pushed the count off the card, because that
  mock-up is 106 px wide there. The gap is right; the narrow mock-up is a second problem plumber does not name.
- The stretched-picture, tiling-photo and fixed-column checks (2026-11-13) have never fired on a real app: crafting-ui's
  11 main pages are quiet (it writes every fixed column behind a breakpoint, and has no background photos). Their only
  proof is three cases put on a live page by hand, read through plumber's full read, fixed, and read again clean.
- The fixed-column check's line, fixed widths taking half of a 360 px phone, is invented and not yet tuned on a real app.
  Its fix goes behind the smallest Tailwind breakpoint where they take at most half the screen, not the project's own
  breakpoints.
- The read keeps an element's result until its own or its parent's classes, or its own words, change. A check that
  depends on a neighbour (a picture stretched because the words beside it grew; a sticky column) is not judged again
  when only the neighbour changes. Seen while testing the stretched picture.
- The scrollbar check has never fired on a real app either: no app here writes `overflow-scroll` (searched crafting-ui,
  algorecall, glyphschool, the site, the relay example). When a box always scrolls and already overflows, the existing
  scroll-cue finding outranks it on that element.
- The fixed-height check has never fired on a real app: crafting-ui (7 pages, 619 height classes) and algorecall's
  home at two widths have no such box. Its only proof is a page we wrote. algorecall's other pages could not be read:
  the full read stalls there while the browser pane is hidden.
- The grid form of the shrink check flags one more place on crafting-ui's pattern pages (a collapsible section
  holding a part that scrolls sideways) that looks right today; not judged yet.
- crafting-ui holds three changes made at the owner's word, not committed there: the skill pages' side column
  (`self-start`), the markdown list item (`min-w-0`), and the vocabulary page mounting each live example only near the
  screen. The vocabulary page's placeholder is one height (52rem) while examples run 369 to 884 px.

- Other states (four window widths, the pointer over things) are read by the command line only, and only for
  words meeting words. Not yet: the same in the overlay in the browser; other checks that change with width
  (overflow, clipped text, tap targets); focus and open states; a test of its own; widths taken from the project's
  own breakpoints rather than four fixed ones.
- Which state an overlap is first seen in can differ between runs when the page animates on load (the hero's labels
  were once seen "with the pointer over it", once without).
- Two phone-width findings on crafting-ui are not checked by eye yet: the motion page's timeline label over
  "Cards · 4 f apart", and the swipe demo's text over "9:41". Both sit in animated demos, so they may be a moment
  mid-animation rather than a resting overlap. If so, words that are moving should be skipped.
- Words meeting words is advice only: it names the two texts, it does not offer a class to fix them.

### Seeing a screen whole: guides, and what lintapple does that plumber does not (2026-11-15)

Direction under discussion with the owner, nothing built. Sources: docs/research/alignment-discourse.md and the four
2026-11-15 entries in docs/references.md.

- **Guides.** Read every drawn left edge, centre and right edge across a whole screen, group them into guides, draw
  them on the page, and judge from the guides (how many, how many things on each, how close two are). Open: when two
  regions should share a line; the numbers for "near miss" and "strong guide" need a source or measurements.
- **Open question for the owner:** is the overview (one verdict and the top few notes per screen) the product, or do
  these feed the findings list? How far beyond visual judgement should it go (wording, structure, flow)?

From reading lintapple's source (read, not run; plumber's side only skimmed, so each line is "likely missing"):

- **Say what was not measured, everywhere.** Three answers per check (passed, failed, could not tell), a count of how
  many things of each kind were actually checked so an empty pass shows as empty, and exceptions that need a reason
  and are listed in the report.
- **Measure what is painted, not the box.** The part of an element left after its ancestors clip it; boxes under a
  scale or flip; text that lives in ::before and ::after; text cut off by a clip as a finding of its own.
- **Refuse a contrast verdict when it cannot be trusted** (opacity, filters, blend modes, shadows in the way), and
  cover placeholder text and text inside SVG.
- **Screens reached by acting.** A written plan (click, type, press, then wait for a named thing) so an open dialog,
  an error state or an open tooltip is checked like any page, and tooltips opened by themselves and re-checked at each
  window width.
- **Keyboard behaviour.** Tab reaches the control, a focus ring appears (found by comparing styles before and after
  focus), nothing covers the focused control, a dialog holds focus and gives it back, tabs and menus answer the arrow
  keys. A different product area; parked here.
- **One problem, reported once,** with every size, theme and state it was seen in.
- **A contract for coding agents:** run on every changed screen; never loosen the settings, add an exception or remove
  a mark to pass.
- **Small checks:** numbers in table cells right-aligned with equal-width digits; a font file that failed to load;
  the page scrolling sideways; phrases the project bans.

### The design site against the product (checked 2026-11-15)

Owner: "check if something is still not aligned from design to here". Each design part (web/design/parts) against
what the overlay draws, by the modules each imports and by eye in the browser.

- **Fix bar: not in the product.** The design's one-line bar (headline, detail, "3 of 60", Clean up all) with the
  choice made on the element is a comp; the overlay still ships the old card (the design page says so itself). The
  on-element picker for the fix is also still to be ported.
- **Buttons: not in the product's fix flow.** The designed soft block (kit.js `button()`: lit top, side lip, key cap,
  press and spring) is used only by the text editor; the fix card and the bar draw their own flat `primary`/`ghost`
  buttons and `.pl-act` pills.
- **Soft blocks (Identity): used nowhere in the product.** soft.js is imported by no product surface.
- **The round face: not in the product's cards** (the Type page says so itself); `--pl-round` is in the token file only.
- **Aligned:** the X-ray inspector (xray-live.js is shared by the design page and the product), pills and the box-model
  icons (boxmodel.js), the clean-up's chips (show.js), the fields (field.js), the burst (burst.js), the name tag (nametag.js).
- **Not sure:** the inspector card was dark on a light page in the product (it may follow the system's dark setting,
  not the page's ground, as the roast bar did before it read the ground); its header says "Point at a part or a
  number" where the design shows the control row and the component's name (a plain button has no component name).
### Breaking a screen on purpose (2026-11-15)
Asked by the owner after a post listing three ways to break a screen before users do: double every label, turn the
system text size all the way up, make the main action fail. Plumber judges the screen as it is drawn; none of the
three is a state the page reaches by itself. - **Built (layer 1):** Alt+S opens "Break it" with one toy, Longer words, which stretches only words that can change
  (passed into reusable parts, list items fed from elsewhere, data). See the journey entries "Breaking the screen on
  purpose: longer words" and "Break it stretches only words that can change".
- **Owner's direction (2026-11-15):** stress what can change and what people interact with. Fixed copy in a one-off
  component is stressed by the space around it (narrow widths, text at 200%), never by its words. Chosen for the
  first version: extreme content in data slots and props, typing into fields, lists at 0, 1 and 100, and a failing
  or slow main action.
- **One "Break it" switch on the live page,** three toggles that change the page in place (longer words, bigger
  text, the main action's request answered with an error), the page left usable, and off puts everything back.
- **What it marks:** text cut off, pushed out or overlapping; text that stays the same size when the reader's size
  goes up (set in px); after a failed action, whether anything told the person, whether the button came back, and
  whether a spinner never stops.
- **The same three in the headless run,** as more passes beside widths and dark, for the agent contract.
- **Narrower and Bigger text, built; open:** Plumber's own overlay loads inside the narrow copy. The sideways scroll under bigger text does not name its cause.
- **Longer words, not yet:** button values and aria-labels are not stretched; a same-file prop is told apart from fixed copy only by which line it sits nearer; nothing groups one cause seen in many places.
- **More toys asked for (owner, 2026-11-15: "stress testing of various different component and interaction"):**
  - *Empty and huge data:* every list shows none, one, and a hundred items; a name 60 letters long; a number with
    nine digits; a missing picture.
  - *Slow:* every request takes four seconds, to see whether loading is shown, whether layout jumps when it lands,
    and whether a second click sends the action twice.
  - *Double click and fast hands:* the main action clicked twice quickly, a dialog closed while it opens, typing
    before the page is ready.
  - *Narrow and touch:* the screen at 320px wide, every target checked against a finger's size, hover-only things
    found (nothing on a touch screen can hover).
  - *Keyboard only:* the mouse taken away; Tab walks the screen and plumber marks what it cannot reach or where the
    focus ring disappears.
  - *Right to left:* the page flipped to Arabic or Hebrew direction; icons that should mirror, and margins set on
    one side only.
  - *No motion and high contrast:* reduced motion and forced colours on, to see what loses its meaning.
- **Lists, built; open:** a list drawn from a value computed inside its part (a filter, a memo) is not reached; when
  a crash takes the page down, the lists after it are not tried.
- **From 0.16.0's test run (journey 305), open:** Break it's old "Action fails" code is still in `breakit.js` with no way to reach
  it. Undoing from History in an app that reloads the page closes Fix. `PLUMBER_SM` pointed at a checkout of sm looks in `src/`,
  and sm's files are in `js/` since 2026-12-29 (the installed copy is found either way). `craft`'s one-pick test lost the note with
  Undo after a write once in 14 runs, on a loaded machine. Not explained. Tests skip without a word when
  something they need is missing: the runner should list what it skipped and why.
- **One plumber (journey 303), open:** the three tabs are drawn by three files in one frame, not one element, so a switch
  crosses over rather than morphing part by part. Leaving Fix with changes not yet written drops them, as closing it does.
  Start here holds only the shape's worst miss, never the second. Break it's early count opens the app a second time in a
  hidden frame; an app that saves as it opens is left alone, one that only counts visits is not. A shape miss and a craft
  note about the same icon can both show in Start here.
- **Lists and Missing values need React's own hook:** an app with neither the React plugin nor the DevTools extension can't be
  tried, and Break it says so. Plumber's early script could put the hook in place before React loads. Not tried.
- **Hard values, from MetalUI's own break report: built 2026-12-31, open:**
  - *Missing values* and *Pictures fail* have no count ahead (a page can't be opened inside its own hidden copy a second
    time), and neither has a fix to show. Missing values reads the first record of a list, and a list in state or passed
    in, up to 60 values on a page.
  - Break it still leaves a button's own fixed label alone. A translation makes it about a third longer: that needs a
    "longer language" stop (neon).
  - Limits given the wrong way round (`min` over `max`, a step of zero), and one `id` used twice where a label points at
    it: not checked (neon).
  - An arrow key that gets stuck between two items alike: not tried.
  - Fast open, close, open: the page check reverses a toggle once, never twice.
  - The Return check is quiet when a file mentions composing anywhere, even about another field.
  - Break it's rings can be pressed with a mouse only; the arrow keys step through the same breaks.
- **Break it, fixes:** F previews a fix on the page for text sizes, growing fields and lists; words that run out of
  their box, a failed action and a crash have no fix to show, and none is written to source; Narrower does not see text cut off by a box that clips it (the crafting-ui hero at 320px).
- **Open:** which control is "the main action" when a screen has several (hierarchy already ranks emphasis); and how
  to fail a request when the app uses something other than fetch.

### Writes and speed


- One edited file still marks 1,225 files as changed (about 100 ms per write).
- Several writes in quick succession sometimes reload the showcase page.
- Undo of a 101-file rename takes 7–13 s; where the time goes is not measured.
- A full read is about 2 s on a 1,400-element page (busy laptop, single runs); a fixed 0.6 s wait remains at the end.
- Two neighbours of the repaired fix-card write were not driven by hand: a fix taken on the element itself, and the
  class written after a new theme token.
- The whole-app report now builds in the background (journey, 2026-11-18). On algorecall its first build pauses at
  least every 0.3 s. After an edit, the restarted build still runs 1.3 s in one piece: every file's classes are
  gathered again into one list (about 0.7 s), and the garbage collection that follows takes about 0.6 s.

### Plumber on its own design pages (found 2026-11-14)

The owner asked why Plumber did not flag, live, the values typed by hand on the design site's Messages and Surfaces
pages (73 spacings, 22 type styles, a dozen corners and timings, all beside tokens that exist). Tried: `plumber check`
in `web/` read 19 JSX files and 2 stylesheets, reported 22 findings (13 dead variables, 6 "no tokens", 3 dead classes),
and none in `web/design/parts`.

- **Styles written as text inside a JavaScript file are not read.** The design pages (`web/design/parts/*.js`) and the
  overlay itself write CSS in template strings; the check counts those files as "other" and skips them. The overlay on
  the page can't point into them either: they are drawn inside a shadow root from a string, with no place in the code
  stamped on each element.
- **Tokens that are CSS variables, not a Tailwind theme, are not a scale to Plumber.** The system's tokens live in
  `overlay/src/tokens.css` as `--pl-*`. The check answered "no tokens" six times for the site, so even a stylesheet it
  does read has nothing to be compared against.
- **Open question for the owner:** move the design pages to JSX with classes on a theme Plumber can read (it would then
  check its own site, live), or teach Plumber to read plain CSS and CSS in strings against variable tokens (useful to
  every project that isn't all Tailwind, and much more work). Not decided.
- **Probe, same day: plain CSS already works on the command line.** A four-file React project with `.css` files and
  `:root` variable tokens got four right findings with fixes (`padding: 18px` → `var(--spacing-4)` or `-6`, a 9px
  corner, a 15px size, `margin: 0 0 7px`). Two limits: tokens named `--space-*` were not seen as spacing until renamed
  `--spacing-*` (the config's `decisions.<family>.from` may cover it; not tried), and the live overlay couldn't write a
  fix into a `.css` file (journey: the homepage's cards "can't take a size class"). Since journey 122 the fix bar
  writes a fix that says what it sets into the rule that styles the element, on a page with no utility classes; a fix
  that sets nothing (advice, a structural change) still can't be written there. CSS in template strings is still
  unread apart from a literal `<style>`.
- **On the site's homepage, same day.** The check read all nine of the homepage's plain stylesheets, and every one of its
  22 findings came from one blind spot: the site puts the overlay's token file on the page at runtime, read as text
  (`web/site/tokens.js`), so no `--pl-*` token exists for Plumber. 13 findings say a token is "never defined" (false);
  6 say "no tokens", hiding 157 values (66 spacing, 34 colour, 44 type, 10 radius, 2 motion, 1 layer). With the token
  file imported for one run: the 13 false findings went, colours were read (34 unchecked → 4), but spacing (65), type
  (45) and radius (10) stayed unchecked, and the run said it skipped the token file as outside the project. Causes, as
  far as read: tokens put on a page by script are never seen; a token file outside the project's folder is skipped;
  and token names with a prefix (`--pl-space-*`, `--pl-radius-*`) are not taken as spacing or radius, as `--space-*`
  was not in the probe.
- **Proposed, same day (owner: "a smart parser where we can parse the tokens from various files, as it's hard to
  always get a pre-defined shape"):** today a token's kind is decided by its name alone, nine Tailwind prefixes
  (`familyFor`, src/decisions/index.ts: `--spacing-*`, `--radius-*`, `--text-*`…). Proposed: decide it from several
  signals, deterministically, and say which ones decided: how the variable is used (`padding: var(--x)`), what its
  value is (a colour, a duration, a shadow, a length), the words in its name after any prefix (`--pl-space-4`,
  `--acme-radius-card`), and whether it belongs to a scale (siblings with one stem and ordered values). Separately,
  read tokens wherever they live: any stylesheet, a file loaded by a script, `:host` blocks, a JS theme object, a
  DTCG file. Config still wins over a guess. Not started; waiting on the owner.
  Owner, same day: "generate one config file where the user can see visually how his design system is being
  interpreted by plumber". Two pieces exist to build on: `plumber init` already writes each family's token sources
  into the config, marked `inferred: true` (src/adoption/init.ts), and the project page already draws each scale's
  steps with how many places use them (src/project-page/system.ts: text size, weight, radius, colour; not spacing or
  motion). Missing: the config saying why each token was taken as what it is, and the page showing it, so a wrong
  reading is seen and corrected in one place.
  **Slice 1 built (journey 34):** a token's kind from value, use and name (`src/decisions/infer.ts`), and `:host`
  as root. Since: token files a script reads by path, and `:host()` selectors read without a crash. Since: whole text styles count by their parts; each token's reading is printed by `plumber decisions` and written into the config by `plumber init`. The project page walks it in four steps (found, fit, decide, your system). Since: the page writes the chosen system (aliases, no renames or deletes, one Undo); the lesson's Set it up writes the config and records today's state (Undo covers the tokens, not the config). Left: removing the aliases once nothing uses the old names; a written system isn't recorded in the config yet; colour: roles that hold a raw colour the palette doesn't have (nearest instead of equal), and roles missing for a job; declarations in stylesheets outside the project's folder aren't counted (the site's ~30 uses of `--t-*` styles live in ../homepage), so the page says its 18 text sizes are unused; motion tokens resolve to their reduced-motion value; a line can only be moved in the config, not on the page; the reason for each reading written to the config and shown.

### False alarms Twenty's answer key found (2026-11-29)

Twenty's key (`bench/verdicts/twenty.json`, 16 pages, 822 places) has 37 distinct places plumber gets wrong. By cause:

- ~~**Text drawn over text, measured where it is hidden (22).**~~ Fixed 2026-11-29 (journey entry 182): only the part
  of the text in sight is measured, `inset()` clips cut where they say, and a fill counts in any colour space. The
  score on judged places is now 92%.
- ~~**Cut-off text with a tooltip (3).**~~ Fixed 2026-11-29 (journey entry 183): the check reads React's tree for
  the text's own hover handler and for a tooltip that points at it. The score on judged places is now 93%.
- ~~**Corner radius on an icon (2), hidden measuring rows (2), and the one-each causes**~~ (a noise texture read
  as a repeated photo, two links with the same short words called renamed, a left-sticky cell judged by its height,
  a keyboard hint read as a label, a disabled profile field asked for autofill, a card title called able to grow
  into a checkbox that only shows on hover). Fixed 2026-11-29 (journey entry 196). On all 16 pages plumber now keeps 582 of 582 right places and says none of the 93 wrong ones.
- ~~**Not proven on the other apps**~~: rerun 2026-11-29 on crafting-ui, cal.com and algorecall, every page; their own
  false alarms fixed too (journey entry 211). All three keep every judged right place and say none of the wrong ones.
- **Undecided, kept out of the score:** an icon inside a button (27 places). A button's children are not announced
  on their own, so the harm the check names isn't there, though hiding decorative icons is still common advice.

### The command line

- The fix chooser on a dense page draws small before it covers words (entry 229). Not known: whether a person misses
  the steps it hides there.

- Nine commands since 2026-12-01 (journey 221, 222; e2e/cli-commands.test.mjs holds each new form to the job of the
  name it replaced). Left: the generated reference (web/docs/recordings/reference/cli.json) lists every accepted name.

- At 80 columns the report breaks a rule's name across two lines (`[habits/` / `focus-outline]`).

### Tests

- Failing before 2026-11-14's token work and still failing (vm-agent, each file alone): select (1 test), element-site (2), locate-bench (1), cli-findings' 80/140-column report (1), page-drawn (2). timeline and apply-all-hot fail only in a crowded full run.

- After an undo that reloads the page, closing the timeline with Esc does not always hand focus back to the history
  button (timeline test, fails side by side on vm-agent, passes alone). Possibly the button is not focusable on the
  reloaded page at that moment. Not looked into further; found while preparing 0.5.0.


The whole suite on vm-agent (2026-11-12): 939 passed, 16 failed in 14 files. Since then the determinism, noise,
one-bar and new-token tests are fixed and pass there on their own; the steady list is what is below.

- Five files fail only inside the full run, under load, and pass alone: apply-all-hot, colour-names, colour-read,
  served-root (timed out at 6 minutes), session-burst. The side-by-side run is too heavy for them, or they race.

- A Next performance wait times out (blueprint-next-performance).
- The timeline undo check is flaky: it passed and failed on the same commit (qa-fixes-2-overlay).
- A frozen-server test fails only when run beside other tests (verify-frozen).
- readiness-panel and text-edit (4 tests): another session has uncommitted changes to these files.
- The new messy-page test was never run against the old code to see it fail there.
- New behaviour without a test: a theme whose radii are named by size.
- A cached run on a slow machine (about 350 ms on the test server) can flash the progress bar: the delay is 300 ms. The test no longer depends on machine speed (2026-11-15); the product behaviour is unchanged.
- On pages past React's 10,000 recorded creations (development), a part a library draws is not placed, so its findings drop from that run (two on algorecall's problems page, 2026-11-15). Could be placed another way (the owner's file and the component's name, when only one usage matches); not built.
- A page-wide finding on algorecall's showcase names its sticky header (line 58), not the root `<div>` on line 57: the root is probably not among the judged elements while its children animate in. Right file; not checked further.
- `cleanup-spacing-proofs` "one rhythm for the site" is a race on main too (2026-11-15: main failed 2 of 3 runs alone on the test server, this branch 1 of 3): page two's reload is aborted, likely by the dev server reloading it after page one's write at the same moment. Not looked at.
- Found testing 0.6.0 on our site (2026-11-22, journey 81):
  - MDX body text can't be edited. It takes three layers: a compile-time plugin that stamps positions (tried read-only:
    109 of 109 elements on two pages carry one), the app's MDX components passing that attribute on and `source`
    taking `.mdx`, and a Markdown-aware writer. The writer is the risky one.
  - The published package names a private app in code comments (13 files in 0.6.0). The owner decides.
  - Editing in Safari and Firefox hasn't been tried, and the release gate doesn't cover them.
- Found running 0.6.0 on our own homepage (2026-11-22): the elevation ladder's suggested level made the next finding (fixed in journey 125). (The five gap fixes that didn't clear there were class fixes on a plain-CSS page; since journey 122 they are written into the stylesheet. Not checked on the homepage itself, which runs 0.6.0 from npm.)
