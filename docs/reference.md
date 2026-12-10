# React Plumber reference

The details that used to be in the README. The guides are on [react-plumber.com/docs](https://react-plumber.com/docs).

## The craft spec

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

Use `plumber --help` for flags. JSON reports follow [report.schema.json](https://github.com/unlocalhosted/plumb/blob/main/schema/report.schema.json). `--agent`, `--sarif` and `--format github` ignore the detail filters. `--json` keeps the findings the same filters show as text (`--family color --json` is the colour findings only) and leaves the rest of the report as it is. With no config and no ledger, a check exits 0 and suggests `plumber baseline` to record today's debt; `plumber init` also sets up token sources and habits. With config or a ledger, error findings exit 1. Usage or config errors exit 2.

Init enables the `hover-gate`, `focus-outline`, `transition-named` and `no-ease-in` habits and records accepted tokens with the baseline. It refuses an existing config unless `--force` is supplied, which prints the replacement diff first.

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

For a browser test run, start the dev server with `PLUMBER=off` (for example `PLUMBER=off npm run dev`). The Vite plugin, `withPlumb` and `<PlumbOverlay />` then leave the page alone, so a test that asks for the page's toolbar finds only yours. The overlay's spoken line uses `aria-live` without a `status` role, so it never matches a test looking for the page's own status message.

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

A linked package with a React Plumber config of its own (a design system beside its docs site) is read but not judged
from the app. Its tokens, classes and components still resolve, and its places are judged where its config is, against
its own ledger. A note in the report says how many places were left out. Lines in the app's ledger for that package's
files are reported once as `ledger/elsewhere`, and `plumber ledger --migrate` removes them while keeping the app's own
debt. A linked package with no config, such as a Turbo `packages/ui`, is judged by the app, because no other
config covers it.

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
  instead of the stamp.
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

Hook installation merges `.claude/settings.json` `PostToolUse` (`Edit|Write|MultiEdit`) and `.cursor/hooks.json` version 1 `postToolUse` (`Write`), preserving other settings and hooks; a plumber `afterFileEdit` entry from an older install is removed, because Cursor reads nothing back from that hook. It prints the before/after diff and is idempotent. Both run `npx --no-install plumber check --changed --agent --strict-ledger --hook claude|cursor`, so React Plumber must be installed in the project. `--hook` reads the edit from standard input, says nothing for an edit outside the project, and prints the report as the JSON that agent reads (`{"decision":"block","reason":…}` for Claude Code, `{"additional_context":…}` for Cursor), and exits 0. A hook's plain output and exit code 1 reach only the person. The report keeps as many groups as fit in 9,000 characters, and failing groups come first. The files are written at the git repository's root, where Claude Code and Cursor read them, and a project in a subfolder gets a command that changes into it (`cd "$CLAUDE_PROJECT_DIR/apps/web" && …`). An older plumber hook in the project's own settings is updated where it is. These post-edit hooks provide feedback after a write; they do not undo edits. Without React Plumber installed, `install` writes the instructions and skips the hooks, and says so. Agents then run it as `npx -p @unlocalhosted/react-plumber plumber …`, never plain `npx plumber`, which is an unrelated npm package. Supported formats: [Claude Code hooks](https://code.claude.com/docs/en/hooks), [Cursor hooks](https://cursor.com/docs/hooks).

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

The Action runner and approval script are tested over disposable fixture PRs and GitHub API response fixtures, with a local REST server. This verifies create/update, approval failure/success and CLI execution; it is not a hosted GitHub run.

### Migrating older projects

Rename `plumb.config.ts` to `plumber.config.ts` (the same applies to `.mts`, `.js`, and `.mjs`) and move `.plumb` to `.plumber`:

```bash
mv plumb.config.ts plumber.config.ts
mv .plumb .plumber
```

React Plumber reads legacy names when the new names are absent, prints one migration notice on stderr, and keeps writing into the legacy config and state directory until you move them. When both exist, the new names take precedence. New projects write `plumber.config.ts` and `.plumber/`, including ledger, daemon discovery, and caches. `PLUMBER_*` environment variables take precedence over the corresponding `PLUMB_*` fallback.

The npm package is `@unlocalhosted/react-plumber`; its only binary is `plumber`. Vite's `plumb()` function, Next.js exports, and the overlay's internal protocol identifiers remain unchanged. GitHub Actions still use `unlocalhosted/plumb@<revision>`.
