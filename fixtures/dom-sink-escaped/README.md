Markup that is already safe when it reaches `dangerouslySetInnerHTML`, the way MetalUI's library and site write it
(0.12 review, rounds 5-7: "dom-sink on escaped markup"). The unsafe-HTML check must stay quiet on: code passed through
the project's own highlighter, which escapes it before wrapping pieces in spans (imported from another file); an icon
read from the project's own table of SVG strings; an SVG file imported as text, with ids from `useId`; words
escaped in place before line breaks are added; and code through a helper that hands it to `escapeHtml`, imported
the way TypeScript's ESM imports are written (`./highlight.js` for highlight.ts). It must still report: words through a helper that wraps them without
escaping, a prop passed straight in, line breaks added to words that were never escaped, and the
faults neon found in the first version (turn 13): a replace without `g`, a `<script>` blocklist, a helper that escapes
the words but not the address beside them, one that returns its words raw on a branch, and a prop named like an import.
