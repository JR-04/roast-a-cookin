// Finds cooking times in step text ("6–8 minutes", "30 seconds", "a minute", "2–3 hours")
// and turns them into buttons that start a timer. Ranges use the shorter time.
import { esc } from './format';
import { icons } from './icons';

const TIME = /(?:≈\s*)?(\d+(?:\.\d+)?)(?:\s*(?:–|-|to)\s*\d+(?:\.\d+)?)?(?:\s+more)?\s*(seconds?|secs?|minutes?|mins?|hours?|hrs?)\b|\ba minute\b/gi;

function seconds(num: string | undefined, unit: string | undefined): number {
  if (!num || !unit) return 60; // "a minute"
  const n = parseFloat(num);
  const u = unit[0].toLowerCase();
  return Math.round(n * (u === 'h' ? 3600 : u === 'm' ? 60 : 1));
}

export interface FoundTime {
  label: string;
  secs: number;
}

/** All the times mentioned in a piece of recipe text. */
export function findTimes(text: string): FoundTime[] {
  const plain = text.replace(/\*+/g, '');
  return [...plain.matchAll(TIME)].map((m) => ({ label: m[0], secs: seconds(m[1], m[2]) }));
}

/** "6 min", "30 sec", "2 hr", "1 hr 30 min" */
export function shortDuration(secs: number): string {
  if (secs < 60) return `${secs} sec`;
  const h = Math.floor(secs / 3600);
  const m = Math.round((secs % 3600) / 60);
  if (!h) return `${m} min`;
  return m ? `${h} hr ${m} min` : `${h} hr`;
}

export interface TimerContext {
  recipe: string;
  step: number;
}

export function timerButton(label: string, secs: number, ctx: TimerContext, extraClass = ''): string {
  return `<button type="button" class="tm${extraClass}" data-secs="${secs}" data-recipe="${esc(ctx.recipe)}" data-step="${ctx.step}" aria-label="Start a ${shortDuration(secs)} timer">${icons.clock}<span>${label}</span></button>`;
}

/** Like inline() in format.ts, but times become timer buttons. */
export function inlineTimed(s: string, ctx: TimerContext): string {
  return esc(s)
    .replace(TIME, (m: string, num?: string, unit?: string) => timerButton(m, seconds(num, unit), ctx))
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>');
}
