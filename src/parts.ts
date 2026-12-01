// Pieces of a recipe that both the recipe page and cook mode show.
import { esc, inline } from './format';
import { inlineTimed, timerButton, findTimes, type TimerContext } from './timetext';
import { adjustIngredient, adjustStep, type View } from './amounts';
import type { Recipe, Section, Step, StepObject } from './types';

const AS_WRITTEN: View = { factor: 1, units: 'original' };

/** Ingredients as tickable lists. Ingredients are numbered straight through all groups (i0, i1 …). */
export function ingredientsHtml(r: Recipe, view: View = AS_WRITTEN): string {
  let n = 0;
  return r.ingredients
    .map(
      (g) => `<div class="ing-group">
        ${g.group ? `<h3 class="sub-h">${esc(g.group)}</h3>` : ''}
        <ul class="ing tickable">${g.items
          .map((i) => `<li data-tick="i${n++}" role="checkbox" aria-checked="false" tabindex="0"><span class="tickbox" aria-hidden="true"></span><span class="txt">${inline(adjustIngredient(i, view))}</span></li>`)
          .join('')}</ul>
      </div>`,
    )
    .join('');
}

export function kitHtml(r: Recipe): string {
  if (!r.kit?.length) return '';
  return `<div class="ing-group kit">
    <h3 class="sub-h">You'll need</h3>
    <ul class="kit-list">${r.kit.map((i) => `<li>${inline(i)}</li>`).join('')}</ul>
  </div>`;
}

export const asObject = (step: Step): StepObject => (typeof step === 'string' ? { text: step } : step);

/** The text of a step plus any extras (a sub-list, bake stages, tick boxes, an aside). */
export function stepBodyHtml(step: Step, n: number, recipeId: string, view: View = AS_WRITTEN): string {
  const s = asObject(step);
  const adj = (t: string) => adjustStep(t, view);
  const ctx: TimerContext = { recipe: recipeId, step: n };
  let html = `<p>${inlineTimed(adj(s.text), ctx)}</p>`;
  if (s.list) html += `<ul class="step-list">${s.list.map((i) => `<li>${inlineTimed(adj(i), ctx)}</li>`).join('')}</ul>`;
  if (s.stages) {
    html += `<div class="stages">${s.stages
      .map((st) => {
        const t = findTimes(st.value)[0];
        const value = t ? timerButton(esc(st.value), t.secs, ctx, ' tm-stage') : esc(st.value);
        return `<div class="stage${st.dark ? ' dark' : ''}"><b>${value}</b>${inline(adj(st.text))}</div>`;
      })
      .join('')}</div>`;
  }
  if (s.ticks) {
    const t = s.ticks;
    html += `<div class="ticks" data-no-tick>
      ${t.label ? `<span class="ticks-label">${esc(t.label)}</span>` : ''}
      ${Array.from({ length: t.count }, (_, i) => `<input type="checkbox" data-tick="r${n}-${i + 1}" aria-label="Round ${i + 1}">`).join('')}
      ${t.text ? `<span class="ticks-text">${inline(t.text)}</span>` : ''}
    </div>`;
  }
  if (s.aside) html += `<p class="aside">${inlineTimed(adj(s.aside), ctx)}</p>`;
  return html;
}

export interface FlatStep {
  n: number;
  step: Step;
  section: Section;
}

/** Every step in order, numbered straight through the whole recipe. */
export function flattenSteps(r: Recipe): FlatStep[] {
  let n = 0;
  return r.sections.flatMap((section) => section.steps.map((step) => ({ n: ++n, step, section })));
}
