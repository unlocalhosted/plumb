# The judged set

Real screens, marked by a person. It is what plumber's eye is measured against: what a person saw that plumber
missed, and what plumber flagged that a person would not flag.

## Judging

1. Start the app you want judged (its own dev server).
2. Start the judging server over every set:

   ```bash
   ~/.claude/bin/dev-server "$PWD/bench/judged" node serve.mjs sets
   ```

3. Open `http://localhost:4420/__judge/` for the list of sets. Each set has its own address,
   `http://<set>.localhost:4420/__judge/`, so two sets open in two tabs keep their own cookies and do not disturb
   each other. (`node serve.mjs sets/calcom` serves that one set at `http://localhost:4420/__judge/`.)

Each screen is the live app at a fixed width, with a layer over it.

- **First, three looks.** Point at the first thing your eye went to and press 1. Do the same with 2 and 3 for the
  next two. Backspace takes the last one back. Skip if you already know the screen.
- **Then, marks.** Drag a box round anything that looks wrong. Say what is off in your own words and pick how much
  it matters: Small, Wrong or Hurts. Click a mark to change it; Remove, Backspace or Delete takes it away.
- **Hold Space** to use the page under the layer: hover, click, open a menu. Without Space the page is still: a
  click on it presses nothing and records nothing. The wheel scrolls the page at any time.
- **Nothing else here** finishes the screen. From then on, whatever you did not mark counts as fine.

Everything is saved as you go. Closing the tab loses nothing, and opening it again returns to the first screen that
is not finished.

## Seeing another judge's marks

`http://<set>.localhost:4420/__judge/?judge=<name>&view=1` shows that judge's marks over the live site, read-only,
with every point listed beside the page. The list of sets links to it.

- A solid box is drawn where the point sits on today's page. A dashed box was placed from an older copy of the
  page and may have moved. A point with no box is only in the list: it was made on the reviewer's own picture, or it
  is about movement.
- Choosing a point opens what the page shows, how the reviewer got there, where it belongs in plumber and what the
  page is like today, and scrolls the page to its box.
- Holding Space lets the pointer through, so a point about hover or motion can be tried where it happens.

### A reviewer as a judge

`from-reviews.mjs` turns a file of pinned reviews into sets, one per reviewed site, with the reviewer as the judge:

```bash
node bench/judged/from-reviews.mjs docs/research/harvests/raunofreiberg-portfolio-reviews/reviews.json rauno
```

Each pin on a picture of the live page becomes a box. Each box is tied to the nearest element with words (from the
element list captured with the picture), and the review page moves the box with that element, because a page can
lay out differently in another window. The sets it writes (`sets/rauno-*`) are ignored by git and made again from
the reviews file.

### A point shown as the reviewer met it

A box from a still picture cannot show a point about a hover, a comparison, or a page that opens with an intro. Such
a point carries a scene, and the review page draws the scene in place of a box:

- `show`: the things the point is about, found on the live page by the site's own names and followed as they move
- `join`: the words that tie the first two together, when the point compares them
- `try`: what to do with your own hand. While the point is open, the pointer goes through to the site
- `beside`: things that are not on the page, such as the tab icon, shown in the list

A set can also say how to reach the state the reviewer was in: `ready.press` (a control to press once, such as
"Skip intro") and `ready.until` (the page has arrived when this element can be seen). Scenes are written in the
harvest's `scenes.py`, one site at a time, after the site has been used the way the reviewer used it. One site is
done: Sam Limby's.

### What the engine sees

`?seen=1` on a set's address draws the seen picture of `docs/briefs/shape-engine.md` over the set's first screen,
with nothing judged: `http://<set>.localhost:4420/__judge/?seen=1`. It is the spec's first layer, there so a person
can say whether the engine's groups are the groups they see.

- `see.js` reads the page once it has stopped moving into plain rows, one per drawn area: a block of text, a
  picture, a drawn box. It uses what is drawn and no tag name, role or source.
- `seen.js` is pure. It grows the rows into a tree: a drawn box holds what lies in it, and things are split wherever
  the gap between them is at least 1.5 times the gaps inside them. Things with even gaps stay one run.
- The view outlines one level of that tree at a time. Pointing at a part says why it was taken as one thing.

The grouping does not use likeness yet, so two things that look the same are not tied together unless space or a
box does it.

The same view has a second reading, "Look against role", the spec's layer on alike against same role in its first
cut. `see.js` reads every piece of text with its look (face, size, weight, colour, underline) and its role (plain, a
link to a page, a link down this page, a link away, a control). `alike.js`, pure, reports text drawn exactly like the
things that can be pressed, things that can be pressed drawn exactly like plain text, and one row of look-alike links
where some jump down the page and some open another. A link that holds a whole row counts once, by its loudest
piece, and a look is compared only among pieces that sit the same way. The seen picture says how a piece sits
(`places` in `seen.js`): on the page itself or inside boxes, and in a row beside others drawn the same or not. A
set of links is one row or one column of the seen picture, or one place in sister groups built the same way
(`cousin` in `places`: a label over a sheet, five times over). Links drawn alike where some leave the site and
some stay are shown as "worth a look", a link that names where it goes left out. Two lined-up boxes drawn the same
that hold lists of different things are shown too (`twins` in `alike.js`). So is a thing that changes under the
pointer and is no control, read from the page's own style rules (`answers` in `see.js`). What lies wholly on a drawn box counts as inside it,
even where the page's code makes the two neighbours (`settle` in `seen.js`). The
owner has judged its first four findings (journey entry 160). Nothing since has been checked by a judge. Drawn
boxes are read too, by the look of their frame, and judged by the same rules. `&screen=<id>` opens another screen
of the set.

A third reading, "Space against belonging", is the spec's layer on nearness in its first cut. `runs` in `seen.js`
gives every row and column with the gap between each two neighbours, `belongs` in `see.js` reads which neighbours
belong together from the page's structure, and `near.js`, pure, compares them by one ratio. No judge has looked at
what it says.

A fourth reading, "Rhythm and edges", is the spec's "nearly regular": sets of like things in one row or column
that almost share an edge, a size or a gap (`kinds` in `see.js` says what is like what; `regular.js`, pure, judges
one attribute of one set). A list's numbers and bullets are set against the left edge the paragraphs round it
keep. They are no text of the page, so their place is worked out from how the browser draws them (`bullets` in
`see.js`, `mark` in `regular.js`).

A fifth reading, "Boxes and what they hold", is the spec's layer on enclosure in its first cut: text that runs
past its drawn box, and things cut off where the page draws no edge. The seen picture keeps only what shows: every
unit is cut down to the part inside the clipping boxes round it.

A sixth reading, "What is loud", shows the three largest blocks of text on the first screen (nothing judged) and
finds blocks where a coloured accent covers half the letters or more (`loudest` and `accents` in `see.js`).

"What is loud" can also set loudness against what matters. `words.mjs`, in the server, asks a model which block
of text on the first screen says the most (it is given the words and never how they are drawn), and `loud.js`,
pure, compares that with the order of loudness. It needs `ANTHROPIC_API_KEY`, or a profile from `ant auth login`,
in the environment the server runs in. A screen costs about two cents and is paid for once: answers are kept in
`.words/` (not in git) with a log of every paid call, and a ceiling of two dollars (`PLUMBER_WORDS_BUDGET` raises
it). Opening a page spends nothing. The "Read the words" button does. A reading can also be made without a key
and put in `.words/` under the name `keyOf` gives; the view shows who read it. A label (a name, a greeting, a
heading) and the text it heads count as one thing (`heads` in `loud.js`, read from the seen tree), and text inside
a drawn box that does not hold the main text is left out of the order (`ranked`). What is left is shown as "worth
a look" and never as a fault: 3 of 41 reads, where the first cut had 23 and none of them was one. A picture that
sits over the main text and is taller than a line of any text there is set against it too (`pictured`): its height
against the type, the room it takes against the text's block, and "worth a look" only when it takes more room.
What such a picture says comes from two places: the page's code (the words it gives the picture, or that it marks
it as decoration), read in the view, and a kept reading of the picture itself (`pictures.mjs`: words, shows the
person or the work, or nothing). Only a picture that says nothing and is the biggest thing there is marked. The
call that would show a picture to a model is not built; a reading is made by hand and put in `.words/` under the
name `keyOf` in `pictures.mjs` gives. On the same reads: 6 of 41 pages have one, 3 are "worth a look", and one of those is the hero picture Rauno would remove.

"The last screen" is the one reading of a second state. Pressing it scrolls the page as far as it goes and asks
whether the window then holds a link to another page of the same site (`last.js`; the site is the set's `app`). A
menu fixed to the window counts. A site of one page, and a last screen with buttons that are not links, are not
judged. A screen of a set can be another address at another width, which is how a long article is read at phone
width: `"screens": [{ "id": "article-phone", "path": "/…", "width": 390 }]`, opened with `&screen=article-phone`.
A screen can also name one thing to press before the page is read, such as a tab: `"press": "Talks and articles"`.

"The page's own lines" is the first reading built from the spec's section 21, where nothing is read from the
page's code and no number is picked by hand (`chance.js`, pure). A line is a place where more things start, centre
or end than chance would put there on a page this size and this full. A miss is a thing off a line its row or
column keeps: far enough to be seen, closer than chance would leave it, and shorter to describe as "on the line, a
little off" than as standing on its own. The view draws the lines that run down the page and lists the misses,
most bits saved first. The same reading, now called "The page's recipe", also gives the spaces a page repeats, the
sizes it sets text in, the unit it counts its spaces in and its columns, each found the same way, and text set finer
than any step the page makes on purpose. `change.js` (pure) compares two readings of one page, wide and narrow:
whether the same things are there, read in the same order and standing together as before.

`group.js` (pure) reads grouping as a probability, after Froyen, Feldman and Singh's Bayesian hierarchical
grouping: a row is built up by joining neighbours, each join is a test of "one group or two", and every gap gets
the chance that it is a break. In the Groups reading, "Grouped by chance" draws the page grouped that way
(`grow(units, 'chance')` in `seen.js`). Every other reading still uses the groups made by the ratio of gaps.

`maps.js` (pure) is how things are drawn against what they do as one comparison: where things drawn alike do
several things, the entropy of what they do is what a reader still does not know, in bits. Its sets are the first
findings of "Look against role". `copies.js` (pure) finds neighbours built the same way and sets each part of each
copy against the same part of the others; the recipe reading lists the copies that are off. `mend.js` (pure) puts
the edge and space misses right together: it tries each fix on a copy of the page, moves things as a page would,
reads the page again, and keeps the change that leaves the fewest misses. `shaped` in `chance.js` finds the shapes
a page keeps for its pictures. A thing that is turned is marked when the page is read and left out by every judge,
a space is held only against spaces between the same kinds of edge, and a miss is said only when it is at least
"substantial" on Jeffreys' scale (1.66 bits). `pull.js` (pure) is the saliency model of Itti, Koch and Niebur
(1998) for brightness and colour: from the pixels of the first screen it gives a map of where the eye is pulled,
and the command lists the first things it lands on (`png.js` reads the screenshot).

**Where the files are.** The engine's own files are in `overlay/src/shape/`, which plumber ships: `read.js` (the one
file that touches a page), `seen.js`, `group.js`, `chance.js`, `regular.js`, `maps.js`, `copies.js`, `mend.js`,
`change.js`, `pull.js`, `png.js`, `survey.js` and `run.js` (the command). What stays here is the bench: the
server, the view (`see.js`), the judging pages and the readings scored against the expert (`alike.js`, `near.js`,
`loud.js`, `last.js`). The server hands the view the engine's files from their new place under the same addresses.

**Without the bench.** `plumber shape [<route>]` reads a page of the dev server running in the project (or
`--url <address>`), and `node bench/judged/shape.mjs <address>` is the same reading without building plumber.
Both read any page from the command line and print its
recipe, what misses it, the fewest changes that put the misses right, what its looks leave unsaid and where the
eye groups things the page built apart (`survey.js` is the same readings taken in one go, and says where on the
page each miss is). `--narrow 390` reads it a second time at that width and says
what the page keeps: its things, the order they are read in, which stand together, its recipe. `--width` sets the
first width, `--press "words"` presses one thing first, `--json` gives the data. `--picture <name>` draws the reading over
the page itself: `<name>-recipe.png` is the whole page with the lines its things keep and each miss outlined, and
`<name>-eye.png` is the first screen with the pull as a red wash and the first stops numbered. It needs only a page that answers, such as a dev server on this machine.

Every reading is taken twice, six seconds apart, and a finding that rests on something that moved or changed size
is left out: a tile that cycles through its own contents is not a page at rest.

To test against a page as a reviewer saw it, make a set whose app is the web archive and whose screen path is the
copy's address in its `if_` form, with `"scripts": false`: the copy is then served as a still. One exists locally
for shadcn's page of 2026-10-20 (`sets/rauno-21b-shadcn-as-he-saw-it`, not in git).

### A public site as the app

A set's `app` may be a public site. The server asks the site for each page and passes it on from the set's own
address. It drops two response headers on the way, the one that forbids framing and the one that lists allowed
origins, because the page is now served from another origin and they no longer describe it. Nothing else is changed.
A site behind a bot check will show that check; the server does not try to get past it.

## Rules that keep it a fair test

- **The judge does not see plumber.** Plumber's overlay is hidden in the frame, so the marks are the judge's own.
  Next's development badge is hidden too, because it is not part of the app.
- **Finished means the rest is fine.** A screen counts only after "Nothing else here". Without that, an unmarked
  thing could be fine or just not looked at yet.
- **The judge's words are kept as written.** There are no categories to pick from. Sorting marks into kinds is done
  afterwards, so the kinds plumber already knows do not steer the judge.
- **The data stays on this machine.** `judgements/` and `screens/` are ignored by git, because a judged app may be
  private. They exist nowhere else, so back them up.

## A set

`sets/<name>/set.json`:

```json
{
  "name": "first",
  "app": "http://localhost:5180",
  "appDir": "../crafting-ui",
  "width": 1280,
  "screens": [{ "id": "home", "path": "/" }]
}
```

`app` is where the app runs. `appDir` is its folder, from this repository's root; it is used to record which commit
drew the screen. A set judges one app. `width` is the width every screen is shown at.

`ready` says what makes the app fit to be judged: the app's own switches for questions that come from how the copy
was set up and not from its design. Today it takes `cookies`, set before the first screen is shown. Cal.com asks
every visitor whose clock differs from the demo user's to change timezone, on every page; its own "don't show
again" cookie is `calcom-timezone-dialog`.

An app that runs on another machine has no folder here. Its set gives `code` in place of `appDir`, with the
repository and commit written by hand, and `app` is the local end of a tunnel to it. `sets/calcom` is one: cal.com on
the test server, reached with `ssh -N -L 3000:localhost:3000 vm-agent`.

## Files a judge leaves

`sets/<name>/judgements/<screen>.<judge>.json`, written on every change:

| Field | Meaning |
|---|---|
| `looks` | up to three `{ x, y, afterMs }`: where the judge pointed for 1, 2 and 3, in page pixels, and how long after the screen appeared |
| `looksSkipped` | the judge skipped the looks |
| `marks` | `{ n, x, y, w, h, words, weight, afterMs, scrollY }`: a box in page pixels, the judge's words, and `small`, `wrong` or `hurts` |
| `done` | the judge said nothing else is wrong here |

`sets/<name>/screens/<screen>.<judge>.json`, written when a screen is finished: the screen as plain data (`snapshot.js`).
For every element, in tree order, it holds its tag, parent, box, own words, classes, the line it was written on and
45 style values. It also records the window, the browser, and the app's commit with the number of changed files. A
mark is tied to elements by comparing boxes, so a mark leads to source lines.

The judge is `owner` unless the address says otherwise: `/__judge/?judge=someone`.

## Missing so far

- Marks made while judging follow the window's scroll. A site that scrolls inside a box of its own (Sam Limby's does)
  leaves them behind. The review page's scenes follow the things themselves; the judging page does not yet.

- It does not score plumber against the marks.
- It judges one state of each screen. A menu opened with Space can be marked, but the saved screen is the page as it
  was when the screen was finished.
- It keeps no picture of the screen, only its data.
- It has no pairs (two versions of a screen, which is better).
