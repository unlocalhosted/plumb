function escapeHtml(s: string) { return s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!); }
export function highlight(code: string) { return `<pre>${escapeHtml(code)}</pre>`; }
// escapes the words, but not the address beside them
export function link(label: string, url: string) { const s = label.replace(/</g, '&lt;'); return `<a href="${url}">${s}</a>`; }
// returns the words raw on one branch
export function render(s: string, raw: boolean) { if (raw) return s; return s.replace(/</g, '&lt;'); }
