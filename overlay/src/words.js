import { errorIs } from './errors.js';
/* ─────────────────────────────────────────────────────────
 * WORDS · React Plumber overlay
 *
 * Every sentence the overlay says, in one voice (docs/copy/voice.md): plain words, the thing you can see first, real
 * numbers, one idea per sentence, nothing about ourselves. Code passes numbers; this file turns them into words, so
 * the voice lives here and nowhere else.
 *
 *  craft     per rule: label (a panel row, ≤ 32), line (what `i` shows, ≤ 72), reason (the second `i`, ≤ 90)
 * ───────────────────────────────────────────────────────── */
import { PACK_DATA } from './pack-list.js';

const px = (n) => `${Math.round(n * 10) / 10}px`;

// The craft rules' words. Each takes the numbers its rule measured.
// A class as a person reads it: an arbitrary property (`[font-feature-settings:'case']`) is said as the CSS it sets
// (`font-feature-settings: 'case'`); every other class is its own name
export const classSaid = (cls) => String(cls ?? '').split(/\s+/).map((c) => { const m = /^\[([a-z-]+):(.+)\]$/.exec(c); return m ? `${m[1]}: ${m[2].replace(/_/g, ' ')}` : c; }).join(' ');

export const CRAFT = {
  'concentric-radius': ({ r, p, R, wanted }) => ({
    label: 'Corner doesn’t match its parent',
    line: `This ${px(r)} corner sits ${px(p)} inside a ${px(R)} corner. Use ${px(wanted)}.`,
    reason: 'Inner radius = outer radius minus the padding. Then the curves line up.',
  }),
  'inner-outer-spacing': ({ g, G }) => ({
    label: 'Group falls apart',
    line: `Items here are ${px(g)} apart, but the groups are only ${px(G)} apart.`,
    reason: 'People see things that are close together as one group.',
  }),
  'text-opacity': ({ o, near }) => ({
    label: 'Faded with opacity',
    line: `This text uses opacity ${o}. ${near ? `Use ${near}, the colour it shows as.` : 'Use a colour instead.'}`,
    reason: 'Opacity changes with whatever is behind the text.',
  }),
  'half-pixel': ({ x, y, line }) => ({
    label: line ? 'Blurry line' : 'Blurry text',
    line: `Moved by ${px(x)}, ${px(y)}, so it lands between pixels.`,
    reason: `${line ? 'Thin lines' : 'Text'} blur when they sit between two pixels.`,
  }),
  hairline: ({ dpr }) => ({
    label: 'Line too heavy',
    line: `This 1px line is ${dpr} pixels thick on a ${dpr}× screen.`,
    reason: 'A hairline should be one screen pixel thick.',
  }),
  'image-outline': () => ({
    label: 'Image blends into the page',
    line: 'This image’s edge is the same tone as the page around it.',
    reason: 'A faint inner outline gives it an edge.',
  }),
  'flex-min': ({ over, scrolls, grid }) => ({
    label: over ? (grid ? 'Pushed out of its column' : 'Row pushed out of its box') : scrolls ? 'Can never scroll' : 'Text can never be cut off',
    line: over ? (grid ? `This runs ${px(over)} past its column.` : `This row runs ${px(over)} past its box.`)
      : scrolls ? 'A part in here is set to scroll sideways, but its box can’t shrink, so it grows instead of scrolling.' : 'This text is set to cut off, but its box can’t shrink, so the text pushes out instead of being cut off.',
    reason: scrolls ? 'A flex item or a grid cell is never narrower than what it holds, unless it is told it may be. So the part that should scroll grows instead, and pushes out.'
      : 'A flex item is never narrower than its longest line. A longer name or a narrower screen pushes the rest of the row out.',
  }),
  'fixed-height': ({ over }) => ({
    label: over ? 'Text runs out of its box' : 'Text can outgrow its box',
    line: over ? `The text here runs ${px(over)} past this box’s set height.` : 'This box has a set height and holds text that wraps. A longer sentence or a narrower screen will run past it.',
    reason: 'A box that holds text sets its least height, not its exact height: text grows downward.',
  }),
  'image-broken': () => ({
    label: 'Picture didn’t load',
    line: 'This picture was asked for and nothing came back, so the page shows a hole where it should be.',
    reason: 'A picture the page asks for should be there.',
  }),
  'empty-box': ({ tag }) => ({
    label: 'Empty, and still taking room',
    line: `This ${tag === 'ul' || tag === 'ol' || tag === 'dl' ? 'list' : tag === 'p' ? 'paragraph' : tag?.[0] === 'h' ? 'heading' : 'element'} holds nothing, yet it still draws its box and keeps its space.`,
    reason: 'Something that holds nothing should take no room.',
  }),
  'link-in-text': ({ same }) => ({
    label: 'Link looks like the text',
    line: same ? 'This link looks exactly like the words around it.' : 'This link is told from the words around it by colour alone.',
    reason: 'A link in a sentence has to show without relying on colour.',
  }),
  'last-divider': ({ n, doubled }) => ({
    label: 'Divider after the last row',
    line: doubled ? `All ${n} rows carry a divider, the last one too, where it doubles the box’s own edge.` : `All ${n} rows carry a divider, the last one too, where there is nothing below to divide it from.`,
    reason: 'A divider sits between two rows.',
  }),
  'box-overflow': ({ over }) => ({
    label: 'Sticks out of its parent',
    line: `This is set to fill its parent, and its padding is added on top, so it sticks out by ${px(over)}.`,
    reason: 'A box told to fill its parent should fit inside it.',
  }),
  'icon-soft': ({ has, drawn }) => ({
    label: 'Icon is soft on sharp screens',
    line: `This is a ${has}px picture drawn at ${px(drawn)}. A sharp screen needs twice the drawn size, so it reads soft.`,
    reason: 'An icon should be as sharp as the text beside it.',
  }),
  'css-words': ({ words }) => ({
    label: 'Words drawn by CSS',
    line: `“${words}” is drawn by CSS, not written in the page. It can’t be selected, copied, searched for or translated.`,
    reason: 'Words belong in the page.',
  }),
  'type-viewport': ({ value }) => ({
    label: 'Text doesn’t grow with zoom',
    line: `This text is sized by the window alone (${value}), so zooming the page leaves it the same size.`,
    reason: 'Text should grow when the person makes it grow.',
  }),
  'br-spacing': ({ n }) => ({
    label: 'Blank lines used as spacing',
    line: `${n} line breaks in a row make this gap. No spacing step sets it, and a screen reader may read out blank lines.`,
    reason: 'Space is set by the layout, not by blank lines.',
  }),
  'row-dead-zone': ({ gap, n }) => ({
    label: 'Dead strips between rows',
    line: `These ${n} rows are ${px(gap)} apart, and those pixels belong to no row. The highlight flickers as the pointer crosses, and a click there does nothing.`,
    reason: 'Every pixel of a menu should belong to a row.',
  }),
  'text-fixed': ({ size, many }) => ({
    label: 'Text ignores your text size',
    line: many > 1 ? `Sizes written in pixels here stay as they are when someone sets a larger text size in their browser. Everything around them grows and they do not.`
      : `This text stays at ${px(size)} when someone sets a larger text size in their browser. Everything around it grows and it does not.`,
    reason: 'Text should grow when the person makes it grow.',
  }),
  'text-clips': ({ over }) => ({
    label: 'Cuts off at a larger text size',
    line: `With a larger text size set in the browser, ${px(over)} of what this holds is cut off.`,
    reason: 'Bigger text needs room.',
  }),
  'columns-jump': ({ moved }) => ({
    label: 'Columns move with the data',
    line: `With a longer name in one column, the other columns move ${px(moved)}. The next page of rows will not line up with this one.`,
    reason: 'A column stays where the eye left it.',
  }),
  'figure-breaks': ({ was, wraps }) => ({
    label: 'A bigger number breaks',
    line: wraps ? `${was} sits on one line today. Three digits longer, it breaks onto a second line and reads as two numbers.` : `${was} fits its cell today. Three digits longer, it runs out of it.`,
    reason: 'A figure is one thing, and stays on one line.',
  }),
  'foot-drifts': ({ drift, cards }) => ({
    label: 'Cards stop lining up',
    line: `These ${cards} cards end on one line today. With a longer title in one, its last part drops ${px(drift)} below the others.`,
    reason: 'Cards in a row end on one line.',
  }),
  'trail-squeezed': ({ was, now }) => ({
    label: 'The row’s end gets squeezed',
    line: `With a longer label beside it, this goes from ${px(was)} wide to ${px(now)}.`,
    reason: 'The end of a row keeps its size.',
  }),
  'label-pushes': ({ out }) => ({
    label: 'A longer label pushes the row out',
    line: `With a longer label, the row runs ${px(out)} past its own edge.`,
    reason: 'A long label stays inside its row.',
  }),
  'rows-cut': ({ cut, to }) => ({
    label: 'More rows are cut off',
    line: `With ${to} rows, ${px(cut)} of the table falls past this box’s edge. It clips and does not scroll, so those rows can’t be reached.`,
    reason: 'Every row can be reached.',
  }),
  'focus-unseen': ({ tag, name }) => ({
    label: 'Focus doesn’t show',
    line: `Tabbing to this ${tag === 'a' ? 'link' : tag === 'input' || tag === 'textarea' || tag === 'select' ? 'field' : tag === 'button' ? 'button' : 'control'}${name ? ` (“${name}”)` : ''} changes nothing on the screen.`,
    reason: 'Someone using the keyboard has to see where they are, or they can’t use the page.',
  }),
  'tooltip-cut': ({ cut, side }) => ({
    label: 'Tooltip cut off',
    line: `This tooltip opens ${side}, where ${px(cut)} of it is off the screen.`,
    reason: 'A hint has to be readable where it opens.',
  }),
  'snap-rest': ({ n }) => ({
    label: 'Row stops between two parts',
    line: `These ${n} parts are read one at a time, but the row stops wherever the scroll ends, with a part cut off at each edge.`,
    reason: 'A row you page through should come to rest on a whole part.',
  }),
  'snap-strict': ({ over, x }) => ({
    label: 'Part of this can’t be reached',
    line: `A part here is ${px(over)} ${x ? 'wider' : 'taller'} than the view, and the scroll always pulls back to its start. The rest of it can’t be read.`,
    reason: 'Strict snapping is only safe when every part fits the view.',
  }),
  'snap-unreachable': () => ({
    label: 'Can’t be scrolled to',
    line: 'The parts beside this one each have a place to rest, and this has none. The scroll is always pulled past it.',
    reason: 'In an area that always snaps, every part needs a place to rest.',
  }),
  'snap-offset': ({ bar }) => ({
    label: 'Lands under the bar',
    line: `Each part comes to rest under the ${px(bar)} bar stuck across the top, with its start covered.`,
    reason: 'Something brought into view should land where it can be seen whole.',
  }),
  'scroll-chain': () => ({
    label: 'Scroll leaks to the page behind',
    line: 'When this panel reaches its end, the page behind it starts to move.',
    reason: 'A scroll should stay in the thing you are scrolling.',
  }),
  'native-accent': ({ kind }) => ({
    label: 'Control in the browser’s colour',
    line: `This ${kind} is drawn in the browser’s own colour, beside buttons in yours.`,
    reason: 'A control should look like it belongs to the product.',
  }),
  'scroll-on-demand': ({ empty }) => ({
    label: empty ? 'Scrollbar with nothing to scroll' : 'Scrollbar always shown',
    line: empty ? 'This shows a scrollbar, but there is nothing to scroll.' : 'This always shows a scrollbar, even when what it holds is short.',
    reason: 'A scrollbar says there is more. Set to scroll, it is drawn whether or not there is.',
  }),
  'declared-gap': ({ closest, touching, list, ragged, n, last, first, a, b }) => list ? ({
    label: ragged ? 'Last line flung to the edges' : 'Spacing set by how many fit',
    line: ragged ? `This list's last line holds ${last} of ${first}, so they are spread to the edges, out of line with the items above.` : `These ${n} items are spread by the space left over. When they wrap, a last line with fewer is flung to the edges.`,
    reason: 'Spread by left-over space, each line is spaced by how many items it holds. A list is spaced by a decision, the same on every line.',
  }) : ({
    // the two parts named by their first words when they have any (U3)
    label: touching ? 'Parts of this row touch' : 'Gap set by left-over space',
    line: ((both) => touching ? `${both ?? 'These parts'} touch: nothing but left-over space keeps them apart, and there is none left.` : `${both ?? 'These parts'} are ${px(closest)} apart only because that much space is left over. A longer title closes it.`)(a && b ? `“${a}” and “${b}”` : null),
    reason: 'The distance between neighbours is a decision. Left to whatever space remains, it closes to nothing.',
  }),
  'words-on-layers': ({ share, lc, need, covered, what, elsewhere, fade }) => ({
    label: 'Words lose their ground',
    line: covered ? `The ${what} covers ${share}% of these words.`
      : `Where the ${what} passes under these words (${share}% of them), they read at Lc ${lc}; they need ${need}.${elsewhere ? ` They fade to ${fade}% on the rest too, so for a moment nothing reads.` : ''}`,
    reason: 'Words have to change with what is under them: a fill or layer that slides beneath them takes their contrast with it.',
  }),
  'text-collision': ({ how, other }) => ({
    label: 'Words run into other words',
    line: how === 'run' ? `This runs straight into “${other}”, with no space between them.` : how === 'tight' ? `This sits so close to “${other}” that their letters meet.` : `This is drawn on top of “${other}”.`,
    reason: 'Two texts that touch read as one, or not at all.',
  }),
  'list-wrap': ({ over, n }) => ({
    label: over ? 'List runs off its row' : 'List can run off its row',
    line: over ? `This list of ${n} runs ${px(over)} past its row, because the row doesn’t wrap.` : `This row holds a list (${n} today) that can only grow sideways. A longer list or a narrower screen runs it off the edge.`,
    reason: 'A flex row does not wrap unless it is told to, and a list has whatever length its data has.',
  }),
  'image-stretch': ({ tall }) => ({
    label: tall ? 'Picture pulled tall by its row' : 'Picture can be pulled tall',
    line: tall ? `This picture is drawn ${px(tall)} taller than its shape, to match the height of its row.` : 'This picture takes the height of its row. When the words beside it wrap to more lines, it is pulled tall.',
    reason: 'A flex row stretches its items to its own height, and a picture given only a width is stretched with them.',
  }),
  'background-tile': ({ now, wide }) => ({
    label: now ? 'Background photo repeats' : 'Background photo can repeat',
    line: now ? `This photo is drawn again ${wide ? 'beside' : 'below'} itself, because the box is bigger than the photo.` : 'This photo fits its box today. On a wider screen or a taller section it is drawn again beside itself.',
    reason: 'A background repeats unless it is told not to. A pattern is meant to; a photo is one picture.',
  }),
  'fixed-column': ({ fixed, at }) => ({
    label: 'Fixed column on every screen',
    line: `These columns keep ${px(fixed)} fixed at every width, so on a phone the rest is squeezed or runs off the side.`,
    reason: `A fixed column needs a one-column form where it no longer fits. Keep the columns from ${px(at)} up.`,
  }),
  'sticky-room': ({ spare }) => ({
    label: 'Set to stick, but can’t',
    line: `This is set to stay in view as the page scrolls, but it is stretched ${px(spare)} past its own content, to the full height of its row, so it has no room to stay in view.`,
    reason: 'A sticky element moves only inside its parent’s box. Stretched to the same height, it scrolls away with the page.',
  }),
  'image-ground': ({ n, broken }) => ({
    label: broken ? 'Words lost without the picture' : 'Words rely on the picture',
    line: n > 1 ? `${n} lines over this picture can only be read while it shows.` : 'The words over this picture can only be read while it shows.',
    reason: 'A picture can load late, or not at all. Then the words sit on the colour under it.',
  }),
  'image-fit': ({ by, wide }) => ({
    label: by ? 'Picture is stretched' : 'Picture can be stretched',
    line: by ? `This picture is drawn ${by}% ${wide ? 'wider' : 'taller'} than it is.` : 'This picture fits its box today. One of another shape, or a wider screen, will stretch it.',
    reason: 'Its box is set on both sides, and a picture is pulled to fill whatever box it is given.',
  }),
  'elevation-ladder': ({ blur, level }) => ({
    label: 'Shadow a step too close',
    line: `This shadow blurs ${px(blur)}; the page’s ${px(level)} level is too close to tell apart.`,
    reason: 'Elevation reads in clear steps. Two heights this close look like one height done twice.',
  }),
  'layered-shadow': ({ blur }) => ({
    label: 'Shadow is one big blur',
    line: `One ${px(blur)} blur looks like a smudge. Stack a few smaller ones.`,
    reason: 'Real shadows have a sharp part and a soft part.',
  }),
  'scale-from-zero': ({ name }) => ({
    label: 'Grows from nothing',
    line: `${name} starts at scale 0, so it seems to come from nowhere.`,
    reason: 'Start near full size, at 0.95, and fade in.',
  }),
  'z-index-war': ({ z }) => ({
    label: 'z-index too high',
    line: `z-index ${z} in the middle of the page.`,
    reason: 'Big numbers fight other components. Give the component its own layer instead.',
  }),
  'content-align': ({ pl }) => ({
    label: 'Text off the column',
    line: `These words start ${px(pl)} in from the words around them.`,
    reason: 'Line up the words, not the boxes. Let the background stick out.',
  }),
  'button-padding': ({ side, top }) => ({
    label: 'Sides too tight',
    line: `${top === undefined || Math.abs(top - side) < 0.5 ? `${px(side)} on every side` : `${px(side)} on the sides and ${px(top)} on top`}. Text buttons need about twice as much on the sides.`,
    reason: 'Words are wide, so equal padding looks cramped left and right.',
  }),
  'icon-side': ({ side, less }) => ({
    label: 'Too much space by the icon',
    line: `The icon side has the same ${px(side)} as the text side. Take ${px(side - less)} off it.`,
    reason: 'Icons carry their own space inside them.',
  }),
  measure: ({ chars }) => ({
    label: 'Lines too long',
    line: `About ${chars} characters a line. Readers lose their place after 75.`,
    reason: 'Short lines are easier to follow back to the start.',
  }),
  leading: ({ big, size, ratio }) => ({
    label: big ? 'Lines too far apart' : 'Lines too close',
    line: `${px(size)} text with line height ${ratio}. ${big ? 'Big text needs about 1.2.' : 'Body text needs about 1.5.'}`,
    reason: 'Bigger text needs less line height, smaller text more.',
  }),
  tracking: ({ caps, size }) => ({
    label: caps ? 'Capitals too tight' : 'Big text too loose',
    line: caps ? `${px(size)} capitals with no letter spacing.` : `${px(size)} text with extra letter spacing.`,
    reason: 'Small capitals need a little more space. Big text needs a little less.',
  }),
  'tabular-nums': ({ ticking } = {}) => (ticking ? {
    label: 'Number jitters as it changes',
    line: 'Each digit here is a different width, so the number shifts every time it changes.',
    reason: 'Tabular numbers make every digit the same width.',
  } : {
    label: 'Numbers don’t line up',
    line: 'Each digit here is a different width, so the column wobbles.',
    reason: 'Tabular numbers make every digit the same width.',
  }),
  'heading-widow': ({ word }) => ({
    label: 'One word on the last line',
    line: `“${word}” sits alone on the last line.`,
    reason: 'Balanced lines look intended.',
  }),
  'one-light': ({ up, odd, light }) => (odd !== undefined ? {
    label: 'A second light',
    line: `This shadow falls ${Math.abs(odd - light)}° away from every other shadow on the page.`,
    reason: 'Shadows say where the light is. One that falls another way puts a second lamp in the room, and the thing looks pasted on.',
  } : {
    label: 'Shadow from the wrong side',
    line: `This shadow falls ${up ? 'up' : 'sideways'}. Shadows on a page fall down.`,
    reason: 'Every shadow on a page should come from the same light.',
  }),
  'border-on-shadow': ({ color }) => ({
    label: 'Border fights the shadow',
    line: `A solid ${color} border on a raised surface.`,
    reason: 'A see-through border blends with what’s behind it.',
  }),
  contrast: ({ lc, size, need }) => ({
    label: 'Hard to read',
    // the scale said once: a bare 45 read as "45 of what?" next to the 4.5:1 people know (U48)
    // the need is for this size, not a class of text: 16px body text called "small text" read oddly (U48)
    line: `Contrast is ${lc} on the APCA scale at ${px(size)}. Text this size needs ${need}.`,
    reason: 'Measured with APCA, which tracks what people can actually read.',
  }),
  'disabled-contrast': ({ o, lc }) => ({
    label: 'Disabled text unreadable',
    line: `Faded to ${o}, the words drop to contrast ${lc}.`,
    reason: 'Opacity fades the words along with the button.',
  }),
  'hit-target': ({ w, h, min }) => ({
    label: 'Too small to tap',
    line: `${w}×${h}. People miss anything under ${min}×${min}.`,
    reason: 'The tap area can be bigger than what’s drawn.',
  }),
  'column-edge': ({ d, dir, name }) => ({
    label: 'Off the line',
    line: `${name ?? 'This row'} starts ${d}px ${dir} of where the rows around it start.`,
    reason: 'Rows of one column share one edge. A few pixels off reads as a mistake.',
  }),
  'sibling-match': ({ kind, d, dir, name, noun, mine, want, where }) => {
    const who = `${where ? `In ${where}'s row, ` : ''}${kind === 'icon' ? `the ${name ?? 'this'} icon` : name ?? 'This one'}`;
    const Who = who[0].toUpperCase() + who.slice(1);
    return kind === 'icon' ? { label: 'Icon off its label', line: `${Who} sits ${d}px ${dir} than the other icons beside their labels.`, reason: 'An icon off its label’s middle makes the row look misaligned.' }
      : kind === 'height' ? { label: 'One size off', line: `${Who} is ${d}px ${dir} than the other ${noun}.`, reason: 'Buttons of different heights in one row don’t line up top and bottom.' }
      : { label: 'Corners don’t match', line: `${Who} has ${mine} corners; the other ${where ? 'ones in its place' : noun} are ${want}.`, reason: 'Mixed corners make one set of pieces look like two.' };
  },
  'media-size': ({ mine, mode }) => ({
    label: 'One size off',
    line: `This one is ${mine}px. The rest of the list is ${mode}px.`,
    reason: 'Different sizes in one list look like a mistake.',
  }),
  'truncate-intent': () => ({
    label: 'Cut off, no way to see it',
    line: 'This text is cut off and nothing shows the rest.',
    reason: 'Put the full text in a title or a tooltip.',
  }),
  'clipped-label': ({ both, start, lost }) => ({
    label: 'Words chopped by their box',
    line: both ? 'These words lose both ends, with nothing to say there is more.' : start ? 'These words lose their start, with nothing to say there is more.' : 'These words stop at the edge of their box, with nothing to say there is more.',
    reason: lost ? 'It asks for a “…”, and a flex or grid box never draws one.' : 'A “…” tells the reader the words go on. A clean chop reads as a different word.',
  }),
  'ellipsis-early': ({ free, need }) => ({
    label: 'Cut off with room to spare',
    line: `This is cut off ${px(need)} short, and its row has ${px(free)} free.`,
    reason: 'Cut a label only when the row is full.',
  }),
  'scrollbar-gutter': () => ({
    label: 'Jumps when it scrolls',
    line: 'The content moves sideways when the scrollbar appears.',
    reason: 'A stable gutter keeps room for the scrollbar.',
  }),
  'bold-hover': () => ({
    label: 'Row jumps on hover',
    line: 'Bold on hover makes the words wider, so things move.',
    reason: 'Bold text is wider than regular text.',
  }),
  'hanging-quote': () => ({
    label: 'Quote mark inside the edge',
    line: 'The opening quote pushes the first line in.',
    reason: 'Hang the quote outside so the letters line up.',
  }),
  'caps-case': () => ({
    label: 'Punctuation sits low',
    line: 'Hyphens and brackets sit low between these capitals.',
    reason: 'The font’s case feature lifts them.',
  }),
  'gradient-space': () => ({
    label: 'Gradient goes grey',
    line: 'This gradient goes grey in the middle.',
    reason: 'Mixing in OKLCH keeps the colour bright.',
  }),
  'input-zoom': ({ size }) => ({
    label: 'Zooms on iPhone',
    line: `This field’s text is ${px(size)}. iPhone zooms in on anything under 16px.`,
    reason: 'Safari zooms in when the field is focused, and stays zoomed.',
  }),
  'anchor-offset': ({ id, header }) => ({
    label: 'Hidden under the header',
    line: `Linking to #${id} puts it under the ${px(header)} header.`,
    reason: 'scroll-margin-top leaves room for the header.',
  }),
  'middle-truncate': ({ text }) => ({
    label: 'Path cut at the wrong end',
    line: `${text} is cut at the end, where the name is.`,
    reason: 'Cut paths and ids in the middle.',
  }),
  'text-wrap-role': ({ heading, lines }) => ({
    label: heading ? 'Heading lines uneven' : 'Ragged paragraph',
    line: heading ? `This heading breaks into ${lines} uneven lines. Use text-balance.` : `${lines} lines, and the last one is left to chance. Use text-pretty.`,
    reason: heading ? 'Balanced lines read as one thought.' : 'Pretty wrapping avoids a lonely last word.',
  }),
  'continuous-corners': ({ r }) => ({
    label: 'Corners could be smoother',
    line: `${px(r)} round corners on a big surface. A squircle looks softer.`,
    reason: 'Curvature that eases in looks gentler than a circle’s arc.',
  }),
  'optical-sizing': ({ family }) => ({
    label: 'Optical size turned off',
    line: `${family} has an optical-size axis, but it’s switched off here.`,
    reason: 'With optical size on, small text gets sturdier shapes and big text finer ones.',
  }),
  'tinted-shadow': ({ ground }) => ({
    label: 'Grey shadow on colour',
    line: `A grey shadow on ${ground} looks dirty. Tint it with that colour.`,
    reason: 'Real shadows on colour take the colour, darker.',
  }),
  'eased-scrim': () => ({
    label: 'Scrim has a hard edge',
    line: 'This fade goes from dark to clear in a straight line, so its edge shows.',
    reason: 'An eased fade (more stops, dropping fast then slow) has no visible edge.',
  }),
  'pure-black-white': ({ black, tinted }) => ({
    label: black ? 'Pure black area' : 'Pure white area',
    line: black ? 'A large area of pure black. A tinted near-black reads better.' : tinted ? 'A large area of pure white, outside your surface colour.' : 'A large area of pure white. A white tinted toward your brand hue reads softer.',
    reason: black ? 'Pure black is harsh next to anything with colour.' : tinted ? 'Your other surfaces are tinted; this one escaped.' : 'Pure white glares on a large area; a slight tint is easier on the eye.',
  }),
  'content-size': ({ w, need }) => ({
    label: 'Fixed width crushes its words',
    line: `This is fixed at ${px(w)}, and its words need ${px(need)}. Let it fit its words.`,
    reason: 'Fixed sizes break with real content and translations.',
  }),
  'baseline-align': ({ off }) => ({
    label: 'Words sit at different heights',
    line: `Two sizes, centred, so their baselines are ${px(off)} apart. Align them.`,
    reason: 'Tops and centres of different sizes don’t line up to the eye; baselines do.',
  }),
  'row-lines': ({ parts, off, cards }) => ({
    label: 'Plans don’t line up',
    line: `Across these ${cards} cards, the ${parts.join(', the ')} ${parts.length > 1 ? 'sit' : 'sits'} at different heights, up to ${px(Math.round(off))} apart.`,
    reason: 'Plans are compared by reading straight across; a part that drifts down breaks the comparison.',
  }),
  'shared-edges': ({ edges, off, what }) => ({
    label: 'Lines start on different edges',
    line: `This card’s lines start on ${edges} edges; "${what}" is ${px(Math.abs(Math.round(off * 10) / 10))} ${off > 0 ? 'in from' : 'out past'} the rest.`,
    reason: 'A card is one column: lines that start on one edge read as one thing.',
  }),
  'action-fit': ({ kind, n, names, full }) => (kind === 'filled' ? {
    label: 'Two main buttons',
    line: `${n} solid buttons in one card (${names.join(', ')}), so none of them leads.`,
    reason: 'One solid button says what to do; two equal ones make people stop and choose.',
  } : {
    label: 'Buttons differ across plans',
    line: `${full} of ${n} plans have a button that spans the card; the others fit their words.`,
    reason: 'The same action drawn the same way across a row reads as the same choice.',
  }),
  'icon-cap': ({ off }) => ({
    label: 'Icon sits off the text',
    line: `The icon’s centre is ${px(Math.abs(off))} ${off > 0 ? 'below' : 'above'} the middle of the capitals beside it.`,
    reason: 'Centring on the line box puts icons low; the eye reads the capitals’ middle.',
  }),
  'trim-leading': ({ pad, seen }) => ({
    label: 'Padding looks bigger than it is',
    line: `${px(pad)} of padding looks like ${px(seen)}. The line adds its own space.`,
    reason: 'A text box carries invisible space above and below the letters.',
  }),
  'heading-lead': ({ above, below, want }) => ({
    label: 'Heading sits nearer what came before',
    line: `${px(Math.round(above))} above the heading, ${px(Math.round(below))} below. It reads as the end of the last part.`,
    reason: `A heading belongs to what it introduces: give it at least ${px(want)} above.`,
  }),
  'pair-spacing': ({ kind, ab, bc }) => (kind === 'order' ? {
    label: 'Subtitle sits far from its title',
    line: `The subtitle is ${ab.toFixed(2)}em from the title, but ${bc.toFixed(2)}em from the text below it.`,
    reason: 'Things that belong together sit closer than things that don’t.',
  } : {
    label: 'Heading drifts away from its text',
    line: `The text starts ${ab.toFixed(2)}em below its heading: further than the heading is tall.`,
    reason: 'Past about one line of the heading, the text stops reading as the heading’s.',
  }),
  'card-optical-padding': ({ top, left }) => ({
    label: 'Card looks taller on top',
    line: `The first letters sit ${px(Math.round(top))} from the top edge, ${px(left)} from the side.`,
    reason: 'The first line carries space above its capitals, so equal padding looks bigger on top.',
  }),
  'weight-levels': ({ w, used }) => ({
    label: 'One weight too many',
    line: `Weight ${w} appears here, but the page mostly uses ${used}. Use one of those.`,
    reason: 'Two or three weights make a clear hierarchy; every extra level weakens the others.',
  }),
  'grey-levels': ({ used }) => ({
    label: 'One grey too many',
    line: `This text grey isn’t one of the ${used} greys the page mostly uses.`,
    reason: 'Two or three text colours make a clear hierarchy; a fourth reads as a mistake.',
  }),
  rhythm: ({ g, steps }) => ({
    label: 'Off the page’s rhythm',
    line: `This stack is ${px(g)} apart; the page keeps to ${steps}.`,
    reason: 'Repeating a few gaps down the page is what makes it feel even.',
  }),
  'optical-centre': ({ by, dir }) => ({
    label: 'Icon looks off-centre',
    line: `Centred by its box, the icon looks off. Move it ${px(by)} ${dir}.`,
    reason: 'The eye centres a shape by its weight, not its box.',
  }),
  overshoot: ({ rd, sq }) => ({
    label: 'Round icon looks smaller',
    line: Math.abs(rd - sq) <= 0.5 ? `The round icons are drawn the same ${px(sq)} as the square ones, so they read smaller.` : `The round icon is ${px(rd)}, the square ones ${px(sq)}. Make it a bit bigger.`,
    reason: 'A circle covers less than a square of the same width, so it reads smaller.',
  }),
  'stroke-weight': ({ w, usual, big }) => ({
    label: big ? 'Icon stroke too heavy' : 'Icon stroke doesn’t match',
    line: big ? `This big icon’s stroke grew to ${px(w)}.` : `This icon’s stroke is ${px(w)}. Next to text this weight, you use ${px(usual)}.`,
    reason: 'An icon’s line should weigh what the words beside it weigh.',
  }),
  'scroll-cue': ({ x }) => ({
    label: 'Hidden content, no hint',
    line: `This area scrolls ${x ? 'sideways' : 'down'}, but has no scrollbar or fade to say so.`,
    reason: 'Without an edge cue, people think they’ve seen everything.',
  }),
  'press-feedback': ({ idiom }) => ({
    label: 'No response to a press',
    line: `Nothing changes on press. Your other buttons use ${idiom}.`,
    reason: 'A press that shows nothing feels like it didn’t register.',
  }),
  'exit-faster': ({ enter, exit }) => ({
    label: 'Leaves as slowly as it came',
    line: `It opens and closes in ${enter}ms. Close it in ${exit}ms.`,
    reason: 'People are done with it when they close it. Waiting feels slow.',
  }),
  interruptible: () => ({
    label: 'Can’t reverse midway',
    line: 'Open and close are keyframes, so closing midway jumps to the start.',
    reason: 'A transition reverses from where it is.',
  }),
  // ── headless rules (pairs, probes, structure: craft-headless.js) ──
  'dark-elevation': ({ blur }) => ({
    label: 'Shadow does nothing in dark',
    line: `This ${px(blur)} shadow can’t show on a dark surface.`,
    reason: 'In the dark, a surface rises by getting lighter, or by a light edge on top.',
  }),
  'dark-weight': ({ weight, size }) => ({
    label: 'Light text looks heavy on dark',
    line: `Weight ${weight}, ${px(size)}: light on dark looks bolder than on white.`,
    reason: 'Light text glows into a dark ground. Smooth it, or lighten the weight in dark.',
  }),
  'skeleton-match': ({ was, now }) => ({
    label: 'Skeleton is the wrong size',
    line: `The skeleton is ${px(was)} tall. What loads in is ${px(now)}.`,
    reason: 'When the real content lands, everything under it jumps.',
  }),
  'scroll-cue-seen': () => ({
    label: 'No sign there is more to scroll',
    line: 'The edges look the same at the top as at the end.',
    reason: 'People can’t tell more is hidden. Fade the edge that has more behind it.',
  }),
  'spinner-timing': ({ ms, press }) => ({
    label: 'Spinner flashes',
    line: press ? `The spinner shows ${ms}ms after the press and flashes on quick replies.` : `On a quick reply this spinner shows for just ${ms}ms.`,
    reason: 'A blink is worse than nothing. Wait 200ms, then keep it up for 500ms.',
  }),
  'press-feedback-probe': ({ first }) => ({
    label: 'No response to a press',
    line: first === null ? 'Nothing changes while this is pressed.' : `It answers a press after ${first}ms.`,
    reason: 'Answered within 100ms, a press feels connected. Later, it feels broken.',
  }),
  'interruptible-probe': () => ({
    label: 'Jumps when reversed',
    line: 'Closed halfway, it jumps back to the start of its exit.',
    reason: 'Keyframes restart from the first frame. A transition reverses from where it is.',
  }),
  'menu-pointerdown': ({ release } = {}) => (release ? {
    label: 'Release picks nothing',
    line: 'Press, drag to an item and let go: nothing is picked.',
    reason: 'The menu opens on the press, but its items choose on click, and a drag that began on the button never clicks them.',
  } : {
    label: 'Menu opens late',
    line: 'This menu waits for the mouse button to come back up.',
    reason: 'Opening on the press feels instant, and lets people press, drag and release to pick.',
  }),
  'tooltip-delay': ({ kind, ms }) => ({
    label: { quick: 'Tooltip flickers', slow: 'Tooltip is slow', skip: 'Next tooltip waits again', cool: 'Tooltip forgets too fast' }[kind],
    line: { quick: `The tooltip shows after ${ms}ms, so it flickers as the mouse passes.`, slow: `The tooltip takes ${ms}ms to show.`,
      skip: `Moving to the next tooltip waits ${ms}ms again.`, cool: `Coming back after 100ms waits ${ms}ms again.` }[kind],
    reason: { quick: 'Wait about 500ms for the first one, so a pass-over shows nothing.', slow: 'Past a second, people think there isn’t one. About 500ms works.',
      skip: 'Once one is open, the next should show at once.', cool: 'Keep the wait off for about 300ms after one closes.' }[kind],
  }),
  'palette-motion': ({ enter, combo }) => ({
    label: 'Shortcut opens slowly',
    line: `${combo} opens it, and it can't be read for ${enter}ms.`,
    reason: 'A shortcut people use all day shouldn’t make them wait on motion.',
  }),
  'submenu-path': () => ({
    label: 'Submenu closes on the way',
    line: 'The submenu closes when the pointer crosses the next item.',
    reason: 'People cut corners. Give it a safe triangle, or 300ms of grace.',
  }),
  overdrag: ({ kind }) => ({
    label: kind === 'dead' ? 'Hard stop when dragged' : 'No limit when dragged',
    line: kind === 'dead' ? 'Drag it past its end and it stops dead.' : 'Drag it as far as you like and it follows, with no limit.',
    reason: 'Past its limit, something should give: move less than the pointer, then spring back.',
  }),
  'touch-manipulation': ({ drag }) => ({
    label: drag ? 'Page scrolls under the drag' : 'Tap flashes grey on phones',
    line: drag ? 'Dragging this also scrolls the page on a phone.' : 'Tapping this flashes it grey on a phone.',
    reason: drag ? 'Set touch-action: none, so the drag keeps the touch.' : 'Browsers add a grey tap highlight to custom controls. Turn it off.',
  }),
  // ── end of headless rules ──
};

// A rule's words as the finding's fields: what (its label), title (its line), because (its reason).
export function say(rule, n = {}) {
  const [pack, short] = String(rule).split('/');
  const w = (pack === 'craft' ? CRAFT[short] : PACK_DATA.find((p) => p.id === pack)?.words[short])?.(n);
  return w ? { what: w.label, title: w.line, because: w.reason } : {};
}

// ── the fix panel ─────────────────────────────────────────
// docs/copy/voice.md and the better-writing skill (jakub.kr/skills#better-writing): plain words, one idea per
// sentence, verb-first buttons, parallel status ("Applying 3 changes…" → "3 changes applied"), an example in a
// placeholder, never an internal name. The panel passes numbers and names; every sentence it shows is made here.
const plural = new Intl.PluralRules('en');
const count = (n, one, other) => `${new Intl.NumberFormat('en').format(n)} ${plural.select(n) === 'one' ? one : other}`;
// what a property is called, for a type finding (tracking is letter spacing, not a size)
const TYPE = { 'letter-spacing': 'Letter spacing', 'line-height': 'Line height', 'font-size': 'Text size', 'font-weight': 'Weight', 'font-family': 'Font' };
// what an arbitrary class writes, as written: text-[length:calc(var(--z)*12px)] → calc(var(--z)*12px)
export const written = (cls) => { const m = /\[(?:[a-z-]+:)?(.+)\]!?$/.exec(String(cls ?? '')); return m ? m[1].replace(/_/g, ' ') : null; };
const FAMILY = { spacing: 'Spacing', radius: 'Corner', color: 'Colour', elevation: 'Shadow', shadow: 'Shadow', z: 'Layer order', motion: 'Timing' };

export const FIX = {
  // a Tailwind default in hand (U15, U16, 2026-11-20): the headline names the class, so two in a row read apart; the
  // detail says what it is, and when one of your tokens is the same size, that nothing moves and why to take it
  frameworkHead: (n, noun, cls, prop) => `${n} ${noun} use${n === 1 ? 's' : ''} ${cls}, Tailwind’s default ${prop}`,
  frameworkSame: (value, token) => `is ${value}, the same as your ${token}. Use your name for it, so it changes when your theme does.`,
  frameworkOff: (value, prop, tokens) => `is ${value}, Tailwind’s size, not one of your ${prop} tokens: ${tokens}.`,
  // rest
  // one unit everywhere a count is shown: a fix, one cause wherever it is used (owner, 2026-11-20, U4 and U50)
  problems: (n) => count(n, 'fix', 'fixes'),
  // the Blueprint bar (docs/design/one-bar.md)
  // all: the picker's first row; thisElement: the same row after an Alt+click, when only that element is read (U31, U50)
  // using: while Space is held, the page takes the clicks (U53); picking: Inspect an element has started (U51)
  look: 'Show me',
  bar: { startHere: 'Start here', inShape: 'In Shape', ofKind: 'Of this kind', all: 'Everything', allCovers: 'Counted on this screen at this width. The page check also reads other widths, states and the keyboard, so its count differs.', thisElement: 'This element', using: 'Using the page', spaceHint: 'To click the page itself, hold Space.', picking: 'Click an element to inspect it. Esc stops.', more: 'More', less: 'Fewer tools', close: 'Close', setup: (n) => count(n, 'setup step', 'setup steps'), setupOptional: 'Setup steps (optional)', review: 'Review',
    tools: { history: 'History', help: 'Help', pick: 'Inspect an element' } },
  fixes: (n) => count(n, 'fix', 'fixes'),
  notes: (n) => count(n, 'note', 'notes'),
  // places are spots in your code; one drawn many times on the page says both
  // `here`: one element is read (an Alt+click), so what is drawn is counted inside it; the page beyond it is said apart
  // ("The same code draws N other places on this page"), never as a second page count
  places: (n, shown = n, here = false) => (shown > n ? `${count(n, 'place', 'places')} in your code · ${shown} ${here ? 'here' : 'on the page'}` : count(n, 'place', 'places')),
  // what a screen reader hears when a fix is put in hand
  inHand: (position, cls, what, n) => `${position}: ${cls}. ${what}, ${count(n, 'place', 'places')}.`,
  // where this one is in the list you work through: one count for fixes and notes, the bar's own (U4, U47)
  position: (g, list) => `${list.indexOf(g) + 1} of ${list.length}`,
  stillChecking: 'checking…',
  unchecked: (n) => `${count(n, 'element', 'elements')} can’t be checked`,
  uncheckedTitle: 'Not in your code: drawn by a library, or added to the page at runtime.',
  checking: 'Checking this page…',
  // the server answers 503 until it has read the project once (a large app takes a minute): the page waits for that
  reading: 'Reading your project first. The page is checked when that’s done…',
  checkingElement: 'Checking this element…',
  // the text editor (docs/design/text-editor.md): Alt+click on words opens their own values, problem or not
  text: {
    region: (name) => `Edit ${name}`,
    labels: { style: 'Style', 'font-size': 'Size', 'font-weight': 'Weight', 'line-height': 'Leading', 'letter-spacing': 'Tracking', 'text-transform': 'Case', color: 'Colour' },
    cases: { none: 'As written', uppercase: 'UPPER', lowercase: 'lower', capitalize: 'Title' },
    // the same cases inside a sentence: "Changed case to title case on Link", "uppercase from the page"
    casesSaid: { none: 'as written', uppercase: 'uppercase', lowercase: 'lowercase', capitalize: 'title case' },
    lists: (name) => `${name}, lists`,
    fromPage: (v) => `${v} from the page`,
    fromStyle: (name) => `From ${name}`,
    notStyle: (name) => `Set here, not from ${name}`,
    closest: (name) => `Closest: ${name}`,
    noStyle: 'No style',
    // the hierarchy, on the scale (overlay/src/hierarchy.js): the element's role among its peers
    fitsHere: 'fits its place',
    breaksHere: 'breaks the order',
    // a level at the same size is set apart by weight, never "below" or "above" it
    fitsSize: (role, up, down) => `Fits as the ${role}${up ? (up.same ? `, at the ${up.role}’s size (${up.n}px) in a lighter weight` : `, below the ${up.role} (${up.n}px)`) : ''}${down ? `${up ? ' and' : ','} ${down.same ? `at the ${down.role}’s size (${down.n}px) in a heavier weight` : `above the ${down.role} (${down.n}px)`}` : ''}.`,
    fitsWeight: (role, beside) => beside.length ? `Fits as the ${role}: at this size, its weight sets it apart from the ${beside.join(' and the ')}.` : `Fits as the ${role}.`,
    closestShort: (name) => `closest ${name}`,
    dragOr: 'Drag the field, or',
    letGo: 'Let go to use it',
    use: 'use',
    back: 'back',
    cancel: 'cancel',
    reach: (n) => n === 1 ? 'The same code draws 1 other place on this page. A change here changes it too.' : `The same code draws ${n} other places on this page. A change here changes them too.`,
    byHand: (v) => `${v}, hard-coded. Pick it to use the step.`,
    offScale: (v, lo, hi) => lo && hi ? `${v} isn’t in your scale. Nearest: ${lo} or ${hi}.` : `${v} isn’t in your scale. Nearest: ${lo ?? hi}.`,
    setIn: (why) => `Set in code: ${String(why ?? '').replace(/\.$/, '')}.`,
    empty: (label) => `Your theme has no ${label.toLowerCase()} steps.`,
    down: 'React Plumber isn’t running, so nothing can be written.',
    unreachable: 'Can’t find where this is written, so it can’t be edited.',
    problems: (n) => `${count(n, 'fix', 'fixes')} here`,
    show: 'Show',
    // a value the page works out (clamp, var, calc): what it shows now, and the value as written
    fluid: (v, now) => `Fluid: ${v}. ${now} at this width.`,
    inCode: 'Change it in your code.',
    // a style sets a fixed size, which would replace the fluid one
    styleFluid: 'The size is fluid, and a style would fix it. Change it in your code.',
    // digits typed that aren't a step: the step Enter uses
    typedNearest: (typed, step) => `${typed} isn’t a step. Enter uses ${step}, the nearest.`,
    ownBox: 'Its own box (⌥↑): padding, shadow, motion. ⌥↓ comes back.',
    // a text style worn, but not measured: the size the words have here
    styleHere: (px) => `${px} here`,
    styleDiffers: (name, step, here) => `${name} is ${step}, but these words measure ${here}: something else sets their size.`,
    // the classes come in through a prop of another name where it's used: the card can't write that prop
    passedIn: (prop) => `Its classes come in as ${prop} where it’s used, so they can’t be changed here. Change them in your code.`,
    upBox: 'Up to the box that holds these words (⌥↑). ⌥↓ comes back.',
    changed: (label, to, name) => `Changed ${label.toLowerCase()} to ${to} on ${name}`,
    styled: (style, name) => `${name} uses ${style} now`,
  },
  // the element card (elementcard.js): any element that isn't words. Shadow › and Motion › open their own editors
  card: {
    region: (name) => `Edit ${name}`,
    shadow: 'Shadow',
    motion: 'Motion',
    none: 'None',
    setInCode: 'Set in code',
    // the levels above an element, in its card's header (⌥↑ goes up one, ⌥↓ back down)
    levels: 'Levels above it',
    exitIdle: 'Its exit plays when something sets data-state="closed" on it. Nothing does yet, so only the entrance plays.',
    upOne: 'Up a level (⌥↑). ⌥↓ comes back.',
    upTo: (tag) => `Up to this ${tag}`,
    // where its classes are written (locate.js classSiteOf): nowhere it can be changed, or in more than one place
    builtInCode: 'Its classes are built in code, so they can’t be changed here. Change them in your code.',
    splitClasses: 'These classes are written in different places, so they can’t be changed in one go. Change them in your code.',
    // a class added where the element's classes come from its component's own code, when where it is used isn't known
    addShared: 'A class added here goes inside its component, so it would change every copy. Add it where this one is used, in your code.',
    triggers: { hover: 'On hover', press: 'On press', focus: 'On focus', enter: 'Entrance', exit: 'Exit', layout: 'On layout' },
    tabs: { hover: 'Hover & press', enter: 'Entrance' },
    strip: { shadow: 'Shadows', hover: 'Hover and press', enter: 'Entrances' },
    stripHint: 'Point at one to try it on your element. Click to take it.',
    now: 'now',
    yours: 'yours',
    same: (name) => `= ${name}`,
    close: (name) => `≈ ${name}`,
    fresh: 'new',
    needs: 'motion/react',
    pickShadow: 'Pick a shadow in the strip. Each one is tried on your element as you point at it.',
    pickMotion: 'Pick a motion in the strip. Each one plays on your element.',
    yoursSay: 'yours',
    useYours: (name) => `Use your ${name}`,
    addAnyway: (name) => `Add ${name} anyway`,
    addOne: 'Add one for this',
    everywhere: 'Change yours everywhere',
    from: (library, licence) => [library, licence].filter(Boolean).join(' · '),
    light: (deg, height, soft) => `${deg}° · height ${height} · softness ${soft}`,
    sun: 'Light. Drag it to move it.',
    overshoots: 'overshoots',
    settles: 'settles',
    spring: 'A spring: it settles by itself. Drag the time to speed it up.',
    moves: (n) => `moves ${n}px`,
    scales: (n) => `scales to ${n}`,
    writes: 'Writes',
    reading: 'Reading what it writes…',
    nothing: (name, what) => `${name} already uses ${what}. Nothing to write.`,
    blocked: 'Needs motion/react, which this project doesn’t have. Nothing is written.',
    writeIt: 'Write it',
    pickOne: 'Pick one',
    play: 'Play',
    back: 'back',
    used: (name, recipe, files) => `${name} uses ${recipe} now${files.length ? ` · wrote ${files.join(', ')}` : ''}`,
    // layout (layoutcard.js)
    layout: 'Layout',
    flex: 'Flex', grid: 'Grid',
    layoutNow: (mode, more) => [mode === 'grid' ? 'Grid' : mode === 'flex' ? 'Flex' : 'Block', more].filter(Boolean).join(' · '),
    stacked: 'Stacked', sideBySide: 'Side by side', oneLine: 'One line', wraps: 'Wrap onto new lines',
    direction: 'Direction', wrap: 'Wrap',
    columns: 'Columns', columnsHint: 'drag the lines on the element',
    nColumns: (n) => `${n} ${n === 1 ? 'column' : 'columns'}`,
    nextTrack: 'Click for the next size. Drag the line on the element to resize.',
    addColumn: 'Add a column', removeColumn: 'Remove the last column',
    follow: 'Rows follow these columns',
    followTag: 'subgrid',
    followOn: 'Each row’s own columns follow the grid, so what’s in the rows lines up down the list.',
    followOff: 'Each row is one cell of the grid.',
    noRows: 'Rows follow these columns needs rows inside it.',
    asWritten: 'This is how it’s written now.',
    putBack: 'Put back',
    layouts: 'Layouts',
    layoutsHint: 'Your element, laid out each way. Point at one to try it. Click to take it.',
    options: { stack: 'Stacked', row: 'Side by side', two: 'Two columns', lined: 'Lined up', fit: 'Fit as many as fit' },
    kinds: { flex: 'flex', grid: 'grid', sub: 'grid + subgrid' },
    laidOut: (name, mode, sub) => `${name} is ${mode === 'grid' ? (sub ? 'a grid now, its rows follow its columns' : 'a grid now') : 'a flex layout now'}`,
    line: (n) => `Drag to resize the columns either side of line ${n}`,
    // the spacing grammar, on the element
    spacing: 'Spacing',
    spacingHint: 'point at an edge on the element',
    spacingKeys: [['Scroll', 'or drag a band, a step at a time'], ['⇧', 'the pair'], ['⌘', 'all sides']],
    // a side whose value the element's own style sets: a class never wins over a style, so it takes no step
    spacingInStyle: 'Set in the element’s own style, which a class can’t override. Change it in your code.',
    sides: { top: 'top', right: 'right', bottom: 'bottom', left: 'left' },
    what: (kind, sides) => kind === 'gap' ? 'gap' : `${kind === 'pad' ? 'padding' : 'margin'} ${sides.length === 4 ? 'all sides' : sides.length === 2 ? `${sides[0]} and ${sides[1]}` : sides[0]}`,
    mates: (n) => `${n + 1} like it, one line of code`,
    fitBetween: (inside, around) => `Between: at least the space inside (${inside})${around ? `, at most the padding around (${around})` : ''}.`,
    fitAround: (between) => `Around: at least the gap between (${between}).`,
    fitInside: (between) => `Inside: at most the gap between (${between}).`,
    spaced: (name, what, px, mates) => `${name}: ${what} ${px}px${mates ? ` · ${mates + 1} places, one line of code` : ''}`,
    // the size handles on the element (sizecard.js)
    sizeGrip: { e: 'Drag to change the width', w: 'Drag to change the width', n: 'Drag to change the height', s: 'Drag to change the height', ne: 'Drag to change the width and height', nw: 'Drag to change the width and height', se: 'Drag to change the width and height', sw: 'Drag to change the width and height' },
    sizeFixed: (dim) => `Its ${dim} is set by the layout around it, so a ${dim} class wouldn’t change it here.`,
    sizeInStyle: (dim) => `Its ${dim} is set in the element’s own style, which a class can’t override. Change it in your code.`,
    sized: (name, parts, mates) => `${name}: ${parts.join(', ')}${mates ? ` · ${mates + 1} places, one line of code` : ''}`,
    sizeFree: 'hard-coded · let go of ⌥ to snap',
    // tidy this card (tidycard.js): the rules as sentences, never their ids
    // the step a write is in History's timeline: what the person did, in a word (history.js names the tick after it)
    steps: {
      edit: 'Edit', shadow: 'Shadow', motion: 'Motion', layout: 'Layout', spacing: 'Spacing', size: 'Size', tidy: 'Tidy', fix: 'Fix', styles: 'Text styles',
      text: (key) => ({ 'font-size': 'Size', 'line-height': 'Leading', 'letter-spacing': 'Tracking', 'font-weight': 'Weight', 'text-transform': 'Case', color: 'Colour', 'font-family': 'Font' }[key] ?? 'Text'),
    },
    tidy: {
      button: 'Tidy this card',
      title: 'Tidy',
      none: 'Nothing to tidy. This card already keeps its own order.',
      count: (n) => `${n} ${n === 1 ? 'change' : 'changes'}`,
      holdSpace: 'Hold Space to see it as it was',
      asItWas: 'As it was',
      theCard: 'the card',
      of: (who) => `of ${who}`,
      props: { 'font-size': 'Size', 'font-weight': 'Weight', gap: 'Space inside', padding: 'Padding', radius: 'Corner', 'margin-top': 'Space above' },
      // one change to every copy the code draws of the same thing
      like: (n) => `${n} like it.`,
      value: (prop, v) => prop === 'font-weight' ? ({ 100: 'Thin', 200: 'ExtraLight', 300: 'Light', 400: 'Regular', 500: 'Medium', 600: 'Semibold', 700: 'Bold', 800: 'ExtraBold', 900: 'Black' }[v] ?? String(v)) : `${v}px`,
      rules: {
        T3: 'Like the same line in the cards beside it.',
        T1: 'A step below the line above it, so the order reads.',
        S2: 'The gaps inside are even.',
        S1: 'Space inside the card is less than the space between cards.',
        S3: 'Space around the card is at least the space between cards.',
        L2: 'Its corner sits inside the card’s corner.',
      },
      noPlace: (what) => `${what} is left alone: it isn’t written anywhere it can be changed.`,
      tidied: (name, n) => `Tidied ${name}: ${n} ${n === 1 ? 'change' : 'changes'}`,
    },
  },
  // an Alt+click reads one element; its fix changes a line of code that also draws other places on the page
  // drawn copies are counted as copies, never as places (a place is a spot in the code): "here" inside the element read,
  // "more outside it" past it, one unit for both
  elsewhere: (n) => n === 1 ? 'The same code draws 1 more outside it on this page. The fix changes it too.' : `The same code draws ${n} more outside it on this page. The fix changes them too.`,
  clear: 'Nothing to fix on this page.',
  clearChecked: (n) => `Nothing to fix in what was checked. ${count(n, 'element', 'elements')} can’t be checked.`,
  start: 'Fix',
  applied: (n) => `${count(n, 'change', 'changes')} applied`,
  // a fix writes the moment it is taken: while it is written, then what it changed and where, with Undo
  writing: 'Writing it to your code…',
  writingPlaces: (n) => `Writing it to ${count(n, 'place', 'places')} in your code…`,
  added: (name, file) => `Added ${name} to ${String(file ?? '').split('/').pop()}`,
  addedUsed: (name, file, cls, n) => `Added ${name} to ${String(file ?? '').split('/').pop()} and used ${cls} at ${count(n, 'place', 'places')}`,
  changed: (from, to, n) => `Changed ${classSaid(from)} to ${classSaid(to)} at ${count(n, 'place', 'places')}`,
  addedBeside: (cls, n) => `Added ${classSaid(cls)} at ${count(n, 'place', 'places')}`,
  kept: (n) => `Kept as is at ${count(n, 'place', 'places')}. It won’t be flagged again.`,
  undo: 'Undo',
  undoing: 'Undoing…',
  undone: 'Undone. Your code is back as it was.',
  couldNotUndo: (why) => errorIs(why ?? '', 'stale-file') ? 'This file changed after the fix, so it can’t be undone here. Undo it in your editor.' : `Couldn’t undo. ${why ?? 'Check again.'}`,
  couldNot: 'Couldn’t apply. Check again.',
  changedSince: 'This file changed after we checked it. Check again.',
  // a cause whose places no element renders right now: in your code, in a part this page shows only sometimes
  offPage: (n) => n === 1 ? 'Nothing on the page shows this place right now. It’s in a part this page shows only sometimes. Fixing it still changes your code.' : `Nothing on the page shows these ${n} places right now. They’re in parts this page shows only sometimes. Fixing them still changes your code.`,
  // a cause whose every place is inside something closed: counted from your code, but nothing on screen to point at
  unseen: (n) => n === 1 ? 'You can’t see this place right now. It’s inside something closed, like a menu or a dialog. Fixing it still changes your code.' : `You can’t see these ${n} places right now. They’re inside something closed, like a menu or a dialog. Fixing them still changes your code.`,
  appliedSome: (done, total, why) => `${done} of ${count(total, 'change', 'changes')} applied. ${why ?? 'Couldn’t apply the rest. Check again.'}`,
  // a fix in hand: what is wrong, in a few words
  what(mark) {
    if (mark.family === 'craft') return mark.what ?? 'Doesn’t follow the craft rules';
    if (/framework/.test(mark.rule)) return 'From Tailwind, not your theme';
    if (/by-value|matches/.test(mark.rule)) return 'Same value as a token, hard-coded';
    if (/tier/.test(mark.rule)) return 'A raw token where a named one fits';
    if (/dead-class/.test(mark.rule)) return 'Class does nothing';
    if (/existence/.test(mark.rule)) return 'Uses a variable that doesn’t exist';
    if (mark.family === 'color' && (mark.props ?? []).includes('box-shadow')) return 'Shadow colour not in your theme';
    const name = (mark.family === 'type' && TYPE[mark.props?.[0]]) || FAMILY[mark.family] || 'Value';
    return `${name} not in your theme`;
  },
  // what to do, in a sentence
  adopt: 'Add it to your theme and it’s yours. Nothing in your code changes.',
  adds: (name, value, file) => ({ code: `${name}: ${value}`, file }),
  newStep: (what, value) => `Your theme has no ${what.toLowerCase()} of ${value}. Name it to add it.`,
  newStepHint: (n) => (n === 1 ? 'Then this place uses it' : n === 2 ? 'Then both places use it' : `Then all ${n} places use it`),
  becomes: (n) => (n === 1 ? 'This place becomes' : n === 2 ? 'Both places become' : `All ${n} places become`),
  newStepBad: 'Use lowercase letters, numbers and dashes',
  newStepExample: 'wide',
  // a first name for a new step, by what it is (edited freely; Enter takes it as it is)
  nameFor(namespace, value) {
    const n = parseFloat(value);
    if (namespace === '--tracking') return n < 0 ? 'tight' : 'wide';
    if (namespace === '--leading') return n < 1.3 ? 'tight' : 'loose';
    if (/clamp\(|vw|vh/.test(value)) return 'fluid';
    return { '--spacing': 'gutter', '--radius': 'round', '--shadow': 'soft', '--text': 'display', '--font-weight': 'strong' }[namespace] ?? 'custom';
  },
  craftToken: 'Your theme has no step for this. This adds it, then uses it here.',
  // a value as the code has it: typed by hand (p-[18px]), or worked out from names that aren't tokens (H_TICKS + GAP)
  // every one says what is wrong, not only what the value is (U4, 2026-11-20: "mt-8. This works out to 2rem." read as a fact)
  typed: (value, alone = true, worked = false) => `${worked ? `This works out to ${value}, which isn’t one of your tokens` : `${value} is hard-coded`}${alone ? ', and your theme has nothing close.' : '.'}`,
  // the value a class or a style expression writes, and whether it is worked out rather than typed
  valueOf: (mark, cls) => { const w = written(cls); return w != null ? { value: w, worked: false } : { value: mark.value, worked: !!cls && mark.value != null && !String(cls).includes(String(mark.value)) }; },
  // one place, in a sentence: what its outline says to a screen reader, and what the panel says when it has nothing to offer
  line(mark, cls = mark.text) {
    if (mark.family === 'craft') return mark.title;
    if (/dead-class/.test(mark.rule)) return `${cls} makes no CSS, so it does nothing.`;
    if (mark.family === 'color' && (mark.props ?? []).includes('box-shadow')) return 'This shadow’s colour isn’t in your theme.';
    if (/framework/.test(mark.rule) && mark.value) return FIX.tailwinds(cls, String(mark.value));
    const { value, worked } = FIX.valueOf(mark, cls);
    if (/^provenance\//.test(mark.rule) && !/by-value|matches|tier/.test(mark.rule) && value != null) return FIX.typed(value, false, worked);
    return mark.title;
  },
  outside: (file) => `Can’t check this. It’s written in ${file}, outside this project’s source. Add it to source in plumber.config.ts to check it.`,
  unreachable: 'Can’t reach this in your code, so it can’t be checked.',
  elementClear: 'Nothing to fix on this element.',
  shadowColour: 'The colour is part of this shadow. Use a shadow token for the whole value, or change the colour by hand.',
  // a length is said in pixels, the way you see it; a colour or a font stack is not read out (oklch(55.4% …) and
  // "ui-monospace, SFMono-Regular, …" are noise in a sentence)
  tailwinds: (cls, value) => {
    const m = /^(-?[\d.]+)(rem|px)$/.exec(String(value).trim()), px = m ? Math.round(parseFloat(m[1]) * (m[2] === 'rem' ? 16 : 1) * 10) / 10 : null;
    return `${cls}${px != null ? ` (${px}px)` : ''} won’t change when your theme does. Swap it for one of your own.`;
  },
  // why a Tailwind default is worth a note: it won't follow your theme
  frameworkWhy: 'Your theme has no token for it, so it won’t change when your theme does.',
  // buttons
  use: (label) => `Use ${classSaid(label)}`,
  addToTheme: 'Add to theme',
  keep: 'Keep as is',
  keepWhy: 'Why keep it?',
  keepExample: 'Set by the brand guide',
  keepPlaces: (n) => `Keep ${count(n, 'place', 'places')}`,
  cancel: 'Cancel',
  skip: 'Skip',
  // the "i" beside a craft finding: its rule's page in the docs (rule-docs.js), in a new tab
  why: 'Why this matters',
  whyLabel: (what) => `Why “${what}” matters (opens in a new tab)`,
};

// ── the dock ──────────────────────────────────────────────
// what the hover tag says about an element: its problems, or why there are none to say
export const TAG = {
  off: (n) => count(n, 'fix', 'fixes'),
  clean: 'Matches your theme',
  styledBy: (name) => `Styled by ${name}`,
  computed: 'Classes built in code',
  unstyled: 'No styles of its own',
  trying: 'Trying a fix',
  checking: 'Checking…',
  outside: 'Outside this project',
  notReact: 'Not drawn by React',
  notHydrated: 'Still loading',
  library: 'Drawn by a library',
  noMap: 'No source map',
  notPlaced: 'Not in your code',
  known: 'Known, recorded as intended',
};

export const DOCK = {
  starting: 'Checking your project…',
  // a start that runs long says why it may, then where to look
  startingLong: 'Still checking. A large app takes a minute…',
  startingStuck: 'Still checking. Your dev server’s terminal may say why…',
  failed: 'Couldn’t start. Check your dev server’s terminal.',
  // stopped after it was running: what happened in plain words, and that it is trying again on its own
  stopped: 'Plumber stopped.',
  retryIn: (s) => `Trying again in ${s}s`,
  retrying: 'Trying again…',
  retryNow: 'Try now',
  retryTitle: 'Start plumber’s reading again now',
  // stopped by something in your code: it waits for your fix
  needsEdit: 'Plumber can’t read your project.',
  needsEditNext: 'Save a fix and it reads it again.',
  back: 'Back. Plumber is ready again.',
  lostLong: 'Can’t reach your dev server. Is it still running?',
  open: 'Check this page',
  select: 'Click anything to change it',
  idle: 'Hold Alt to inspect',
  // ready for pages, still reading every file for the whole-app list (setup steps, the project page)
  reading: 'Reading your whole app…',
  readingTitle: 'You can inspect now. Your setup steps fill in once every file is read.',
  // while Blueprint is on, the fix bar has the count: the dock only says how to leave
  blueprint: 'Alt+B to close',
  // one element is read: Alt+B widens to the whole page, it does not close
  blueprintScoped: 'Alt+B for the whole page',
  applyChanges: (n) => `Apply ${count(n, 'change', 'changes')}`,
  history: 'History',
  historyTitle: 'Changes you applied. Undo any of them.',
  help: 'Keyboard shortcuts',
  helpTitle: 'Keyboard shortcuts (?)',
  blueprintTitle: 'Show every problem on this page (Alt+B)',
  pick: 'Select an element',
  pickTitle: 'Select an element (or hold Alt)',
  setup: (n) => count(n, 'setup step left', 'setup steps left'),
  setupTitle: (first) => `${first} Open setup to finish it.`,
};

// ── setup ─────────────────────────────────────────────────
// A setup step in the person's terms, by its readiness id; a step not listed keeps the server's words.
const FAMILY_WORDS = { spacing: 'spacing', color: 'colours', radius: 'corner radii', type: 'text styles', motion: 'timings', elevation: 'shadows', z: 'layer order (z-index) steps' };
export const SETUP = {
  title: 'Your setup',
  lead: (n) => `${count(n, 'setup step', 'setup steps')} left. Tick the ones to fix.`,
  required: 'Required',
  recommended: 'Recommended',
  unconfirmed: 'Not confirmed yet',
  fixed: 'Fixed',
  saved: (file) => `Saved to ${file}. Your dev server restarts, then this list updates.`,
  checkAgain: 'Check again',
  selected: (n) => (n ? `${n} selected` : 'Nothing selected'),
  written: (n) => `${count(n, 'change', 'changes')} written`,
  runThem: (n) => (n === 1 ? '1 selected · run it in your terminal, or copy it for your agent' : `${n} selected · run them in your terminal, or copy them for your agent`),
  copyForAgent: 'Copy for agent',
  copied: 'Copied',
  apply: (n) => `Apply ${n}`,
  applying: 'Applying…',
  applyTitle: 'Writes these changes to your config',
  step(q) {
    const tokens = /^read\.tokens\.(\w+)$/.exec(q.id)?.[1];
    if (tokens) return { title: `Add ${FAMILY_WORDS[tokens] ?? tokens} to your theme`, loses: `Without them, ${FAMILY_WORDS[tokens] ?? tokens} can’t be checked against your theme.` };
    return {
      // no config at all: the first step is choosing the rules (the page plumber opens), not a speed-up
      'fast.config': q.evidence?.[0]?.text === 'No React Plumber config' ? { title: 'Choose your rules', loses: 'Without them, Plumber can’t tell a choice from a slip, and every check reads your app from scratch.' }
        : { title: 'Make checks faster', loses: 'Without a config file, every check starts from scratch.' },
      'remember.baseline': { title: 'Start from today’s problems', loses: 'Every problem counts as new, so CI fails on all of them. Record today’s once you’ve looked them over, and only new ones fail.' },
      'write.watcher': { title: 'Check that saving updates the page', loses: 'Save any file once. If the page doesn’t update, applied changes won’t show until you reload.' },
      'write.refresh': { title: 'Turn on React Fast Refresh', loses: 'Without it, every fix reloads the whole page and what you were doing on it is lost. With it, a fix lands in place.' },
      'locate.react-dev': { title: 'Use the development build', loses: 'In a production build, clicking an element may not find its component.' },
      'locate.stamps': { title: 'Source stamping isn’t running', loses: 'Plumber can’t see where your elements are written, so clicking one finds nothing. It won’t guess.' },
    }[q.id] ?? { title: q.title, loses: q.loses };
  },
};

// The history timeline (history.js): one tick per change, one segment per step
export const TIMELINE = {
  title: 'History',
  slider: 'Changes, oldest to newest',
  now: 'Now',
  notHere: 'Not on this page',
  // a run of changes edited outside React Plumber (a git checkout, a hand edit), drawn as one tick
  // in plain words (U28, U54): where it happened, and what each button undoes
  outside: 'Changed in your editor',
  changedSince: 'Changed again later',
  nothing: 'nothing',
  changedRun: (n) => `${n === 1 ? 'A change' : `${n} changes`} changed again by later ones. Undo those first.`,
  outsideRun: (n) => `${n === 1 ? 'A file was' : `${n} files were`} changed outside React Plumber after this, in your editor or by git. Undo ${n === 1 ? 'it' : 'them'} there.`,
  goBack: 'Go back to here',
  applied: (n) => `Applied ${n} changes`,
  past: (n) => `Showing the page as it was before the last ${n === 1 ? 'change' : `${n} changes`}. Nothing is written until you choose.`,
  empty: 'Nothing changed yet. What you write shows up here.',
  error: 'Couldn’t read the history. Check the dev server, then reopen this.',
  undoChange: 'Undo this change',
  undoStep: 'Undo its whole step',
  close: 'Close history',
  undo: 'Undo',
  undoing: 'Undoing…',
  undone: (from, to) => `Undone: ${from} → ${to}`,
  undoneStep: (n) => `Undid ${n} ${n === 1 ? 'change' : 'changes'}`,
  // why a change can't be taken back here, and what to do instead
  undoneAlready: 'This change is already undone.',
  changedByHand: 'Edited outside React Plumber, so it can’t be undone here. Undo it in your editor.',
  changedLater: 'Changed again by a later change. Undo that one first.',
  failed: (why) => `Couldn’t undo. ${why}`,
  // a step's name when its write didn't name it and it only undoes
  undoStepName: 'Undo',
  valuetextOutside: (i, n, said) => `Change ${i} of ${n}: ${said}`,
  valuetext: (i, n, step, from, to, laws) => `Change ${i} of ${n}, ${step}: ${from || 'nothing'} to ${to || 'nothing'}${laws.length ? `, ${laws.join(', ')}` : ''}`,
};

// the X-ray's Shadow row (xray-recipes.js): your shadow tokens, or why it can't be changed from here
export const SHADOW_PICK = {
  shadow: 'Shadow', none: 'None', reading: 'Reading…', hard: 'hard-coded',
  noTokens: 'Your theme has no shadow tokens yet.',
  inline: 'A style attribute sets this shadow. Change it there.',
  elsewhere: 'A stylesheet rule or a ring class draws this shadow. Change it in your code.',
  unplaced: 'Plumber can’t find where this element’s classes are written.',
  gone: 'That element isn’t on the page any more. Pick it again.',
};
// the X-ray's Layout row (xray-recipes.js): how an element lays out what is inside it
export const LAYOUT_PICK = {
  layout: 'Layout', reading: 'Reading…', list: 'Layouts for this element',
  now: { block: 'One under another', column: 'Stacked', row: 'Side by side, on one line', wrap: 'Side by side, wrapping', grid: (n) => `${n} column${n === 1 ? '' : 's'}`, sub: 'Lined up' },
  css: 'Its layout is set in a stylesheet, not in classes, so it can’t be changed from here yet.',
  gone: 'That element isn’t on the page any more. Pick it again.',
};
// the X-ray's Motion row (xray-recipes.js): what the element does when pointed at, pressed or shown
export const MOTION_PICK = {
  motion: 'Motion', none: 'None', reading: 'Reading…', hard: 'hard-coded',
  pointed: 'When pointed at or pressed', shown: 'When it appears',
  yours: 'yours', uses: (name) => `uses your ${name}`,
  triggers: { hover: 'on hover', press: 'on press', focus: 'on focus', enter: 'on entrance' },
  now: (trigger, ms) => `Moves ${trigger}${ms ? ` · ${ms}ms` : ''}`,
  props: 'Set in its motion props',
  nothing: 'Plumber has no motion to offer for this element.',
  unplaced: 'Plumber can’t find where this element’s classes are written.',
  gone: 'That element isn’t on the page any more. Pick it again.',
};

// Clean up this page (cleanup.js): the page in passes, each applied as one step
export const CLEANUP = {
  start: 'Clean up this page',
  // the bar's action: the short label, and the word that follows it where there is room
  bar: 'Clean up', barLong: 'page',
  passes: 'Passes',
  pass: { text: 'Text', spacing: 'Spacing', colour: 'Colour', icons: 'Icons', radius: 'Corners', sizes: 'Controls', shadows: 'Shadows', speeds: 'Timing', states: 'Disabled' },
  reading: 'Reading the text on this page…',
  head: (before, n) => `Your site uses ${before} text sizes. These ${n} styles cover them.`,
  why: 'Worked out from every page Plumber has read, so every page ends up with the same styles.',
  law: 'Why: text that does the same job should look the same everywhere (law of similarity).',
  ladder: 'Text styles',
  onPage: (n) => `${n} on this page`,
  sizesPage: 'text sizes on this page',
  sizesSite: 'text sizes on the site',
  changes: 'bits of text change size',
  apply: 'Apply to this page',
  preview: 'Preview',
  skip: (what) => `Skip ${what}`,
  previewing: (n) => `Previewing ${n} ${n === 1 ? 'change' : 'changes'}`,
  holdSpace: 'Hold <kbd>Space</kbd> to compare',
  cancel: 'Cancel',
  writing: (n) => `Saving ${n} ${n === 1 ? 'change' : 'changes'}…`,
  // every place rewritten to a style (some keep their size, so this can be more than the changes previewed)
  saved: (places, files) => `${places} ${places === 1 ? 'place' : 'places'} in ${files} ${files === 1 ? 'file' : 'files'} now use${places === 1 ? 's' : ''} these styles`,
  undo: 'Undo',
  undone: 'Text changes undone.',
  lost: 'Your dev server restarted while saving, so nothing was written. Try again.',
  reloaded: 'The page reloaded before saving finished, so nothing was written. Try again.',
  refused: (n) => `${n} ${n === 1 ? 'place was' : 'places were'} left as ${n === 1 ? 'it is' : 'they are'}: Plumber couldn’t change ${n === 1 ? 'its classes' : 'their classes'} safely, so ${n === 1 ? 'it needs' : 'they need'} changing by hand.`,
  close: 'Close',
  done: 'Done',
  next: 'Next pass',
  nothing: (n) => `This page already uses your ${n} text styles.`,
  nothingWhy: 'Nothing on this page needs to change size.',
  doneHead: 'Text is cleaned up on this page.',
  doneSkipped: 'You skipped text on this page.',
  notYet: 'Spacing, colour and icons come to Plumber next.',
  noCensus: 'Plumber hasn’t read your whole site yet.',
  // the text pass on this page alone, while the site hasn't been read
  pageOnly: 'From this page’s text alone. Read the whole site once and every page gets the same styles.',
  readSite: 'Read the whole site',
  pageOnlyShort: 'From this page’s text alone.',
  skipPass: 'Skip this pass',
  keptOnPage: (names) => `Still on the page, not written: ${names.join(', ')}.`,
  applyAll: (n) => `Apply all ${n}`,
  applyThis: 'Only this',
  // Apply in Changes is still writing: this step would write the same files under it
  waitForChanges: 'Changes is still applying. Press Apply again when it’s done.',
  partlyApplied: (n) => `${n} ${n === 1 ? 'change was' : 'changes were'} left as they were: the code had moved on. Check again to see what is left.`,
  savedAll: (names, places, files) => `${names.join(', ')}: ${places} ${places === 1 ? 'place' : 'places'} in ${files} ${files === 1 ? 'file' : 'files'} changed, as one step`,
  siteBusy: 'Reading the site…',
  siteReading: (n, route) => `Reading your site: ${n} ${n === 1 ? 'page' : 'pages'} so far${route ? `, last ${route}` : ''}.`,
  siteDone: (n) => `Read ${n} ${n === 1 ? 'page' : 'pages'} of your site. Text styles now come from all of them.`,
  siteFailed: 'Couldn’t read the whole site.',
  noCensusWhy: 'Text styles are worked out from every page, so each page ends up the same. Run this once in your project, then try again.',
  copy: 'Copy',
  copied: 'Copied',
  retry: 'Try again',
  couldNot: 'Couldn’t read this page’s text.',
  nextSpacing: 'Next: the space between things.',
  spacing: {
    reading: 'Reading the space between things on this page…',
    // spaces moving onto the scale need not lower the count (7 and 34 become 8 and 32): then the moves are what's said
    head: (before, after, n) => (after < before ? `This page has ${before} different spaces between things. After this, ${after}.`
      : `${n} ${n === 1 ? 'space' : 'spaces'} on this page ${n === 1 ? 'is' : 'are'} off your scale.`),
    // what the app's own scale is, said plainly: the pass stays on it
    scale: (s) => (s?.kind === 'theme' ? 'Your theme names its spacing steps, so every new space is one of them.'
      : s?.kind === 'linear' ? `Your spacing is a ${s.unit}px grid, so every new space is on it.`
      : s?.kind === 'geometric' ? `Your spacing grows by ×${s.ratio} a step, so every new space is one of those steps.`
      : s?.kind === 'hybrid' ? `Your spacing is a ${s.unit}px grid that grows by ×${s.ratio} for bigger spaces, so every new space is on it.`
      : `Plumber can’t tell your spacing’s scale yet, so it keeps to your ${s?.unit ?? 4}px spacing unit.`),
    law: 'Why: things that belong together sit closer than things that don’t (law of proximity).',
    list: 'Spaces that change',
    row: (n) => `${n} ${n === 1 ? 'place' : 'places'}`,
    sizesPage: 'spaces on this page',
    changes: (n) => (n === 1 ? 'space changes' : 'spaces change'),
    nothing: 'The space on this page already follows your scale.',
    nothingWhy: 'Nothing here needs to move.',
    saved: (places, files) => `${places} ${places === 1 ? 'space' : 'spaces'} in ${files} ${files === 1 ? 'file' : 'files'} now follow${places === 1 ? 's' : ''} your scale`,
    refused: (n) => `${n} left as ${n === 1 ? 'it is' : 'they are'}: Plumber couldn’t find where ${n === 1 ? 'its class is' : 'their classes are'} written.`,
    undone: 'Spacing changes undone.',
    doneHead: 'Spacing is cleaned up on this page.',
    doneSkipped: 'You skipped spacing on this page.',
    sub(p) { return this.scale(p?.scale); },
    next: 'Next: the colours.',
    notYet: 'Colour and icons come to Plumber next.',
    couldNot: 'Couldn’t read this page’s spacing.',
  },
  colour: {
    reading: 'Reading the colours on this page…',
    // a near-copy folding into its token changes what's written, not what's seen: the count can stay the same
    head: (before, after, n) => (after < before ? `This page uses ${before} different colours. After this, ${after}.`
      : `This page uses ${before} colours. ${n} ${n === 1 ? 'place uses a near-copy' : 'places use near-copies'} of yours.`),
    // keep: every new colour is one the app already has as a token
    // role first (docs/research/colour-system.md §9.1): what the colour does decides which of yours it becomes
    sub: () => 'Each one is read by the job it does (text, surface, line, accent) and moves to your colour for that job, so nothing new is added.',
    law: 'Why: things that do the same job should be the same colour (law of similarity).',
    list: 'Colours that change',
    row: (n) => `${n} ${n === 1 ? 'place' : 'places'}`,
    sizesPage: 'colours on this page',
    changes: (n) => (n === 1 ? 'place changes' : 'places change'),
    nothing: 'The colours on this page are already your own.',
    nothingWhy: 'Nothing here needs to move.',
    saved: (places, files) => `${places} ${places === 1 ? 'place' : 'places'} in ${files} ${files === 1 ? 'file' : 'files'} now use${places === 1 ? 's' : ''} your colours`,
    refused: (n) => `${n} left as ${n === 1 ? 'it is' : 'they are'}: Plumber couldn’t find where ${n === 1 ? 'its class is' : 'their classes are'} written.`,
    undone: 'Colour changes undone.',
    doneHead: 'Colour is cleaned up on this page.',
    doneSkipped: 'You skipped colour on this page.',
    next: 'Next: the icons.',
    notYet: 'Icons come to Plumber next.',
    couldNot: 'Couldn’t read this page’s colours.',
    // renaming the project's colour tokens by their job (docs/design/token-spec.md §3.3): names only, never a colour
    names: {
      head: (n) => `${n} of your colour names can take Plumber’s role names`,
      sub: (from, to) => `For example, ${from} becomes ${to}. Every colour stays the same; only the names change.`,
      open: 'Rename my colours…',
      bar: 'Rename colours…', // in the clean-up bar, beside Next pass
      list: 'New colour names',
      was: (old) => `was ${old}`,
      kept: (names) => `${names} keep${names.includes(',') || names.includes(' and ') ? '' : 's'} ${names.includes(',') || names.includes(' and ') ? 'their names' : 'its name'}.`,
      everywhere: 'This changes the names in every file that uses them. You can undo it.',
      rename: 'Rename everywhere',
      renaming: 'Renaming…',
      notNow: 'Not now',
      done: (n, files) => `Renamed ${n} colour ${n === 1 ? 'name' : 'names'} in ${files} ${files === 1 ? 'file' : 'files'}. Every colour looks the same.`,
      undo: 'Undo',
      undone: 'Colour names put back.',
      undoing: (files) => `Putting your colour names back in ${files} ${files === 1 ? 'file' : 'files'}…`,
      failed: 'Couldn’t rename the colours.',
      retry: 'Try again',
    },
    // colours set twice by hand at each place, for light and dark (src/onboarding/dark-pairs.ts): one role each
    roles: {
      open: 'Make light and dark roles…',
      bar: 'Light and dark roles…', // in the clean-up bar, beside Next pass
      head: (places, roles) => `${places} places set a colour twice, once for light and once for dark. ${roles} ${roles === 1 ? 'role covers' : 'roles cover'} them.`,
      sub: (from, to) => `For example, ${from} becomes ${to}. Your theme switches it, so each place names its colour once.`,
      list: 'Light and dark roles',
      row: (light, dark, n) => `${light} / ${dark} · ${n} ${n === 1 ? 'place' : 'places'}`,
      near: (n) => `and ${n} near ${n === 1 ? 'one' : 'ones'}`,
      moves: (n) => `${n} near ${n === 1 ? 'colour moves' : 'colours move'} a little to the role beside ${n === 1 ? 'it' : 'them'}. The rest look the same.`,
      everywhere: 'This adds the roles to your theme and changes every file that sets these colours. You can undo it.',
      go: 'Make roles everywhere',
      going: 'Making roles…',
      notNow: 'Not now',
      done: (roles, places, files) => `Made ${roles} ${roles === 1 ? 'role' : 'roles'}. ${places} ${places === 1 ? 'place' : 'places'} in ${files} ${files === 1 ? 'file' : 'files'} now switch with your theme.`,
      undo: 'Undo',
      undone: 'Light and dark roles put back.',
      undoing: (files) => `Putting the colours back in ${files} ${files === 1 ? 'file' : 'files'}…`,
      failed: 'Couldn’t make the roles.',
      retry: 'Try again',
    },
  },
  icons: {
    reading: 'Reading the icons on this page…',
    head: (before, after, n) => `${n} ${n === 1 ? 'icon is' : 'icons are'} off your icon system.`,
    // never invent a mark (icon-system.md §9.1): an emoji with no mark of yours is said, and stays
    sub: (p) => (p?.noMark ? `Each moves to your own size, stroke and place beside its label. ${p.noMark} emoji ${p.noMark === 1 ? 'stays' : 'stay'}: your icons have no mark for ${p.noMark === 1 ? 'it' : 'them'} yet.`
      : 'Each moves to your own size, stroke and place beside its label.'),
    law: 'Why: icons that do the same job should look the same (law of similarity).',
    list: 'Icons that change',
    row: (n) => `${n} ${n === 1 ? 'icon' : 'icons'}`,
    sizesPage: 'icon sizes and strokes on this page',
    changes: (n) => (n === 1 ? 'icon changes' : 'icons change'),
    nothing: 'The icons on this page already follow your icon system.',
    nothingWhy: 'Nothing here needs to move.',
    saved: (places, files) => `${places} ${places === 1 ? 'icon' : 'icons'} in ${files} ${files === 1 ? 'file' : 'files'} now follow${places === 1 ? 's' : ''} your icon system`,
    refused: (n) => `${n} left as ${n === 1 ? 'it is' : 'they are'}: Plumber couldn’t find where ${n === 1 ? 'its class is' : 'their classes are'} written.`,
    undone: 'Icon changes undone.',
    doneHead: 'Icons are cleaned up on this page.',
    doneSkipped: 'You skipped icons on this page.',
    next: 'Next: the corners.',
    notYet: 'That’s every pass for this page.',
    couldNot: 'Couldn’t read this page’s icons.',
  },
  // corners by job (overlay/src/radius.js): a thing takes the corner your theme names for what it is
  radius: {
    reading: 'Reading the corners on this page…',
    head: (before, after, n) => (after < before ? `This page uses ${before} corner sizes. After this, ${after}.`
      : `${n} ${n === 1 ? 'corner is' : 'corners are'} rounded for another job.`),
    // a theme named by size (sm, md, lg) says nothing about jobs: said, so an empty pass is not a mystery
    sub: (p) => (p?.sized && !p.places ? 'Your corner sizes are named by size (sm, md, lg), not by job, so Plumber can’t tell which one a card or a button should take.'
      : 'Each thing is read by what it is (a tag, a control, a card) and takes your corner for that job.'),
    law: 'Why: things that do the same job should look the same (law of similarity).',
    list: 'Corners that change',
    row: (n) => `${n} ${n === 1 ? 'place' : 'places'}`,
    sizesPage: 'corner sizes on this page',
    changes: (n) => (n === 1 ? 'corner changes' : 'corners change'),
    nothing: 'The corners on this page already follow your theme.',
    nothingWhy: 'Nothing here needs to move.',
    saved: (places, files) => `${places} ${places === 1 ? 'corner' : 'corners'} in ${files} ${files === 1 ? 'file' : 'files'} now use${places === 1 ? 's' : ''} your corner sizes`,
    refused: (n) => `${n} left as ${n === 1 ? 'it is' : 'they are'}: Plumber couldn’t find where ${n === 1 ? 'its class is' : 'their classes are'} written.`,
    undone: 'Corner changes undone.',
    doneHead: 'Corners are cleaned up on this page.',
    doneSkipped: 'You skipped corners on this page.',
    next: 'Next: the controls.',
    notYet: 'That’s every pass for this page.',
    couldNot: 'Couldn’t read this page’s corners.',
  },
  // control heights (overlay/src/control-size.js): a button's or a field's height sits on your spacing steps
  sizes: {
    reading: 'Reading the buttons and fields on this page…',
    head: (before, after, n) => (after < before ? `This page’s buttons and fields come in ${before} heights. After this, ${after}.`
      : `${n} ${n === 1 ? 'control is' : 'controls are'} off your spacing steps.`),
    sub: () => 'A control’s height is one of your sizes. Each goes onto your spacing steps; a border that was added on top is taken back in.',
    law: 'Why: things that do the same job should look the same (law of similarity).',
    list: 'Controls that change',
    row: (n) => `${n} ${n === 1 ? 'place' : 'places'}`,
    sizesPage: 'control heights on this page',
    changes: (n) => (n === 1 ? 'control changes' : 'controls change'),
    nothing: 'The buttons and fields on this page already sit on your spacing steps.',
    nothingWhy: 'Nothing here needs to move.',
    saved: (places, files) => `${places} ${places === 1 ? 'control' : 'controls'} in ${files} ${files === 1 ? 'file' : 'files'} now sit${places === 1 ? 's' : ''} on your spacing steps`,
    refused: (n) => `${n} left as ${n === 1 ? 'it is' : 'they are'}: Plumber couldn’t find where ${n === 1 ? 'its class is' : 'their classes are'} written.`,
    undone: 'Control changes undone.',
    doneHead: 'Controls are cleaned up on this page.',
    doneSkipped: 'You skipped controls on this page.',
    next: 'Next: the shadows.',
    notYet: 'That’s every pass for this page.',
    couldNot: 'Couldn’t read this page’s controls.',
  },
  // shadows by job (overlay/src/elevation.js): a thing casts the shadow your theme names for what it is
  shadows: {
    reading: 'Reading the shadows on this page…',
    head: (before, after, n) => (after < before ? `This page uses ${before} different shadows. After this, ${after}.`
      : `${n} ${n === 1 ? 'shadow is' : 'shadows are'} not the one your theme names for the job.`),
    sub: () => 'A shadow says how far a thing sits above the page. A card takes your shadow for cards; a menu or a dialog, your shadow for things that float.',
    law: 'Why: things that do the same job should look the same (law of similarity).',
    list: 'Shadows that change',
    row: (n) => `${n} ${n === 1 ? 'place' : 'places'}`,
    sizesPage: 'shadows on this page',
    changes: (n) => (n === 1 ? 'shadow changes' : 'shadows change'),
    nothing: 'The shadows on this page already follow your theme.',
    nothingWhy: 'Nothing here needs to move.',
    saved: (places, files) => `${places} ${places === 1 ? 'shadow' : 'shadows'} in ${files} ${files === 1 ? 'file' : 'files'} now use${places === 1 ? 's' : ''} your theme’s shadows`,
    refused: (n) => `${n} left as ${n === 1 ? 'it is' : 'they are'}: Plumber couldn’t find where ${n === 1 ? 'its class is' : 'their classes are'} written.`,
    undone: 'Shadow changes undone.',
    doneHead: 'Shadows are cleaned up on this page.',
    doneSkipped: 'You skipped shadows on this page.',
    next: 'Next: the timings.',
    notYet: 'That’s every pass for this page.',
    couldNot: 'Couldn’t read this page’s shadows.',
  },
  // timings by the theme's speeds (overlay/src/speeds.js): a duration written by hand that is already one of them
  speeds: {
    reading: 'Reading the timings on this page…',
    head: (before, after, n) => `${n} ${n === 1 ? 'timing is' : 'timings are'} written by hand where your theme names the speed.`,
    sub: (p) => 'Two timings less than a fifth apart look the same to anyone watching. Each one written by hand takes the speed your theme names for it; one further from every speed is its own and stays.'
      // the theme disagreeing with itself: a speed's class and a variable of the same name at two values (only its owner can settle it)
      + (p?.twins?.length ? ` Your theme names ${p.twins.map((t) => `“${t.name}” twice: ${t.ms}ms as a class and ${t.variable.ms}ms as ${t.variable.name}`).join('; and ')}. This uses the class.` : ''),
    law: 'Why: things that move the same way should move at the same speed (law of similarity).',
    list: 'Timings that change',
    row: (n) => `${n} ${n === 1 ? 'place' : 'places'}`,
    sizesPage: 'timings off your theme on this page',
    changes: (n) => (n === 1 ? 'timing changes' : 'timings change'),
    nothing: 'The timings on this page already use your theme’s speeds.',
    nothingWhy: 'Nothing here needs to move.',
    saved: (places, files) => `${places} ${places === 1 ? 'timing' : 'timings'} in ${files} ${files === 1 ? 'file' : 'files'} now use${places === 1 ? 's' : ''} your theme’s speeds`,
    refused: (n) => `${n} left as ${n === 1 ? 'it is' : 'they are'}: Plumber couldn’t find where ${n === 1 ? 'its class is' : 'their classes are'} written.`,
    undone: 'Timing changes undone.',
    doneHead: 'Timings are cleaned up on this page.',
    doneSkipped: 'You skipped timings on this page.',
    next: 'Next: the disabled look.',
    notYet: 'That’s every pass for this page.',
    couldNot: 'Couldn’t read this page’s timings.',
  },
  // one disabled look (overlay/src/states.js): every control fades to the same opacity when it can't be used
  states: {
    reading: 'Reading how disabled controls look on this page…',
    head: (before, after, n) => (after < before ? `Disabled controls here fade to ${before} different amounts. After this, ${after}.`
      : `${n} disabled ${n === 1 ? 'look is' : 'looks are'} not your one disabled opacity.`),
    sub: (p) => `A control that can’t be used looks the same everywhere, so people learn it once. ${p?.target?.from === 'theme' ? `This uses your theme’s disabled opacity, ${p.target.pct}%.` : `Your theme names no disabled opacity, so this uses Material’s 38%, on your framework’s nearest step (${p?.target?.pct ?? 40}%).`}`,
    law: 'Why: the same state should look the same everywhere (law of similarity), as people expect from other apps (Jakob’s law).',
    list: 'Disabled looks that change',
    row: (n) => `${n} ${n === 1 ? 'place' : 'places'}`,
    sizesPage: 'disabled opacities on this page',
    changes: (n) => (n === 1 ? 'disabled look changes' : 'disabled looks change'),
    nothing: 'Disabled controls on this page already look the same.',
    nothingWhy: 'Nothing here needs to move.',
    saved: (places, files) => `${places} disabled ${places === 1 ? 'look' : 'looks'} in ${files} ${files === 1 ? 'file' : 'files'} now use${places === 1 ? 's' : ''} one opacity`,
    refused: (n) => `${n} left as ${n === 1 ? 'it is' : 'they are'}: Plumber couldn’t find where ${n === 1 ? 'its class is' : 'their classes are'} written.`,
    undone: 'Disabled changes undone.',
    doneHead: 'Disabled controls are cleaned up on this page.',
    doneSkipped: 'You skipped the disabled look on this page.',
    next: '',
    notYet: 'That’s every pass for this page.',
    couldNot: 'Couldn’t read how disabled controls look on this page.',
  },
};
