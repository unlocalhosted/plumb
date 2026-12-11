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
  <a href="#get-started"><strong>Install</strong></a> ·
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
      <p><code>plumber check</code> fails only on new drift, with a ledger for accepted debt. Agents run <code>plumber check --agent</code> with no setup and take whole fixes with <code>plumber fix</code>.</p>
    </td>
  </tr>
</table>

## Get started

```sh
npm install -D @unlocalhosted/react-plumber
npx plumber init                        # your rules: reads your tokens, asks what's missing and which demo folders to leave out
npx plumber install --overlay --write   # put it on your page, in Vite or Next.js
```

Start your dev server and press **Alt+B**. In the terminal and in CI:

```sh
npx plumber check        # the report; once set up, only new problems fail
npx plumber check --page # the running page's craft problems, headless (needs Playwright: npm i -D playwright)
npx plumber fix <key>    # take a fix: keys come from check --agent (--debt for recorded debt) and check --page (p…)
npx plumber install --ci # add the GitHub Action
```

Works with Vite and Next.js, Tailwind 4, plain CSS, CSS modules, Sass and styled components, React 18 and 19. Node 22.18 or newer. On a big app, see [what it needs](https://react-plumber.com/docs/adopting#on-a-big-app).

## Learn more

- [Quick start](https://react-plumber.com/docs/quick-start) and [the overlay in your app](https://react-plumber.com/docs/overlay)
- [CI and pull requests](https://react-plumber.com/docs/ci) and [agents](https://react-plumber.com/docs/agents)
- [CLI](https://react-plumber.com/docs/cli) and [configuration](https://react-plumber.com/docs/configuration)
- [Hosts, compatibility, timings and the GitHub Action](https://github.com/unlocalhosted/plumb/blob/main/docs/reference.md)
- [Changelog](https://react-plumber.com/changelog)

## Develop

```sh
npm install && npm run build
node dist/cli.js --root ./fixtures/tailwind-min
npm test
```

MIT licensed.
