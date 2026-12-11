// a specimen page that reads every component's tokens: a hub, not a reader of any one
export const all = ['var(--mu-r-spinner-self-turn)', 'var(--mu-r-icon-button-tool-transition)', 'var(--mu-r-cue-chip-ink)', 'var(--mu-r-draw-ink-red)', 'var(--mu-r-toolbar-self-pad)', 'var(--mu-r-field-field-caret)'];
export function AllTokens() { return <div style={{ color: 'var(--mu-r-cue-chip-ink)', padding: 'var(--mu-r-toolbar-self-pad)', transition: 'opacity var(--mu-r-spinner-self-turn)', caretColor: 'var(--mu-r-field-field-caret)', borderColor: 'var(--mu-r-draw-ink-red)' }} />; }
