<p align="center">
  <a href="https://react-plumber.com">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/unlocalhosted/plumb/main/docs/readme/head-dark.png">
      <img src="https://raw.githubusercontent.com/unlocalhosted/plumb/main/docs/readme/head-light.png" width="840" alt="React Plumber: a design engineer on every screen. Ten toys, one for each thing it checks, stand on a lilac ground.">
    </picture>
  </a>
</p>

<p align="center"><strong>Find where your React UI drifts from its design system, in Tailwind, plain CSS or Sass, and fix it on the running page.</strong></p>

<p align="center">
  <a href="https://react-plumber.com"><strong>Website</strong></a> ·
  <a href="https://react-plumber.com/docs"><strong>Docs</strong></a> ·
  <a href="#quick-start"><strong>Install</strong></a> ·
  <a href="https://react-plumber.com/changelog"><strong>Changelog</strong></a>
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/@unlocalhosted/react-plumber"><img src="https://img.shields.io/npm/v/@unlocalhosted/react-plumber?style=for-the-badge&label=npm&logo=npm&logoColor=white&labelColor=f24a9f&color=ffbdd7" alt="npm version"></a>
  <a href="https://www.npmjs.com/package/@unlocalhosted/react-plumber"><img src="https://img.shields.io/npm/dm/@unlocalhosted/react-plumber?style=for-the-badge&label=downloads&logo=npm&logoColor=white&labelColor=f24a9f&color=ffbdd7" alt="npm downloads a month"></a>
  <a href="https://github.com/unlocalhosted/plumb/releases/latest"><img src="https://img.shields.io/github/v/release/unlocalhosted/plumb?style=for-the-badge&label=release&logo=github&logoColor=white&labelColor=7a5cf0&color=d1cfff" alt="latest release"></a>
  <a href="https://github.com/unlocalhosted/plumb/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/unlocalhosted/plumb/ci.yml?branch=main&style=for-the-badge&label=build&logo=githubactions&logoColor=white&labelColor=7a5cf0&color=d1cfff" alt="build on main"></a>
  <a href="https://github.com/unlocalhosted/plumb/blob/main/LICENSE"><img src="https://img.shields.io/npm/l/@unlocalhosted/react-plumber?style=for-the-badge&label=license&labelColor=ffc21f&color=ffd98a" alt="license"></a>
  <br>
  <img src="https://img.shields.io/badge/react-18%20%C2%B7%2019-b5d7ff?style=for-the-badge&logo=react&logoColor=white&labelColor=3391ee" alt="React 18 and 19">
  <img src="https://img.shields.io/badge/tailwind%204%20%C2%B7%20css%20%C2%B7%20sass-b5d7ff?style=for-the-badge&logo=tailwindcss&logoColor=white&labelColor=3391ee" alt="Tailwind 4, plain CSS and Sass">
  <img src="https://img.shields.io/badge/vite%20%C2%B7%20next.js-e9e6df?style=for-the-badge&logo=nextdotjs&logoColor=white&labelColor=1d1b17" alt="Vite and Next.js">
  <img src="https://img.shields.io/badge/node-22.18%2B-99f0bf?style=for-the-badge&logo=nodedotjs&logoColor=white&labelColor=1a9460" alt="Node 22.18 or newer">
</p>

<p align="center"><img src="https://raw.githubusercontent.com/unlocalhosted/plumb/main/docs/media/blueprint.gif" width="760" alt="Relay, an issue tracker: Alt+B counts 34 concerns on the board; pointing at New issue opens its X-ray card, with a 7px corner off the scale; Enter pages through the causes to the In review column's hard-coded 10px corner, its options drawn on the column; taking rounded-lg writes it into Board.jsx, with Undo"></p>

```sh
npm install -D @unlocalhosted/react-plumber
```

## Why

Design systems drift through values like `p-[13px]`, which a linter can only read as strings. React Plumber compiles your classes and stylesheets with your own Tailwind and Sass, measures the rendered result against your tokens, and checks details of craft such as button sides, nested corners, faded text, line length, tap targets. About 150 more checks come from Chrome's web guides, for accessibility, forms, components and HTML, and an Anti-slop set finds the marks of a generated screen.

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/unlocalhosted/plumb/main/docs/readme/plate-cursor.png" width="56" height="56" alt="">
      <h3>On the page</h3>
      <p>Press <strong>Alt+B</strong> on your running app. Plumber counts what is off your design system and takes it one cause at a time. You choose the fix on the element itself, try it live, and take it.</p>
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/unlocalhosted/plumb/main/docs/readme/plate-code.png" width="56" height="56" alt="">
      <h3>In your code</h3>
      <p>Every fix is the edit where the value lives: the class in the JSX that drew the element, or the CSS or Sass rule that sets it. A file that changed after Plumber read it is left alone.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/unlocalhosted/plumb/main/docs/readme/plate-type.png" width="56" height="56" alt="">
      <h3>Craft checks</h3>
      <p>Checks a designer would make: button sides, nested corners, faded text, line length, tap targets. About 150 more come from Chrome’s web guides, for accessibility, forms, components and HTML.</p>
    </td>
    <td width="50%" valign="top">
      <img src="https://raw.githubusercontent.com/unlocalhosted/plumb/main/docs/readme/plate-text.png" width="56" height="56" alt="">
      <h3>Agents and CI</h3>
      <p><code>plumber check</code> fails only on new drift, with a ledger for accepted debt. Agents run <code>plumber check --agent</code> with no setup and take whole fixes with <code>plumber apply</code>.</p>
    </td>
  </tr>
</table>

One spec sets what "good" means: presets (strict, balanced, relaxed), per-rule values, and how new tokens are named.

Works with Vite and Next.js, with Tailwind v4, plain CSS, CSS modules or Sass. Node 22.18+. The command is `plumber`.

<details>
<summary><strong>What it reads, in detail</strong></summary>

It compiles classes, stylesheets, `@apply` and inline styles with the project's own Tailwind, then judges every value against the project's tokens and written rules. Inline values written in code are read symbolically: constants fold, a ternary or a typed prop is read as every outcome, a token beside a runtime number is judged by the token, and `k * STAGGER` is judged by its step. The families are spacing, colour, radius, type, motion, elevation and z-index, plus team habits, component overrides and hand-built copies of components. A ledger records accepted debt and reasoned exceptions, so CI fails only on new drift. Node 22.18 or newer is required.

</details>

## Quick start

### 1. Choose your rules

```sh
npm install -D @unlocalhosted/react-plumber    # or: pnpm add -D, yarn add -D, bun add -d
npx plumber init                                # or: pnpm exec plumber init, yarn plumber init, bunx plumber init
```

`plumber init` reads your app and asks about it in the terminal, one question at a time: your spacing, colours, text and corners. Your answers become your rules, in `plumber.config.ts`. It also records the problems already in your code, so from then on you only hear about new ones. `--yes` takes every suggested answer.

On a large app the first read takes a while (under a minute for 3,600 files). Every command Plumber prints is written the way your project runs it (`pnpm exec plumber init` in a pnpm project), so you can copy it as it is.

### 2. Put it on your page

```sh
npx plumber install --overlay --write   # wire it into Vite or Next.js, and show the diff
```

For Vite that is one plugin, listed **before** `react()`:

```ts
import { plumb } from '@unlocalhosted/react-plumber/vite'
import react from '@vitejs/plugin-react'

export default { plugins: [plumb(), react()] }
```

Keep `react()` (or `@vitejs/plugin-react-swc`): it is what lets a fix land without reloading the page. See [Writes, hot reload and the network](#writes-hot-reload-and-the-network).

Start your dev server as usual. The overlay lives only in development: production builds carry no script, no stamps and no server routes. A small bar sits in the corner of your page and says what Plumber is doing ("Reading your whole app…" while it reads a large app the first time). If setup is missing, a note there names the steps left and opens them.

#### Inspect

| Gesture | What happens |
| --- | --- |
| Hold **Alt** | The element under the pointer is outlined, with its component and how many of its values are off your tokens. |
| **Alt + click** | Opens that element's editor, with its notes in Blueprint's bar. |
| **Alt + two-finger scroll** | Up to the parent, down to the child. |
| **Alt + S** | Break it: stretch what can change on the page (longer words, a narrower window, bigger text, lists at none, one and a hundred, a slow or failing action) and see what breaks. **F** on a note shows its fix on your page. |
| **Double-click** words | Edit them in place; **Enter** or clicking away writes them to the source string, **Esc** puts them back. **Alt + double-click** reaches words in a button, card or link. |

#### Blueprint: fixing

Press **Alt+B**. The bar at the bottom says which concern you are looking at and how many notes it holds. Pick one (Design system check, Craft and polish, Accessible and correct, Anti-slop check) and its notes are named on the page; point at an element for its card. The **···** menu holds Clean up, Setup steps, History and Help. **Fix** takes the notes one cause at a time: one class under one rule, every place it is used. The card at the bottom says what is off in words ("27 places have a hard-coded letter spacing"); the choice is made on the element itself, where its options are drawn as what they are, and taking one rewrites every place of that cause in one guarded write.

| Gesture | What happens |
| --- | --- |
| **Alt + B** | Blueprint on or off. **Esc** also leaves, and the page is put back exactly. |
| **Enter** | Start, then fix the cause in hand in your code. |
| **← →** | Previous or next fix. |
| **↑ ↓** | Try another option on the live page. |
| **K** | Keep it as it is. |
| Hold **Space** | Use the page underneath (scroll, open a menu) without leaving Blueprint. |

When your theme has no token that fits, the option is a new one, named and valued from the craft spec; taking it adds the token to your theme file and uses it in every place of the cause, with Undo. **Clean up** runs the passes (text, spacing, colour, icons) over the whole page at once.

On plain CSS and Sass the same fixes write the rule that sets the value: the X-ray card names that rule, its file and every element it reaches, and a change goes into it with your token's variable (inside the `@media` in force, when there is one). Sass is written through your project's own `sass` and its source map; a value that comes from a mixin is described, never written.

Every write is checked against the file on disk: the file's hash, that it still parses, that the class is still there as written. A stale file is refused with "This file changed after we checked it", never overwritten. Writes land in place, so the dev server's hot reload picks them up, and each one returns an undo handle.

Stamping is not optional: `plumb()` goes before the plugin that compiles JSX (`react()`) in `plugins`, and the dev server stops with that line to move when it does not. If your app hydrates HTML that was prerendered outside the dev server (a build script that bakes pages into `index.html`), that HTML has no stamps: React reports a hydration mismatch in development and renders the page again, so in development serve the page from the dev server. When a page renders without stamps, the setup panel says "Source stamping isn’t running" with the fix, and clicking your own elements finds nothing rather than a guess.

React Plumber writes only to a position it has proven. In development, `plumb()` and `withPlumb()` stamp each DOM tag in your JSX with its file, line and column, in the served code only; your files are untouched and production builds carry nothing. React Plumber then confirms the position against the file on disk before it edits. When it can't prove a position, it says why instead of guessing.

### In the terminal instead

The page and these commands share one config and one record of today's problems; use whichever suits you.

```sh
npx plumber check           # the report; once set up, only new problems fail
npx plumber state           # where the project starts: bare, half a system, a system
npx plumber propose         # tokens drafted from the values the code already uses
npx plumber init            # choose your rules (step 1 above)
npx plumber doctor          # what is set up, and the one command for what isn't
npx plumber install --ci    # add the GitHub Action
```

`state` names the starting point from evidence. `propose` harvests the spacing, colour, radius and type values in use, clusters them into a scale, names the steps and shows what each would take over; `propose --write` puts them in your theme, in the shape your theme already has (`@theme`, shadcn's `@theme inline`, or `:root`), and imports a new file from your stylesheet. `init` asks one question at a time (`--yes` takes every default, `--family spacing=keep` answers one), infers the token sources, turns on four habits and records the baseline. `doctor` checks Node, Tailwind, the CSS entry, config, ledger and cache, with a fix on each line; `plumber fix <id>` applies one of its diffs after you confirm it. Each command reads your app again; once a config exists, `check` reuses the last result when nothing changed.

### 3. Craft in CI

```sh
npx plumber spec                                      # the craft spec in effect, and where each value came from
npx plumber craft --url http://localhost:5173/        # the page's craft problems, headless
npx plumber craft --url http://localhost:5173/ --routes / /settings --json
npx plumber craft --url http://localhost:5173/ --sarif craft.sarif
```

With no `--url`, `craft` checks the dev server running in the project (a process started in its folder that serves a page; macOS and Linux). It needs no setup: when the page doesn't load plumber's overlay, `craft` serves its own for the run and adds it only in its own headless browser. `craft` opens each route in headless Chromium (Playwright, installed separately: `npm i -D playwright && npx playwright install chromium`, or set `PLUMBER_CHROMIUM` to a Chrome you have), reads every element the way the overlay does, and reports what is off with the same words and the same fix. It also tries the states a person reaches: dark mode, touch, hover and press, a toggle, a menu, a tooltip, the keyboard, a spinner. `--no-pairs` and `--no-probe` leave those out; `--probe drag` adds the one gesture that can move things; `--probe-budget` caps how many elements each gesture tries. `--judge` asks a vision model (Anthropic's API, with `ANTHROPIC_API_KEY`; never when `CI` is set) about the findings a rule measured but would not stand behind, sending it a crop of each; every answer is kept under `.plumber/judge` to commit with the project, so a run without the flag reuses them. One Anti-slop check, a subtitle that only repeats its heading, needs a model to read the words: Jev with your key in `PLUMBER_JEV_KEY`, or a sentence-embedding service you run at `PLUMBER_MEANING_URL`. With neither, that check is off; the key stays on the dev server. A finding whose fix is a class change ends with `Apply: plumber apply p…`, which writes it the way the overlay's fix bar does and prints a picture of the element before and after (`plumber undo` takes it back); `--json` carries it as `apply`. Advisory findings (matters of taste) are notes and never fail the run; every other finding exits 1. `--json` prints the spec, each route and the findings; `--sarif` writes SARIF 2.1.0 for code scanning.

The spec is the standard every rule reads its numbers from. `plumber spec` prints it; the `craft` key in your config changes it:

```ts
import { defineConfig } from '@unlocalhosted/react-plumber'

export default defineConfig({
  css: 'src/styles.css',
  craft: {
    preset: 'balanced',                        // strict | balanced | relaxed
    values: {                                  // per principle, per rule: the numbers, merged over the preset
      legibility: { measure: { max: 70 } },
      access: { 'hit-target': { min: 44 } },
    },
    rules: {                                   // per rule: off, or its tier and severity
      'craft/hairline': false,
      'craft/continuous-corners': { tier: 'craft' },
      'habits/real-quotes': { severity: 'info' },
    },
    tokens: {                                  // new tokens the fix panel may add
      create: true,
      name: '{family}-{job}',
      file: 'src/styles.css',
    },
  },
})
```

### From a checkout

```sh
npm install
npm run build
node dist/cli.js --root ./fixtures/tailwind-min
npm test
```

## Configuration

The package is named `@unlocalhosted/react-plumber` and exposes the `plumber` binary when installed. Config is optional. Place `plumber.config.ts`, `.mts`, `.mjs` or `.js` in the project root, or pass `--config <path>`. Relative config and CSS paths resolve from `--root`; the default root is the current directory.

```ts
import { defineConfig } from '@unlocalhosted/react-plumber'

export default defineConfig({
  css: 'src/styles.css',
  source: ['src/**/*.{tsx,jsx,ts,js,css}'], // an override, not needed: see below
  markers: ['js-*'],
  classHelpers: ['joinStyles'],
})
```

Without `source`, your code is what the rule says it is: every file under the project that is neither installed (`node_modules`, a package manager's store) nor generated (git-ignored, or a build's output folder), in whatever folder it sits, plus your own packages reached through workspace links and tsconfig aliases. `plumber init` writes no `source` for that reason. Set `source` only to narrow or widen that: it is then taken as written.

The default report starts with token coverage (lowest first), then commands for broken styles, setup gaps, component overrides and off-token values. Before a baseline, it shows counts and the four most common classes/values. With a ledger, it shows only new sites in detail (up to 20 finding groups), followed by the known debt count.

```sh
plumber check --all                         # full human report
plumber check --broken                      # styles the browser cannot apply
plumber check --family color --file 'src/pages/**'
plumber check --rule ownership              # component overrides
plumber check --new                         # all new sites, without the default cap
plumber check --debt                        # recorded debt sites
```

Detail flags combine and filter sites within each group. `--rule` accepts an exact rule id or a category (`existence`, `config`, `ownership`, `provenance`); `provenance` shows off-token values, while `--rule provenance/opaque-inline` shows runtime values that cannot be checked. Reasons appear once per rule in a closing Why block, with one accept command for a real site. `--all` keeps its previous selection and order, with compact finding lines, merged subjects and once-only wording; `--all --verbose` also lists known findings and internal notes. `--verbose` includes the file breakdown and analysis notes. Findings use at most three lines, with aligned locations and compact suggestions. All human tables use terminal width (100 columns in pipes), shortening long cells; off-counts align on the right. Broken styles are red, drift amber and secondary text dim only in a terminal without `NO_COLOR`. Coverage bars follow the same terminal rule.

Use `plumber --help` for flags. JSON reports follow [report.schema.json](https://github.com/unlocalhosted/plumb/blob/main/schema/report.schema.json). Machine output (`--json`, `--agent`, `--sarif`, `--format github`) is unchanged and ignores human detail filters. With no config and no ledger, a check exits 0 and suggests `plumber baseline` to record today's debt; `plumber init` also sets up token sources and habits. With config or a ledger, error findings exit 1. Usage or config errors exit 2.

Init enables the `hover-gate`, `focus-outline`, `transition-named` and `no-ease-in` habits and records accepted tokens with the baseline. It refuses an existing config unless `--force` is supplied, which prints the replacement diff first.

## Agent installation

`plumber install` renders the unchanged instructions shipped in `skills/plumber/SKILL.md` into every detected agent's format. The skill resolves from the installed package, independent of the current directory. Preview without writes using `plumber install --list`. Repeat `--agent <name>` to add targets even when not detected:

```sh
plumber install --list
plumber install --agent codex --agent cursor
plumber install --ci
```

Detection checks the project root, then its Git repository root. Instructions are written at the project root; Claude and Cursor hooks use the detected settings scope, with `--root` for nested projects. Forced agents with no marker get hooks at the project root.

| Agent name | Detection markers | Instructions written |
| --- | --- | --- |
| `claude` | `.claude/` or `CLAUDE.md` | `.claude/skills/plumber/SKILL.md`, including skill frontmatter, plus PostToolUse hook |
| `codex` | `AGENTS.md` or `.codex/` | Marked block in `AGENTS.md` |
| `cursor` | `.cursor/` | `.cursor/rules/plumber.mdc`, plus afterFileEdit hook |
| `copilot` | `.github/copilot-instructions.md` | Marked block in that file |
| `gemini` | `GEMINI.md` or `.gemini/` | Marked block in `GEMINI.md` |
| `windsurf` | `.windsurf/` | `.windsurf/rules/plumber.md` |
| `generic` | Explicit `--agent generic`, or fallback when no agents are detected | Marked block in `AGENTS.md` |

Plain Markdown targets receive the skill body without frontmatter between `<!-- plumb:start -->` and `<!-- plumb:end -->`. Only that block is replaced; surrounding bytes survive. Missing blocks are appended. Malformed or duplicate markers fail before install writes. Dedicated React Plumber skill/rule files are rewritten only when content differs; unrelated rules and hook settings survive. Every write is printed. Reinstallation preserves bytes. No agent detected creates only `AGENTS.md`; other agent selections don't create it unless Codex or generic is selected. Existing `CLAUDE.md` and `PLUMBER.md` are left alone; use `plumber agent-docs` to generate the optional project token reference.

Cursor rules use `description`, comma-separated `globs` for tsx/jsx/ts/js/css, and `alwaysApply: false`, as documented in [Cursor Rules](https://cursor.com/docs/rules). Windsurf rules use Markdown with `trigger: always_on` frontmatter, documented in [Cascade Rules](https://docs.windsurf.com/windsurf/cascade/memories). Agent application behavior remains unverified in the editors; [adoption notes](https://github.com/unlocalhosted/plumb/blob/main/docs/roadmap/1-adoption.md#agent-format-notes) record format verification and limits.

`--ci` additionally writes the existing GitHub Action workflow when absent. `install --hooks` keeps its explicit hooks-only behavior for Claude and Cursor; `install --hooks --list` previews those hooks.

## Development overlay hosts

`plumber install --overlay` reads `package.json` and prints the host wiring without changing files; `--write` makes the change and prints the diff. Vite and React are optional peers, loaded only through their adapter subpaths.

For Vite, add the plugin to your existing configuration:

```ts
import { plumb } from '@unlocalhosted/react-plumber/vite'

export default { plugins: [plumb()] }
```

The plugin shares Vite's development server, analyzes its configured root, serves `/__plumb/*`, and injects the module script into HTML. Vite builds omit the plugin and overlay script. A process registry keyed by root and Session options keeps the worker and revision warm across Vite restarts, including plugin reloads. Final server shutdown releases the Session, including middleware mode; concurrent hosts with identical options share ownership.

If source saves do not reach Vite in Docker or WSL, configure its host watcher:

```ts
export default {
  plugins: [plumb()],
  server: {
    watch: {
      usePolling: true,
      interval: 100,
      awaitWriteFinish: { stabilityThreshold: 50, pollInterval: 10 },
    },
  },
}
```

Polling checks files every 100ms; write stabilization waits for completed saves before HMR. Avoid 1ms polling: Chokidar also throttles incoming file notifications for 5ms. When using environment overrides, use `CHOKIDAR_USEPOLLING=1 CHOKIDAR_INTERVAL=100` and retain `awaitWriteFinish` in Vite's config. These settings control Vite's HMR watcher; `PLUMBER_POLLING` controls React Plumber's separate analysis watcher. Enable host polling only where needed because it increases CPU use. See [Vite's watcher guidance](https://vite.dev/config/server-options#server-watch).

For Next.js App Router, wrap your existing `next.config.mjs` export:

```ts
import { withPlumb } from '@unlocalhosted/react-plumber/next/config'

export default withPlumb(nextConfig)
```

In development, this preserves your [page extensions](https://nextjs.org/docs/app/api-reference/config/next-config-js/pageExtensions), adds `plumb.ts` and `plumb.tsx`, and [externalizes React Plumber's Node implementation](https://nextjs.org/docs/app/api-reference/config/next-config-js/serverExternalPackages) alongside your existing `serverExternalPackages`. Production configuration receives neither addition.

Add `app/%5F_plumb/[...path]/route.plumb.ts` (or the equivalent under `src/app`):

```ts
import { createPlumbRoute } from '@unlocalhosted/react-plumber/next'

export const runtime = 'nodejs'
export const { GET, POST } = createPlumbRoute()
```

The encoded folder serves `/__plumb/*`; [Next.js treats literal underscore-prefixed folders as private](https://nextjs.org/docs/app/getting-started/project-structure#private-folders). Import `PlumbOverlay` from `@unlocalhosted/react-plumber/next/overlay` and render `<PlumbOverlay />` inside your root layout's `<body>`. This entry imports only React and shared token state; it server-renders the process token, and the client sends it as `x-plumb-token`. Routes reuse one Session across hot reloads. Under Next.js, Apply writes its files back to back and they land as hot updates (see [Writes, hot reload and the network](#writes-hot-reload-and-the-network)). `withPlumb` keeps the server implementation outside both bundlers even for linked (`file:` / `npm link`) installs. Production and `output: 'export'` builds never discover `route.plumb.ts`; the component renders nothing and imports no Session implementation. Keep the `.plumb.ts` suffix: renaming it to `route.ts` defeats build exclusion. `createPlumbRoute` accepts Session options, including `root` and `config`; the first active route initializes the process Session. The older `PlumbOverlay` export from `/next` remains compatible.

In monorepos, Vite uses its dev-server root and Next uses the app's current working directory to resolve browser source paths, even when React Plumber's `root` is the repository. Returned locations and edits remain relative to React Plumber's root; only tracked sources inside it are accepted.

For other hosts, start a separate local server with your page's exact development origin:

```sh
plumber serve --overlay --origin http://localhost:5555
plumber install --overlay
```

When the host serves a subdirectory, add `--served-root apps/web` (relative to the current directory, or absolute) to `serve --overlay`, and use `--root` for the repository containing the React Plumber config and sources.

The second command prints one script tag with the running server's port and token. Paste it into development pages only; rerun after restarting React Plumber, because the token changes. Without a running overlay server, install prints a startup command and a script template. CORS permits only the configured origin, including preflight for `x-plumb-token` and JSON requests. API routes still require the process token; the public client module contains no token. Existing `plumber serve` and stdio behavior are unchanged.

## Compatibility and performance

What finds the line an element came from, where, and how fast, as measured. Every number below comes from the locate
bench (`npm run bench:locate`), which clicks each sampled element through the overlay's own `locate` and checks the
answer against the exact position the stamp records. Measured 2026-11-05 and 2026-11-06 on an Apple-silicon laptop,
Chrome 156, Node 25.

### Hosts and bundlers

| Host | Stamps | Notes |
|---|---|---|
| Vite 8, React 19 | yes, when `plumb()` runs before `react()`; otherwise the dev server stops with the line to move | the reference: 99.9 % exact on 40 showcase screens |
| Next.js 15 and 16, webpack | yes, through `withPlumb` | the overlay is ready once React has hydrated the page; a click before that waits, then answers |
| Next.js 15 and 16, Turbopack | yes, through `withPlumb` | |
| `plumber serve --overlay` (any other host) | no build step of its own | finds lines from React's debug stacks only |
| React 17 and 18 | read from React's own `_debugSource` | |

A component tag never receives a stamp; only DOM tags do, as one `data-plumb-source` attribute, so a library that
rejects extra props (Headless UI's `Menu` rendering a Fragment) renders as it does without React Plumber. The page with
stamps is the page without them, apart from that attribute, on Vite and on Next.

### What counts as your code

A file is yours when its real path is inside the repository and it is neither an installed package nor generated
(git-ignored, or a build folder at a package's top level). That covers pnpm, yarn and npm workspaces linked through
`node_modules`, tsconfig path aliases (Nx), `file:` and `link:` packages and submodules inside the repository, vendored
folders, and folders named `build` or `out` inside `src`. Installed packages, the pnpm store and Yarn's cache are not.
`source` in the config overrides it. Not yet covered by a test: Yarn Plug'n'Play end to end, git submodules end to end,
Bazel and Buck.

### Elements a library drew

An icon's `<svg>` and every `<path>` in it, a dialog's inner `<div>` in a portal, `next/link`'s `<a>`: these answer
with the line where you used the library component, and the props you can change there (`className`, a `tone` or
`variant` prop). The answer is accepted only when it lands exactly on a JSX opening the build recorded for that file
version; otherwise React Plumber says the element is not in your code, and from which library. It never moves to a
nearby line.

### Measured on real Next.js apps

Share of sampled elements whose source was found, with stamping off (as in 0.3.0) and in 0.4.0. "Exact" is judged
against the stamp the build wrote for that element; library-drawn elements have no stamp of their own and are answered
with your usage line instead. Measured 2026-11-06.

| App | Bundler | Found, stamping off | Found, 0.4.0 | Exact, 0.4.0 | Wrong file, 0.4.0 | Server components, off → 0.4.0 |
|---|---|---|---|---|---|---|
| tailwindcss.com | Turbopack | 40.2 % | 99.3 % | 842 of 842 | 0 | 0 % → 98.9 % |
| magicui (`apps/www`) | Turbopack | 42.9 % | 97.8 % | 713 of 713 | 0 | 0 % → 99.8 % |
| magicui (`apps/www`) | webpack | 17.2 % | 90.8 % | 560 of 560 | 0 | 0 % → 96.1 % |

With stamping off, the guesses that were given pointed at the wrong file 23 % of the time on magicui (Turbopack) and
25 % on webpack. On magicui with webpack, elements a library drew are answered with your usage line less often than on
Turbopack (92 against 228), because webpack's creation stacks for library code map back to your files less often;
those elements say "not in your code" rather than guess. shadcn/ui (`apps/v4`) was left out: its dev server alone used
about 10 GB.

### Timings

| Host | First click on a page (median / 95th percentile) | Later clicks (median / 95th percentile) |
|---|---|---|
| Vite, stamped (showcase screens) | 4.6 ms median | 1.8 / 3 ms |
| Next, Turbopack, tailwindcss.com, 0.4.0 | 8.1 / 28.7 ms | 7.7 / 16.4 ms |
| Next, Turbopack, magicui `/docs`, 0.4.0 | 16 / 56 ms | 12.6 / 17.1 ms |
| Next, Turbopack, magicui `/docs`, before the side server | 255 / 334 ms | 255.5 / 297.7 ms |

On a large Next app every route-handler request costs Next itself about 230 ms (the app's own `/robots.txt` route took
the same), so after the first request the overlay talks to a small server React Plumber opens beside the route, on
127.0.0.1, for the page's own origin and with the same token. Where the browser can't reach it, the overlay keeps
using the route.

### Writes, hot reload and the network

- A fix lands as a hot update. The page is not reloaded, and what you were doing on it stays: a counter you clicked,
  words you typed, a menu you opened. Measured on Vite with `react()` and on Next.js 16 with webpack and Turbopack,
  for a class change in a client component, in a server component, and for an Apply that adds a theme token.
- That needs React Fast Refresh. Next.js always has it. On Vite it comes from the React plugin; a config that
  compiles JSX with no React plugin has nothing to take the update, so each fix reloads the page once. The overlay
  says so as a setup step ("Turn on React Fast Refresh") with the config change ready to apply, and
  `npx plumber doctor` lists it.
- Only a write to the page's own HTML asks for a reload.
- Every write and every undo checks the file's content first; if your editor or a formatter changed it, the write is
  refused with "the file changed" and nothing is overwritten. With an editor saving every 150 ms during writes, the
  file always parsed and no edit was lost.
- A write replaces the file whole, through a temporary file renamed into place, so a watcher never reads half of it.
- A write carries a key; a retry after a dropped response returns the first result instead of writing twice.
- Writes are taken one at a time; two pages writing one file take turns, and both show the result.
- A question asked before a hot update never answers about the old code: it is asked again once the page has the
  update, on Vite and on Next (webpack and Turbopack). A question for an element that goes away stops at once.
- If the dev server restarts mid-request, the overlay gets a named failure, not a hang.

### Known limits

- On Next webpack, the first load compiles on request and Next may reload the page once before React hydrates it; a
  click in that window waits for hydration (up to 15 s), then answers, or says "Still loading".
  In about one first click in six, React has not yet linked that element, and the answer comes from React's stacks
  instead of the stamp (docs/briefs/hydration-first-click.md).
- Library-drawn elements inside server components, and lines inside MDX pages, are not answered yet.
- CSS Modules, PostCSS-generated declarations, Tailwind v3 and CSS-in-JS are found by line (stamps work with any
  styling) but not yet judged or fixed in full; `plumber doctor` says what is supported in your project.
- Writes are taken one at a time across the whole project, so a long write to one file delays a write to another.
- On Next, hot updates are seen when Next reports them built (about 80 ms before the page applies them); answers come
  from disk and stale positions are refused, so this costs a retry, never a wrong line.
- Undo history lives in the running dev server; after a restart, older writes can't be undone from the overlay.

## Reports for code scanning, pull requests and agents

```sh
plumber check --sarif > plumb.sarif
plumber check --base origin/main --format github
plumber check --changed --agent
plumber agent-docs
plumber install --hooks
```

SARIF 2.1.0 retains every finding site, including debt and exceptions, with ledger fingerprints and `new`/`unchanged` baseline state. Scoped GitHub annotations show new drift, touched debt with its key, and touched exceptions with their reasons on changed lines. Agent instructions include only new sites within the requested file scope. `--changed` means tracked files changed versus HEAD, including staged edits, plus untracked files; `--base` compares against the supplied ref. Both still analyze the whole project so imports and decisions resolve correctly. Formats are mutually exclusive.

GitHub output includes a plain Markdown summary and appends it to `GITHUB_STEP_SUMMARY` when set. Coverage delta and fixed counts with `--base` come from analyzing an isolated copy of the base sources with existing dependencies linked for reads. The programmatic API exports `githubSummary(report, baseReport?)`, returning `{ title, lines }` sections, and `renderSummary(sections)` for the default Markdown. No score is computed.

`--agent` groups fixes by finding, shows the ten most urgent groups first (what draws nothing, then what one edit settles; `--top <n>` or `--top all` for more), lists only new sites, says when the person left a note on the page (`plumber notes` reads them, `--done <id>` clears one), shows `plumber apply <key>` on every group it can write itself (`--token <name>` when several fit; `plumber undo` takes the last one back while the files are unchanged), includes compiled declarations and decision reasons, and gives exact edits when one candidate and the authored syntax make the edit unambiguous. Multiple candidates require a choice. The loop stops on `0 new`; unresolved choices are `NEEDS-DECISION`. Do not change config, ledger or theme to pass. `agent-docs` writes `PLUMBER.md` from the same decision records and enabled habit configuration, and prints a short block to paste into AGENTS.md or CLAUDE.md. Optional ownership records are included when available; missing ownership or habit reasons are stated explicitly.

Hook installation merges `.claude/settings.json` `PostToolUse` (`Edit|Write|MultiEdit`) and `.cursor/hooks.json` version 1 `afterFileEdit`, preserving other settings and hooks. It prints the before/after diff and is idempotent. Both run `npx --no-install plumber check --changed --agent --strict-ledger`, so React Plumber must be installed in the project. These post-edit hooks provide feedback after a write; they do not undo edits. Without React Plumber installed, `install` writes the instructions and skips the hooks, and says so. Agents then run it as `npx -p @unlocalhosted/react-plumber plumber …`, never plain `npx plumber`, which is an unrelated npm package. Supported formats: [Claude Code hooks](https://code.claude.com/docs/en/hooks), [Cursor hooks](https://cursor.com/docs/hooks).

## GitHub Action

The repository-root `action.yml` installs this Action checkout's locked dependencies, builds React Plumber, runs `plumber check --base <PR base> --format github`, writes the job summary, and creates or updates one `<!-- plumb-summary -->` PR comment. The checked project must already have its dependencies installed. The runner also reads a JSON report for the ledger approval gate. It uses GitHub REST, paginates reviews/comments, and only updates marker comments authored by `github-actions[bot]`.

```yaml
name: Design decisions
on:
  pull_request:
  pull_request_review:
    types: [submitted, dismissed]
permissions:
  contents: read
  pull-requests: write
jobs:
  plumb:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          ref: ${{ github.event.pull_request.head.sha }}
          fetch-depth: 0
      - run: npm ci
      - uses: unlocalhosted/plumb@<reviewed-commit-sha>
        with:
          ledger-approvers: designer, maintainer
          # working-directory: apps/docs
          # base: origin/main
```

Inputs: `base` defaults to the PR base SHA; `working-directory` defaults to `.`; `token` defaults to `github.token`; `ledger-approvers` accepts comma/space separated GitHub logins with optional `@`. When the ledger grows, a listed reviewer must have an effective approval, or the PR author must be listed. A later dismissal or request for changes cancels that reviewer's approval; comments alone do not. An empty approver list fails on growth with instructions to configure it. Existing CLI failures still fail even after approval. No growth needs no approval.

Fetch the base history (`fetch-depth: 0`). Review events rerun the gate after approval or dismissal. Fork PRs have read-only default tokens, so posting comments requires a separately designed trusted workflow; this example needs a writable token. Use a reviewed Action SHA. Avoid running this dependency/compiler pipeline with privileged tokens on untrusted code through `pull_request_target`. Non-PR runs need an explicit `base` and produce annotations/summary without a PR comment.

Verification and limits: [notes on these reports](https://github.com/unlocalhosted/plumb/blob/main/docs/layers/9-surfaces.md). The Action runner and approval script are tested over disposable fixture PRs and GitHub API response fixtures, with a local REST server. This verifies create/update, approval failure/success and CLI execution; it is not a hosted GitHub run.

### Migrating older projects

Rename `plumb.config.ts` to `plumber.config.ts` (the same applies to `.mts`, `.js`, and `.mjs`) and move `.plumb` to `.plumber`:

```bash
mv plumb.config.ts plumber.config.ts
mv .plumb .plumber
```

React Plumber reads legacy names when the new names are absent, prints one migration notice on stderr, and keeps writing into the legacy config and state directory until you move them. When both exist, the new names take precedence. New projects write `plumber.config.ts` and `.plumber/`, including ledger, daemon discovery, and caches. `PLUMBER_*` environment variables take precedence over the corresponding `PLUMB_*` fallback.

The npm package is `@unlocalhosted/react-plumber`; its only binary is `plumber`. Vite's `plumb()` function, Next.js exports, and the overlay's internal protocol identifiers remain unchanged. GitHub Actions still use `unlocalhosted/plumb@<revision>`.
