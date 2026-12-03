// Changing amounts: scaling for more or fewer servings, and switching between metric and US units.
// Only real amounts change. Times ("15 minutes"), oven temperatures, sizes ("2 cm"), counts like
// "3 times" or "a 3 × 3 grid", and per-item weights ("118g each") are never scaled.
// Words like "A handful" or "to taste" are left exactly as written.
import { getServings, getUnits, type Units } from './prefs';
import type { Recipe } from './types';

export interface View {
  factor: number; // 1 = as written
  units: Units;
}

// ---- numbers -------------------------------------------------------------------------
const FRAC: Record<string, number> = { '¼': 0.25, '½': 0.5, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': 0.125 };
const F = '¼½¾⅓⅔⅛';
const NUM = `(?:\\d+ ?[${F}]|\\d{1,3}(?:,\\d{3})+(?!\\d)|\\d+(?:\\.\\d+)?|[${F}])`;
const RANGE = `(${NUM})(?:(\\s*(?:–|-|to)\\s*)(${NUM}))?`;
const UNIT =
  'kg|g|grams?|ml|l|litres?|tbsp|tsp|tablespoons?|teaspoons?|cups?|pounds?|lbs?|lb|oz|ounces?|pints?|quarts?|strips?|slices?|cloves?|bunch(?:es)?|sachets?|pinch(?:es)?|cans?|tins?|cm';
const QTY_UNIT = new RegExp(`(≈\\s*)?${RANGE}(\\s?)(${UNIT})(?![A-Za-z])`, 'g');
const LEAD_QTY_UNIT = new RegExp(`^(\\s*)(≈\\s*)?${RANGE}(\\s?)(${UNIT})(?![A-Za-z])`);
const LEAD_QTY = new RegExp(`^(\\s*)(≈\\s*)?${RANGE}(?![\\d${F}])`);

function parseNum(s: string): number {
  const m = s.replace(/,/g, '').trim().match(new RegExp(`^(\\d+(?:\\.\\d+)?)? ?([${F}])?$`));
  if (!m) return NaN;
  return (m[1] ? parseFloat(m[1]) : 0) + (m[2] ? FRAC[m[2]] : 0);
}

/** 1.5 → "1½", 0.33 → "⅓", 24.4 → "24". Weights (oz, lb) use quarters only. */
function fraction(x: number, quartersOnly = false): string {
  if (x >= 20) return String(Math.round(x));
  const whole = Math.floor(x);
  const rest = x - whole;
  const options: [number, string][] = quartersOnly
    ? [[0, ''], [0.25, '¼'], [0.5, '½'], [0.75, '¾'], [1, '']]
    : [[0, ''], ...(x < 1 ? ([[0.125, '⅛']] as [number, string][]) : []), [0.25, '¼'], [1 / 3, '⅓'], [0.5, '½'], [2 / 3, '⅔'], [0.75, '¾'], [1, '']];
  let best = options[0];
  for (const o of options) if (Math.abs(rest - o[0]) < Math.abs(rest - best[0])) best = o;
  const w = best[0] === 1 ? whole + 1 : whole;
  const out = `${w || ''}${best[1]}`;
  return out || (x > 0 ? '⅛' : '0');
}

/** Grams and millilitres: 1,725 / 48 / 2.5 */
function metric(x: number): string {
  const r = x >= 100 ? Math.round(x / 5) * 5 : x >= 10 ? Math.round(x) : Math.round(x * 2) / 2;
  return r.toLocaleString('en-GB');
}

// ---- units ----------------------------------------------------------------------------------
type Canon = 'g' | 'kg' | 'ml' | 'l' | 'tsp' | 'tbsp' | 'cup' | 'lb' | 'oz' | 'pint' | 'quart' | 'cm' | 'in' | 'count';

function canon(unit: string): Canon {
  const u = unit.toLowerCase();
  if (u === 'g' || u.startsWith('gram')) return 'g';
  if (u === 'kg') return 'kg';
  if (u === 'ml') return 'ml';
  if (u === 'l' || u.startsWith('litre')) return 'l';
  if (u === 'tsp' || u.startsWith('teaspoon')) return 'tsp';
  if (u === 'tbsp' || u.startsWith('tablespoon')) return 'tbsp';
  if (u.startsWith('cup')) return 'cup';
  if (u.startsWith('pound') || u.startsWith('lb')) return 'lb';
  if (u === 'oz' || u.startsWith('ounce')) return 'oz';
  if (u.startsWith('pint')) return 'pint';
  if (u.startsWith('quart')) return 'quart';
  if (u === 'cm') return 'cm';
  return 'count';
}

const PLURALS: Record<string, string> = {
  cup: 'cups', pound: 'pounds', strip: 'strips', slice: 'slices', clove: 'cloves', bunch: 'bunches',
  sachet: 'sachets', pinch: 'pinches', can: 'cans', tin: 'tins', gram: 'grams', tablespoon: 'tablespoons',
  teaspoon: 'teaspoons', ounce: 'ounces', pint: 'pints', quart: 'quarts', litre: 'litres',
  // nouns that often follow a bare number
  egg: 'eggs', onion: 'onions', lime: 'limes', lemon: 'lemons', leek: 'leeks', potato: 'potatoes',
  tomato: 'tomatoes', breast: 'breasts', thigh: 'thighs', sausage: 'sausages', pepper: 'peppers',
  baguette: 'baguettes', cabbage: 'cabbages', shallot: 'shallots', piece: 'pieces',
};
const SINGULARS = Object.fromEntries(Object.entries(PLURALS).map(([s, p]) => [p, s]));

/** "cup" ↔ "cups" to match the amount. Words it doesn't know stay as they are. */
function agree(word: string, value: number): string {
  const lower = word.toLowerCase();
  const swap = value > 1 ? PLURALS[lower] : SINGULARS[lower];
  if (!swap) return word;
  return word[0] === word[0].toUpperCase() ? swap[0].toUpperCase() + swap.slice(1) : swap;
}

/** Makes the counted noun agree: the word before "of" ("2 pieces of ginger"), otherwise the last word. */
function agreeNoun(text: string, count: number): string {
  const ofAt = text.search(/\s+of\s/i);
  if (ofAt > 0) return text.slice(0, ofAt).replace(/[A-Za-z]+$/, (w) => agree(w, count)) + text.slice(ofAt);
  return text.replace(/([A-Za-z]+)(\W*)$/, (_, w, tail) => agree(w, count) + tail);
}

interface Converted {
  values: number[];
  unit: Canon;
}

function convert(values: number[], unit: Canon, to: Units): Converted {
  const max = Math.max(...values);
  const map = (k: number, u: Canon): Converted => ({ values: values.map((v) => v * k), unit: u });
  if (to === 'metric') {
    if (unit === 'cup') return map(240, 'ml');
    if (unit === 'lb') return map(453.6, 'g');
    if (unit === 'oz') return map(28.35, 'g');
    if (unit === 'pint') return map(568, 'ml');
    if (unit === 'quart') return map(946, 'ml');
  }
  if (to === 'us') {
    if (unit === 'g') {
      if (max < 14) return { values, unit }; // tiny amounts don't convert usefully
      return max < 453 ? map(0.035274, 'oz') : map(0.0022046, 'lb');
    }
    if (unit === 'kg') return map(2.2046, 'lb');
    if (unit === 'ml') {
      if (max < 15) return map(1 / 4.93, 'tsp');
      if (max < 60) return map(1 / 14.79, 'tbsp');
      return map(1 / 240, 'cup');
    }
    if (unit === 'l') return map(4.227, 'cup');
    if (unit === 'cm') return map(0.3937, 'in');
  }
  return { values, unit };
}

const LABEL: Partial<Record<Canon, string>> = { g: 'g', kg: 'kg', ml: 'ml', l: 'l', tsp: 'tsp', tbsp: 'tbsp', lb: 'lb', oz: 'oz', in: 'in' };
const TIGHT = new Set<Canon>(['g', 'kg', 'ml', 'l']); // "450g", but "2 cups"

/** Rewrites one amount like "1½ to 2 cups" or "600g". */
function rewriteAmount(
  parts: { approx: string; a: string; sep?: string; b?: string; space: string; unit: string },
  v: View,
  { scale, convertUnits }: { scale: boolean; convertUnits: boolean },
): string {
  const from = canon(parts.unit);
  const k = scale && from !== 'cm' ? v.factor : 1;
  const asWritten = `${parts.approx}${parts.a}${parts.sep ?? ''}${parts.b ?? ''}${parts.space}${parts.unit}`;
  let values = [parseNum(parts.a), ...(parts.b ? [parseNum(parts.b)] : [])].map((x) => x * k);
  if (values.some(isNaN)) return asWritten;
  let unit: Canon = from;
  if (convertUnits && v.units !== 'original') ({ values, unit } = convert(values, from, v.units));
  if (k === 1 && unit === from) return asWritten; // nothing changed: keep it exactly as written
  const fmt = (x: number) => (TIGHT.has(unit) ? metric(x) : fraction(x, unit === 'oz' || unit === 'lb'));
  const nums = values.map(fmt);
  if (nums.length === 2 && nums[0] === nums[1]) nums.pop();
  const amount = nums.join(parts.sep ?? '');
  const top = values[values.length - 1];
  let label: string;
  let space = parts.space;
  if (unit === from) label = agree(parts.unit, top);
  else {
    label = unit === 'cup' ? (top > 1 ? 'cups' : 'cup') : (LABEL[unit] ?? parts.unit);
    space = TIGHT.has(unit) ? '' : ' ';
  }
  return `${parts.approx}${amount}${space}${label}`;
}

/** Every "number + unit" in a piece of text. */
function amountsIn(text: string, v: View, scale: boolean): string {
  return text.replace(QTY_UNIT, (m, approx = '', a, sep, b, space, unit, offset: number, whole: string) => {
    const before = whole.slice(0, offset);
    const inBrackets = (before.match(/\(/g)?.length ?? 0) > (before.match(/\)/g)?.length ?? 0);
    const afterX = /[x×]\s*$/.test(before); // "1 x 400g tin": the tin size never scales
    return rewriteAmount({ approx, a, sep, b, space, unit }, v, { scale: scale && !afterX, convertUnits: !inBrackets });
  });
}

function temperatures(text: string, units: Units): string {
  const r5 = (x: number) => Math.round(x / 5) * 5;
  if (units === 'us') return text.replace(/(\d+)\s?°C/g, (_, c) => `${r5((Number(c) * 9) / 5 + 32)}°F`);
  if (units === 'metric') return text.replace(/(\d+)\s?°F/g, (_, f) => `${r5(((Number(f) - 32) * 5) / 9)}°C`);
  return text;
}

/**
 * A bold amount such as "600g", "1½ to 2 cups", "8" or "4 minced garlic cloves".
 * Returns the new text, plus the new number if it was a bare count (so "1 egg" can become "2 eggs").
 */
function rewriteLead(seg: string, v: View): { text: string; count?: number } {
  const withUnit = seg.match(LEAD_QTY_UNIT);
  if (withUnit) {
    const [m, lead, approx = '', a, sep, b, space, unit] = withUnit;
    const first = rewriteAmount({ approx, a, sep, b, space, unit }, v, { scale: true, convertUnits: true });
    return { text: lead + first + amountsIn(seg.slice(m.length), v, true) };
  }
  const bare = seg.match(LEAD_QTY);
  if (!bare) return { text: amountsIn(seg, v, true) };
  const [m, lead, approx = '', a, sep, b] = bare;
  const values = [parseNum(a), ...(b ? [parseNum(b)] : [])].map((x) => x * v.factor);
  if (values.some(isNaN)) return { text: seg };
  const nums = values.map((x) => fraction(x));
  if (nums.length === 2 && nums[0] === nums[1]) nums.pop();
  let rest = amountsIn(seg.slice(m.length), v, true);
  const count = values[values.length - 1];
  // "1 diced onion" → "2 diced onions": the noun is usually the last word
  rest = agreeNoun(rest, count);
  return { text: `${lead}${approx}${nums.join(sep ?? '')}${rest}`, count: seg.slice(m.length).trim() ? undefined : count };
}

const STARTS_WITH_AMOUNT = new RegExp(`^\\s*(?:≈\\s*)?${NUM}`);
const NOT_AN_AMOUNT = /minutes?|\bmins?\b|seconds?|\bsecs?\b|hours?|\bhrs?\b|°|\btimes\b|\bsides?\b|\beach\b|\bgrid\b|\bcm\b|%|\bfull\b|\brounds?\b|per bowl/i;

/**
 * Adjusts a line of recipe text. In ingredients, every amount changes. In method steps, only bold
 * amounts change (the recipes put every ingredient amount in bold), and times never do.
 */
function adjust(text: string, v: View, kind: 'ingredient' | 'step'): string {
  if (v.factor === 1 && v.units === 'original') return text;
  const parts = text.split(/(\*\*.+?\*\*)/);
  let pendingCount: number | undefined;
  const out = parts.map((part) => {
    const bold = part.startsWith('**') && part.endsWith('**') && part.length > 4;
    if (bold) {
      const inner = part.slice(2, -2);
      if (STARTS_WITH_AMOUNT.test(inner) && !NOT_AN_AMOUNT.test(inner)) {
        const { text: t, count } = rewriteLead(inner, v);
        pendingCount = count;
        return `**${temperatures(t, v.units)}**`;
      }
      pendingCount = undefined;
      return `**${temperatures(kind === 'step' ? amountsIn(inner, { ...v, factor: 1 }, false) : inner, v.units)}**`;
    }
    let t = kind === 'ingredient' ? amountsIn(part, v, true) : amountsIn(part, { ...v, factor: 1 }, false);
    t = temperatures(t, v.units);
    // "**1** spring onion, chopped" → "**2** spring onions, chopped": the noun is the last word
    // before the first comma or bracket (or the word before "of"). Skip "**¼** of a medium onion".
    if (pendingCount !== undefined && !/^\s*of\b/i.test(t)) {
      const head = t.match(/^[^,(;]*/)![0];
      t = agreeNoun(head, pendingCount) + t.slice(head.length);
    }
    pendingCount = undefined;
    return t;
  });
  return out.join('');
}

export const adjustIngredient = (text: string, v: View) => adjust(text, v, 'ingredient');
export const adjustStep = (text: string, v: View) => adjust(text, v, 'step');

/** Facts like "Oven 180°C fan" or "Pasta 400 g": units convert, nothing scales. Nutrition stays in grams. */
export function adjustFact(label: string, value: string, v: View): string {
  if (v.units === 'original' || /kcal|protein|carb|fat/i.test(label + value)) return value;
  return temperatures(amountsIn(value, { ...v, factor: 1 }, false), v.units);
}

// ---- servings ---------------------------------------------------------------------------------
export interface ServingsInfo {
  label: string; // "Serves" or "Makes"
  base: number; // the number the recipe is written for (the lower one, for a range)
  factIndex: number;
  value: string; // as written, e.g. "4 to 6" or "9 rolls"
  /** "Serves 4 to 6": the stepper moves in batches (×1½, ×2…) and the whole range scales. */
  range?: { low: number; high: number; sep: string };
}

/** The recipe's "Serves" or "Makes" fact, if it has one with a number. */
export function servingsInfo(r: Recipe): ServingsInfo | null {
  const i = (r.facts ?? []).findIndex((f) => /^(serves|makes)$/i.test(f.label.trim()));
  if (i === -1) return null;
  const f = r.facts![i];
  const m = f.value.match(new RegExp(RANGE));
  const base = m ? parseNum(m[1]) : NaN;
  if (!(base > 0)) return null;
  const high = m![3] ? parseNum(m![3]) : NaN;
  return {
    label: f.label,
    base,
    factIndex: i,
    value: f.value,
    ...(high > base ? { range: { low: base, high, sep: m![2] } } : {}),
  };
}

/** Batch sizes: half, the same, one and a half, double… Used for ranges and recipes without a "Serves" fact. */
export const MULTIPLIERS = [0.5, 1, 1.5, 2, 2.5, 3, 4];
export const multiplierLabel = (x: number) => `×${fraction(x)}`;
const asMultiplier = (x: number | null) => (x !== null && MULTIPLIERS.includes(x) ? x : 1);

/** True when the stepper counts servings one at a time ("Serves 4", "Makes 9 rolls"). */
export const countsServings = (info: ServingsInfo | null): info is ServingsInfo => !!info && !info.range;

/** What the stepper is set to: a number of servings, or a batch size (×1½) for ranges and other recipes. */
export function chosenServings(r: Recipe, info = servingsInfo(r)): number {
  const saved = getServings(r.id);
  return countsServings(info) ? (saved && saved > 0 ? saved : info.base) : asMultiplier(saved);
}

/** The servings fact as it should read now, e.g. "6", "18 rolls" or "6 to 9". */
export function servingsText(info: ServingsInfo, chosen: number): string {
  const number = new RegExp(`${NUM}(?:\\s*(?:–|-|to)\\s*${NUM})?`);
  if (info.range) {
    if (chosen === 1) return info.value;
    const low = Math.max(1, Math.round(info.range.low * chosen));
    const high = Math.max(low + 1, Math.round(info.range.high * chosen));
    return info.value.replace(number, `${low}${info.range.sep}${high}`);
  }
  if (chosen === info.base) return info.value;
  return info.value.replace(number, String(chosen));
}

export function currentView(r: Recipe): View {
  const units = getUnits();
  const info = servingsInfo(r);
  const chosen = chosenServings(r, info);
  const factor = countsServings(info) ? chosen / info.base : chosen;
  return { factor: factor > 0 ? factor : 1, units };
}
