# References

## 2026-11-10 · BoardUI typography and colour (shared by the owner)
- What: [BoardUI typography](https://www.boardui.com/components/typography), [BoardUI colour](https://www.boardui.com/components/color).
- Why: the owner felt it is "much better and scalable system for large scale" than the token system plumber suggests today.
- What it changed (corrected 2026-11-12: it is evidence to improve our spec, not a template): plumber's own token spec takes its weight axis, colour-out-of-type, three layers, fixed state words, surface levels, one-colour brand and one dark block; our derived roles and names stay. First pass wrongly moved to three layers (primitives → `category/role/state` semantic tokens → components), a named type ladder crossed with weight, colour kept out of type, one accent ramp from one colour.
- Used in: docs/design/token-spec.md, journey entry "Token spec follows BoardUI".

## 2026-11-12 · Defensive CSS tips (shared by the owner)
- What: [defensivecss.dev/tips](https://defensivecss.dev/tips/), 25 tips for CSS that survives content you don't control.
- Why: "lets improve our engine to bring these tips as suggestions".
- What it changed: each tip is weighed as a plumber rule, one at a time. First: Image distortion, now principle 78 (a picture is cropped to its box, never stretched).
- Used in: journey entry "Defensive CSS tips become suggestions: stretched pictures first".

## 2026-11-12 · Defensive CSS "Image distortion" demo (shared by the owner, two screenshots)
- What: the tip's own demo on defensivecss.dev: one photo of round pastries in a box with a "Resize me" edge and a "Toggle Defensive" checkbox; off, the pastries are pulled thin; on, they are cropped and round.
- Why: "we dont see the issue clearly in this component … in this before and after you can see the value … if you stretch the card itself to show how stretch to fill doesn't look good on small cards".
- What it changed: principle 78's demo screen. Taken: a large subject whose shape the eye knows, and a box the viewer resizes. Kept ours: a real product card (a trip day), plumber's switch, marks and fix. Not copied: its photo, layout, checkbox or words.
- Used in: overlay/showcase/src/principles/screens/78-detour-saved.jsx; journey entry "Rule 78's demo: a card you resize".

## 2026-11-12 · How design-system teams' tools decide a suggestion (found by us)
- What: the lint tools and docs of teams that run design systems, read for how they choose a fix: [ESLint's rules for fixes and suggestions](https://eslint.org/docs/latest/extend/custom-rules), [Atlassian's token rule](https://atlassian.design/components/eslint-plugin-design-system/ensure-design-token-usage/usage) and [token guidance](https://atlassian.design/foundations/tokens/design-tokens), [IBM Carbon's stylelint plugin](https://github.com/carbon-design-system/stylelint-plugin-carbon-tokens/blob/main/README.md), GitHub Primer's [stylelint plugins](https://github.com/primer/stylelint-config/blob/main/plugins/README.md), [colour usage](https://primer.style/product/getting-started/foundations/color-usage/) and [token names](https://primer.style/product/primitives/token-names), [Mozilla's spacing token rule](https://firefox-source-docs.mozilla.org/code-quality/lint/linters/stylelint-plugin-mozilla/rules/use-design-tokens/space.html), [Linode's token guide](https://linode.github.io/manager/development-guide/16-design-tokens.html), [Tailwind's ESLint plugin](https://github.com/francoismassart/eslint-plugin-tailwindcss/blob/master/docs/rules/no-unnecessary-arbitrary-value.md).
- Why: the owner: "there has to be some sort of industry practice and some sort of data by real engineers working on design system … this has to be the driving force."
- What it changed: nothing in code yet. It showed two of plumber's suggestion decisions go against practice (choosing one answer when several fit; choosing a colour by its value) and two have no source.
- Used in: docs/research/suggestion-sources.md; journey entry "The suggestion engine, checked against practice".

## 2026-11-12 · What a text style's role is, by the people who define them (found by us)
- What: [material-web's typography doc](https://github.com/material-components/material-web/blob/main/docs/theming/typography.md) (styles "are organized into roles that describe their purpose"), [MDN's HTML elements reference](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements) (what each tag says the text is), and Material's per-role wording read only second-hand (m3.material.io and Apple's typography page would not load).
- Why: to ground what plumber should read when it decides which text style a place is, after the owner's "there has to be a principle behind the suggestion".
- What it changed: nothing in code. It grounds the principle "a text style names a job; the size belongs to the job".
- Used in: docs/research/text-role-signals.md; journey entry "Text is folded by size alone".

## 2026-11-12 · Atlassian's radius tokens, named for jobs (found by us)
- What: [Atlassian Design System, Radius](https://atlassian.design/foundations/radius): each radius token is tied to a kind of element: "Supporting elements: labels, lozenges, timestamps, tags", "Interactive elements: buttons, inputs, text areas, selects, navigation items", "Containment elements: cards, in-page containers, floating UI".
- Why: to ground a radius decided by what the element is, after the owner's "there has to be a principle behind the suggestion".
- What it changed: plumber's new radius reading sorts elements into tag, control and card and gives each the theme's step for that job.
- Used in: overlay/src/radius.js; journey entry "Radius by job".

## 2026-11-12 · Control sizes as tokens, and one height per row (found by us)
- What: [Primer, size primitives](https://primer.style/product/primitives/size): one fixed height per control size (`--control-xsmall-size` 24px, small 28px, medium 32px, large 40px, xlarge 48px), read first-hand. Second-hand, from a search summary (the pages were not read; Nathan Curtis's "Size in Design Systems" returned an error): several systems' form-sizing guidance says controls in one row share a height.
- Why: the owner picked control sizes as the next primitive after text, spacing, colour, icons and corners.
- What it changed: plumber reads controls' heights and decides them against the project's spacing unit.
- Used in: overlay/src/control-size.js; journey entry "Control sizes".

## 2026-11-12 · Atlassian's elevation levels, named for what sits on them (found by us)
- What: [Atlassian Design System, Elevation](https://atlassian.design/foundations/elevation): raised is for cards; overlay "is reserved for a UI that sits over another UI": modals, dialogs, dropdown menus, floating toolbars; each level has its own shadow token.
- Why: to ground a shadow decided by what casts it, the next primitive after corners and control sizes.
- What it changed: plumber reads a shadow's caster as a card or something that floats, and gives it the theme's shadow for that.
- Used in: overlay/src/elevation.js; journey entry "Shadows by job".

## 2026-11-12 · Screenshot: labels printed over each other on crafting-ui's hero (shared by the owner)
- What: a screenshot of crafting-ui's home page in a narrow window with the pointer on the headline: the guide labels "cap height" and "x-height" overlap, and the readout "… Geist medium" runs straight into the hint "Grab a letter and pull…". Shared in chat; no file kept.
- Why: the owner's words: "can you see this overlap , how come plumber couldn't detect it ?"
- What it changed: plumber had no check for words meeting words. It has one now. It also showed that plumber only judges the state and width the page is in when read.
- Used in: overlay/src/craft-rules.js (craft/text-collision); e2e/craft-collision.test.mjs; journey entry "Words that run into other words".

## 2026-11-12 · Material 3 duration tokens; the Weber fraction for time intervals (found by us)
- What: [Material Design 3, easing and duration tokens](https://m3.material.io/styles/motion/easing-and-duration/tokens-specs): durations as named short, medium and long steps. Grondin, "From physical time to the first and second moments of psychological time", Psychological Bulletin 127(1), 2001 (and Getty 1975): people tell two time intervals apart only when they differ by about 5–20%.
- Why: to ground a timings pass: durations are a system's named decisions, and two within a fifth of each other are one speed to anyone watching.
- What it changed: the timings pass folds a hand-written duration into the named speed within a fifth, and leaves anything further.
- Used in: overlay/src/speeds.js; docs/briefs/pass-motion.md; journey entry "Timings: the eighth clean-up pass".

## 2026-11-12 · Material 3 interaction states: disabled at 38% (found by us)
- What: [Material Design 3, interaction states](https://m3.material.io/foundations/interaction/states): disabled content at 38% opacity; hover and pressed as state layers over the content colour.
- Why: to ground one disabled look for an app whose theme names none.
- What it changed: the disabled-look pass puts every disabled opacity on the theme's value or on 40% (Material's 38% on the nearest framework step).
- Used in: overlay/src/states.js; docs/briefs/pass-states.md; journey entry "The disabled look: the ninth clean-up pass".

Everything shared or found that shaped the work: what it is, why, what it changed, and where it was used.

| Date | What | Shared by | Why | What it changed / where used |
|---|---|---|---|---|
| 2026-11-05 | [aidenybai/bippy](https://github.com/aidenybai/bippy/) — the library React Plumber uses to read React's internals | the owner | "check it out and see if i can fork and utilise anything which will make react-fork even more powerful" | Researched; not forked. Its main branch's path cleanup is the useful part (`docs/research/bippy-branches.md`); led to "find the line" being fixed in our own locator (Chapter 1) |
| 2026-11-05 | [tailwindlabs/tailwindcss.com](https://github.com/tailwindlabs/tailwindcss.com) @ 7f92c22 | found by us | a real, mostly server-component Next 16 + Tailwind v4 app (source licensed for education only; no code committed) | locate bench corpus; README numbers (Chapter 1) |
| 2026-11-05 | [magicuidesign/magicui](https://github.com/magicuidesign/magicui) `apps/www` @ 37ce829 | found by us | a real Next 15 monorepo app full of library-drawn animation components | locate bench corpus; found the monorepo `components/` miss and Next's per-route cost (Chapter 1) |
| 2026-11-05 | [shadcn-ui/ui](https://github.com/shadcn-ui/ui) `apps/v4` @ 8a35366 | found by us | the largest real Next 16 UI surface | measured once on Turbopack; dropped after it used ~10 GB (Chapter 1) |
| 2026-11-05 | Debuggers and devtools (gdb/lldb line tables, Ghidra, source maps and Sentry debug IDs, Istanbul, React DevTools, LocatorJS) | found by us | patterns for mapping running code back to source | `docs/research/meta-tool-patterns.md`; the "Patterns we hold to" section of `docs/briefs/stamping-everywhere.md` |

Everything shared or found as a reference for React Plumber: what it is, why, what it changed, where it was used.

## 2026-11-10 · BoardUI's token spec pages · shared by the owner

- **What:** two documentation pages of the BoardUI component kit:
  [Color](https://www.boardui.com/components/color) and [Typography](https://www.boardui.com/components/typography).
- **Why they shared it:** "i like this kit part also please borrow this kind of spec". They wanted our design system
  written down the same way before any more work, so the language doesn't drift.
- **What the format is:** each page opens with "How the system works" (the layers, the naming rule, why parts only use
  the top layer), then a short card on theming with three numbered rules, then one section per role with a table of
  token, class, light value and dark value. Typography shows each style with its size and line height, what it is for,
  and a specimen per weight beside the class that sets it.
- **What it changed here:** the kit got spec pages in that shape, read from our own token file so they can't drift:
  `overlay/demo/kit-color.html` and `overlay/demo/kit-type.html`, with `overlay/demo/kit-tokens.js` doing the reading.
  Ours adds two things theirs doesn't have: what each hue *means* (the toy language's table) and a "what is still
  open" list at the end of each page.
- **Where it was used:** journey, Chapter 3.

## 2026-11-10 · The burst when a fix lands · found by us (the owner pointed at it)

- **What:** the pieces that fly out of the fix panel when a write lands (`overlay/src/fixpanel.js`, `#burst`): a hatched
  green square, purple stripes, an orange dotted circle.
- **Why:** the owner, on the first grey icon proposals: "i wanted colorfull you already created few good ones with
  different colors and solid like for marging padding spacing the ones which appears when we apply the fixes".
- **What it changed here:** it became the source of the visual language (`docs/design/visual-language.md`) and of the
  toy icon set (`overlay/demo/toys.js`).

## 2026-11-10 · Bricolage Grotesque and Instrument Sans · found by us

- **What:** two open typefaces from Google Fonts: [Bricolage Grotesque](https://fonts.google.com/specimen/Bricolage+Grotesque)
  and [Instrument Sans](https://fonts.google.com/specimen/Instrument+Sans).
- **Why:** the owner, on the raised key with rounded lettering: "isn't these like overused to hell and like look like
  just every other playful product. we don't have any unique identity here similar to what we have in terms of our
  icons." Three candidates were put side by side on the design site's identity page.
- **What it changed here:** tried across the whole site, then made heavier, then kept ("Keep Bricolage"). Fredoka and
  Nunito are gone from the site.
- **Where it was used:** `web/app/layout.jsx`; journey, Chapter 3, entry 9.

## 2026-11-10 · A drag slider with a rolling number · shared by the owner

- **What:** a short clip of a pill slider ("2 days" … "7 days"): a dark fill stretches as you drag, the number in it
  rolls with a blur as it changes, the drag keeps working with the pointer well below the control, and the fill
  gives a little past the end. `~/Downloads/twitter_media_harvest/nitishkmrk-2119695845679665608-01.mp4`
  (https://x.com/nitishkmrk/status/2119695845679665608).
- **Why they shared it:** "the drag control should allow me to drag all over, and the drag should feel like an
  interface in itself, it should give me feedback and change values like a slider." Then: keep the dropdown, but
  dragging gets "a drag mode", "going across the value in a vertical manner... rolling updates in the field... going
  up and down across the options".
- **What it changed here:** the token picker's value became a reel: press and drag anywhere, the options roll past
  in the field with a blur at speed, neighbours open above and below, it gives past either end and settles on
  release. Journey, Chapter 3, entry 11.

## 2026-11-10 · BoardUI colour spec (shared by the owner)
- **What:** https://www.boardui.com/components/color: a two-tier colour system (primitives, then semantic tokens named
  `--color-<group>-<role>-<state>`), tables of Token / class / Light / Dark per group (Foreground, Text, Background,
  Border, Graphs, State).
- **Why shared:** "can we write our color spec similar to … it would be better if we state all possible state tokens
  like background and what not".
- **What it changed:** our token file gained a role-and-state tier (`--pl-text-*`, `--pl-icon-*`, `--pl-bg-*`,
  `--pl-border-*`, `--pl-action-*`, `--pl-done-*`, `--pl-danger-*`, `--pl-quiet-*`, `--pl-state-*`, `--pl-mark-*`), and
  the Colour page shows it as Token / What it is for / Light / Dark tables above the palette. Journey chapter 21.

## 2026-11-13 · transitions.dev (shared by the owner, by name)
- **What:** https://transitions.dev, Jakub Antalik's library of crafted UI transitions (CSS/React snippets, a CLI, a skill).
- **Why the owner shared it:** "make the DOM thing guardrails appear transition in and transition out slowly ... use transition.dev library".
- **What it changed:** the homepage examples' marks use its Panel reveal recipe (fade, cross-blur, a small rise, ease 0.22 1 0.36 1) and its Number subtle change idea, their tokens slowed (in 900ms, out 1000ms); copied as snippets, nothing installed. Used in homepage/src/sections/insights.css (the --t-* tokens). Journey: chapter 25+, "slow on purpose".

## 2026-11-13 · "Abstract warm orange orb on blue gradient background" by mymind on Unsplash (found by us, at the owner's ask)
- **What:** https://unsplash.com/photos/XUlsF9LYeVk, a free photo under the Unsplash License, hotlinked from images.unsplash.com as Unsplash asks.
- **Why:** the owner: "use image from Unsplash to have like a good abstract art ... to really sell the illusion of the card".
- **Where used:** the album example's cover ("Low Tide"), homepage/src/sections/insights.css.

## 2026-11-13 · Four more Unsplash photos for the homepage examples (found by us, at the owner's ask)
All free under the Unsplash License, hotlinked from images.unsplash.com as Unsplash asks; used in homepage/src/sections/insights.css.
- **A lake among green mountains:** https://unsplash.com/photos/z_f2JrBRbOg, the optical-centre card's video still.
- **A white building with blue glass:** https://images.unsplash.com/photo-1523274158540-2aa98c15ec26, the widow card's news photo.
- **A table with a pink cake and macarons:** https://unsplash.com/photos/7wqE3mKvkm0, the coloured surface under the tinted-shadow card.
- **A white vase on a white table:** https://unsplash.com/photos/aFvxASlms2A, the pale photo in the inner-outline card.
- **Why:** the owner: "use image from Unsplash ... to really sell the illusion of the card".


## 2026-11-13 · Apple's iPhone Duo page, "Get the highlights" carousel (shared by the owner, a screenshot)
- **What:** https://www.apple.com/in/iphone-duo/, the highlights carousel: one large card at a time, a two-line headline above a big visual, the next card peeking from the right, a pill of dots under it (the current one a progress bar) and a play/pause button; it advances on its own.
- **Why shared:** "I still don't like them, can we make them like a carousel like this?" (about the homepage's nine examples in a bento grid).
- **What it changed:** the examples became that carousel (journey, "the examples as a carousel"); homepage/src/sections/Insights.jsx and insights.css.

## 2026-11-13 · Modern Web Guidance, the source repo (shared by the owner)
- What: [GoogleChrome/modern-web-guidance-src](https://github.com/GoogleChrome/modern-web-guidance-src): guides for coding agents on what the web platform now does natively, each tied to browser-support (Baseline) data; a scanner that finds legacy patterns in source; stewarded, by its README, by the Chrome, Edge, Firefox and MDN teams. Apache-2.0.
- Why: the owner's words: "please plan on architecture level how can we bring these things into plumber".
- What it changed: a design for a third way plumber looks, beside drift and craft: "you built by hand what the browser now gives you". Their guides are the ground, their Baseline data gates every suggestion that uses a modern feature (existing craft suggestions too), and plumber checks their source hits against the running page. Nothing built yet.
- Used in: docs/briefs/platform-guidance-lld.md; journey entry "A third way of looking: what the browser does now".
- Shared again 2026-11-13, as the answer to "where are you bringing these rules from?": "i hope they are coming from here". It is now the source of every rule in plumber's new packs: the published package (modern-web-guidance 1.0.0) read for the accessibility pack, whose first rule cites its accessibility guide section by section (docs/briefs/rule-packs.md, journey entry "Kinds of rule as packs; the first one from Chrome's guides").

- **2026-11-13 · maybepratikk, bold-on-hover tabs video** (~/Downloads/twitter_media_harvest/maybepratikk-2121151672756138484-01.mp4) · *shared by the owner*.
  Why: "our showcase is being rushed … we don't show the problem very well, we rush the fix and don't have good payoff … understand the demo delivery from there how to showcase a rule fix and please bring it."
  What it changed: the stage's storyboard v2 in docs/craft/stage-brief.md: the fault seen live first, measured with the gesture repeated and the cause in words, the fix's working drawn, then the same gesture on every instance reading zero.

## 2026-11-14 · tla-ts, a TLA+ model checker in TypeScript (shared by the owner)
- What: [aidenybai/tla-ts](https://github.com/aidenybai/tla-ts) (MIT): runs TLA+ specs and checks invariants over every reachable state, in Node or the browser; also compiles a small subset of TypeScript (variables as state, exported functions as actions, boolean functions as invariants) to a spec and checks it. Read: its README only.
- Why: shared while the checks' correctness was being measured. The owner's words: "whether this package can be used for enforcing correctness accuracy and truthfulness in the rules across the rules and in the system".
- What we took from it (ours, not a copy): a model checker proves things about a model with a small state space. In plumber that is the state logic: two processes writing the ledger, two Applies at once, the kept analysis and its start-up check, one verdict per element. It cannot say whether a check is true of a real page: the checks read a real browser's layout, which no model holds. For the checks, the same idea is applied to the real code instead: every small combination generated and the properties checked (asked by kind equals asked everywhere; a near miss is quiet; taking a check's advice silences it and wakes no other).
- Used in: journey entries "Are the checks right, and does the engine keep what they find?" and "The lock, put to a model checker"; specs/lock/ holds the two models. First run found a way for two processes to hold the ledger's lock at once.


## 2026-11-15 · Lovable's sidebar redesign, marked up by a critic (shared by the owner)
- What: a screenshot of Lovable's "Nobody likes a messy sidebar" post (before and after of their sidebar) with a designer's red notes on the "After": 1. uneven side padding (the rows sit closer to the right edge than the left); 2. the left edge gets messy because the project icons are bigger and placed differently from the other icons; 3. "Projects" and "See all projects" look like the same destination, and "See all projects" is the only clickable thing in light text, so it reads as a section heading. Image: docs/references-media/2026-11-15-lovable-sidebar-critique.webp.
- Why: the owner's words: "how can i add this kind of taste judgement in plumber ?"
- What it changed: nothing built yet. The reading: all three notes are one kind of judgement plumber has little of today, "a group that should agree, and one member that doesn't" (the rows of one list, the clickable things of one panel), where today's craft checks mostly judge one element against a number. Proposed: a group-agreement way of looking with four checks (even side insets, one text edge and one icon slot per list, one look per role, two doors to one place).
- Used in: not yet.

## 2026-11-15 · Chris Frantz on GitHub's new pull-request page, with guides drawn (shared by the owner)
- What: a post by @frantzfries (2026-11-12): "new GitHub PR ui is stressing me out, nothing is aligned to anything". The screenshot has thin blue vertical guides drawn through the page's top bar, the review toolbar, the row under it and the side column: about seven guides, most touched by one thing only, several a few pixels apart. Image: docs/references-media/2026-11-15-github-pr-guides.png.
- Why: the owner's words: "one more post for example", after asking whether plumber should have "a concept of guardrails to see the alignment vertically about different things" and "how a ux expert think about these things, what is the tacit knowledge he applies".
- What it changed: nothing built yet. With the Lovable sidebar critique above, it is the second case for guides as the first piece of plumber's picture of a page. What this one adds: the lines that matter run across separate bars and regions, not inside one list; right edges count as much as left ones; and the verdict for a whole screen can be read from the guides alone (many guides, each with one member, close together).
- Used in: not yet.

## 2026-11-15 · Karri Saarinen on rhythm, with Linear's sidebar and its guides (shared by the owner)
- What: a reply by @karrisaarinen (Linear's co-founder, 2026-11-08), read only as far as the screenshot shows (it is cut at "Show more"): "there should be vertical/horizontal rhythm. Either be left-right positioning, or centering. So first top bar should be aligned or vertically centered with the traffic lights. the left side panel should have padding and either left icons aligned or centered". Below it, Linear's sidebar with four red dashed vertical guides: the window buttons, the row icons and the section headings start on one line, the labels on the next, the trailing things (search, compose, the count) end on one at the right. Image: docs/references-media/2026-11-15-karri-linear-sidebar-guides.png.
- Why: the owner's words: "one more", the third example for guides.
- What it changed: nothing built yet. It is the good case beside the two bad ones (Lovable's sidebar, GitHub's pull-request page), and a practitioner's own statement of the principle, so a first source for it. What it adds: a thing may relate to a guide in two ways, its edge on it or its centre on it, and a screen picks one; guides run both ways (the top bar is centred on the window buttons' row); a nested level gets its own guide, one step in.
- Used in: not yet.

## 2026-11-15 · The replies under the three alignment posts (found by us, at the owner's ask)
- What: about 260 replies read under Karri Saarinen's critique of a vibe-coded app (https://x.com/karrisaarinen/status/2119319835759046847, with his full follow-up and his own redraw), Chris Frantz's GitHub post (https://x.com/frantzfries/status/2120585982185799935) and Lovable's sidebar post (https://x.com/Lovable/status/2120579105683026214).
- Why: the owner's words: "read through the discourse and understand what people needs and how they think about it".
- What it changed: six needs, written up with the quotes behind each in docs/research/alignment-discourse.md: people feel misalignment before they can name it and the drawn lines name it; they want it found for them and fixed by their agent; the fault sits between parts that are each fine; the public now reads misalignment as the mark of AI-written UI; a guide must be defensible (why these things relate, other window widths, things anchored on purpose); alignment is the way in to deeper complaints about purpose and duplication. Saarinen's full post also names Apple's Human Interface Guidelines as his source.
- Used in: docs/research/alignment-discourse.md.

## 2026-11-15 · lintapple, a UI linter for rendered pages (found by us in the replies, then shared by the owner)
- What: [gholtzap/lintapple](https://github.com/gholtzap/lintapple) (MIT, 600 stars, first commit 2026-10-07): "It should be impossible for AI to make a bad UI." A command and a Playwright helper that open a running page and check it against a fixed policy file. Recommended in a reply under Karri Saarinen's critique (69 likes). Read: its README, its list of 31 rules, its default policy, its instructions for agents, and its source: the page checker, the visibility, report, entry and accessibility files in full; the interaction file in part; the menu-and-tabs, tooltip-scan and SVG-contrast files only skimmed. Not installed, not run, at the owner's word ("no dont run read the source code"). What plumber lacks beside it is listed in docs/backlog.md under "Seeing a screen whole".
- Why: the owner's words: "you can see what does lint tool does is it better than plumber in any way and we can bring any of such capabilities". The owner then sent its link directly (after first pasting an unrelated skills repository by mistake).
- What we took from it (ours, not a copy): it is the linter plumber says it is not: fixed numbers in a policy file (8px minimum gaps, a list of allowed text sizes), and its alignment check only works on groups a person has marked by hand in the markup, so it would not have found any of the three screens above. Plumber's own headless run already reads a page at desktop and phone size, in dark, across a sweep of widths and under recorded gestures, and has a command with output for agents, so those are not gaps. Where lintapple is ahead, from a skim of plumber's side: named states reached by a written plan (click this, type that, then check the screen that results, such as an open dialog or an error); keyboard behaviour (a tooltip opens on focus and closes on Escape, a dialog holds focus and gives it back, tabs and menus answer the arrow keys); what it could not measure is counted and listed apart from what passed, everywhere; one problem seen at several sizes and states is reported once with the places it occurred; and a short contract for coding agents (run it on every changed screen, never loosen the policy to pass).
- Used in: not yet.

## 2026-11-18 · A frontend CI under two minutes (shared by the owner)
- What: a post the owner pasted, no link: a team's frontend CI cut to under 2 minutes by moving tsc to bun check,
  oxlint with every rule on, shards filled by recorded test time, PRs running only the tests the diff can reach, and
  lint, typecheck, build and tests running in parallel.
- Why: the owner's words: "can we expedite our vm agent test suite as well ? also do you run all tests again and
  again as well ?" Asked while the full suite was running on vm-agent (215 files, about 35 minutes).
- What it changes for us: our runner already runs files side by side inside a core and memory budget, but it orders
  them by cost tier, not recorded time, builds before testing instead of alongside, and runs every file every time.
  The two that would matter most here: running only the tests a change can reach, and scheduling by recorded time.
- Used in: proposed, not built (docs/backlog.md).
## 2026-11-15 · "Three ways to break a screen before your users do" (shared by the owner)
- What: a short post, pasted as text without its author or link: double the length of every label; turn the system text size all the way up; make the main action fail.
- Why: the owner's words: "Where can we adapt this system in plumber and what's the most intuitive ux to bring this".
- What it changed: nothing built yet. The first toy, Longer words, is built (Alt+S); the rest are written up in docs/backlog.md under "Breaking a screen on purpose".
- Used in: overlay/src/breakit.js; journey entry "Breaking the screen on purpose: longer words".
- **2026-11-13 · A type-design construction view ("Aero")** (docs/design/refs/construction-view-aero.png) · *shared by the owner*.
  Why: "one polish add this kind of effect to p". The glyphs drawn as a type designer sees them: a hairline outline,
  every on-curve point a small black square, the curve handles as lines ending in dots, a fine vertical hatch for the
  fill, and the metric lines (cap height, baseline, side bearings) running edge to edge.
  What it changed: React Plumber's P gets a construction view (docs/design/comps/logo-construct.html), the mark drawn
  the way plumber sees a page: by its points, edges and guides.

## 2026-11-15 · declauding v0.13.0, a skill that takes the LLM tics out of prose (shared by the owner)

- **What:** https://github.com/oaustegard/claude-skills/releases/tag/declauding-v0.13.0, by oaustegard. It lists the constructions that mark prose as model-written (staged reveals, verdict headers, aphoristic closers, "it's not X, it's Y", forced triads, noun stacks) and rewrites them as plain prose. It comes with a linter and a diff that checks no claim was lost.
- **Why the owner shared it:** after the film words read like a robot ("fills 78.5% of its box"): "fucking use this for anytime you are asked to write".
- **What it changed:** it is installed globally (~/.claude/skills/declauding, without its stop hook, which needs subagents), and ~/.claude/CLAUDE.md now says every written piece goes through it, film scripts and on-screen words included.
## 2026-11-18 · landmines, lint rules against AI-written test shortcuts (shared by the owner)
- What: [interfere-inc/landmines](https://github.com/interfere-inc/landmines) (MIT, by Interfere): ten rules for the
  oxlint linter aimed at code written by coding agents. Five are about tests (no mocks or stubs, no fixed sleeps, no
  retries or raised time limits, no polling a spy, strict network mocking), one bans prose comments, three are about
  where tests live and what they are called, and one bans written return types. Installed with npm into a scratch
  folder (oxlint 1.81.0 and the package at its published 0.0.0; the repository says 0.1.0), nothing added to the
  project, and run on the roast branch at 022a5b5b.
- Why: the owner's words: "install this and see what trash we have".
- What it found: 12,068 findings over 1,016 files in 3 seconds. Almost all is a clash of house style, not trash:
  10,183 are comments (prose explaining why; a grep found no commented-out code) and 1,416 are written return types
  in the engine. 415 are per-test time limits in 144 end-to-end files; Node's test runner has no limit by default,
  so these are caps against a hung browser, not raised limits, though 32 tests allow ten minutes. The useful part is
  small: 45 fixed sleeps in end-to-end tests (about ten are waits with no signal behind them, such as sleeping 2.2
  seconds because the overlay keeps an index for two), a hand-written retry loop in five clean-up tests that swallows
  navigation errors up to four times, and one real fake (a test replaces `fs.watch`). Full sorting in the journey entry "landmines and anti-slop on our code".
- Used in: journey entry "landmines and anti-slop on our code". Nothing fixed yet.

## 2026-11-18 · anti-slop, lint rules against weak TypeScript evidence (shared by the owner)
- What: [dmmulroy/anti-slop](https://github.com/dmmulroy/anti-slop) (MIT, by Dillon Mulroy, read at 13909c9):
  eighteen oxlint rules plus five for the Effect library, which plumber does not use. They reject types that claim
  more than the code knows (`as unknown as X`, `unknown` in and out of functions, open `Record<string, unknown>`),
  `typeof` checks in place of parsing at the edge, mocked modules, filter-then-map, and missing blank lines. It ships
  no npm package and asks to be copied into the project; we did not copy it. We cloned it into a scratch folder,
  installed oxlint 1.81.0 and its plugin API beside it, and pointed oxlint at the clone, with the README's rule list.
- Why: the owner's words: "also this as well", after landmines.
- What it found: 26,214 findings over 1,016 files in 3 seconds. 23,528 are blank-line spacing, which conflicts with
  our dense one-line style. Then 828 type assertions without a written reason, 596 `typeof` checks, 468 conditional
  `{}` spreads (our usual way to leave out an optional field), 181 names containing "shape". The real part: 75
  double casts through `unknown` in 37 engine files, most of them to read a syntax tree node as an open record;
  one passes `undefined` as a whole project report (guarded at runtime, but the type lies); 28 functions that return
  `unknown`; 3 lists rebuilt by spreading inside a loop. Sorted in the same journey entry.
- Used in: journey entry "landmines and anti-slop on our code". Nothing fixed yet.

## 2026-11-19 · unslop-ui, rules for the marks of a generated interface (shared by the owner)
- What: [felipebasurto/unslop-ui](https://github.com/felipebasurto/unslop-ui) (MIT, by Felipe Basurto, read at main
  on 2026-11-19): an agent skill with 20 rules (U1 to U20) for cutting generated-looking copy and decoration, a
  regex counter over source files, and eval fixtures with expected answers. It carries the pstack unslop writing rules
  (Lauren Tan, MIT).
- Why: the owner asked whether its checks could move into plumber deterministically, and whether a model could take
  the cases that need reading.
- What it changed: plumber's `tells` pack, 17 rules read off the drawn page, with its real-state test applied to the
  source line ([journey](journey.md#tells-marks-of-a-generated-screen-read-off-the-page-2026-11-19)). Its example
  screens became `bench/tells/App.jsx`. Nothing of its text was copied.

## 2026-11-19 · local-evidence, the owner's model service on vm-agent (pointed at by the owner)
- What: a FastAPI server in web-absorb (`~/projects/web-absorb/infra/local-evidence/app.py` on vm-agent, version
  1.2.0), on the private docker network at port 8080. `/embed` returns all-MiniLM-L6-v2 vectors (384 numbers, unit
  length) for up to 32 texts. `/evidence` tags text with GLiNER2 small (fastino/gliner2.5-small-v1) against a fixed
  list of page labels (navigation, advertisement, signup and others).
- Why: the owner said a model endpoint was already on vm-agent, to use for the tells that need reading.
- What it changed: the subtitle check in the tells pack scores heading and subtitle pairs with `/embed`
  ([journey](journey.md#subtitles-that-repeat-the-heading-a-model-on-vm-agent-judges-them-2026-11-19)).

## 2026-11-20 · Dead Cells, procedural levels from authored rooms (shared by the owner)
- What: the game Dead Cells (Motion Twin), named by the owner in words; its levels are hand-made rooms arranged by a
  generator to fill a hand-made graph of what a level must hold.
- Why: "like how in games they create procedural stages like dead cells", for a generator that shows one card many
  ways with a reason behind each.
- What it changed: the organism generator brief is built on the same split: authored specimens, a job graph, and a
  generator that only arranges them under rules from a seed
  ([brief](briefs/organism-generator.md), [journey](journey.md#36-an-organism-generator-that-borrows-taste-and-draws-in-ours-2026-11-20-a-brief)).

## 2026-11-20 · Picbreeder, choosing to steer generation (found by us)
- What: Picbreeder (Secretan, Stanley and others), where people breed images by picking the ones they like.
- Why: a model for how the owner's keep and never picks should steer the generator over time.
- What it changed: the keep and never weights in the organism generator brief. Nothing built.

## 2026-11-20 · beui.dev, uiarc.dev and bencho.dev, component sites to learn taste from (shared by the owner)
- What: [beui.dev](https://beui.dev/), [uiarc.dev](https://uiarc.dev/) and [bencho.dev](https://bencho.dev/), three component sites
  the owner pointed at while the first pricing-card specimens were being collected.
- Why: the owner's words: "you could look into" and "few more suggestions", as sources for the organism generator's
  shelf of references.
- What it changed: all three are mostly animated and interaction components (beUI: "Animated components for React
  and React Native", MIT; Bencho: "micro-interactions"), so they belong to the later motion brief. Their own pricing
  pages gave two of the first five specimens (Arc's lifetime and Free cards, Bencho's Forever card)
  ([journey](journey.md#37-five-real-pricing-cards-written-down-as-specimens-2026-11-20-organism-generator-layer-1)).

## 2026-11-20 · Linear and Supabase pricing pages (found by us)
- What: [linear.app/pricing](https://linear.app/pricing) (Basic plan) and [supabase.com/pricing](https://supabase.com/pricing)
  (Pro plan), read on 2026-11-20 at 1280×900.
- Why: two pricing cards with structures unlike the others: a name-led card with no box, and a card that puts its
  button before its price.
- What it changed: two of the first five specimens (`generator/specimens/pricing-card/`).

## 2026-11-20 · Interface Craft's design critique (asked for by the owner)
- **What:** the Design Critique method in the interface-craft skill (Josh Puckett), `~/.claude/skills/interface-craft/design-critique.md`.
- **Why:** the owner asked for it on Blueprint's open UX calls ("please ask /interface-craft about the ux thing").
- **What it changed:** its read put one count first: the bar counted places (197) while Fix stepped through fixes (49), so the number could not be worked through and did not drop. The owner chose its ranked list: count fixes, roll the count as fixes land, room under the page for the bar, a Space hint at the moment a click lands on a note. Used in [the fifth batch](journey.md#the-fifth-batch-one-count-room-for-the-bar-2026-11-20).

## 2026-11-20 · libraries.dev effects, by Jakub Antalik (shared by the owner)
- **What:** [libraries.dev/metal](https://libraries.dev/metal) and its siblings: Metal (liquid chrome on buttons, icons,
  text; a cursor that bends it; reflections on neighbours), Border beam (a glow riding the border, rotate or pulse),
  Gooey (pieces that merge like goo and morph like jelly, text stays crisp), Distortion waves (a wave that carries one
  screen into the next from the touched button), Thinking orbs (nine waiting states), Image FX (a pixel mosaic that
  dissolves into the result), Magnetic UI (a phone's magnetometer as input). All on npm under MIT: `metal-fx`,
  `border-beam`, `liquid-gooey`, `distortion-waves`, `thinking-orbs`, `img-fx`.
- **Why:** the owner: "we can also inherit a lot of primitives which we can apply to a different buttons from here …
  metal, distortion, magnetic ui, gooey, border beam … applied and composed in variety of ways and can also be used
  individually but again the taste lies where you put it with what motion and all".
- **What it changed:** the recommendations get effects as primitives with a meaning each (a material, an edge, a
  response, a hand-off, a wait), composed by rules of where they belong: [docs/briefs/effect-primitives.md](briefs/effect-primitives.md).

## 2026-11-20 · Design slop indicators (shared by the owner)
- **What:** the owner's own list of marks on generated pages: tags, italicized words, Instrument Serif and negative
  kerning, over-the-top detailed UI, dividers, many colour shades and opacities, containers with borders, diagrams
  (the more detailed, the worse), code breadcrumbs, section numbering, all caps on subtitles, eyebrows.
- **Why:** "this a list of ai slop item i found"; then "see if we have them anywhere or we can put them in anti ai slop".
- **What it changed:** three were already checked (eyebrows, section numbering, flavour badges); eleven new
  Anti-slop checks cover the rest, with this list as their source. Used in
  [entry 56](journey.md#56-the-owners-slop-list-becomes-eleven-anti-slop-checks-2026-11-20).

## 2026-11-22 · "Lollipop", and Apple's launch videos (shared by the owner, in words)
- What: two styles named for React Plumber's showcase and launch video: "visually lollipop", and "apple launch videos
  level". No link or particular film was given.
- Why: "this is going to be our launch video , dont act fucking cheap".
- What it changed: "lollipop" was read as flat candy grounds with toys, and that draft was rejected ("ugly yellow",
  "most basic pipe"). Apple's level is the bar for the next direction, which is not chosen yet.
- Used in: [journey entry 76](journey.md#76-the-launch-videos-first-draft-is-rejected-2026-11-22).

## 2026-11-22 · Remotion and Motion on vm-agent (shared by the owner, in words)
- What: "react-motion on my vm-agent", taken to mean [Remotion](https://www.remotion.dev) with React, which is
  installed there along with [Motion](https://motion.dev).
- Why: "you dont need blender just use react-motion on my vm-agent".
- What it changed: the launch video's shots are React components drawn by Remotion on vm-agent. Blender and the path
  tracer are not used.
- Used in: [journey entry 78](journey.md#78-three-style-frames-for-the-launch-clip-in-react-2026-11-22).

## 2026-11-22 · The caret screenshot and the "Failed to fetch" error (shared by the owner)
- What: a screenshot of the hero paragraph being edited with the caret on the wrong letter, and Next's copied error
  ("TypeError: Failed to fetch", through a browser extension's wrapped fetch).
- Why: "there is a bug where the cursor is deleting the character next to it"; "i dont want these things breaking the
  app again".
- What it changed: words are edited on the page's own text, and the overlay no longer uses the page's fetch.
- Used in: [journey entry 81](journey.md#81-plumbers-failures-became-the-apps-errors-2026-11-22).
- 2026-11-22 · [Vijay Singh on X (@dprophecyguy)](https://x.com/dprophecyguy) · shared by the owner ("add link to my X and account created by something like that"); handle read from their GitHub profile · used in the site's footer (journey 82)
- 2026-11-22 · a screenshot of a header's pills (Install package, GitHub 19, X, LinkedIn; the site isn't named) · shared by the owner: "add similar style on top and add a proper icon for dark and light mode icons" · used for the site's top bar (journey 84)
- 2026-11-22 · [Simple Icons](https://simpleicons.org) (CC0) and [Phosphor Icons](https://phosphoricons.com) (MIT) · found by us, for the GitHub, X and LinkedIn marks in that bar (journey 84)

## 2026-11-23 · Emil Kowalski on primitives and roles (shared by the owner)
- What: a post on X by Emil Kowalski (@emilkowalski): tokens in two layers, raw primitives (`sand.1000`) under
  role tokens (`content-tertiary`, pointing at a different primitive in dark mode), so people and agents pick by
  job and themes switch without `dark:` on every element.
- Why: "see if we can adapt something meaningful in our platform".
- What it changed: plumber already writes systems this way (the colour system's primitives and roles). It added
  four gaps to the backlog's colour clean-up: `dark:` pairs not offered as role tokens, raw ramp steps not flagged,
  tokens used against their job not flagged, and two craft suggestions that write `dark:` themselves.
- Used in: backlog, Clean-up: colour.

## 2026-11-25 · Aiden Bai's dashboard demo video (shared by the owner)
- What: a 14-second screen video posted on X by Aiden Bai (@aidenybai),
  `~/Downloads/twitter_media_harvest/aidenybai-2029603067927351506-01.mp4`. A dark dashboard; the pointer picks an
  element, a small popup names it (`CardTitle.div`), a request is typed ("fix formatting", "add a background", "fix
  spelling") and sent. Frame sheet: `docs/films/launch-03-draft/reference-sheet.jpg` (local).
- Why: "i like how we are moving the camera but i think we can learn a bit more by a video i just downloaded about
  how to showcase the subject to the face and not really having to explain itself".
- What we read from it: the camera stays in close-up, the element and the tool's own popup filling most of the frame,
  and drifts after the pointer; it never cuts, it glides from one element to the next; nothing is drawn over the
  product and there are no captions, because the words typed into the tool say what is happening; three examples of
  the same gesture, about four seconds each; one pull-back at the end shows the whole page.
- Used in: the launch film's script and shot plan (journey entry 94).

## 2026-11-26 · gokhan's CSS tips on X (shared by the owner)
- What: the "CSS tip" posts by gokhan ([@gkurttech](https://x.com/gkurttech)), a near-daily series since 2026-10-31
  with a few older ones. 25 tips collected from a search of his posts for "css".
- Why: "search this profiless css tip it has a lot of them, first collect them , then see how many we already have
  and then how many we can add to our engine".
- What we read from it: 3 tips plumber already checks, 2 it checks in part, 5 that can become 6 new checks (snapping
  rows, scroll areas that drag the page behind them, native controls left in the browser's blue), and 15 that show
  how to build an effect and leave nothing to find.
- Used in: `docs/research/gkurt-css-tips.md`. No check built yet.

## 2026-11-26 · Pratik's UI tips on X (shared by the owner)
- What: posts by Pratik ([@maybepratikk](https://x.com/maybepratikk)), a product designer; his "small UI thing" posts
  of November 2026, most with a short before-and-after video.
- Why: "use this profile this time", for the harvest skill's first run; then "lets pick next rules from next harvest".
- What we read from it: eight tips. Five plumber already checks (icon-side padding, bold on hover, the submenu's safe
  triangle, tabular numbers, nested radius), one in part (a list that scrolls the page behind it), two new (dead
  strips between menu rows, a tooltip cut off by the screen).
- Used in: `docs/research/harvests/maybepratikk/tips.md`; the checks `craft/row-dead-zone`, `craft/tooltip-cut` and
  the widened `craft/scroll-chain`.

## 2026-11-26 · CSS Protips (shared by the owner)
- What: [allthingssmitty/css-protips](https://github.com/allthingssmitty/css-protips), Matt Smith's list of 34 CSS
  tips (CC0).
- Why: "no stop lets pick these ones up now", with the link: the next source of rules after gokhan's and Pratik's.
- What we read from it: nine faults plumber could check today (a broken image, an empty box that still draws, a link
  that looks like its sentence, a divider under the last row, a full-width box that sticks out, a soft icon, words
  drawn by CSS, text sized by the window alone, blank lines as spacing); nine it already checks; two where plumber's
  own check disagrees with the tip.
- Used in: `docs/research/harvests/css-protips/tips.md`. Nothing built yet.

## 2026-11-26 · Layr's reference on perception and visual hierarchy (shared by the owner)
- What: [layr.design/reference/perception-visual-hierarchy](https://layr.design/reference/perception-visual-hierarchy),
  one chapter of an open design reference written for people and for AI agents. It holds eight laws (aesthetic-usability,
  common region, proximity, Prägnanz, similarity, uniform connectedness, selective attention, Von Restorff), each with
  five signals to look for and a note on when not to apply it. It is a secondary source: each law page cites only
  the matching Laws of UX page, which cites Wikipedia and blog posts.
- Why: "go through these and see how our new engine approach would be able to model these rules and laws", asked
  while we were deciding how plumber could judge the shape of a page and not single values.
- What we read from it: its main idea is to compare what the page looks like it means with what the product means.
  That gives five pairs to check: near against belongs-to, enclosed against scope, alike against same role, linked
  against related, loud against important. Of its 40 signals, by our reading and with nothing run, 22 could be judged
  from the drawn page and the code, 15 need a reading plumber lacks today (what a thing is for, or where a connecting
  line starts and ends), and 3 need an understanding of the product.
- What is theirs and what is ours: theirs is the comparison and the "do not over-apply" notes, which say where each
  law stops holding. Ours is measuring the page and writing the fix; Layr gives an agent words to review by.
- Used in: `docs/research/perception-sources.md`, where the research behind the eight laws was read the same day.
  Nothing built yet.

## 2026-11-26 · Research behind the perception laws (found by us)
- What: Wagemans and others (2012), "A Century of Gestalt Psychology in Visual Perception", parts
  [I](https://pmc.ncbi.nlm.nih.gov/articles/PMC3482144/) and [II](https://pmc.ncbi.nlm.nih.gov/articles/PMC3728284/);
  Wolfe and Horowitz (2017), ["Five Factors that Guide Attention in Visual Search"](https://pmc.ncbi.nlm.nih.gov/articles/PMC9879335/);
  Hunt (1995), ["What von Restorff really did"](https://link.springer.com/article/10.3758/BF03214414), abstract only.
- Why: the owner, about Layr's sources: "you can read the references i want worlds best design sense". Layr's
  sources held no measurements, so we read the research reviews.
- What we read from it: nearness has a measured law that depends on a ratio of distances; cues for grouping add up;
  regularity can be counted; salience has two rules. One law is misnamed on Layr and Laws of UX.
- Used in: `docs/research/perception-sources.md`. Nothing built yet.

## 2026-11-26 · Cal.com, as a well-designed app to judge (shared by the owner)
- What: [calcom/cal.com](https://github.com/calcom/cal.com), the open-source scheduling app. A throwaway copy runs on
  the test server, seeded with demo data, started by another session to score plumber on it.
- Why: "make it from good apps knows for their design i've running cal.com in parallel in other agent see if it can
  help you out". The judged set should come from apps known for good design.
- What it changed: the judged set's main set is now cal.com (seven screens), not our own crafting-ui.
- Used in: `bench/judged/sets/calcom`; [journey entry 151](journey.md#151-a-judged-set-real-screens-marked-by-a-person-2026-11-26).

## 2026-11-26 · Rauno Freiberg's portfolio reviews (shared by the owner)
- What: [the thread](https://x.com/raunofreiberg/status/2112202758048669799) of 2026-10-19 where Rauno Freiberg asked
  for portfolios and answered 40 of them, in 47 replies, some with his own screenshots and screen recordings.
- Why: "i have one more data point for same thing ... it has much more better data point", about the judged set.
  Then: "ingest this data carefully every point has to be understood with detail use image and even opn the
  portfolios ... understand his intuition and how he has figured things out and then bring those intuition here
  whether they belong to high category shape like this or implementation level as craft rules", and "annotate the
  original portfolio screenshot with the feedback rauno has given".
- What we read from it: an expert's unprompted look at 40 real sites, which is what the judged set is for. The web
  archive holds many of the sites as they were that week, so a review can be read against the page he saw, and
  against today's page where the owner fixed it.
- Used in: `docs/research/harvests/raunofreiberg-portfolio-reviews/`: `reviews.json` (all 40 reviews, 120 points),
  `intuitions.md` (his intuitions sorted by kind), and `build.mjs`, which draws each review pinned on its page. His
  words and the screenshots stay in that folder's `local/`, out of git.
  [Journey entry 153](journey.md#153-an-experts-eye-on-forty-real-sites-raunos-portfolio-reviews-2026-11-26).

## 2026-11-29 · tinycast's README (shared by the owner)

- What: the README of github.com/abue-ammar/tinycast, a macOS launcher: a centred header with its icon, one line,
  a row of bold links, and two rows of badges drawn in light and dark (`<picture>`), each a word in capitals, an icon
  and a coloured value.
- Why they shared it: "the readme feels and looks so ass … see how cool this looks … not copy this but make it cool
  in our own style".
- What it changed: our README's top. We took its structure (header picture, one line, links, two rows of live badges)
  and drew everything else with our own pieces: the header and the feature plates are photographed from the site
  (`web/app/readme-art`, `web/scripts/readme-art.mjs`) with our mark, toys and type; each badge puts a brand's mark on
  that brand's colour from our palette, the rule the site already uses for other companies' marks.
- Used in: `README.md`, `docs/readme/`.

## 2026-11-29 · Weber's law for position (found by us)

- What: the essay "Hyperacuity" (essay 3.1) in Wolfe and others, *Sensation and Perception*, fourth edition,
  https://learninglink.oup.com/public/files/cdn/wolfe4e/essay03.01.html. Read in full. It reports that for two
  features set apart, the smallest offset that can be seen grows in proportion to their separation, by about 1/60,
  and that an offset of 1/30 of the separation looks the same from any distance. Its data are Westheimer and McKee
  (1977). Not read: that paper, and Levi, Klein and Yap (1988), "'Weber's law' for position", Vision Research 28.
  A 2010 study (PMC2829985) found the strict proportion does not fit every set of data; read by abstract only.
- Why we looked: the owner said the work had left its first aim, mathematics that lets the engine see shape. The
  first idea on that list was to judge a difference by what the eye can notice, and it had no source yet.
- What it changed: the engine's judge of edges. An offset is set against the gap between the two things, and the
  fixed 1, 4 and 8 pixels go.
- Used in: `docs/briefs/shape-engine.md` section 21.1, [journey entry 179](journey.md#179-back-to-the-mathematics-an-edge-judged-with-no-hand-picked-pixel-2026-11-29).

## 2026-11-29 · The Helmholtz principle, and the shortest way to write a number (found by us)

- What: Desolneux, Moisan and Morel (2003), "Maximal meaningful events and applications to image analysis",
  Annals of Statistics 31(6), https://desolneux.perso.math.cnrs.fr/papers/DMM_Stat03.pdf. Abstract read on the
  page; the first definition (an event is meaningful when its expected number of occurrences in a random image is
  under one, and its "number of false alarms" is the number of tests times a binomial tail) read as quoted by a
  search. The rest not read. And Rissanen (1983), "A universal prior for integers and estimation by minimum
  description length", Annals of Statistics 11(2): the code length log n + log log n + ... + log 2.865, read from
  L. Allison's notes on integer codes (Monash), not from the paper.
- Why we looked: the owner asked for mathematics that sees shape, with nothing picked by hand. The first edge
  judge still had two numbers of ours in it.
- What it changed: a line on a page is now whatever chance could not have made, and a near miss is whatever is
  shorter to describe as a miss. `bench/judged/chance.js`.
- Used in: `docs/briefs/shape-engine.md` section 21.3, [journey entry 180](journey.md#180-the-pages-own-lines-found-by-chance-alone-2026-11-29).

## 2026-11-29 · The saliency model of Itti, Koch and Niebur (found by us)

- What: Itti, Koch and Niebur (1998), "A model of saliency-based visual attention for rapid scene analysis", IEEE
  Transactions on Pattern Analysis and Machine Intelligence 20(11), read as a PDF in the browser from
  https://www.cse.psu.edu/~rtc12/CSE597E/papers/Itti_etal98pami.pdf: the abstract and section 2 through equation
  7 (the colour channels, the six pairs of scales, the normalisation, the sums). The rest not read. And Itti
  (2007), "Visual salience", Scholarpedia 2(9):3327, http://www.scholarpedia.org/article/Visual_salience: the
  sections on the framework and on competing for representation, read on the page.
- Why we looked: every try at "what is loud" had worked from styles, and what pulls the eye is a property of
  the picture.
- What it changed: `bench/judged/pull.js` computes the model's brightness and colour maps from a screenshot and
  the command lists the first things the eye is pulled to. The edge-direction maps are left out.
- Used in: `docs/briefs/shape-engine.md` section 21.20, [journey entry 189](journey.md#189-where-the-eye-is-pulled-from-the-pages-pixels-2026-11-29).

## 2026-11-29 · How the edge filters of the saliency model are made (found by us)

- What: Greenspan, Belongie, Goodman, Perona, Rakshit and Anderson (1994), "Overcomplete steerable pyramid
  filters and rotation invariance", CVPR 1994, pages 222-228. Section 2 through equation 4 (pages 222 and 223)
  read as a PDF in the browser from
  https://vision.ucsd.edu/sites/default/files/publications/pdfs/Overcomplete%20Steerable%20Pyramid%20Filters%20and%20Rotation%20Invariance.pdf.
  The rest not read.
- Why we looked: the saliency paper's third kind of map, the direction of edges, points here for its filters,
  and the eye's reading had left that map out.
- What it changed: `overlay/src/shape/pull.js` makes the four directions of edge the way this paper does and
  adds them to the reading.
- Used in: `docs/briefs/shape-engine.md` section 21.30, [journey entry 199](journey.md#199-the-direction-of-edges-in-the-eyes-pull-2026-11-29).

## 2026-11-29 · Telling two colours apart (found by us)

- What: Wikipedia, "Color difference", https://en.wikipedia.org/wiki/Color_difference: the CIE76 section (the
  straight-line distance in CIELAB, and about 2.3 as one just-noticeable difference) and the section on
  tolerance. Read on the page. Its source for the 2.3 was not opened.
- Why we looked: to hold a text colour against text drawn the same in everything else, as sizes are.
- What it changed: nothing shipped. The test was built on it and taken out.
- Used in: `docs/briefs/shape-engine.md` section 21.29, [journey entry 198](journey.md#198-a-colour-test-that-was-built-and-taken-out-2026-11-29).

## 2026-11-29 · Comparing two ways of sorting the same things (found by us)

- What: Wikipedia, "Variation of information", https://en.wikipedia.org/wiki/Variation_of_information: the
  definition, and the identities VI = H(X|Y) + H(Y|X). Read on the page. Meilă (2007), the paper it rests on, was
  not opened.
- Why we looked: the owner asked for the engine's primitives to combine; two primitives that sort the same things
  needed one measure of how much they disagree.
- What it changed: the frame for every comparison of two views of a page (spec section 24): roles named from three
  views at once, and the looks reading counted as one such pair.
- Used in: `docs/briefs/shape-engine.md` section 24, [journey entry 205](journey.md#205-primitives-that-combine-roles-2026-11-29).

## 2026-11-29 · What a page says is not there to be used (found by us)

- What: WAI-ARIA 1.2, the `aria-hidden` state, https://www.w3.org/TR/wai-aria-1.2/#aria-hidden; and the HTML
  standard, sections 6.3 "Inert subtrees" and 6.3.2 "The inert attribute",
  https://html.spec.whatwg.org/multipage/interaction.html#the-inert-attribute. Both read on the page.
- Why we looked: the reading marked things inside screens of products that pages build out of HTML, and a
  rule for telling those from the page needed something better than what they look like.
- What it changed: a part the page marks `aria-hidden` or `inert` is read as a picture.
- Used in: `docs/briefs/shape-engine.md` section 21.26, [journey entry 195](journey.md#195-pictures-a-page-builds-out-of-html-2026-11-29).

## 2026-11-29 · Rosenholtz on visual clutter (found by us)

- What: Ruth Rosenholtz's abstract for a talk, "Measuring Visual Clutter", read in full at
  https://www.cs.umb.edu/~marc/tics/rosenholtz.txt; the record of her group's code at
  http://hdl.handle.net/1721.1/37593; and MIT News, "MIT's 'clutter detector' could cut confusion" (2007),
  https://news.mit.edu/2007/mits-clutter-detector-could-cut-confusion. The paper itself (Rosenholtz, Li and
  Nakano 2007, "Measuring visual clutter", Journal of Vision 7(2):17) was not read: the journal's site stops our
  browser at a check, and the lab's site has an expired certificate.
- Why we looked: the owner asked for "the busy number", and a number for clutter needs somebody's account of
  what clutter is.
- What it changed: busy is the length of the page's shortest description, which grows with her two causes,
  excess items and disorganised ones.
- Used in: `docs/briefs/shape-engine.md` section 21.24, [journey entry 193](journey.md#193-how-busy-a-page-is-2026-11-29).

## 2026-11-29 · The simplicity principle (found by us)

- What: Chater and Vitányi (2003), "Simplicity: a unifying principle in cognitive science?", Trends in Cognitive
  Sciences 7(1), 19-22. Read in full, four pages, as a PDF in the browser from a copy on one author's
  publications page:
  https://www.dectech.co.uk/publications/LinksNick/FoundationsTheoryAndMethodology/simplicity,%20unifying%20principle%20in%20cognitive%20science.pdf.
  The two studies it cites for "easier to process and remember" (Garner 1974) and "less random" (Falk and
  Konold 1997) were not opened.
- Why we looked: the shape reading spoke in three measures and nothing put its lines in one order. The owner
  asked for "the spec for one scale".
- What it changed: one unit for every kind of miss, the bits a thing adds to the page's shortest description,
  and an order by those bits times the chance that the miss is a slip.
- Used in: `docs/briefs/shape-engine.md` section 21.23, [journey entry 192](journey.md#192-one-scale-for-every-kind-of-miss-2026-11-29).

## 2026-11-29 · Jeffreys' scale for how strong evidence is (found by us)

- What: the scale in Harold Jeffreys, "Theory of Probability" (3rd edition, 1961), for the odds between two
  accounts of the same data: under 10^(1/2) to 1 "barely worth mentioning", then substantial, strong, very strong,
  and above 100 to 1 decisive. Read on Wikipedia's page "Bayes factor", https://en.wikipedia.org/wiki/Bayes_factor,
  which gives it in bits (1.6, 3.3, 5.0, 6.6). The book was not opened. The same page gives Kass and Raftery's
  (1995) coarser version.
- Why we looked: the judges said a miss whenever "on the line, off by this much" was a shorter story than "at a
  place of its own", by any margin. Looked at as pictures, the marks that were shorter by a fraction of a bit were
  nearly all false.
- What it changed: a miss is said only from 1.66 bits, and each miss carries the scale's word for its strength.
  `WORTH` and `weigh` in `bench/judged/chance.js`.
- Used in: `docs/briefs/shape-engine.md` section 21.17, [journey entry 188](journey.md#188-every-mark-looked-at-as-a-picture-and-the-misses-put-right-together-2026-11-29).

## 2026-11-29 · Mathematics for judging a page's shape: the wider map (found by us)

- What: a survey of what exists beyond the four results the engine stood on, written up in
  `docs/research/shape-maths-sources.md` (on this disk only) with how far each was read. The ones read past a
  search result: Froyen, Feldman and Singh (2015), "Bayesian Hierarchical Grouping",
  https://pmc.ncbi.nlm.nih.gov/articles/PMC4593740/ (abstract and introduction); Pelli and Tillman (2008), "The
  uncrowded window of object recognition", https://pmc.ncbi.nlm.nih.gov/articles/PMC2772078/ (the Bouma law);
  Dayama and others (2020), "GRIDS", https://arxiv.org/abs/2001.02921 (introduction); Diot and others (2015),
  "The Wreath Process", https://arxiv.org/abs/1506.03041, after Leyton's "A Generative Theory of Shape"
  (introduction); Zheplinska (2024), "Synthesis of User Interfaces with Categorical Methods",
  https://hdl.handle.net/10012/21251 (abstract). By search results only: Ngo, Teo and Byrne (2003); Rosenholtz, Li
  and Nakano (2007); Reinecke and others (2013); Miniukovich and De Angeli (2015); UEyes (2023); Reber, Schwarz
  and Winkielman (2004); Birkhoff and Berlyne; van der Helm (2014); operads for design (2021).
- Why we looked: the owner asked "did you find no research done from designer and like researches on
  neuroscience and like hierarchy, layout spacing and all rooted in math which we can utilise here", and whether
  category theory had been used. It had not, and I had not looked.
- What it changed: the order of what the engine builds next (spec section 21.2). Grouping as a probability comes
  first, then the seen and meant pictures as two graphs with a map between them, then the recipe as repetition
  inside repetition.
- Used in: `docs/briefs/shape-engine.md` section 21.2, [journey entry 184](journey.md#184-the-wider-map-of-mathematics-for-this-2026-11-29).

## 2026-11-29 · everystate, a TLA+ model checker with no Java (shared by the owner)
- What: [github.com/mattzcarey/everystate](https://github.com/mattzcarey/everystate), a Rust TLA+ checker with TLC's output and exit codes, a WebAssembly build, trace conformance, and an agent skill (`formal-verification`).
- Why: "install this and run check 'find all of the implicit state machines in my app' … combine both to make sure such things never exist".
- What it changed: the state oracle (`sm`) gained a rule that blocks state with no table, and `sm prove`, which writes each declared table with a flight as a TLA+ model and checks it with everystate for late answers. The skill is in `.claude/skills/formal-verification` for promises written by hand.
- Used in: journey, chapter "State that can't go wrong by design", entry 8; `../sm` 0.4.0 (spec sections 3.10 and 15).

## 2026-11-29 · Fluent 2 button usage (found by us)
- What: [Fluent 2, React Button usage](https://fluent2.microsoft.design/components/web/react/core/button/usage). Read: its guidance on primary buttons.
- Why: a source for what a page's main action is, before `plumber shape` names one. It says to use one primary button in a layout, for the most important action.
- What it changed: the main action is a filled, labelled button the first screen draws once or twice; more than one is said.
- Used in: `docs/briefs/shape-engine.md` section 30, [journey entry 214](journey.md#214-the-pages-main-action-against-where-the-eye-goes-2026-11-29).

## 2026-11-29 · Android TV buttons guide (found by us)
- What: [Android Developers, TV design, Buttons](https://developer.android.com/design/ui/tv/guides/components/buttons). Read: its sections on emphasis and on filled and outlined buttons.
- Why: it ties a button's emphasis to how important its action is, and calls the filled button the one with the most visual impact.
- What it changed: the main action is checked against the eye's pull: it should pull harder than anything else that can be pressed.
- Used in: `docs/briefs/shape-engine.md` section 30, [journey entry 214](journey.md#214-the-pages-main-action-against-where-the-eye-goes-2026-11-29).

## 2026-11-30 · WCAG 2.2 Understanding 1.4.3 Contrast (Minimum) (found by us)
- What: [W3C, Understanding SC 1.4.3](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html). Read: the success criterion, its exceptions, and the intent's note on 18 point and 14 point bold.
- Why: the source for the contrast each text role needs, and for leaving inactive parts and logotypes out.
- What it changed: each role in the token sheet says its contrast; roles under 4.5:1 (3:1 when large) are named.
- Used in: `docs/briefs/shape-engine.md` section 39, [journey entry 223](journey.md#223-contrast-corners-and-typefaces-in-the-sheet-2026-11-30).

## 2026-11-30 · W3C Design Tokens Format Module 2025.10 (found by us)
- What: [designtokens.org, Format Module 2025.10](https://www.designtokens.org/TR/2025.10/format/). Read: the examples for colour, dimension, duration, cubicBezier, shadow and typography, and the shadow and typography property notes.
- Why: a file format design tools import, so the page's system can leave plumber.
- What it changed: `plumber shape --tokens` writes the system in it.
- Used in: `docs/briefs/shape-engine.md` section 43, [journey entry 225](journey.md#225-every-role-in-its-colour-and-the-system-as-a-file-other-tools-read-2026-11-30).

## 2026-11-30 · Butterick's Practical Typography, point size (found by us)
- What: [Matthew Butterick, Point size](https://practicaltypography.com/point-size.html). Read: the whole page, its web section in particular: body text of 15 to 25 pixels, and a browser's h1 drawn at about twice the body size.
- Why: the source for the size at which text is read as running text and not as display text.
- What it changed: a piece at 32px or more no longer counts as running text, so a page whose only long text is a large statement has main text, not a body.
- Used in: [journey entry 228](journey.md#228-everything-from-the-last-two-days-tried-on-real-pages-2026-11-30).

## 2026-12-01 · Harrison, Rensink and van de Panne, length changes during motion (found by us)
- What: J. Harrison, R. A. Rensink, M. van de Panne, "Obscuring length changes during animated motion", ACM
  Transactions on Graphics 23(3), 2004. Read: the abstract and introduction, from the PDF on the UBC lab site. Not
  read: the classic length-discrimination studies it rests on.
- Why: a published figure for the smallest change in length a person sees: about 3% with full attention.
- What it changed: gaps, sizes and picture sizes within 3% of each other count as one step; type sizes use the same
  figure (ours: a type size is the height of letters, a length).
- Used in: `overlay/src/shape/chance.js` (`LENGTH`), [journey entry 231](journey.md#231-the-rest-of-the-shape-engine-built-in-five-pieces-at-once-and-tried-on-real-pages-2026-12-01).

## 2026-12-01 · CSS Color Module Level 4, one JND in OKLab (found by us)
- What: [CSS Color 4, Editor's Draft](https://drafts.csswg.org/css-color-4/). Read: section 20.3 (ΔEOK as the
  Euclidean distance in Oklab) and section 14 (one just-noticeable difference is 0.02 in OkLCh).
- Why: the threshold at which two colours stop being one to the eye.
- What it changed: colours under 0.02 apart merge into one palette colour and one token; looks that differ by less
  fold as slips; the empirical check compares token and page colours the same way.
- Used in: `overlay/src/shape/roles.js` (`JND_OK`), `bench/judged/empirical.mjs`, [journey entry 231](journey.md#231-the-rest-of-the-shape-engine-built-in-five-pieces-at-once-and-tried-on-real-pages-2026-12-01).

## 2026-12-01 · Kubovy, Holcombe and Wagemans, the pure distance law (found by us)
- What: M. Kubovy, A. O. Holcombe, J. Wagemans, "On the lawfulness of grouping by proximity", Cognitive Psychology 35,
  1998, 71–98. Read: the full text. The odds of the farther grouping against the nearer fall as e^(−α(v/a−1)), with
  α = 6.6 given as a representative slope.
- Why: the published odds behind "a gap 1.5 times its neighbours is a break".
- What it changed: 27 to 1 at a ratio of 1.5 in the grouping and, as continuous evidence, for a heading nearer what is
  above it (the two had used 19:1 and 10:1).
- Used in: `overlay/src/shape/group.js`, `overlay/src/shape/story.js`, [journey entry 233](journey.md#233-entry-232s-weak-spots-picked-up-2026-12-01).

## 2026-12-01 · Bäuerle, Brath and El-Assady, typographic encodings (found by us)
- What: A. Bäuerle, R. Brath, M. El-Assady, "How Effective are Uni- and Multivariate Typographic Encodings?", EuroVis
  2022 short papers. Read: the paper. Weight steps of 70 were error-prone at every size; 100 was told apart at 28px;
  four levels across the range are advised under 20px.
- Why: a measured step for when two font weights are two levels.
- What it changed: weights under 100 apart are one level; under 20px a fold never moves a weight 300 or more (using a
  sorting task's steps for page text is our reading).
- Used in: `overlay/src/shape/roles.js`, [journey entry 233](journey.md#233-entry-232s-weak-spots-picked-up-2026-12-01).

## 2026-12-01 · Material 3 chips and symbols, Tailwind v4 theme (found by us)
- What: Material 3's AssistChipTokens (androidx Compose source, read) and type scale (Flutter API docs, read); Google's
  Material Symbols guide (optical sizes 20 to 48dp); tailwindcss v4 `theme.css` (its grey and type scales, read).
- Why: what makers of design systems actually ship for a chip's height, an icon's size, a grey's chroma and the steps
  between small type sizes.
- What it changed: a chip is a fill under two of its own line heights; an icon is up to three times the body; a grey is
  OKLab chroma under 0.05; a level fold never moves a size more than 1.2 times.
- Used in: `overlay/src/shape/read.js`, `overlay/src/shape/roles.js`, `overlay/src/shape/story.js`, [journey entry 233](journey.md#233-entry-232s-weak-spots-picked-up-2026-12-01).

## 2026-12-02 · Sources for the shape engine's last own numbers (found by us)
- What: Adobe Commerce's content style guide (headings "50 characters, maximum"), Peter Norvig's English letter
  frequency counts from Google Books (4.79 letters a word), the text-colour tokens of Primer, Atlassian, Radix and
  Material 3 (read from their token packages), Tailwind v4's theme.css and Material 3's type scale, and Bäuerle, Brath
  and El-Assady (EuroVis 2022) for weight steps. Read first-hand by the agent building part 1 of the finish.
- Why: the three numbers still the engine's own (words a sentence needs, the lightness between two text emphases, the
  furthest a fold may move a size) needed a principle and a source.
- What it changed: 9 words make a sentence (50 / 5.79 characters); 0.153 OKLab lightness separates two emphases
  (Atlassian text/subtle 0.153, Material on-surface/variant 0.172); a fold moves a size at most 14/12. The old 1.2
  cited Tailwind's 20→24 step, which is not a small-text step.
- Used in: `overlay/src/shape/roles.js`, [journey entry 238](journey.md#238-the-shape-engines-open-list-finished-and-tested-once-2026-12-02).

## 2026-12-03 · Scharff, Hill and Ahumada, text on textured backgrounds (found by us)
- What: Scharff's own write-up of Scharff, Hill and Ahumada, "Discriminability measures for predicting readability of
  text on textured backgrounds" (SPIE 3644, 1999; laurenscharff.com/research/spie99.html), with the abstracts of its
  Optics Express version (6(4), 2000) and of Scharff and Ahumada, "Predicting the readability of transparent text"
  (JOV 2(9), 2002). The full papers were not reachable. Read first-hand by the agent building words over a picture.
- Why: words laid over a photo were judged only by their contrast with the photo's darkest or lightest tenth, which
  says nothing about the texture under them.
- What it changed: a global masking index, CM = CT / sqrt(1 + (CRMS / 0.05)^2), turns the text's contrast and the
  picture's RMS contrast under it into the contrast the words would have on a plain ground, which must then meet the
  ratio WCAG asks there.
- Used in: `overlay/src/shape/pixels.js`, [journey entry 246](journey.md#246-the-shape-engines-last-edges-closed-and-checked-on-every-page-2026-12-03).

## 2026-12-07 · A review of an intercept layer for plumber (shared by the owner)
- What: `docs/research/plumber-intercept-server.md`, an outside model's review of adding request interception to
  plumber so that it complements `sm fault` (sm spec 23). Its file and line claims about plumber were spot-checked
  and hold.
- Why: the owner asked for phase 1 of it to be built, with changes: no unit tests, the recording saved as an
  `sm fault` plan and not a HAR, the scrubber in sm, `__plumbInterceptOff` honoured, never in a production build.
- What it changed: one interceptor instead of two; faults armed from the overlay; a recording scrubbed by sm and saved
  as a plan. Not taken from it: a HAR, chips in the states row, a second fault engine in plumber.
- Used in: `overlay/early.js`, `overlay/src/faults.js`, `src/fault-sink.ts`, sm's `src/fault/scrub.mjs`,
  [journey entry 247](journey.md#247-break-one-request-on-your-own-page-and-hand-it-to-sm-fault-2026-12-07).

## 2026-12-07 · A design for the fault UX (found by us)
- What: `docs/research/plumber-fault-ux.md`, an outside model's design for the Alt+R card, written after the card was
  tried on Twenty (`docs/qa/fault-empirical/`). Its claims about plumber's code were spot-checked and hold.
- Why: the owner asked for its first slice (section 13) to be built, with changes: no unit tests, GraphQL names as
  `METHOD /path OpName`, an app's own second try counted as handled, a design page in scope, sm's static findings later.
- What it changed: suggestions beside the control in place of a list, faults aimed at one request or one press, a
  verdict in the bar, the issue on the clipboard. Not taken: solid colour blocks for the verdict (the second line
  could not be read on mint), clearing an armed fault when the route changes, a second state machine for recording.
- Used in: `overlay/src/faults.js`, `fault-rank.js`, `fault-oracle.js`, `fault-pieces.js`, `overlay/early.js`,
  `web/design/parts/faults.js`, [journey entry 248](journey.md#248-faults-are-suggested-beside-the-control-aimed-at-one-request-and-judged-2026-12-07).

## 2026-12-10 · MetalUI's accuracy report on plumber (shared by the owner)
- What: `metalui/docs/research/plumber-accuracy.md`, MetalUI's judging of every plumber 0.10.0 finding against its
  code: 21 wrong-finding entries and five ways plumber misreads a design system and its consumer in one repository.
- Why: "the plumber is fucking full of bugs … classify where we are assuming rigid structure of project and setup".
  The owner has promoted plumber for three weeks and this was the first design-system adopter.
- What it changed: the project-shape design (what each package and file is for, read vs judged, a shape check, the
  LLM last), with an independent LLD from neon (`docs/research/project-shape/neon-lld-2.md`, found by us).
- Used in: `docs/research/project-shape/`, [journey entry 253](journey.md#253-metalui-showed-plumber-assumes-one-shape-of-project-2026-12-10).

## 2026-12-11 · How design systems lay out their scales (found by us)
- What: the sources behind plumber's catalogue of design-system patterns, each opened on the day it was written down:
  Tailwind's theme variables (spacing is one `--spacing: 0.25rem` step, multiplied) and its font sizes
  (tailwindcss.com/docs/theme, /docs/font-size); Atlassian's spacing tokens (an 8px base with 2px, 4px and 6px below
  it, atlassian.design/foundations/spacing); Carbon's spacing scale (multiples of 2, 4 and 8 from 2px to 160px,
  carbondesignsystem.com/elements/spacing/overview); Radix Colors' twelve steps, each with a job (backgrounds,
  borders, solid fills, text, radix-ui.com/colors/docs/palette-composition/understanding-the-scale); Tim Brown's
  modular scales, ratios on a base size (alistapart.com/article/more-meaningful-typography). Material 3's type roles
  and colour roles are leads only: their pages need JavaScript and could not be read.
- Why: the owner asked that plumber "inbuiltly understand the concept of design system how to layout a design system
  ... golden ratio, scale of 4 and all those things" and offer one fitted to an app whose own doesn't hold together.
- What it changed: `src/onboarding/catalog.ts` (each pattern carries its source), the rating in `health.ts`, the
  offers in `align.ts`. Tailwind's own scales are recognised and never rewritten.
- Used in: [journey entry 269](journey.md#269-token-jobs-and-fitted-design-systems-2026-12-11).

## 2026-12-17 · Nielsen's ten usability heuristics (found by us)

- What: Jakob Nielsen's ten usability heuristics, Nielsen Norman Group,
  https://www.nngroup.com/articles/ten-usability-heuristics/
- Why: the design-system team's round 8 asked whether a page showing `NaN` or `undefined` where a number belongs
  should be caught. Heuristic 2 (match the person's words) and heuristic 9 (say what went wrong in plain language)
  are the ground: "$NaN" is the program's word for an error the app never reported.
- What it changed: the page check `experience/broken-value` cites both heuristics in its reasons.
- Used in: [journey entry 293](journey.md#293-working-through-round-8s-open-list-2026-12-17).

## 2026-12-19 · impeccable's detector rule catalogue (found by us, at the owner's ask)

- What: impeccable's 63 detector rules, `crates/live/assets/antipatterns.json` in github.com/pbakaus/impeccable
  (Apache 2.0), with thresholds read in `crates/core/src/checks/rules.rs`. Copied for reading to
  `docs/research/impeccable/` (local).
- Why: the owner sent a screenshot of margin-note cards with coloured left edges and asked to "look into impeccable
  package it does the same thing, see if we can borrow some ideas from there".
- What it changed: twelve new generated-look checks and four widened ones; ideas and thresholds only, no code or text
  copied. Neon's audit decided what not to port.
- Used in: [journey entry 297](journey.md#297-borrowing-impeccables-eye-for-generated-pages-2026-12-19).

## 2026-12-19 · The coloured side stripe (shared by the owner, in words) and impeccable's craft floor (found by us)

- What: the owner named "the left border ai slop ... container having one coloured left side border". The written
  ground is impeccable 4.3.1 (Paul Bakaus, Apache 2.0), `reference/craft-floor.md`, whose refuse list includes a
  coloured `border-left` or `border-right` above 1px on cards, list items, callouts or alerts.
- Why: the owner asked whether plumber already catches it, said it should, and that it belonged with the slop checks.
- What it changed: the generated-look check `tells/side-stripe`; the outlined-box check now leaves a box with a
  stripe to it, so one finding takes both away.
- Used in: [journey entry 296](journey.md#296-the-coloured-side-stripe-2026-12-19).

## 2026-12-31 · Breaking MetalUI, its report on hard values (shared by the owner)
- What: a private report page, "What broke when we tried to break MetalUI". Every component was given values it wasn't
  drawn for, then used at random and read by an independent reviewer. 187 of 591 tries failed: long words 117, bad
  numbers 46, repeated names 22, a blank page 20 (one try can count twice).
- Why: "check what plumber can add to its heuristics".
- What it changed: two new stops in Break it, two alike in Lists, two new checks and three wider ones, all built the same day.
  Only the report was read, none of MetalUI's code or notes.
- Used in: [journey entry 302](journey.md#302-what-another-projects-bad-day-taught-plumber-2026-12-31).
