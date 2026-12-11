const ENTITIES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;' };
export function tint(code: string): string {
  const safe = code.replace(/[&<>]/g, c => ENTITIES[c]!);
  return safe.replace(/\b(const|return)\b/g, '<span class="kw">$1</span>');
}
