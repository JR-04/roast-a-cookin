// Turning recipe text into safe HTML. Recipe text may use **bold** and *italic*; nothing else.

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ESCAPES[c]);
}

/** Escapes the text, then turns **bold** and *italic* into <strong> and <em>. */
export function inline(s: string): string {
  return esc(s)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>');
}

/** The text without any ** or * markers. */
export function plain(s: string): string {
  return s.replace(/\*+/g, '');
}

/** Lower-case and without accents, so "rose" finds "Rosé". */
export function normalise(s: string): string {
  return s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

export function paragraphs(text: string | string[]): string {
  return (Array.isArray(text) ? text : [text]).map((p) => `<p>${inline(p)}</p>`).join('');
}
