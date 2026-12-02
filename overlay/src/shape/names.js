// What a designer calls each part of a page, and each component (the owner, 2026-11-05: "the page explains itself in
// human terms: card, region, component, siblings, missing states"). The engine names text by its role against the
// body ("Text larger than body"), and boxes by how they are drawn ("Panel", "Shape"). A designer looking at the same
// page says Stat card, Figure, Delta, Eyebrow, Badge. This file turns what the engine already reads (how a thing is
// drawn, what it does, what the markup calls it, where it sits and what it sits with) into that word, with how sure it
// is and a short "because" in plain words. Nothing here changes what the engine decides; only what it calls things.
//
//   nameOf(f, ctx)           a part's facts → { name, sure, because }
//   componentName(c, ctx)    a component's facts → { name, sure, because, parts: [names in reading order] }
//   roleName(role, body)     a role from roles.js (no page needed: the report, story.js) → { name, sure, because }
//   factsOf(win, el, ctx)    a part's facts, read from the live page
//   componentFacts(win, root, copies, ctx)   a component's facts, read from the live page
//   partAt(win, el, ctx)     the name of whatever `el` is: a part (a piece of text, a picture, a control) or a
//                            component (a box of parts), for edit mode's pill
//   explain(win, el, ctx)    the one line for the bar: "Figure, in a Stat card · 4 alike · Label, Figure, Delta",
//                            and its because
//   plural(name)             "Badge" → "badges", "Body text" → "body text"
//
// The vocabulary is checked against the component lists of design systems people build with, read first-hand on
// 2026-12-02: Material 3 (material-web docs: buttons filled, tonal, outlined and text by emphasis; chips; icon button;
// lists; tabs; text field; switch), Carbon (its 41 components: Breadcrumb, Tag, Tile, Data table, Notification,
// Search, UI shell…), Atlassian (Badge "a visual indicator for numeric values, such as counts", Lozenge for a status,
// Tag, Avatar, Empty state, Page header, MetricText…), Primer (CounterLabel, Label, StateLabel, Blankslate,
// PageHeader, UnderlineNav, KeybindingHint, RelativeTime, Card) and Apple's HIG (Navigation and search: Sidebars,
// Tab bars, Search fields, Path controls). Shopify Polaris's list was not readable (it now redirects to app docs).
// Where systems differ we use the word designers say aloud: a status in a tight pill is a Badge (Atlassian's Lozenge,
// Primer's Label); a number in one is a Count (Atlassian's Badge, Primer's CounterLabel); a big number is a Figure
// (Atlassian's MetricText); the line above a heading is an Eyebrow; the paragraph under it is a Lede.
//
// THE VOCABULARY (each name and the evidence it needs; the code below is this table, in order, first match wins)
//   Parts that take input
//     Checkbox, Radio, Switch, Slider, Select, Text area, Search field, Input   the markup (input type, role)
//   Parts you press
//     Tab                 role tab, or a pressable in a tablist
//     Icon button         pressable with no words and an icon (Material 3); a face or logo it holds is named as that
//     Logo                a link home, first at the top of the page (or the first link to a site's root in its nav)
//     Nav link            a link of four words or fewer in nav, a header or a sidebar; ", current" when aria-current
//                         says so or it was drawn on a box of its own when the page was read
//     Group heading       the words of a row heading a group of rows, beside its dot or count (Primer's ActionList
//                         GroupHeading; a status group's "In progress")
//     Segment             one of two to six short controls set edge to edge in one container, exactly one picked
//                         (Primer's SegmentedControl, Apple's segmented controls, Carbon's Content switcher)
//     Chip                pressable, round-ended and tight round one to three words, beside others (Material 3 chips);
//                         ", selected" for the one the markup marks, or the one drawn apart at rest
//     Toolbar button      one of three or more controls side by side, drawn alike, none picked
//     Page dot            a mark you press with no words and no picture, one of a run (Apple's page control)
//     Primary button      pressable on a strong fill (3:1 or more against what is behind it, or a hue): Material 3's filled
//     Secondary button    pressable on a soft fill or an outline: Material 3's tonal and outlined
//     Text button         a control with no fill and no outline, beside other text: Material 3's text button
//     Breadcrumb          a link in a trail marked breadcrumb, or a run of links joined by / › >
//     Footer link         a link in the footer
//     Inline link         a link inside a sentence
//     Title               the loudest words of a component drawn more than once (or of a boxed panel), when a link
//     Link                any other link
//   Words
//     Logo                the site's own name where its header starts (the engine's wordmark)
//     Shortcut            kbd (Primer's KeybindingHint)
//     Group heading, Count  the words, and the number, in a row heading a group of rows
//     Separator, No value  a lone · • | /, and a lone dash where a value would be
//     Code                code or pre, or a monospace face in its own box
//     Hero heading        h1, or the page's largest words, on the first screen and 32px or larger
//     Page title          any other h1
//     Title               the loudest words in a component drawn more than once, not a number
//     Section heading     h2 to h6 (or the engine's heading) 1.25 times the body or larger
//     Subheading          a smaller heading
//     Column header       th, thead, columnheader
//     Figure              a number 1.25 times the body or larger and no heading (Atlassian's MetricText)
//     Avatar              a person's initials (three letters or fewer) on a small round fill
//     Price               a number with a currency
//     Delta               a number with a sign, an arrow or a percent change (▲ 4%, +12%, −3)
//     Count               a number on a tight pill (Atlassian's Badge, Primer's CounterLabel)
//     Figure              a number 1.25 times the body or larger (Atlassian's MetricText)
//     Date, Time          a date, a year, mm/yy, a weekday, "3 days ago", "present", or the time element (Primer's
//                         RelativeTime)
//     ID                  a short code of letters and a number (TCK-142)
//     Meta                facts joined by · or | (a byline, a date and a read)
//     Badge               one to three words on a fill drawn tightly round them (Atlassian's Lozenge, Primer's Label)
//     Eyebrow             five words or fewer, at the body's size or smaller, in capitals or spaced out, above a heading
//     Group label         a few small, capital or heavy words over two or more links or list items below them
//     Section label       a small heading in capitals that heads no larger heading
//     Breadcrumb          a step of a trail marked breadcrumb; ", current" for its last
//     Emphasis            heavier words inside a sentence
//     Field label         label
//     Caption             figcaption, or smaller text right under a picture
//     Quote               blockquote
//     Lede                running text larger than the body opening what a heading heads (the engine's lede)
//     Label               a few short words beside a Figure in its component, or short words smaller than the body
//     Meta                short text smaller than the body that joins facts with · or | (a byline, a date and a read)
//     Description         four words or more under a title in a component
//     List item           an li's own words, in a list of two or more
//     Body text           running text: a sentence's length or more (roles.js SENTENCE, 9 words), or three lines
//     Small print         running text smaller than the body
//     Text                none of the above: the plain word, said honestly
//   Pictures
//     Divider             a line: 4px or thinner, or twenty times longer than thick
//     Background          a picture behind the whole screen
//     Avatar              round and square, 20 to 96px
//     Logo                a picture first in the header
//     Chart               an svg or canvas 120px or wider drawn of many shapes
//     Logo                one of four or more small pictures side by side (a wall of logos)
//     Illustration        any other svg larger than an icon
//     Icon                up to three times the body's size (Material Symbols' optical sizes)
//     Hero image          a picture 40% of the window wide on the first screen
//     Cover image         a picture across the top of a component
//     Thumbnail           a picture of 120px or less beside words
//     Image               any other picture
//   Components (a box of parts; drawn N times alike)
//     Dialog, Alert       role dialog; role alert or status
//     Breadcrumbs, Tabs   a trail of breadcrumbs; a tablist
//     Sidebar             aside, or a nav in a column at the side
//     Header, Nav, Footer the landmarks, and a nav bar at the top of the page
//     Nav item            one of the copies inside a nav, header or sidebar (a link and its icon and count)
//     Segmented control   only segments
//     Group header        a row heading a group of rows, with a dot or a count; List group: such a row and its rows
//     Chip group          only chips
//     Toolbar             role toolbar, or a row of three or more buttons
//     Table, Table row, Form   the markup
//     Stat card / Stat    holds a Figure (a box drawn round it, or not)
//     Product card        holds a Price
//     Profile card / Person row   leads with an Avatar
//     Article card        a Cover image or Thumbnail and a Title
//     List row            copies stacked one under another, each the width of the list
//     Card                copies drawn as boxes
//     Hero                drawn once on the first screen, holding the Hero heading
//     Empty state         says there is nothing yet ("No …", "nothing", "yet", "empty"), centred, with a way on
//     Logo                only a mark and a name
//     Stats strip, Stats  two figures or more (side by side: a strip); Stat (card): one figure and its label, drawn once
//     Call to action      a button on a strong fill holding two lines; or a heading, a line and one filled button
//     Promo               the same, selling an upgrade or an offer (upgrade, pro, trial, discount, offer…)
//     Link card           a box you press holding a few lines
//     Button group        only buttons, two or more (Atlassian's and Primer's ButtonGroup)
//     Code block          code and the button that copies it
//     Section header      a section's heading with one to three things beside it (a line, a link, a control)
//     Link group          links under a label of their own (a footer's column)
//     Panel               drawn once as a box
//     Item, Group         the plain words for copies, and for a box of parts drawn once

import { SENTENCE, oklab } from './roles.js';
import { LENGTH } from './chance.js';

const CURRENCY = /[$€£¥₹₩]|\b(?:USD|EUR|GBP|INR|JPY)\b/;
const MONTHS = /\b(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b/i;
const words = (t) => (t ?? '').trim().split(/\s+/).filter(Boolean);
// a number as a figure is written: mostly digits, with its sign, currency, separators and a unit of a letter or two
export const isNumber = (t) => { const s = (t ?? '').replace(/\s+/g, ''); if (!s || s.length > 16 || !/\d/.test(s)) return false; const digits = (s.match(/[\d.,]/g) ?? []).length; return digits / s.length >= 0.55 && /^[-+−±▲▼↑↓~≈]?[$€£¥₹₩]?[\d.,]+(?:[kKmMbBx×%]|ms|s|h|d|w|mo|yr|min|GB|MB|KB|TB|pts?)?(?:\/[\d.,]+)?$/.test(s.replace(/^[$€£¥₹₩]([-+−])/, '$1')); };
export const isDelta = (t) => { const s = (t ?? '').trim(); return /^[-+−±▲▼↑↓]\s?[$€£¥₹]?\d/.test(s) || /[▲▼↑↓]\s?\d/.test(s) || (/\d\s?%/.test(s) && /^[-+−±]/.test(s)); };
export const isPrice = (t) => CURRENCY.test(t ?? '') && /\d/.test(t ?? '') && words(t).length <= 4;
export const isDate = (t) => { const s = (t ?? '').trim(); if (!s || words(s).length > 6) return false; return (MONTHS.test(s) && /\d/.test(s)) || /^(?:19|20)\d{2}$/.test(s) || /^(?:0?[1-9]|1[0-2])\/\d{2}$/.test(s) || /^(?:present|now|ongoing)$/i.test(s) || /\b\d{4}-\d{2}-\d{2}\b/.test(s) || /\b\d{1,2}\/\d{1,2}\/\d{2,4}\b/.test(s) || /\b(?:\d+|a|an|one)\s?(?:s|m|h|d|w|mo|y|sec|secs|mins?|minutes?|hours?|hrs?|days?|weeks?|months?|years?)\s+ago\b/i.test(s) || /^(?:today|yesterday|tomorrow|just now|tonight|(?:next|this|last) (?:week|month|year)|(?:mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)(?:day|nesday|sday|urday)?)\b/i.test(s); };
export const isTime = (t) => /\b\d{1,2}:\d{2}(?:\s?[ap]\.?m\.?)?\b/i.test(t ?? '') && words(t).length <= 4;
// set in capitals: every letter a capital, in words long enough not to be acronyms (AI SDK is a name, WORKSPACE a label)
const capsOf = (t) => { const letters = (t ?? '').replace(/[^\p{L}]/gu, ''), ws = words(t).filter((w) => /\p{L}/u.test(w)); return letters.length >= 4 && letters === letters.toUpperCase() && letters !== letters.toLowerCase() && letters.length / Math.max(1, ws.length) >= 4; };

const said = (name, sure, because) => ({ name, sure: Math.round(sure * 100) / 100, because });
// a name is said only when it is at least this sure; below it the plain word is honest (ours: even odds)
const SURE = 0.5;

/**
 * A part's name. `f`, the facts (factsOf reads them from a live page; anything left out is not known):
 *   kind        'text' | 'picture' | 'field' | 'box'
 *   text, size, weight, upper (in capitals), tracked (spaced out), mono, body (the body's size)
 *   tag, aria (its role attribute), level (a heading's), inputType, placeholder
 *   deed        'link' | 'control' | null; current: it is the selected or current one
 *   surface     'pill' | 'strong' | 'soft' | 'outline' | null: a box drawn round just these words
 *   icon        it holds a picture and no words
 *   inSentence, inNav, inHeader, inFooter, inAside, inTablist, inBreadcrumb, inTable, inLabel, inCaption, inQuote
 *   brand, heads, lede, menu    the engine's readings (read.js): wordmark, a label over a group, a lede, a menu
 *   running     a sentence or longer; aboveHeading: a heading (or larger words) sits right under it
 *   firstScreen, largest (the page's largest words), underPicture, nearFigure
 *   comp        { copies, loudest (this is the component's loudest words), afterTitle, topWide }: its place in its component
 *   w, h, round, shapes (an svg's drawn shapes), wide (share of the window's width)
 */
export function nameOf(f = {}, ctx = {}) {
  const body = f.body ?? ctx.body ?? 16, t = f.text ?? '', n = words(t).length, size = f.size ?? body;
  const big = size >= body * 1.25, small = size < body * 0.97;
  if (f.kind === 'field') {
    const it = (f.inputType ?? '').toLowerCase(), a = f.aria ?? '';
    if (it === 'checkbox' || a === 'checkbox') return said('Checkbox', 0.95, 'a box you tick');
    if (it === 'radio' || a === 'radio') return said('Radio', 0.95, 'one of a set you pick one from');
    if (a === 'switch') return said('Switch', 0.95, 'the markup calls it a switch');
    if (it === 'range' || a === 'slider') return said('Slider', 0.95, 'a value you drag along a track');
    if (f.tag === 'select' || a === 'combobox' || a === 'listbox') return said('Select', 0.9, 'it opens a list to pick from');
    if (f.tag === 'textarea') return said('Text area', 0.9, 'a box for several lines of writing');
    if (it === 'search' || a === 'searchbox' || /search/i.test(f.placeholder ?? '')) return said('Search field', 0.9, 'a field that asks what to search for');
    return said('Input', 0.85, 'a field you type into');
  }
  if (f.kind === 'picture') {
    const w = f.w ?? 0, h = f.h ?? 0, side = Math.max(w, h);
    if (Math.min(w, h) <= 4 || side / Math.max(1, Math.min(w, h)) > 20) return said('Divider', 0.75, 'a thin line drawn across, to part what is on either side');
    if (f.wide >= 0.9 && h >= (f.vh ?? 900) * 0.9) return said('Background', 0.7, 'a picture behind the whole screen');
    if (f.round && Math.abs(Math.log((w || 1) / (h || 1))) < 0.05 && side >= 20 && side <= 96) return said('Avatar', 0.85, `a round picture ${Math.round(side)}px across, the way people are shown`);
    if (f.byField) return said('Icon', 0.8, 'a small picture drawn inside a field, saying what it is for');
    if ((f.inHeader && f.firstInHeader) || (f.home && (f.top ?? 999) < 120)) return said('Logo', 0.75, f.home ? 'a picture at the top that takes you home' : 'the first picture in the page\'s header');
    if ((f.tag === 'svg' || f.tag === 'canvas') && w >= 120 && (f.shapes ?? 0) >= 8) return said('Chart', 0.7, `a drawing ${Math.round(w)}px wide made of ${f.shapes} shapes`);
    if (f.tag === 'img' && side >= 24 && side <= 120 && (f.alike ?? 0) >= 4) return said('Logo', 0.65, `one of ${f.alike} small pictures in a row: a wall of logos`);
    if (side <= 3 * body) return said('Icon', 0.85, `a picture ${Math.round(side)}px across, about the size of the words beside it`);
    if (f.tag === 'svg') return said('Illustration', 0.6, `a drawing ${Math.round(w)} by ${Math.round(h)}px`);
    if (f.firstScreen && (f.top ?? 0) < (f.vh ?? 900) / 2 && (f.wide ?? 0) >= 0.4) return said('Hero image', 0.75, 'a picture across much of the first screen');
    if (f.comp?.topWide) return said('Cover image', 0.75, 'a picture across the top of its card');
    if (side <= 120 && f.comp) return said('Thumbnail', 0.7, 'a small picture beside the words of its component');
    return said('Image', 0.7, 'a picture');
  }
  // pressed things
  if (f.deed === 'control' || f.deed === 'link') {
    if (f.aria === 'tab' || f.inTablist) return said(f.current ? 'Tab, selected' : 'Tab', 0.9, f.current ? 'the tab that is on, in a row of tabs' : 'one of a row of tabs');
    if (f.icon && !n) return said('Icon button', 0.85, 'you press it, and it shows an icon and no words');
    if (f.deed === 'link' && f.home && f.firstScreen && n <= 4 && !/^home$/i.test(t.trim()) && !f.strong) return said('Logo', 0.7, 'the site\'s name, a link home at the top of the page');
    if (f.deed === 'link' && n <= 4 && !/[→›»]\s*$/.test(t) && (f.inNav || f.inAside || (f.inHeader && !f.surface)) && (!f.brand || (f.run ?? 1) >= 3) && f.surface !== 'strong') { const lit = f.current || f.restBoxed || (f.surface && !f.hovered); return said(lit ? 'Nav link, current' : 'Nav link', 0.8, `a link in the page's ${f.inAside ? 'side column' : f.inHeader ? 'header' : 'navigation'}${lit ? ', lit as the page you are on' : ''}`); }
    if (f.groupHead && n <= 4 && !isNumber(t)) return said('Group heading', 0.75, 'the name of the group of rows under it; pressing it folds them');
    if (f.segment && n <= 3) return said(f.segmentOn ? 'Segment, selected' : 'Segment', 0.75, `one of ${f.segment} short choices set edge to edge, ${f.segmentOn ? 'and the one picked' : 'one of them picked'}`);
    if (f.surface === 'pill' && f.roundEnds && n >= 1 && n <= 3 && f.deed === 'control' && (f.run ?? 1) >= 2) return said(f.current || f.picked ? 'Chip, selected' : 'Chip', 0.75, f.current || f.picked ? 'a short word or two on a pill you press, and the one picked' : 'a short word or two on a pill you press');
    if (f.tools && f.deed === 'control' && !f.strong && n <= 3) return said('Toolbar button', 0.7, `one of ${f.tools} actions side by side, none of them picked`);
    if (f.surface && f.strong) return said('Primary button', 0.85, 'you press it, and it sits on a strong fill: the loudest action');
    if (f.surface) return said('Secondary button', 0.8, f.surface === 'outline' ? 'you press it, and it is outlined rather than filled' : 'you press it, and it sits on a soft fill or an outline');
  }
  if (f.deed === 'link') {
    if (f.inBreadcrumb) return said('Breadcrumb', 0.85, 'a step in the trail back to where this page sits');
    if (f.brand && !isNumber(t)) return said('Logo', 0.8, 'the site\'s own name where its header starts, a link home');
    if (f.inSentence) return said('Inline link', 0.85, 'a link inside a sentence');
    if (f.level >= 2 && !f.comp?.loudest) return size > body * 1.1 ? said('Section heading', 0.75, `a heading at ${Math.round(size)}px that is also a link`) : said('Subheading', 0.65, 'a heading at about the body\'s size that is also a link');
    if (f.comp?.loudest && ((f.comp?.copies ?? 1) >= 2 || f.comp?.boxed) && !isNumber(t) && !(f.upper && small)) return said('Title', 0.8, 'the loudest words of its card or row, and they take you to it');
    if (f.inFooter) return said('Footer link', 0.8, 'a link in the page\'s footer');
    return said('Link', 0.7, 'it takes you somewhere, with no box drawn round it');
  }
  // a mark you press with no words and no picture, one of a run (a carousel's or a stepper's dots and dashes: Apple's
  // page control)
  if (f.expands && n >= 2) return said('Accordion title', 0.7, 'you press it to open what it heads, and press it again to close it');
  if (f.deed === 'control' && !t && (f.run ?? 1) >= 3 && (f.h ?? 0) <= 32 && (f.w ?? 0) <= 48) return said('Page dot', 0.65, `one of ${f.run} marks you press to go to a step or a slide`);
  if (f.deed === 'control') return said('Text button', 0.65, 'you press it, and nothing is drawn round its words');
  if (f.kind !== 'text') return said(f.kind === 'box' ? 'Box' : 'Text', 0.3, 'nothing about it says more');
  // words
  const number = isNumber(t) || (isDelta(t) && n <= 6);
  if (f.initials) return said('Avatar', 0.8, 'a person\'s initials in a small round badge');
  if (f.brand && !number) return said('Logo', 0.75, 'the site\'s own name where its header starts');
  if (f.tag === 'kbd') return said('Shortcut', 0.9, 'a key to press, drawn as a key');
  if (f.tag === 'code' || f.tag === 'pre' || (f.mono && f.surface)) return said('Code', 0.8, 'code, in a face of even widths');
  if (f.columnHeader) return said('Column header', 0.85, 'it names a column of the table below it');
  if (f.groupHead && !isDate(t)) {
    if (number) return said('Count', 0.8, 'how many rows the group under it holds');
    if (n <= 4) return said('Group heading', 0.8, 'the name of the group of rows under it, set beside its dot or count');
  }
  if (/^[·•|/]$/.test(t.trim())) return said('Separator', 0.7, 'a mark that keeps the words either side apart');
  if (/^[—–-]$/.test(t.trim())) return said('No value', 0.6, 'a dash where a value would be: none is set');
  if (number && !f.level && big) {
    if (isPrice(t) && !f.comp?.loudest) return said('Price', 0.8, 'a number with a currency');
    if (isDelta(t)) return said('Delta', 0.75, 'a number with a sign, an arrow or a change in percent: how much something moved');
    return said('Figure', 0.85, `a number at ${Math.round(size)}px, ${Math.round((size / body) * 10) / 10} times the body: the thing to read first`);
  }
  if (f.inSentence && n <= 6) return said(f.weight >= 600 ? 'Emphasis' : 'Text', f.weight >= 600 ? 0.6 : 0.3, f.weight >= 600 ? 'words set heavier inside a sentence' : 'words inside a sentence');
  if (f.level === 1 || (f.largest && f.firstScreen && size >= 32)) return f.firstScreen && size >= 32 ? said('Hero heading', 0.85, `the largest words on the first screen, ${Math.round(size)}px`) : said('Page title', 0.85, 'the page\'s top heading');
  if (!number && !f.mixed && !(f.upper && small) && !/[.!?]\s+\S/.test(t) && f.comp?.loudest && ((f.comp?.copies ?? 1) >= 2 || (f.comp?.boxed && !f.level)) && n <= 14) return said('Title', 0.75, 'the loudest words of a part drawn again and again');
  if (f.level >= 2 && !big && f.upper && n <= 5) return f.aboveHeading ? said('Eyebrow', 0.8, 'a small heading in capitals right above a larger one') : said('Section label', 0.7, 'a small heading in capitals over what follows');
  if (f.level >= 2) return size > body * 1.1 || f.level === 2 ? said('Section heading', 0.8, f.level === 2 && size <= body * 1.1 ? 'a second-level heading: it opens a section' : `a heading at ${Math.round(size)}px, larger than the ${Math.round(body)}px body`) : said('Subheading', 0.7, 'a heading at about the body\'s size');
  if (f.mixed && f.running !== false && n >= 6) return said('Body text', 0.7, 'a sentence with words set apart inside it');
  if (number) {
    if (isPrice(t) && !isDelta(t)) return said('Price', 0.85, 'a number with a currency');
    if (isDelta(t)) return said('Delta', 0.8, 'a number with a sign, an arrow or a change in percent: how much something moved');
    if (f.surface === 'pill' && !isDate(t)) return said('Count', 0.8, 'a number on a small pill');
    if (f.comp?.figure) return said('Number', 0.55, 'a small number beside the figure');
  }
  if (f.inBreadcrumb && !f.crumbLast) return said('Breadcrumb', 0.7, 'a step in the trail back to where this page sits');
  if (f.inBreadcrumb) return said('Breadcrumb, current', 0.7, 'the last step of the trail: the page you are on');
  if (/^[A-Z]{2,6}-\d{1,6}$/.test(t.trim())) return said('ID', 0.75, 'a short code that names one item, letters and a number');
  if (n <= 4 && /[→›»]\s*$/.test(t)) return said('Link', 0.6, 'words ending in an arrow: the way on');
  if (/\s[·•|]\s/.test(t) && !big && n <= 12 && !((f.upper || f.tracked) && f.aboveHeading)) return said('Meta', 0.7, 'small facts joined by dots: who, when, how long');
  if (isTime(t) && !isDate(t) && n <= 3) return said('Time', 0.75, 'a time of day, or how long');
  if (f.headerFirst && n <= 3 && !number && !isDate(t)) return said('Logo', 0.6, 'the first words of the page\'s header');
  if (isDate(t) || f.tag === 'time') return said('Date', 0.75, 'a date, or how long ago');
  if (f.surface === 'pill' && n >= 1 && n <= 3) return said('Badge', 0.8, 'a word or two on a fill drawn tightly round them: a status or a kind');
  if (f.heads && n <= 4 && !f.aboveHeadingTag && (small || f.upper || (f.weight ?? 400) >= 600)) return said('Group label', 0.75, 'a few words heading the alike things below them');
  if (n <= 7 && !big && (f.upper || f.tracked) && f.aboveHeading) return said('Eyebrow', 0.85, `short words ${f.upper ? 'in capitals' : 'spaced out'}, set small, right above a heading`);
  if (f.tag === 'label' || f.inLabel) return said('Field label', 0.8, 'it names the field beside it');
  if (f.inCaption || (f.underPicture && small)) return said('Caption', 0.75, 'smaller words right under a picture');
  if (f.inQuote) return said('Quote', 0.8, 'words someone said, set apart');
  if (n <= 5 && f.nearNumber && !big && !f.running) return said('Label', 0.65, 'short words naming the number beside them');
  if ((f.running || n >= 4) && f.comp?.afterTitle && !big) return said('Description', 0.75, 'words under the title of its component, saying what it is');
  if (f.lede && f.running && size > body * 1.03 && (f.comp?.copies ?? 1) < 2) return said('Lede', 0.75, 'the sentence that opens what a heading heads, set larger than the body');
  if (number) return said('Number', 0.6, f.inTable ? 'a number in a table' : 'a number at the size of the words round it');
  if (n <= 4 && f.nearFigure && !big) return said('Label', 0.8, 'short words naming the figure beside them');
  if (n <= 5 && f.nearNumber && !big) return said('Label', 0.65, 'short words naming the number beside them');
  if (big && !f.running) return n <= 12 ? said('Large text', 0.5, `short words at ${Math.round(size)}px with nothing marking them as a heading`) : said('Large text', 0.45, 'larger than the body');
  if (f.running) {
    if (f.comp?.afterTitle) return said('Description', 0.75, 'a sentence under the title of its component');
    if (small) return said('Small print', 0.65, `running text at ${Math.round(size)}px, under the ${Math.round(body)}px body`);
    return said('Body text', 0.85, 'running text, the words a person reads');
  }
  if (small && /\s[·•|]\s/.test(t)) return said('Meta', 0.75, 'small facts joined by dots: who, when, how long');
  if (f.inItem && n <= 6) return said('List item', 0.55, 'one of a list of alike items');
  if (n <= 3 && (small || f.upper)) return said('Label', 0.6, `${n === 1 ? 'a word' : 'a few words'} set ${small ? 'smaller than the body' : 'in capitals'}`);
  if (f.inTable) return said('Cell', 0.6, 'words in a table');
  return said('Text', 0.3, 'nothing about it says more');
}

/**
 * A component's name. `c`, the facts (componentFacts reads them from a live page):
 *   tag, aria, landmark ('nav' | 'header' | 'footer' | 'aside' | null), breadcrumb, tablist, toolbar
 *   copies      how many the page draws alike; boxed: a box is drawn round it; stacked: copies one under another,
 *               each the width of their list; row: its parts side by side
 *   parts       [{ name, el? }] its parts in reading order, each named by nameOf
 *   firstScreen, top (it starts at the top of the page), side (a column at the side), wide (share of the window)
 *   centred, words (its words, for an empty state), buttons (how many buttons in it)
 */
export function componentName(c = {}, ctx = {}) {
  const parts = c.parts ?? [], has = (re) => parts.some((p) => re.test(p.name)), n = c.copies ?? 1;
  // a component drawn many times inside a landmark is an item of it, not the landmark
  const within = !!c.landmark && !c.isLandmark && (n >= 2 || !!c.pressed);
  const out = (name, sure, because) => ({ ...said(name, sure, because), parts: [...new Set(parts.map((p) => p.name.replace(/, (?:current|selected)$/, '')))].filter((x) => !/^(Text|Box)$/.test(x)).slice(0, 5) });
  if (c.aria === 'dialog' || c.aria === 'alertdialog' || c.tag === 'dialog') return out('Dialog', 0.9, 'the markup calls it a dialog');
  if (c.aria === 'alert' || c.aria === 'status') return out('Alert', 0.8, 'the markup calls it an alert');
  if (c.breadcrumb) return out('Breadcrumbs', 0.85, 'a trail of links back to where this page sits');
  if (c.tablist) return out('Tabs', 0.9, 'a row of tabs, one on');
  if (c.bar) return out('Progress bar', 0.8, 'a track and a fill along it: how much of something is done or used');
  if (c.field) return out(c.field === 'Search field' ? 'Search box' : 'Field', 0.8, c.field === 'Search field' ? 'a field to search in, with what is drawn beside it' : 'a field with what is drawn beside it');
  if (c.tag === 'table') return out('Table', 0.9, 'rows and columns');
  if (c.tag === 'tr' || c.inTable) return out('Table row', 0.85, `one of ${n} rows of a table`);
  if (c.tag === 'form') return out('Form', 0.85, 'fields to fill in and send');
  if (!within && (c.landmark === 'footer')) return out('Footer', 0.85, 'the foot of the page');
  if (within && (c.landmark === 'nav' || c.landmark === 'aside' || c.landmark === 'header') && has(/^Nav link/)) return out('Nav item', 0.8, `${n} links of the page's navigation, built the same way`);
  if (within && c.landmark === 'footer' && has(/link/i)) return out('Footer link', 0.7, `${n} links of the footer`);
  if (c.parts.length && c.parts.every((p) => /^Segment/.test(p.name))) return out('Segmented control', 0.75, 'short choices side by side, one lit at a time');
  if (!within && ((c.landmark === 'aside' && c.side) || (c.landmark === 'nav' && c.side))) return out('Sidebar', 0.8, 'a column at the side, of links to the rest');
  if (!within && ((c.landmark === 'header' && (c.isLandmark || c.wide >= 0.9)) || (c.top && c.wide >= 0.9 && has(/Nav link|Logo/)))) return out('Header', 0.8, 'the band across the top, with the name and the way round');
  if (!within && (c.landmark === 'nav')) return out(c.top ? 'Nav bar' : 'Nav', 0.8, 'the links to the rest of the site');
  if (parts.length >= 3 && parts.every((p) => p.name === 'Page dot')) return out('Page control', 0.7, 'a row of marks, one for each step or slide, that you press to go to one');
  if (parts.length >= 2 && parts.every((p) => /^Chip/.test(p.name))) return out('Chip group', 0.75, 'short choices on pills, side by side');
  if (c.accordion) return out('Accordion item', 0.75, n >= 2 ? `${n} questions or titles you open, one under another` : 'a title you open to show what is under it');
  if (c.groupHeader) return out('Group header', 0.8, 'the row that names the group of rows under it, with its dot or count');
  if (c.grouped) return out('List group', 0.75, n >= 2 ? `${n} groups of rows, each under a header of its own` : 'rows under a header of their own');
  if (c.toolbar || (c.buttons >= 3 && c.row && !has(/Title|Body text|Figure/))) return out('Toolbar', 0.7, 'a row of controls');
  if (n >= 2) {
    if (has(/^Figure$/)) return out(c.boxed ? 'Stat card' : 'Stat', 0.85, `${n} alike, each leading with a figure`);
    if (has(/^Price$/)) return out(c.boxed ? 'Product card' : 'Product', 0.75, 'each has a price');
    if (parts[0]?.name === 'Avatar' || (has(/^Avatar$/) && parts.length <= 6)) return out(c.stacked || !c.boxed ? 'Person row' : 'Profile card', 0.7, 'each leads with a person\'s picture');
    // rows one under another, each the width of their list, are rows with a picture in them, not cards (the owner's
    // live view: crafting-ui's register, 80 rows in one column, each with a small drawing, was named cards)
    if (c.stacked && !c.boxed && n >= 3) return out('List row', 0.75, `${n} rows, one under another, each the width of the list`);
    if (has(/^(Cover image|Thumbnail|Image|Illustration)$/) && has(/^Title$/)) return has(/^(Date|Meta)$/) ? out('Article card', 0.7, 'a picture, a title and when, again and again') : out('Card', 0.75, `${n} alike, each a picture and a title`);
    if (parts.every((p) => /Chip|Badge|Tab/.test(p.name))) return out(parts[0]?.name.replace(/, .*/, '') ?? 'Chip', 0.6, 'a row of alike pills');
    if (parts.every((p) => /Nav link/.test(p.name))) return out('Nav link', 0.7, 'links of a menu');
    if (c.stacked && (!c.boxed || n >= 4)) return out('List row', 0.75, `${n} rows, one under another, each the width of the list`);
    if (c.boxed) return out('Card', 0.75, `${n} boxes built the same way`);
    if (c.stacked) return out('List row', 0.7, `${n} rows, one under another`);
    return out('Item', 0.5, `${n} built the same way`);
  }
  if (/\b(?:no \w+(?: \w+)? yet|nothing (?:here|to show|yet)|is empty|are empty|no results|get started by)\b/i.test(c.words ?? '') && c.centred) return out('Empty state', 0.8, 'it says there is nothing yet, and offers a way on');
  if (c.firstScreen && has(/^Hero heading$/)) return out('Hero', 0.85, 'the first screen\'s opening, with its largest words');
  // One of a kind, named by what it holds before it falls back to Panel or Group (the owner's open gap: "single big
  // components fall back to Group/Panel"). Each name is one designers use for a component drawn once: Atlassian's and
  // Primer's ButtonGroup, a stats strip of figures (Atlassian's MetricText, side by side), a section's header (Primer's
  // PageHeader within a section), a promotion or call to action (a heading, a sentence and one filled button).
  const count = (re) => parts.filter((p) => re.test(p.name)).length, only = (re) => parts.length > 0 && parts.every((p) => re.test(p.name));
  if (only(/^Logo$/)) return out('Logo', 0.75, 'the site\'s mark and its name, set together');
  if (CURRENCY.test(c.words ?? '') && has(/^(Figure|Price)$/) && parts.length >= 3) return out('Pricing', 0.7, 'a price, what it buys, and the way to buy it');
  if (count(/^Figure$/) >= 2) return out(c.figRow ? 'Stats strip' : 'Stats', 0.75, `${count(/^Figure$/)} figures${c.figRow ? ' side by side' : ''}, each with what it counts`);
  if (has(/^Figure$/) && parts.length <= 4) return out(c.boxed ? 'Stat card' : 'Stat', 0.7, 'a figure and what it counts');
  if (c.pressed && c.strong && parts.length >= 2) return out('Call to action', 0.7, 'one button on a strong fill, holding a line and a line under it');
  if (c.pressed && c.boxed && parts.length >= 2 && !has(/button/)) return out('Link card', 0.65, 'a box you press, holding a few lines about where it goes');
  if (has(/^Primary button$/) && has(/^(Title|Section heading|Subheading|Large text|Page title)$/) && count(/button/) <= 2 && !has(/^(Body text|List item|Nav link|Figure)$/)) return /\b(?:upgrade|premium|pro|trial|discount|offer|sale|deal|% off|save \d+|limited)\b/i.test(c.words ?? '') ? out('Promo', 0.7, 'it sells an upgrade or an offer: a heading, a line and one button') : out('Call to action', 0.7, 'a heading, a line and one filled button asking you to act');
  if (count(/button$/) >= 2 && c.row && only(/button$|^Link$/)) return out('Button group', 0.7, 'the actions offered here, side by side');
  if (has(/^Code$/) && has(/button$/) && parts.length <= 4) return out('Code block', 0.7, 'code to copy, with a button that copies it');
  if (/^(Section heading|Subheading|Section label)$/.test(parts[0]?.name ?? '') && parts.length >= 2 && parts.length <= 4 && parts.slice(1).every((p) => /^(Description|Link|Segment|Secondary button|Primary button|Text button|Toolbar button|Icon button|Meta|Count|Badge)/.test(p.name))) return out('Section header', 0.7, 'a section\'s heading with what it offers beside it');
  if (/^(Group label|Eyebrow|Section label)$/.test(parts[0]?.name ?? '') && count(/link/i) >= 2 && only(/link|^(Group label|Eyebrow|Section label|Label|Separator)$/i)) return out('Link group', 0.7, 'links under a label of their own');
  if (c.boxed) return out('Panel', 0.6, 'a box of parts, drawn once');
  if (c.top && c.wide >= 0.9) return out('Header', 0.55, 'the band across the top of the page');
  return out('Group', 0.4, 'parts kept together, drawn once');
}

/**
 * A role's name, from roles.js alone (the report and story.js have no page to look at). `role`: a roles.js role
 * ({ name, kind, level, size, weight, looks: [{ heads, lede, brand, pill, menu, running, text, look }] }); `body`: the
 * body's size.
 */
export function roleName(role, body = 16) {
  const l = role?.looks?.[0] ?? {}, t = l.text ?? role?.text ?? '', caps = (l.look ?? '').split('|')[5] === 'uppercase' || capsOf(t);
  if (role?.kind === 'box' || role?.kind === 'picture') {
    const B = { 'Button, filled': 'Filled button', 'Button, outlined': 'Outlined button', Button: 'Button', 'Button with no words': 'Icon button', 'Card you can press': 'Card', Panel: 'Panel', Shape: 'Shape', Field: 'Input', 'Choice, selected': 'Tab, selected', Choice: 'Tab', Icon: 'Icon', Avatar: 'Avatar', Picture: 'Image' };
    return said(B[role.name] ?? role.name, 0.7, 'how its box is drawn and what it does');
  }
  if (role?.kind === 'heading') return role.level === 1 ? said('Page title', 0.85, 'the markup\'s top heading') : role.size >= body * 1.25 ? said('Section heading', 0.8, 'a heading larger than the body') : said('Subheading', 0.7, 'a heading at about the body\'s size');
  if (role?.kind === 'link') return l.brand ? said('Logo', 0.75, 'the site\'s own name') : l.menu ? said('Nav link', 0.75, 'links of one menu') : said('Link', 0.7, 'it takes you somewhere');
  if (role?.kind === 'control') return said('Button', 0.65, 'you press it');
  if (l.brand) return said('Logo', 0.75, 'the site\'s own name');
  if (/^(Body|Main text)$/.test(role?.name ?? '')) return said('Body text', 0.85, 'the text that carries the most words');
  if (l.heads) return said('Group label', 0.7, 'a few words heading the alike things below them');
  if (l.lede) return said('Lede', 0.7, 'running text opening what a heading heads, set larger than the body');
  if (l.pill) return isNumber(t) ? said('Count', 0.75, 'numbers on small pills') : said('Badge', 0.75, 'a word or two on a fill drawn tightly round them');
  const big = role.size >= body * 1.25, small = role.size < body * 0.97;
  // what most of its pieces say, weighed by how many carry each look: one sample is not the role
  const looks = role.looks ?? [], all = looks.reduce((k, x) => k + (x.pieces ?? 1), 0) || 1, share = (test) => looks.reduce((k, x) => k + (test(x.text ?? '') ? x.pieces ?? 1 : 0), 0) / all;
  if (share(isNumber) >= 0.6) return share(isDelta) >= 0.6 ? said('Delta', 0.7, 'numbers with a sign or a change') : big ? said('Figure', 0.75, 'large numbers') : said('Number', 0.5, 'numbers');
  if (share(isDate) >= 0.6) return said('Date', 0.6, 'dates');
  if (l.running) return small ? said('Small print', 0.6, 'running text smaller than the body') : said('Body text', 0.7, 'running text');
  if (small && caps && words(t).length <= 5) return said('Eyebrow', 0.55, 'short words in capitals, set small');
  if (small) return said('Label', 0.55, 'short words smaller than the body');
  if (big) return said('Large text', 0.5, 'short words larger than the body');
  return said('Text', 0.3, 'short words at the body\'s size');
}

export const plural = (name) => { const s = (name ?? '').toLowerCase().replace(/, .*$/, ''); return /text$|print$|^meta$/.test(s) ? s : /(?:x|ch|sh|s)$/.test(s) ? `${s}es` : /[^aeiou]y$/.test(s) ? `${s.slice(0, -1)}ies` : `${s}s`; };

// ---------------------------------------------------------------------------------------------------------------
// Reading the facts from a live page

const PRESS = 'a[href],button,[role="button"],[role="tab"],[role="menuitem"],[role="link"],[role="option"],summary';
const FIELD = 'input:not([type="hidden"]),textarea,select,[contenteditable="true"],[role="textbox"],[role="combobox"],[role="searchbox"],[role="switch"],[role="checkbox"],[role="radio"],[role="slider"]';
const MEDIA = 'img,svg,canvas,video,picture';
const ownText = (el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.nodeValue.trim());
const textOf = (el) => (el.innerText ?? el.textContent ?? '').replace(/\s+/g, ' ').trim();
// any CSS colour as four numbers (0-255, alpha 0-1): rgb() read directly, anything else (oklch, lab, color-mix) by
// letting the browser paint it, as read.js does
let paint = null; const painted = new Map();
const rgba = (s) => {
  if (!s) return null;
  const m = /^rgba?\(([^)]+)\)$/.exec(s); if (m) { const p = m[1].split(/[\s,/]+/).filter(Boolean).map(Number); return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1]; }
  if (painted.has(s)) return painted.get(s);
  if (typeof document === 'undefined') return null;
  paint ??= Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
  paint.clearRect(0, 0, 1, 1); paint.fillStyle = '#000'; paint.fillStyle = s; paint.fillRect(0, 0, 1, 1);
  const d = paint.getImageData(0, 0, 1, 1).data, c = [d[0], d[1], d[2], d[3] / 255]; painted.set(s, c); return c;
};
// how a piece of words shows: its size, weight and contrast on what is behind it (for hierarchy.js)
export const shownOf = (win, el) => { const t = ownText(el) ? el : [...el.querySelectorAll('*')].find((x) => ownText(x)) ?? el, s = win.getComputedStyle(t), c = rgba(s.color), g = groundOf(win, t); return { size: parseFloat(s.fontSize) || 16, weight: Number(s.fontWeight) || 400, caps: s.textTransform === 'uppercase' || capsOf(textOf(t)), lift: c ? Math.abs(oklab([...c.slice(0, 3)].map((v, j) => (v * c[3] + g[j] * (1 - c[3])) / 255))[0] - oklab(g.slice(0, 3).map((v) => v / 255))[0]) : 1 }; };
const lum = (c) => { const [r, g, b] = c.slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const chroma = (c) => { const mx = Math.max(c[0], c[1], c[2]), mn = Math.min(c[0], c[1], c[2]); return (mx - mn) / 255; };
// what is behind an element: the nearest fill round it
// (a gradient counts by its first stop, as the words on a hero's gradient see it)
const groundOf = (win, el) => {
  for (let e = el; e && e.nodeType === 1; e = e.parentElement) {
    const st = win.getComputedStyle(e), c = rgba(st.backgroundColor); if (c && c[3] >= 0.5) return c;
    const g = /gradient\(/.test(st.backgroundImage) && (st.backgroundImage.match(/(?:rgba?|oklch|oklab|lab|lch|hsla?|color)\([^)]*\)|#[0-9a-f]{3,8}\b/i) ?? [])[0];
    if (g) { const gc = rgba(g); if (gc && gc[3] >= 0.5) return gc; }
  }
  return [255, 255, 255, 1];
};

// The box drawn round just these words (or this control): the element itself or a wrapper that holds nothing else,
// up to three levels out, with a fill that shows or an outline. Strong: 3:1 or more against what is behind it, or a
// clear hue (WCAG 1.4.11's 3:1 for parts of an interface); a pill: corners half its height, or under two lines tall.
function surfaceOf(win, el, stop) {
  const t = textOf(el), base = el.getBoundingClientRect();
  for (let e = el, k = 0; e && k < 4 && e.nodeType === 1; e = e.parentElement, k++) {
    if (k && (textOf(e) !== t || (stop && !stop.contains(e)))) break;
    const s = win.getComputedStyle(e), r = e.getBoundingClientRect();
    // a wrapper drawn far wider or taller than the words is a panel round them, not their own box
    if (k && (r.width > base.width + 48 || r.height > base.height + 24)) break;
    const fill = rgba(s.backgroundColor), behind = groundOf(win, e.parentElement);
    const filled = fill && fill[3] >= 0.08 && (ratio([...fill.slice(0, 3)].map((v, j) => v * fill[3] + behind[j] * (1 - fill[3])), behind) > 1.08 || chroma(fill) > 0.15);
    const edge = (parseFloat(s.borderTopWidth) > 0 && s.borderTopStyle !== 'none' && (rgba(s.borderTopColor)?.[3] ?? 0) > 0.1) || s.boxShadow.split(/,(?![^(]*\))/).some((l) => !/^\s*rgba\(0, 0, 0, 0\)/.test(l) && /\b(?:[1-9][\d.]*|0?\.\d+)px/.test(l.replace(/\b0px\b/g, '')) && l.trim() !== 'none');
    if (!filled && !edge) continue;
    const radius = parseFloat(s.borderTopLeftRadius) || 0, line = parseFloat(s.lineHeight) || parseFloat(s.fontSize) * 1.3;
    const pill = r.height > 0 && (radius >= r.height / 2 - 1 || r.height < 2 * line) && r.width < 260 && r.height < 48;
    const shown = filled ? [...fill.slice(0, 3)].map((v, j) => v * fill[3] + behind[j] * (1 - fill[3])) : null;
    const strong = !!shown && (ratio(shown, behind) >= 3 || chroma(shown) > 0.35);
    return { pill: pill && !(r.height >= 36 && strong), round: radius >= r.height / 2 - 1, strong, filled, edge, el: e };
  }
  return null;
}

// A row that heads a group of rows: a status group's "● In progress 2" over its issues (Primer's ActionList.GroupHeading,
// Material 3's list subheader). One short line, a dot or a count beside its words, set right above a list of rows at
// least half as wide as it. Bare words over a list stay a Group label (a sidebar's "Your teams"): without the dot or the
// count nothing says the rows are a group of a kind and not a menu.
const isDot = (win, e) => { const r = e.getBoundingClientRect(), s = win.getComputedStyle(e), c = rgba(s.backgroundColor); return !textOf(e) && r.width >= 4 && r.width <= 14 && Math.abs(r.width - r.height) <= 1 && !!c && c[3] >= 0.5 && (parseFloat(s.borderTopLeftRadius) || 0) >= r.width / 2 - 1; };
function headsRows(win, e) {
  const n = e?.nextElementSibling; if (!n || e.matches('li,tr,ul,ol,table,tbody')) return false;
  const r = e.getBoundingClientRect(), q = n.getBoundingClientRect(), t = textOf(e);
  if (!t || words(t).length > 6 || r.height > 48 || r.height < 8) return false;
  const kids = [...n.children].filter((x) => x.getBoundingClientRect().height > 0);
  // rows: stacked one under another, each holding words (a track's dots or a row of spans is not a list of rows)
  const rows = kids.slice(0, 4).every((x, k) => !!textOf(x) && (!k || x.getBoundingClientRect().top >= kids[k - 1].getBoundingClientRect().bottom - 1));
  const list = rows && (n.matches('ul,ol,[role="list"],[role="rowgroup"],tbody,table') ? kids.length >= 1 : kids.length >= 2 && kids.every((x) => x.localName === kids[0].localName));
  if (!list || q.top < r.bottom - 2 || q.top - r.bottom > 32 || q.width < r.width * 0.5) return false;
  const leaves = [...e.querySelectorAll('*')].filter((x) => ownText(x)).concat(ownText(e) ? [e] : []);
  if (leaves.length > 3) return false;
  return [...e.querySelectorAll('*')].some((x) => isDot(win, x)) || leaves.some((x) => isNumber(textOf(x)) && !isDate(textOf(x)));
}
const headerRowOf = (win, el) => { for (let e = el, k = 0; e && e.nodeType === 1 && k < 3; e = e.parentElement, k++) if (headsRows(win, e)) return e; return null; };

// The one picked among options side by side, from how each is drawn at rest. The markup's word first (aria-current,
// -selected, -pressed, -checked, data-state); else the one option drawn unlike the rest while the rest agree. An option
// under the pointer or with the keyboard's focus is left out of the comparison: its fill may be its hover and not a
// choice (the owner's open gap, 2026-12-02: "a hover fill can pass for current").
const marked = (x) => (x.getAttribute('aria-current') && x.getAttribute('aria-current') !== 'false') || ['aria-selected', 'aria-pressed', 'aria-checked'].some((a) => x.getAttribute(a) === 'true') || x.dataset?.state === 'active' || x.dataset?.state === 'on';
function pickedOf(win, opts) {
  const said = opts.filter(marked); if (said.length) return said.length === 1 ? said[0] : null;
  const rest = opts.filter((x) => !x.matches(':hover') && !x.matches(':focus-visible'));
  const look = (x) => { const s = win.getComputedStyle(x); return [s.backgroundColor, s.color, s.fontWeight, s.boxShadow, s.borderTopColor, s.textDecorationLine].join('|'); };
  const looks = rest.map(look), count = new Map(); for (const l of looks) count.set(l, (count.get(l) ?? 0) + 1);
  const odd = rest.filter((_, k) => count.get(looks[k]) === 1);
  // the others agree: one look shared by all of them
  if (rest.length >= 3) return odd.length === 1 && count.size === 2 ? odd[0] : null;
  // of two, the one drawn on a fill or a shadow of its own
  const lit = rest.filter((x) => { const s = win.getComputedStyle(x); return (rgba(s.backgroundColor)?.[3] ?? 0) >= 0.08 || s.boxShadow !== 'none'; });
  return rest.length === 2 && lit.length === 1 ? lit[0] : null;
}

/** The facts of one part, read from the page. `ctx`: { body, flags(el) → the engine's { brand, heads, lede, menu },
 *  comp: { root, copies, loudest, title } }. */
export function factsOf(win, el, ctx = {}) {
  el = el?.nodeType === 1 ? el : el?.parentElement; if (!el) return {};
  const doc = win.document, s = win.getComputedStyle(el), r = el.getBoundingClientRect(), tag = el.localName;
  const vw = win.innerWidth, vh = win.innerHeight, top = r.top + win.scrollY;
  const fieldEl = el.matches(FIELD) ? el : null, pic = el.matches(MEDIA) ? el : (!textOf(el) && el.querySelector(MEDIA)) || null;
  const press = el.closest(PRESS);
  const pressAt = press && (press === el || textOf(press) === textOf(el) || press.contains(el) && press.getBoundingClientRect().height < 80) ? press : null;
  // a minor piece inside something pressed (a count beside a nav link's words) is named itself, not as the link
  let pressEl = pressAt;
  if (pressEl && pressEl !== el && ownText(el) && (isNumber(textOf(el)) || isDate(textOf(el)) || textOf(el).length <= 3 || /[→›»]\s*$/.test(textOf(el))) && textOf(el).length < textOf(pressEl).length * 0.5) pressEl = null;
  // something pressed that holds several blocks of words (a card that is one link) is not one part: each block is
  if (pressEl && pressEl !== el && pressEl.matches('a[href],[role="link"]') && [...pressEl.querySelectorAll('*')].filter((x) => ownText(x)).length >= 2 && (pressEl.getBoundingClientRect().height > 48 || words(textOf(pressEl)).length > 6)) pressEl = null;
  const text = fieldEl ? '' : textOf(pressEl ?? el).slice(0, 200);
  const kind = fieldEl ? 'field' : pic && !text ? 'picture' : text ? 'text' : 'box';
  const bigPic = kind === 'picture' && Math.max(pic.getBoundingClientRect().width, pic.getBoundingClientRect().height) > 3 * (ctx.body ?? 16);
  const land = (sel) => !!el.closest(sel);
  const f = { kind, tag, aria: el.getAttribute('role') ?? (pressEl?.getAttribute('role') ?? null), text, body: ctx.body ?? 16, w: r.width, h: r.height, wide: r.width / vw, firstScreen: top < vh };
  if (fieldEl && !fieldEl.matches('input,textarea,select') && textOf(fieldEl) && words(textOf(fieldEl)).length <= 3 && fieldEl.parentElement?.querySelectorAll(':scope > [role="radio"], :scope > [role="tab"]').length >= 3) { f.kind = 'text'; f.text = textOf(fieldEl); f.deed = 'control'; f.segment = fieldEl.parentElement.children.length; f.current = f.segmentOn = fieldEl.getAttribute('aria-checked') === 'true' || fieldEl.getAttribute('aria-selected') === 'true'; return f; }
  if (fieldEl) Object.assign(f, { tag: fieldEl.localName, inputType: fieldEl.getAttribute('type') ?? '', placeholder: fieldEl.getAttribute('placeholder') ?? '', aria: fieldEl.getAttribute('role') });
  if (kind === 'picture') {
    const p = pic, q = p.getBoundingClientRect(), wrap = p.parentElement;
    const roundOf = (e) => { const st = win.getComputedStyle(e), b = e.getBoundingClientRect(); return (parseFloat(st.borderTopLeftRadius) || 0) >= Math.min(b.width, b.height) / 2 - 1 || /%/.test(st.borderTopLeftRadius) && parseFloat(st.borderTopLeftRadius) >= 50; };
    f.alike = 0; for (let e = p, k = 0; e.parentElement && k < 8; e = e.parentElement, k++) { const c = [...e.parentElement.children].filter((x) => x.matches('img') || !!x.querySelector('img')).length; if (c >= 4) { f.alike = c; break; } } f.vh = vh;
    { const a = p.closest('a[href]'), h = a?.getAttribute('href') ?? ''; try { const u = a && new URL(h, win.location.href); f.home = !!u && !!h && !h.startsWith('#') && u.origin === win.location.origin && (u.pathname === '/' || u.pathname === '') && !u.hash; } catch { f.home = false; } }
    Object.assign(f, { top: q.top + win.scrollY, tag: p.localName, w: q.width, h: q.height, wide: q.width / vw, round: roundOf(p) || (!!wrap && Math.abs(wrap.getBoundingClientRect().width - q.width) < 2 && roundOf(wrap)), shapes: p.localName === 'svg' ? p.querySelectorAll('path,rect,circle,line,polyline,polygon').length : p.localName === 'canvas' ? 8 : 0 });
    const hd = p.closest('header,[role="banner"]');
    if (hd) { f.inHeader = true; f.firstInHeader = hd.querySelector(MEDIA) === p; }
    // drawn in the same box as a field (a search box's magnifier): the field's icon, never the site's logo
    f.byField = !!p.parentElement?.querySelector(`:scope > ${FIELD.split(',').join(', :scope > ')}`);
  }
  if (kind === 'text') {
    const te = pressEl && !ownText(el) ? (([...pressEl.querySelectorAll('*')].find((e) => ownText(e))) ?? pressEl) : el, ts = win.getComputedStyle(te);
    const size = parseFloat(ts.fontSize) || 16, track = ts.letterSpacing === 'normal' ? 0 : parseFloat(ts.letterSpacing) || 0;
    const hd = el.closest('h1,h2,h3,h4,h5,h6,[role="heading"]');
    Object.assign(f, { size, weight: Number(ts.fontWeight) || 400, upper: ts.textTransform === 'uppercase' || capsOf(text), tracked: track / size >= 0.04, mono: /mono|courier|consolas|menlo/i.test(ts.fontFamily), level: hd ? Number(hd.getAttribute('aria-level')) || Number(hd.localName.slice(1)) || 2 : 0 });
    f.inSentence = ts.display === 'inline' && !!el.parentElement && [...el.parentElement.childNodes].some((n) => n !== el && n.nodeType === 3 && n.nodeValue.trim().length > 2);
    f.mixed = [...el.children].some((c) => win.getComputedStyle(c).display.startsWith('inline') && textOf(c)) && ownText(el);
    f.running = words(text).length >= SENTENCE || r.height >= 3 * (parseFloat(ts.lineHeight) || size * 1.3) - 2;
    { const b = surfaceOf(win, el, null); const br = b?.el.getBoundingClientRect(); f.initials = !!b && text.replace(/\s/g, '').length <= 3 && /^[\p{Lu}\p{N}]+$/u.test(text.replace(/\s/g, '')) && !!br && Math.abs(br.width - br.height) <= 2 && br.width <= 64 && (parseFloat(win.getComputedStyle(b.el).borderTopLeftRadius) || 0) >= br.width / 2 - 1; }
    f.columnHeader = land('th,[role="columnheader"],thead');
    { const li = el.closest('li'); f.inItem = !!li && textOf(li) === text && [...(li.parentElement?.children ?? [])].length >= 2; }
    // a group heading, or the count beside it, in the row over a group of rows
    if (words(text).length <= 6 && headerRowOf(win, el)) f.groupHead = true;
    f.inLabel = land('label'); f.inCaption = land('figcaption'); f.inQuote = land('blockquote,q'); f.inTable = land('td,th');
    if (land('time')) f.tag = 'time';
    if (land('kbd')) f.tag = 'kbd';
    if (land('code,pre')) f.tag = land('pre') ? 'pre' : 'code';
    // what sits right under it: a heading, or words larger than it (for an eyebrow)
    let b = el; while (b.parentElement && b.parentElement !== doc.body && b.parentElement.children.length === 1) b = b.parentElement;
    const next = b.nextElementSibling;
    if (next) { const h = next.matches('h1,h2,h3,h4,h5,h6,[role="heading"]') || !!next.querySelector(':scope > h1, :scope > h2, :scope > h3, :scope > h4'); const nt = next.querySelector('*:not(:empty)') ?? next; const ns = parseFloat(win.getComputedStyle(ownText(next) ? next : nt).fontSize) || 0; const nr = next.getBoundingClientRect(); f.aboveHeading = (h || ns >= size * 1.25) && nr.top - r.bottom < 48 && nr.top >= r.top; f.aboveHeadingTag = h && f.aboveHeading; }
    { const after = [...(b.parentElement?.children ?? [])].slice([...(b.parentElement?.children ?? [])].indexOf(b) + 1, b.parentElement ? undefined : 0); const pressy = (x) => x.matches(PRESS) || x.matches('li') || (x.childElementCount === 1 && x.firstElementChild.matches(PRESS)); const list = after.length === 1 && after[0].children.length >= 2 ? [...after[0].children] : after; f.heads = !b.matches('li') && !b.matches(PRESS) && list.length >= 2 && list.slice(0, 3).every((x) => x.localName === list[0].localName && pressy(x) && textOf(x) && x.getBoundingClientRect().top >= r.bottom - 2); }
    const prev = b.previousElementSibling; if (prev) { const pr = prev.getBoundingClientRect(); f.underPicture = (prev.matches(MEDIA) || (!textOf(prev) && !!prev.querySelector(MEDIA))) && r.top - pr.bottom < 24 && r.top >= pr.bottom - 4; }
    const flags = ctx.flags?.(el) ?? ctx.flags?.(te) ?? {};
    // drawn on a box of its own when the page was read (read.js's look, part 7), before any pointer rested on it
    f.restBoxed = /^box/.test((flags.look ?? '').split('|')[7] ?? '');
    Object.assign(f, { brand: !!flags.brand, heads: !!f.heads, lede: !!flags.lede, menu: !!flags.menu });
    f.largest = ctx.largest != null && size >= ctx.largest - 0.5;
    { const hd = el.closest('header,[role="banner"]'); if (hd && !el.closest('nav,[role="navigation"]') && hd.getBoundingClientRect().top + win.scrollY < 80) { const w = doc.createTreeWalker(hd, 4); for (let x = w.nextNode(); x; x = w.nextNode()) if (x.nodeValue.trim() && /[\p{L}]/u.test(x.nodeValue)) { f.headerFirst = el.contains(x); break; } } }
  }
  // what it does
  if (!fieldEl && pressEl) {
    f.deed = pressEl.matches('a[href],[role="link"]') ? 'link' : 'control';
    f.current = pressEl.getAttribute('aria-current') && pressEl.getAttribute('aria-current') !== 'false' || pressEl.getAttribute('aria-selected') === 'true' || pressEl.getAttribute('aria-pressed') === 'true' || pressEl.dataset?.state === 'active';
    if (!f.aria) f.aria = pressEl.getAttribute('role');
    f.expands = pressEl.hasAttribute('aria-expanded') && !pressEl.getAttribute('aria-haspopup') && !pressEl.closest('nav,header,[role="navigation"],[role="banner"],[role="menubar"]') || pressEl.localName === 'summary';
    // under the pointer, a fill may be its hover and not its rest: a nav link is not called current for it
    f.hovered = pressEl.matches(':hover') || pressEl.matches(':focus-visible');
    { const h = pressEl.getAttribute('href') ?? ''; try { const u = new URL(h, win.location.href); f.home = !!h && !h.startsWith('#') && (u.pathname === '/' || u.pathname === '') && !u.hash && (u.origin === win.location.origin || pressEl.closest('header,nav,[role="banner"],[role="navigation"]')?.querySelector('a[href]') === pressEl); } catch { f.home = false; } }
    const img = !textOf(pressEl) && pressEl.querySelector('img');
    f.icon = !textOf(pressEl) && !!pressEl.querySelector(MEDIA) && !bigPic && !(img && Math.max(img.getBoundingClientRect().width, img.getBoundingClientRect().height) >= 20);
    if (f.icon) f.kind = 'text';
    if (bigPic || (img && !f.icon)) { f.deed = null; if (img && kind !== 'picture') return Object.assign(f, factsOf(win, img, ctx)); }
    // how many things to press stand side by side with it (each in a wrapper of its own, as list items are)
    const one = (x) => x.matches(PRESS) || (x.childElementCount === 1 && x.firstElementChild.matches(PRESS));
    let at = pressEl; if (at.parentElement?.childElementCount === 1 && at.parentElement.parentElement) at = at.parentElement;
    f.run = at.parentElement ? [...at.parentElement.children].filter(one).length : 1;
    // One of a segmented control's options (Primer's SegmentedControl, Apple's segmented controls, Carbon's Content
    // switcher): two to six short options pressed the same way, the only things in their container, set edge to edge
    // (4px apart or less: one track, not a row of buttons), and exactly one of them picked. A row of buttons that has no
    // picked one is a toolbar, whatever their size (the owner's open gap: toolbar buttons were named "Segment").
    const sibs = pressEl.parentElement ? [...pressEl.parentElement.children].filter((x) => x.matches(PRESS) && x.localName === pressEl.localName && textOf(x) && words(textOf(x)).length <= 3) : [];
    const edge = sibs.every((x, k) => { if (!k) return true; const a = sibs[k - 1].getBoundingClientRect(), b = x.getBoundingClientRect(); return Math.abs(a.top - b.top) <= 4 ? b.left - a.right <= 4 : b.top - a.bottom <= 4; });
    if (f.deed === 'control' && sibs.length >= 2 && sibs.length <= 6 && sibs.length === pressEl.parentElement.children.length && edge) { const on = pickedOf(win, sibs); if (on) { f.segment = sibs.length; f.segmentOn = on === pressEl; } }
    // one of three or more controls side by side in one container, with none picked: a toolbar's buttons
    // (drawn alike: a row that holds its filled primary beside them is a form's actions, not a toolbar)
    if (f.deed === 'control' && !f.segment && pressEl.parentElement) {
      const row = [...pressEl.parentElement.children].filter((x) => x.matches(PRESS) && !x.matches('a[href],[role="link"]')), fill = (x) => win.getComputedStyle(x).backgroundColor;
      if (row.length >= 3 && row.every((x) => Math.abs(x.getBoundingClientRect().top - pressEl.getBoundingClientRect().top) <= 8)) { const on = pickedOf(win, row); if (on) f.picked = on === pressEl; else if (row.every((x) => fill(x) === fill(pressEl))) f.tools = row.length; }
    }
  }
  const sf = !fieldEl && (pressEl || kind === 'text') ? surfaceOf(win, pressEl ?? el, ctx.comp?.root) : null;
  if (sf) { f.surface = sf.pill ? 'pill' : f.deed ? (sf.strong ? 'strong' : sf.filled ? 'soft' : 'outline') : null; f.strong = sf.strong; f.roundEnds = sf.round; if (sf.el.matches(':hover') || sf.el.matches(':focus-visible')) f.hovered = true; }
  // where it sits
  f.inNav = land('nav,[role="navigation"]'); f.inHeader = f.inHeader || land('header,[role="banner"]'); f.inFooter = land('footer,[role="contentinfo"]'); f.inAside = land('aside,[role="complementary"]');
  f.inTablist = land('[role="tablist"]');
  const crumb = el.closest('nav[aria-label*="readcrumb" i], [aria-label*="breadcrumb" i], .breadcrumb, .breadcrumbs, ol[class*="readcrumb"]');
  f.inBreadcrumb = !!crumb;
  if (crumb) { const all = [...crumb.querySelectorAll('*')].filter((x) => ownText(x) && /[\p{L}\p{N}]/u.test(textOf(x))); f.crumbLast = all.at(-1) === el || el.contains(all.at(-1)); }
  // its place in its component
  const comp = ctx.comp;
  if (comp?.root?.contains(el)) {
    const cr = comp.root.getBoundingClientRect();
    f.comp = { copies: comp.copies ?? 1, boxed: !!comp.boxed, figure: !!comp.figure, loudest: [...(comp.titles ?? (comp.title ? [comp.title] : []))].some((T) => T === el || T.contains(el) || el.contains(T) || (!!pressEl && pressEl.contains(T) && textOf(pressEl) === textOf(T))), topWide: kind === 'picture' && f.w >= cr.width * 0.8 && Math.abs(r.top - cr.top) < 24 };
    if (comp.title && kind === 'text' && !f.comp.loudest) { const tr = comp.title.getBoundingClientRect(); f.comp.afterTitle = r.top >= tr.bottom - 2; }
    if (kind === 'text' && comp.figure && comp.figure !== el && !comp.figure.contains(el)) f.nearFigure = true;
    if (kind === 'text' && !isNumber(text) && [...comp.root.querySelectorAll('*')].some((x) => x !== el && ownText(x) && isNumber(textOf(x)) && !isDate(textOf(x)))) f.nearNumber = true;
  }
  return f;
}

// the leaves of a box a person reads or presses: blocks of words, pictures, fields and things to press, in order
function leavesOf(win, root) {
  const out = [], seen = new Set();
  const walk = (e) => {
    if (out.length >= 40) return;
    const s = win.getComputedStyle(e); if (s.display === 'none' || s.visibility === 'hidden') return;
    const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2) { if (s.display !== 'contents') return; }
    if (e.matches(FIELD)) { out.push(e); return; }
    if (e.matches(PRESS) && e !== root && textOf(e).length < 60 && !e.querySelector('h1,h2,h3,h4,h5,h6,p') && [...e.querySelectorAll('*')].filter((x) => ownText(x)).length <= 1) { out.push(e); return; }
    if (e.matches(MEDIA)) { if (r.width >= 8 && r.height >= 8) out.push(e); return; }
    if (ownText(e) && textOf(e)) { if (!seen.has(e)) { seen.add(e); out.push(e); } }
    for (const c of e.children) walk(c);
  };
  walk(root);
  return out;
}

/** The facts of one component, read from the page. `copies`: how many the page draws alike (1 when drawn once). */
export function componentFacts(win, root, copies = 1, ctx = {}) {
  if (!root) return {};
  const r = root.getBoundingClientRect(), s = win.getComputedStyle(root), vw = win.innerWidth, vh = win.innerHeight;
  const leaves = leavesOf(win, root);
  // its loudest words, and its figure
  // drawn as a box: a fill, a shadow, or a border on all four sides. A rule on one side (a row's top or bottom line)
  // parts rows; it draws no box (the owner's live view: crafting-ui's 80 register rows, each with a top rule, were
  // named cards)
  const ruled = (st) => ['Top', 'Right', 'Bottom', 'Left'].every((k) => parseFloat(st[`border${k}Width`]) > 0 && st[`border${k}Style`] !== 'none');
  const boxedOf = (e) => { const st = win.getComputedStyle(e), c = rgba(st.backgroundColor), behind = groundOf(win, e.parentElement); return (!!c && c[3] >= 0.08 && ratio(c, behind) > 1.04) || ruled(st) || st.boxShadow !== 'none'; };
  const textLeaves = leaves.filter((e) => !e.matches(MEDIA) && !e.matches(FIELD) && textOf(e));
  const loud = (e) => { const t = e.matches(PRESS) && !ownText(e) ? [...e.querySelectorAll('*')].find((x) => ownText(x)) ?? e : e, st = win.getComputedStyle(t); return (parseFloat(st.fontSize) || 16) * Math.sqrt((Number(st.fontWeight) || 400) / 400); };
  // the title is the loudest words that can be a title: never a date, a time, a number or an ID, however loud (a date
  // set larger than its title is still the date: hierarchy.js counts it as the wrong way round, not as the title)
  const louds = textLeaves.map(loud), can = textLeaves.map((e) => { const t = textOf(e); return !isDate(t) && !isTime(t) && !isNumber(t) && !/^[A-Z]{2,6}-\d{1,6}$/.test(t.trim()); });
  const most = Math.max(0, ...louds.filter((_, k) => can[k])); let title = textLeaves.length >= 2 && louds.filter((v, k) => can[k] && v >= most - 0.01).length === 1 && most > Math.min(...louds) * 1.05 ? textLeaves[louds.findIndex((v, k) => can[k] && v >= most - 0.01)] : null;
  // Before loudness, what the item says leads it, so that a title drawn quieter than the words under it is still the
  // title (and hierarchy.js can say the words under it are louder; found by planting a team list whose roles were set
  // bold under grey names: the role was taken for the title, and the swap could not be seen).
  //   the markup: one heading among its words is its title
  //   the order it is built in, in an item drawn again and again (Material 3's list item: the headline first, its
  //   supporting text under it; small facts before it are its overline): the first short words, when words sit under
  //   them and none of the item's words is a size step larger (then the first words are a label over what it labels,
  //   the case section 21.5 of the brief could not tell from a title, and loudness decides as before)
  // Neither ever makes a date, a time, a number or an ID the title, and neither applies to words in small capitals.
  {
    const size = (e) => { const t = e.matches(PRESS) && !ownText(e) ? [...e.querySelectorAll('*')].find((x) => ownText(x)) ?? e : e; return parseFloat(win.getComputedStyle(t).fontSize) || 16; };
    const sizes = textLeaves.map(size), body = ctx.body ?? 16;
    const capsSmall = (e, k) => (win.getComputedStyle(e).textTransform === 'uppercase' || capsOf(textOf(e))) && sizes[k] < body;
    const over = (k) => sizes.some((v, j) => j !== k && Math.log(v / sizes[k]) / Math.log(1 + LENGTH) >= 1);
    const H = 'h1,h2,h3,h4,h5,h6,[role="heading"]', heads = textLeaves.map((e, k) => k).filter((k) => { const h = textLeaves[k].closest(H); return can[k] && !!h && root.contains(h); });
    let led = null;
    if (heads.length === 1 && !over(heads[0]) && !capsSmall(textLeaves[heads[0]], heads[0])) led = textLeaves[heads[0]];
    else if (!heads.length && copies >= 2 && textLeaves.length >= 2) {
      const facts = (t) => isDate(t) || isTime(t), k = textLeaves.findIndex((e) => !facts(textOf(e))), e = textLeaves[k];
      if (e && can[k] && words(textOf(e)).length <= 8 && !/[.!?…](?:\s|$)/.test(textOf(e)) && !capsSmall(e, k) && !e.matches('[role="tab"],[role="menuitem"],[role="option"]') && !over(k)) {
        const r0 = e.getBoundingClientRect();
        if (textLeaves.some((x, j) => j > k && x.getBoundingClientRect().top >= r0.bottom - 2)) led = e;
      }
    }
    if (led) title = led;
  }
  // led by a figure (a stat card): the figure is what it says, and the words beside it are its label, not a title
  { const top = textLeaves[louds.indexOf(Math.max(0, ...louds))]; if (top && isNumber(textOf(top)) && !isDate(textOf(top))) title = null; }
  if (!title && textLeaves.length === 1 && leaves.length >= 2) title = textLeaves[0];
  // a group of rows (a status group of issues) has a title in each row: the loudest words, when few of its words are
  const led = (() => { const top = textLeaves[louds.indexOf(Math.max(0, ...louds))]; return !!top && isNumber(textOf(top)) && !isDate(textOf(top)); })();
  const tops = textLeaves.filter((e, k) => can[k] && louds[k] >= most - 0.01), titles = new Set(title ? [title] : !led && tops.length >= 2 && tops.length * 2 <= textLeaves.length && most > Math.min(...louds) * 1.05 ? tops : []);
  const figure = textLeaves.find((e) => isNumber(textOf(e)) && loud(e) >= (ctx.body ?? 16) * 1.25) ?? null;
  let boxed = boxedOf(root); if (!boxed) { let b = root; for (let k = 0; k < 3; k++) { const c = [...b.children].filter((x) => x.getBoundingClientRect().height > 0); if (c.length !== 1) break; b = c[0]; if (boxedOf(b) && b.getBoundingClientRect().width >= r.width * 0.9) { boxed = true; break; } } }
  const comp = { root, copies, title, titles, figure, boxed };
  const parts = leaves.map((e) => ({ el: e, ...nameOf(factsOf(win, e, { ...ctx, comp }), ctx) }));
  const land = root.closest('nav,header,footer,aside,[role="navigation"],[role="banner"],[role="contentinfo"],[role="complementary"]') ?? (root.matches('nav,header,footer,aside') ? root : null);
  const L = !land ? null : land.matches('nav,[role="navigation"]') ? 'nav' : land.matches('header,[role="banner"]') ? 'header' : land.matches('footer,[role="contentinfo"]') ? 'footer' : 'aside';
  const parent = root.parentElement, pr = parent?.getBoundingClientRect();
  const stacked = copies >= 2 && !!pr && r.width >= pr.width * 0.85;
  const txt = textOf(root);
  return {
    tag: root.localName, aria: root.getAttribute('role'), landmark: L, isLandmark: land === root, pressed: root.matches(PRESS) || root.matches('li'), titles, copies, boxed, stacked, parts, title, figure,
    breadcrumb: !!root.closest('[aria-label*="breadcrumb" i], .breadcrumb, .breadcrumbs'), tablist: !!root.closest('[role="tablist"]') || !!root.querySelector(':scope > [role="tablist"], :scope [role="tablist"]') && parts.every((p) => /Tab/.test(p.name)),
    toolbar: root.closest('[role="toolbar"]') != null, inTable: root.localName === 'tr' || root.getAttribute('role') === 'row',
    // a bar that shows how much: the markup says so, or a thin track with no words holding one fill shorter than it
    // (the owner's live view: the messy dashboard's load bars were named table rows)
    bar: [root, root.parentElement].some((b) => !!b && (b.matches('progress, meter, [role="progressbar"], [role="meter"]') || (() => { const q = b.getBoundingClientRect(); if (textOf(b) || q.height <= 0 || q.height > 16 || q.width < 4 * q.height || b.children.length !== 1) return false; const f = b.firstElementChild, fr = f.getBoundingClientRect(), c = rgba(win.getComputedStyle(f).backgroundColor); return !!c && c[3] >= 0.5 && fr.width < q.width - 1 && Math.abs(fr.height - q.height) <= 2; })())),
    // a field and what is drawn with it (a magnifier, a shortcut), and nothing else
    field: parts.some((p) => /^(Search field|Input|Select|Text area)$/.test(p.name)) && parts.every((p) => /^(Search field|Input|Select|Text area|Icon|Icon button|Shortcut|Label|Field label)$/.test(p.name)) ? parts.find((p) => /^(Search field|Input|Select|Text area)$/.test(p.name)).name : null,
    firstScreen: r.top + win.scrollY < vh * 0.9, top: r.top + win.scrollY < 120, wide: r.width / vw, side: r.width < vw * 0.3 && (r.left < 40 || r.right > vw - 40) && (r.height > vh * 0.5 || r.height > r.width),
    row: parts.length >= 2 && parts.every((p) => Math.abs(p.el.getBoundingClientRect().top - parts[0].el.getBoundingClientRect().top) < 12),
    centred: s.textAlign === 'center' || (/flex|grid/.test(s.display) && /center/.test(`${s.alignItems} ${s.justifyItems}`)), words: txt.slice(0, 200),
    buttons: parts.filter((p) => /button|Chip/.test(p.name)).length,
    groupHeader: headsRows(win, root),
    // a disclosure: it opens with its first control (details and summary, or a button that says it expands)
    accordion: root.matches('details') || (!!root.querySelector(':scope > summary, :scope > * > summary') && !root.querySelector('details details')) || (!!root.querySelector('[aria-expanded]') && root.querySelectorAll('[aria-expanded]').length === 1 && !root.closest('nav,header,[role="navigation"],[role="banner"]') && leaves.length <= 6 && root.querySelector('[aria-expanded]') === root.querySelector(PRESS)), grouped: !!root.firstElementChild && headsRows(win, root.firstElementChild),
    // its own fill stands out at 3:1 from what is behind it (WCAG 1.4.11), as a primary button's does
    strong: (() => { const c = rgba(s.backgroundColor), behind = groundOf(win, root.parentElement); return !!c && c[3] >= 0.5 && (ratio(c, behind) >= 3 || chroma(c) > 0.35); })(),
    figRow: (() => { const f = parts.filter((p) => p.name === 'Figure'); return f.length >= 2 && f.every((p) => Math.abs(p.el.getBoundingClientRect().top - f[0].el.getBoundingClientRect().top) < 12); })(),
  };
}

// The nearest element round `el` drawn more than once from the same line, or the nearest box of parts: what a
// person points at when they point at a card's figure. Used when no other reading (layouts.js) found one.
export function nearestComponent(win, el, self = false) {
  const key = (e) => e.getAttribute('data-plumb-source') ?? `${e.localName}.${[...e.classList].filter((c) => !/active|current|selected|hover|focus/.test(c)).sort().join('.')}`;
  for (let e = self ? el : el.parentElement, k = 0; e && e !== win.document.body && k < 8; e = e.parentElement, k++) {
    const r = e.getBoundingClientRect(); if (r.height > win.innerHeight * 1.4 || r.width > win.innerWidth * 0.98) break;
    const sibs = e.parentElement ? [...e.parentElement.children].filter((x) => x !== e && key(x) === key(e) && x.getBoundingClientRect().height > 0) : [];
    // (a closed disclosure shows one part, its title, and is still a copy of its open siblings)
    if (sibs.length && (leavesOf(win, e).length >= 2 || (!!e.querySelector('[aria-expanded], summary') && leavesOf(win, e).length >= 1))) return { root: e, copies: sibs.length + 1 };
  }
  for (let e = el.parentElement, k = 0; e && e !== win.document.body && k < 6; e = e.parentElement, k++) { const r = e.getBoundingClientRect(); if (r.width > win.innerWidth * 0.98 || r.height > win.innerHeight * 1.4) break; if (leavesOf(win, e).length >= 2 && e.children.length >= 2) return { root: e, copies: 1 }; }
  return null;
}

/** The name of whatever `el` is: a part, or a component (a box of parts). `ctx.copies`: how many alike, when known. */
export function partAt(win, el, ctx = {}) {
  el = el?.nodeType === 1 ? el : el?.parentElement; if (!el) return said('Box', 0.3, 'nothing about it says more');
  const leaf = isLeaf(el);
  if (leaf) { const near = ctx.comp ?? (() => { const c = nearestComponent(win, el); return c ? { root: c.root, copies: c.copies, ...titleOf(win, c.root, ctx) } : null; })(); return nameOf(factsOf(win, el, { ...ctx, comp: near }), ctx); }
  return componentName(componentFacts(win, el, ctx.copies ?? 1, ctx), ctx);
}
const isLeaf = (el) => el.matches(FIELD) || el.matches(MEDIA) || (ownText(el) && !!textOf(el)) || (el.matches(PRESS) && textOf(el).length < 60 && ([...el.querySelectorAll('*')].filter((x) => ownText(x)).length <= 1 || (el.getBoundingClientRect().height <= 48 && words(textOf(el)).length <= 6))) || (!textOf(el) && !!el.querySelector(MEDIA) && el.children.length <= 1);
const titleOf = (win, root, ctx) => { const c = componentFacts(win, root, 1, ctx); return { title: c.title ?? null, titles: c.titles, figure: c.figure ?? null }; };

/**
 * The one line the bar says for a pointed part: its name, the component it is in, how many alike, and the
 * component's parts. `comp`: { root, copies: n } when a reading found it (layouts.js componentAt), else found here.
 *   → { line, because, part, component }
 */
export function explain(win, el, ctx = {}, comp = null) {
  el = el?.nodeType === 1 ? el : el?.parentElement; if (!el) return null;
  let found = comp ?? nearestComponent(win, el, !isLeaf(el));
  // a group's heading or its count belongs to its header row, not to the whole group (the owner's open gap: "In
  // progress" was called a label in a list row); the copies are the groups, when the row opens each
  const row = isLeaf(el) ? headerRowOf(win, el) : null;
  if (row && found?.root && found.root !== row && found.root.contains(row)) found = { root: row, copies: found.root.firstElementChild === row ? found.copies ?? 1 : 1 };
  else if (row && !found?.root) found = { root: row, copies: 1 };
  let C = null;
  if (found?.root) { const cf = componentFacts(win, found.root, found.copies ?? 1, ctx); C = { ...componentName(cf, ctx), copies: found.copies ?? 1, root: found.root, facts: cf }; }
  // the part: the leaf under the pointer, named in its component
  const leaf = C ? C.facts.parts.find((p) => p.el === el) ?? (el.matches(MEDIA) || el.closest('svg') ? null : C.facts.parts.find((p) => p.el.contains(el))) : null;
  const part = leaf ? { name: leaf.name, sure: leaf.sure, because: leaf.because } : C && (found.root === el || (!isLeaf(el) && textOf(el) === textOf(found.root))) ? { name: C.name, sure: C.sure, because: C.because } : partAt(win, el, ctx);
  const a = (w) => (/^[AEIOU]/.test(w) ? 'an' : 'a');
  if (!C) return { line: part.name, because: part.because, part, component: null };
  const n = C.copies, same = part.name === C.name;
  const line = `${same ? C.name : `${part.name}, in ${a(C.name)} ${C.name}`}${n > 1 ? ` · ${n} alike` : ''}${C.parts.length ? ` · ${C.parts.join(', ')}` : ''}`;
  const because = same ? C.because : `${part.name}: ${part.because}. ${C.name}: ${C.because}.`;
  return { line, because, part, component: C };
}

/** What naming needs from a live reading (survey.js with live: true): the body's size, the page's largest words, and
 *  the engine's flags for each piece of text (wordmark, a label over a group, a lede, a menu). */
export function contextOf(reading) {
  const list = reading?.roles?.list ?? [], body = list.find((r) => /^(Body|Main text)$/.test(r.name))?.size ?? 16;
  const looks = new Map(); for (const r of list) for (const l of r.looks ?? []) looks.set(l.look, { ...l, menu: l.menu ?? null });
  const byEl = new Map((reading?.roleEls ?? []).map((x) => [x.el, looks.get(x.look) ?? {}]));
  const largest = Math.max(0, ...(reading?.roleEls ?? []).map((x) => x.size ?? 0));
  return { body, largest, flags: (el) => byEl.get(el) ?? null };
}
