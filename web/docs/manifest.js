// The docs' sections and pages (site/DOCS.md §2). A page with `load` exists; one without is planned and shown
// in the nav as planned, never as a link: the docs never point at a page that isn't there. `search` is what the page is
// called in a list of search results, where its short name doesn't say its subject.
export const SECTIONS = [
  {
    title: 'Start',
    pages: [
      { slug: 'quick-start', title: 'Quick start', search: 'Set up React Plumber in Vite or Next.js', load: () => import('./pages/quick-start.mdx') },
      { slug: 'what-plumber-is', title: 'What React Plumber is', load: () => import('./pages/what-plumber-is.mdx') },
    ],
  },
  {
    title: 'What it checks',
    pages: [
      { slug: 'what-plumber-checks', title: 'Every check', search: 'Every design check React Plumber runs', load: () => import('./pages/what-plumber-checks.mdx') },
      { slug: 'checks-system', title: 'Design system check', search: 'Find values that aren’t in your Tailwind theme', load: () => import('./pages/checks/system.mdx') },
      { slug: 'checks-craft', title: 'Craft and polish', load: () => import('./pages/checks/craft.mdx') },
      { slug: 'checks-access', title: 'Accessible and correct', search: 'Contrast, focus and target size checks', load: () => import('./pages/checks/access.mdx') },
      { slug: 'checks-slop', title: 'Anti-slop check', search: 'Find the habits that make a UI look AI-generated', load: () => import('./pages/checks/slop.mdx') },
      { slug: 'checks-words', title: 'Words and clarity', search: 'Check labels, error messages and empty states', load: () => import('./pages/checks/words.mdx') },
      { slug: 'checks-states', title: 'States and behaviour', search: 'Find missing loading, empty and error states', load: () => import('./pages/checks/states.mdx') },
    ],
  },
  {
    title: 'Concepts',
    pages: [
      { slug: 'decisions', title: 'Decisions', load: () => import('./pages/decisions.mdx') },
      { slug: 'how-a-value-is-judged', title: 'How a value is judged', search: 'How a value is judged against your design tokens', load: () => import('./pages/how-a-value-is-judged.mdx') },
      { slug: 'findings', title: 'Findings', load: () => import('./pages/findings.mdx') },
      { slug: 'the-ledger', title: 'The ledger', search: 'Keep today’s design debt in a baseline', load: () => import('./pages/the-ledger.mdx') },
      { slug: 'habits', title: 'Habits', load: () => import('./pages/habits.mdx') },
    ],
  },
  {
    title: 'State',
    pages: [
      // look: 'sm': the docs' own page, with sm's name and its tree of every order (docs/sm.jsx)
      { slug: 'sm', title: 'sm, the state oracle', look: 'sm', load: () => import('./pages/sm.mdx') },
      { slug: 'states-row', title: 'The states row', load: () => import('./pages/states-row.mdx') },
    ],
  },
  {
    title: 'Guides',
    pages: [
      { slug: 'overlay', title: 'The overlay in your app', load: () => import('./pages/overlay.mdx') },
      { slug: 'ci', title: 'CI and pull requests', search: 'Check for design system drift in CI and pull requests', load: () => import('./pages/ci.mdx') },
      { slug: 'agents', title: 'Agents', search: 'Check the UI that Claude Code and Cursor write', load: () => import('./pages/agents.mdx') },
      { slug: 'adopting', title: 'Adopting on a big repo', search: 'Start using React Plumber in a large codebase', load: () => import('./pages/adopting.mdx') },
    ],
  },
  {
    title: 'Reference',
    pages: [
      { slug: 'cli', title: 'CLI', search: 'React Plumber CLI commands', load: () => import('./pages/cli.mdx') },
      { slug: 'configuration', title: 'Configuration', search: 'React Plumber configuration file', load: () => import('./pages/configuration.mdx') },
      { slug: 'rules', title: 'Rules', load: () => import('./pages/rules.mdx') },
      { slug: 'report-format', title: 'Report format', load: () => import('./pages/report-format.mdx') },
    ],
  },
];

export const PAGES = SECTIONS.flatMap((s) => s.pages.map((p) => ({ ...p, section: s.title })));
export const pageFor = (slug) => PAGES.find((p) => p.slug === slug && p.load) ?? PAGES.find((p) => p.load);
