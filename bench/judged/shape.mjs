#!/usr/bin/env node
// node bench/judged/shape.mjs <address> [--width 1440] [--narrow 390] [--text-size 24] [--press "words on a control"] [--wait 1500] [--verbose] [--json] [--picture <name>]
//
// The shape of any page, from the command line, without building plumber: the same reading as `plumber shape`
// (overlay/src/shape/run.js; docs/briefs/shape-engine.md, section 21).

import { chromium } from 'playwright';
import { shapeRun, formatShape, formatSystem } from '../../overlay/src/shape/run.js';

const args = process.argv.slice(2);
const flag = (name, fallback) => { const k = args.indexOf(`--${name}`); return k >= 0 ? args[k + 1] : fallback; };
const address = args.find((a) => /^https?:\/\//.test(a));
if (!address) { console.error('usage: node bench/judged/shape.mjs <address> [--width 1440] [--narrow 390] [--text-size 24] [--press "words"] [--wait 1500] [--json] [--picture <name>]'); process.exit(2); }

const browser = await chromium.launch();
let data;
try { data = await shapeRun(browser, { address, width: Number(flag('width', 1440)), narrow: flag('narrow', null) ? Number(flag('narrow')) : null, text: flag('text-size', null) ? Number(flag('text-size')) : null, press: flag('press', null), wait: Number(flag('wait', 1500)), picture: flag('picture', null) }); } finally { await browser.close(); }
process.stdout.write(args.includes('--json') ? `${JSON.stringify(data, null, 1)}\n` : args.includes('--system') ? formatSystem(data) : formatShape(data, { verbose: args.includes('--verbose') }));
