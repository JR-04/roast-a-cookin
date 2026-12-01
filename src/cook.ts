// Cook mode: one big step per screen, with Back / Next, a timer button for the step's times,
// a timer you can set yourself, and the ingredients one tap away.
import { currentView } from './amounts';
import { esc } from './format';
import { icons } from './icons';
import { flattenSteps, ingredientsHtml, stepBodyHtml } from './parts';
import { getCooked, toggleCookedToday } from './prefs';
import { today } from './store';
import { bindTicks, getTicks, paintTicks, setTick } from './ticks';
import { findTimes, shortDuration, timerButton } from './timetext';
import type { Recipe } from './types';

const PRESETS = [1, 2, 3, 5, 10, 15, 20, 30, 45, 60];

interface CookOptions {
  /** Called when cook mode closes, with the step number that was showing. */
  onClose: (stepNo: number) => void;
}

export function openCookMode(r: Recipe, { onClose }: CookOptions): () => void {
  const steps = flattenSteps(r);
  const ticks = getTicks(r.id);
  // Start at the first step that isn't ticked off yet
  let i = Math.max(0, steps.findIndex((s) => !ticks.has(`s${s.n}`)));
  let finished = false;

  const app = document.getElementById('app')!;
  const opener = document.activeElement as HTMLElement | null;
  const el = document.createElement('div');
  el.className = 'cook';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  el.setAttribute('aria-label', `Cook mode: ${r.title}`);
  el.innerHTML = `
    <div class="cook-head">
      <button type="button" class="cook-icon" data-act="close" aria-label="Leave cook mode">${icons.close}</button>
      <p class="cook-count" aria-live="polite"></p>
      <button type="button" class="cook-pill" data-act="ings" aria-expanded="false">Ingredients</button>
    </div>
    <div class="cook-progress"><span></span></div>
    <div class="cook-main"></div>
    <div class="cook-foot">
      <button type="button" class="cook-back" data-act="back">${icons.back}<span>Back</span></button>
      <button type="button" class="cook-next" data-act="next"><span>Next</span>${icons.chevronRight}</button>
    </div>
    <div class="cook-ings" hidden>
      <div class="cook-ings-head"><h2>Ingredients</h2><button type="button" class="cook-icon" data-act="ings" aria-label="Close ingredients">${icons.close}</button></div>
      <div class="cook-ings-body">${ingredientsHtml(r, currentView(r))}</div>
    </div>`;
  document.body.appendChild(el);
  app.inert = true;
  document.documentElement.classList.add('lock', 'cooking');
  bindTicks(el.querySelector('.cook-ings-body')!, r.id);
  bindTicks(el.querySelector('.cook-main')!, r.id);

  const main = el.querySelector<HTMLElement>('.cook-main')!;
  const count = el.querySelector<HTMLElement>('.cook-count')!;
  const fill = el.querySelector<HTMLElement>('.cook-progress span')!;
  const back = el.querySelector<HTMLButtonElement>('.cook-back')!;
  const next = el.querySelector<HTMLButtonElement>('.cook-next')!;
  const ings = el.querySelector<HTMLElement>('.cook-ings')!;

  function show() {
    const total = steps.length;
    if (finished) {
      count.textContent = 'All done';
      fill.style.width = '100%';
      main.innerHTML = `<div class="cook-finish">
        <p class="cook-num">${icons.check}</p>
        <h2>That's everything</h2>
        <p>Enjoy your ${esc(r.title)}.</p>
        <button type="button" class="cook-pill light" data-act="cooked" aria-pressed="false">${icons.check}<span></span></button>
      </div>`;
      paintCooked();
      back.hidden = false;
      next.querySelector('span')!.textContent = 'Close';
      return;
    }
    const s = steps[i];
    const label = s.section.sublabel ? `${s.section.heading} · ${s.section.sublabel}` : s.section.heading;
    const times = findTimes(typeof s.step === 'string' ? s.step : s.step.text);
    count.textContent = `Step ${s.n} of ${total}`;
    fill.style.width = `${((i + 1) / total) * 100}%`;
    main.innerHTML = `
      <p class="cook-section">${esc(label)}</p>
      <p class="cook-num" aria-hidden="true">${s.n}</p>
      <div class="cook-text step-body">${stepBodyHtml(s.step, s.n, r.id, currentView(r))}</div>
      <div class="cook-timers" data-no-tick>
        ${times.map((t) => timerButton(`Start ${shortDuration(t.secs)} timer`, t.secs, { recipe: r.id, step: s.n }, ' tm-big')).join('')}
        <button type="button" class="cook-pill light" data-act="custom" aria-expanded="false">${icons.clock}<span>${times.length ? 'Other timer' : 'Set a timer'}</span></button>
      </div>
      <div class="cook-presets" hidden>
        ${PRESETS.map((m) => timerButton(`${m} min`, m * 60, { recipe: r.id, step: s.n }, ' tm-chip')).join('')}
      </div>`;
    paintTicks(main, r.id);
    back.hidden = i === 0;
    next.querySelector('span')!.textContent = i === total - 1 ? 'Finish' : 'Next';
    main.scrollTop = 0;
  }

  function paintCooked() {
    const b = main.querySelector<HTMLElement>('[data-act="cooked"]');
    if (!b) return;
    const done = getCooked(r.id).dates.includes(today());
    b.setAttribute('aria-pressed', String(done));
    b.querySelector('span')!.textContent = done ? 'Marked as cooked today' : 'I cooked this today';
  }

  function go(delta: number) {
    if (finished) {
      if (delta > 0) close();
      else {
        finished = false;
        show();
      }
      return;
    }
    if (delta > 0) {
      // Moving on ticks off the step you've just done
      setTick(r.id, `s${steps[i].n}`, true);
      if (i === steps.length - 1) finished = true;
      else i++;
    } else if (i > 0) i--;
    show();
  }

  function close() {
    cleanup();
    onClose(steps[Math.min(i, steps.length - 1)].n);
  }

  el.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
    if (!btn) {
      // Close the set-a-timer chips once a timer has started
      if ((e.target as HTMLElement).closest('.cook-presets button.tm')) {
        el.querySelector<HTMLElement>('.cook-presets')!.hidden = true;
        el.querySelector('[data-act="custom"]')?.setAttribute('aria-expanded', 'false');
      }
      return;
    }
    const a = btn.dataset.act;
    if (a === 'close') close();
    else if (a === 'next') go(1);
    else if (a === 'back') go(-1);
    else if (a === 'cooked') {
      toggleCookedToday(r.id);
      paintCooked();
    }
    else if (a === 'ings') {
      ings.hidden = !ings.hidden;
      el.querySelector('.cook-head [data-act="ings"]')!.setAttribute('aria-expanded', String(!ings.hidden));
      if (!ings.hidden) paintTicks(ings, r.id);
    } else if (a === 'custom') {
      const presets = el.querySelector<HTMLElement>('.cook-presets')!;
      presets.hidden = !presets.hidden;
      btn.setAttribute('aria-expanded', String(!presets.hidden));
    }
  });

  // Swipe left for the next step, right for the previous one
  let start: { x: number; y: number } | null = null;
  main.addEventListener('pointerdown', (e) => {
    start = { x: e.clientX, y: e.clientY };
  });
  main.addEventListener('pointerup', (e) => {
    if (!start) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    start = null;
    if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.5) go(dx < 0 ? 1 : -1);
  });

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      if (!ings.hidden) ings.hidden = true;
      else close();
    } else if (e.key === 'ArrowRight') go(1);
    else if (e.key === 'ArrowLeft') go(-1);
  };
  document.addEventListener('keydown', onKey);

  const onTicks = (e: Event) => {
    if ((e as CustomEvent).detail === r.id) paintTicks(el, r.id);
  };
  window.addEventListener('ticks', onTicks);

  let closed = false;
  function cleanup() {
    if (closed) return;
    closed = true;
    document.removeEventListener('keydown', onKey);
    window.removeEventListener('ticks', onTicks);
    el.remove();
    app.inert = false;
    document.documentElement.classList.remove('lock', 'cooking');
    opener?.focus?.();
  }

  show();
  el.querySelector<HTMLElement>('[data-act="close"]')!.focus();
  return cleanup;
}
