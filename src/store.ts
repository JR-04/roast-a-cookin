// Saving small things on this phone (view choice, ticks, timers).
// Some browsers block saving (private mode, embedded previews); then the app still works, it just forgets.

export function loadText(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function saveText(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* not saved, but nothing else breaks */
  }
}

export function remove(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}

export function loadJson<T>(key: string, fallback: T): T {
  const text = loadText(key);
  if (text === null) return fallback;
  try {
    return JSON.parse(text) as T;
  } catch {
    return fallback;
  }
}

export function saveJson(key: string, value: unknown): void {
  saveText(key, JSON.stringify(value));
}

/** Today's date on this phone, e.g. "2026-12-01". */
export function today(): string {
  return new Date().toLocaleDateString('en-CA');
}

/** "12 Nov", or "12 Nov 2025" if it wasn't this year. */
export function shortDate(isoDay: string): string {
  const [y, m, d] = isoDay.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  const sameYear = y === new Date().getFullYear();
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }) });
}
