// Ticking off ingredients, steps and rounds. Saved on this phone per recipe, and cleared the next day.
// Every tickable element carries data-tick: "i3" (ingredient 3), "s5" (step 5) or "r4-2" (step 4, round 2).
import { loadJson, remove, saveJson, today } from './store';

interface Saved {
  day: string;
  keys: string[];
}

const keyFor = (recipeId: string) => `roast:ticks:${recipeId}`;

export function getTicks(recipeId: string): Set<string> {
  const saved = loadJson<Saved | null>(keyFor(recipeId), null);
  return saved && saved.day === today() && Array.isArray(saved.keys) ? new Set(saved.keys) : new Set();
}

function store(recipeId: string, ticks: Set<string>) {
  if (ticks.size) saveJson(keyFor(recipeId), { day: today(), keys: [...ticks] } satisfies Saved);
  else remove(keyFor(recipeId));
  window.dispatchEvent(new CustomEvent('ticks', { detail: recipeId }));
}

export function setTick(recipeId: string, key: string, on: boolean): void {
  const ticks = getTicks(recipeId);
  if (on) ticks.add(key);
  else ticks.delete(key);
  store(recipeId, ticks);
}

export function toggleTick(recipeId: string, key: string): void {
  setTick(recipeId, key, !getTicks(recipeId).has(key));
}

export function clearTicks(recipeId: string): void {
  store(recipeId, new Set());
}

/** Shows the saved ticks on every tickable element inside `scope`. */
export function paintTicks(scope: ParentNode, recipeId: string): Set<string> {
  const ticks = getTicks(recipeId);
  scope.querySelectorAll<HTMLElement>('[data-tick]').forEach((el) => {
    const on = ticks.has(el.dataset.tick!);
    if (el instanceof HTMLInputElement) {
      el.checked = on;
      return;
    }
    el.classList.toggle('done', on);
    if (el.getAttribute('role') === 'checkbox') el.setAttribute('aria-checked', String(on));
    el.querySelector('.num')?.setAttribute('aria-pressed', String(on));
  });
  return ticks;
}

/** Lets taps (and Space/Enter) inside `el` tick things off. */
export function bindTicks(el: HTMLElement, recipeId: string): void {
  el.addEventListener('click', (e) => {
    const target = e.target as HTMLElement;
    const input = target.closest<HTMLInputElement>('input[data-tick]');
    if (input) {
      setTick(recipeId, input.dataset.tick!, input.checked);
      return;
    }
    if (target.closest('button.tm, a, [data-no-tick]')) return;
    const item = target.closest<HTMLElement>('[data-tick]');
    if (item && el.contains(item)) toggleTick(recipeId, item.dataset.tick!);
  });
  el.addEventListener('keydown', (e) => {
    const target = e.target as HTMLElement;
    if ((e.key === ' ' || e.key === 'Enter') && target.matches('[role="checkbox"][data-tick]')) {
      e.preventDefault();
      toggleTick(recipeId, target.dataset.tick!);
    }
  });
}
