// A recipe page: photo, header, ingredients, method, notes and credit.
// Stage 2: ticking things off, timers, cook mode, keeping the screen on.
// Stage 3: favourite star, servings and units, shopping list, "I cooked this", rating and notes.
import {
  adjustFact, chosenServings, countsServings, currentView, MULTIPLIERS, multiplierLabel, servingsInfo, servingsText,
} from './amounts';
import { getRecipe, ingredientCount, photoUrl } from './data';
import { esc, inline, paragraphs } from './format';
import { icons } from './icons';
import { setupDrawer } from './drawer';
import { openCookMode } from './cook';
import { openCard } from './card';
import { flattenSteps, ingredientsHtml, kitHtml, stepBodyHtml } from './parts';
import {
  getCooked, getNote, getPhotoKey, getServings, getUnits, isFavourite, setNote, setRating, setServings, setUnits,
  toggleCookedToday, toggleFavourite, type Units,
} from './prefs';
import { choosePhoto, explainPhotoSetup } from './photo';
import { addToShoppingList } from './shopping';
import { shortDate, today } from './store';
import { bindTicks, clearTicks, paintTicks } from './ticks';
import { keepScreenOn } from './wake';
import type { Note, Recipe } from './types';

const sublabel = (s?: string) => (s ? ` <small>${esc(s)}</small>` : '');

function noteHtml(n: Note): string {
  if (n.items?.length) {
    return `<section class="tips">
      <h2 class="sec-h">${esc(n.title)}${sublabel(n.sublabel)}</h2>
      ${n.text ? paragraphs(n.text) : ''}
      <ul class="ing tips-list">${n.items.map((i) => `<li>${inline(i)}</li>`).join('')}</ul>
    </section>`;
  }
  return `<aside class="box"><h3>${esc(n.title)}${sublabel(n.sublabel)}</h3>${paragraphs(n.text ?? '')}</aside>`;
}

function methodHtml(r: Recipe): string {
  const view = currentView(r);
  const steps = flattenSteps(r);
  return r.sections
    .map((sec) => {
      const mine = steps.filter((s) => s.section === sec);
      return `<section class="method-sec">
        <h2 class="sec-h">${esc(sec.heading)}${sublabel(sec.sublabel)}</h2>
        <ol class="steps" start="${mine[0]?.n ?? 1}">${mine
          .map(
            (s) => `<li class="step" data-tick="s${s.n}">
              <button type="button" class="num" aria-pressed="false" aria-label="Step ${s.n} done"><span class="n">${s.n}</span><span class="ck">${icons.check}</span></button>
              <div class="step-body">${stepBodyHtml(s.step, s.n, r.id, view)}</div>
            </li>`,
          )
          .join('')}</ol>
        ${sec.note ? `<aside class="box"><h3>${esc(sec.note.title)}</h3>${paragraphs(sec.note.text)}</aside>` : ''}
      </section>`;
    })
    .join('');
}

const stepper = (value: string, label: string) => `<span class="stepper">
  <button type="button" data-step-by="-1" aria-label="Fewer ${label}">${icons.minus}</button>
  <output aria-live="polite">${esc(value)}</output>
  <button type="button" data-step-by="1" aria-label="More ${label}">${icons.plus}</button>
</span>`;

/** The facts row, with the servings stepper in place of the "Serves" fact. */
function factsHtml(r: Recipe): string {
  if (!r.facts?.length) return '';
  const view = currentView(r);
  const info = servingsInfo(r);
  const chosen = chosenServings(r, info);
  return `<dl class="facts n${r.facts.length}">${r.facts
    .map((f, i) =>
      info && i === info.factIndex
        ? `<div class="fact-serves"><dt>${esc(f.label)}</dt><dd>${stepper(servingsText(info, chosen), 'servings')}</dd></div>`
        : `<div><dt>${esc(f.label)}</dt><dd>${inline(adjustFact(f.label, f.value, view))}</dd></div>`,
    )
    .join('')}</dl>`;
}

/** "Amount ×1" (for recipes without a Serves fact) and the units switch. */
function adjustRowHtml(r: Recipe): string {
  const units = getUnits();
  // Recipes with no measured amounts at all (like the corn salad) have nothing to scale
  const hasAmounts = r.ingredients.some((g) => g.items.some((i) => /[\d¼½¾⅓⅔⅛]/.test(i)));
  const amount = servingsInfo(r) || !hasAmounts
    ? ''
    : `<div class="adjust"><span class="adjust-label">Amount</span>${stepper(multiplierLabel(chosenServings(r)), 'amount')}</div>`;
  const opt = (u: Units, label: string) => `<button type="button" data-units="${u}" aria-pressed="${units === u}">${label}</button>`;
  return `${amount}<div class="adjust"><span class="adjust-label" id="units-l">Units</span>
    <span class="seg" role="group" aria-labelledby="units-l">${opt('original', 'As written')}${opt('metric', 'Metric')}${opt('us', 'US')}</span></div>`;
}

const shopButton = `<button type="button" class="btn add-shop" data-shop>${icons.cart}<span>Add to shopping list</span></button>`;

function notFound(root: HTMLElement): () => void {
  document.title = "Recipe not found · Roast a-cookin'";
  root.innerHTML = `<div class="home"><p class="eyebrow">Oops</p><h1 class="app-title">Recipe not found</h1>
    <p class="blurb">That recipe isn't in the book. It may have been renamed or removed.</p>
    <a class="btn" href="#">See all recipes</a></div>`;
  return () => {};
}

export function renderRecipe(root: HTMLElement, id: string): () => void {
  const r = getRecipe(id);
  if (!r) return notFound(root);
  document.title = `${r.title} · Roast a-cookin'`;

  // "Photo to come" gets a + button for adding one (a phone that isn't set up is told how), and phones set up
  // to add photos (see setup.ts) also get "Change photo" on a recipe that has one. Not in the shareable prototype.
  const photosAllowed = import.meta.env.MODE !== 'prototype';
  const canAddPhotos = photosAllowed && !!getPhotoKey();
  const notesAt = (place: Note['place']) =>
    (r.notes ?? []).filter((n) => (n.place ?? 'after-method') === place).map(noteHtml).join('');
  const total = ingredientCount(r);
  const favButton = (cls: string) =>
    `<button type="button" class="${cls}" data-fav aria-pressed="false" aria-label="Favourite">${icons.star}</button>`;

  root.innerHTML = `
    <div class="recipe-page">
      <div class="topbar">
        <button type="button" class="back-small" data-back aria-label="Back to all recipes">${icons.back}</button>
        <span class="topbar-title">${esc(r.title)}</span>
        ${favButton('fav-small')}
      </div>
      <article class="recipe">
        <div class="hero">
          <div class="hero-pic"></div>
          <button type="button" class="back-btn" data-back aria-label="Back to all recipes">${icons.back}</button>
          ${favButton('fav-btn')}
          ${canAddPhotos ? `<button type="button" class="photo-btn" data-photo hidden>${icons.camera}<span>Change photo</span></button>` : ''}
        </div>
        <header class="rhead">
          <p class="eyebrow">${esc(r.category)}</p>
          <h1 class="title">${esc(r.title)}</h1>
          ${r.blurb ? `<p class="blurb">${inline(r.blurb)}</p>` : ''}
          <div class="facts-slot"></div>
          ${
            r.timeline?.length
              ? `<div class="timeline">${r.timeline.map((t) => `<div><b>${esc(t.label)}</b>${inline(t.text)}</div>`).join('')}</div>`
              : ''
          }
          <div class="adjust-row"></div>
          <button type="button" class="cook-start" data-cook>${icons.play}<span>Start cook mode</span></button>
          ${r.card ? `<button type="button" class="card-open" data-card>${icons.card}<span>Recipe card</span></button>` : ''}
        </header>
        <div class="rbody">
          <div class="rside">
            <section class="ingredients" aria-labelledby="ing-h">
              <div class="ing-head">
                <h2 class="sec-h" id="ing-h">Ingredients</h2>
                <button type="button" class="clear-ticks" data-clear hidden>Clear ticks</button>
              </div>
              <p class="adjusted" hidden><span></span> <button type="button" class="clear-ticks" data-reset>Reset</button></p>
              <div class="ing-lists"></div>
              ${kitHtml(r)}
              ${shopButton}
            </section>
            ${notesAt('after-ingredients')}
          </div>
          <div class="rmain">
            <div class="method"></div>
            ${notesAt('after-method')}
            ${r.credit ? `<p class="credit">${inline(r.credit)}</p>` : ''}
            <section class="mine" aria-labelledby="mine-h">
              <h2 class="sec-h" id="mine-h">Your notes</h2>
              <div class="mine-row">
                <button type="button" class="cooked-btn" data-cooked aria-pressed="false">${icons.check}<span>I cooked this today</span></button>
                <div class="stars" role="group" aria-label="Your rating">${[1, 2, 3, 4, 5]
                  .map((n) => `<button type="button" data-star="${n}" aria-pressed="false" aria-label="${n} star${n > 1 ? 's' : ''}">${icons.star}</button>`)
                  .join('')}</div>
              </div>
              <p class="made"></p>
              <label class="sr-only" for="note-${esc(r.id)}">Your notes on this recipe</label>
              <textarea id="note-${esc(r.id)}" class="note" rows="3" placeholder="Anything to remember next time? Less salt, more garlic, what you served it with…"></textarea>
              <p class="note-status" aria-live="polite"></p>
            </section>
          </div>
        </div>
      </article>
    </div>`;

  const page = root.querySelector<HTMLElement>('.recipe-page')!;
  const article = root.querySelector<HTMLElement>('.recipe')!;
  const info = servingsInfo(r);

  // The photo at the top (redrawn after adding one from this phone)
  const heroEl = root.querySelector<HTMLElement>('.hero')!;
  function drawHero() {
    const url = photoUrl(r!);
    heroEl.classList.toggle('no-photo', !url);
    heroEl.querySelector('.hero-pic')!.innerHTML = url
      ? `<img class="hero-img" src="${esc(url)}" alt="${esc(r!.photoAlt ?? r!.title)}" decoding="async">`
      : photosAllowed
        ? `<div class="hero-ph placeholder"><button type="button" class="add-photo" data-photo>
            <span class="add-plus">${icons.plus}</span><span class="add-label"><span class="sr-only">Add a photo. </span>Photo to come</span>
          </button></div>`
        : `<div class="hero-ph placeholder"><span>Photo to come</span></div>`;
    const change = heroEl.querySelector<HTMLElement>('.photo-btn');
    if (change) change.hidden = !url;
  }
  drawHero();
  let closeCook: (() => void) | null = null;
  let closeCard: (() => void) | null = null;

  const removeDrawer = setupDrawer({
    host: root,
    page: article,
    watch: root.querySelector<HTMLElement>('.ingredients')!,
    html: '',
    count: total,
  });
  const drawer = root.querySelector<HTMLElement>('.drawer')!;
  const drawerBody = root.querySelector<HTMLElement>('.drawer-body')!;

  // ---- amounts: everything that changes with servings and units -------------------------
  function drawAmounts(refocus?: string) {
    const view = currentView(r!);
    root.querySelector('.facts-slot')!.innerHTML = factsHtml(r!);
    root.querySelector('.adjust-row')!.innerHTML = adjustRowHtml(r!);
    const lists = ingredientsHtml(r!, view);
    root.querySelector('.ing-lists')!.innerHTML = lists;
    drawerBody.innerHTML = lists + shopButton;
    root.querySelector('.method')!.innerHTML = methodHtml(r!);

    const note = root.querySelector<HTMLElement>('.adjusted')!;
    const parts: string[] = [];
    if (view.factor !== 1) {
      parts.push(
        info
          ? `Amounts changed to ${/^makes/i.test(info.label) ? 'make' : 'serve'} ${servingsText(info, chosenServings(r!, info))} (written for ${info.value}).`
          : `Amounts ${multiplierLabel(view.factor)}.`,
      );
    }
    note.hidden = !parts.length;
    note.querySelector('span')!.textContent = parts.join(' ');
    paintTicks(root, r!.id);
    repaintTicks();
    if (refocus) root.querySelector<HTMLElement>(refocus)?.focus();
  }

  function stepServings(delta: number) {
    if (countsServings(info)) {
      // "Serves 4" or "Makes 9 rolls": count one at a time
      const now = chosenServings(r!, info);
      const next = Math.min(Math.max(now + delta, 1), Math.max(info.base * 6, 24));
      setServings(r!.id, next === info.base ? null : next);
    } else {
      // "Serves 4 to 6", or no servings at all: move in batch sizes (×½, ×1, ×1½, ×2…)
      const now = chosenServings(r!, info);
      const i = MULTIPLIERS.indexOf(now);
      const next = MULTIPLIERS[Math.min(Math.max((i === -1 ? 1 : i) + delta, 0), MULTIPLIERS.length - 1)];
      setServings(r!.id, next === 1 ? null : next);
    }
    drawAmounts(`[data-step-by="${delta}"]`);
  }

  // ---- favourite, cooked, rating, notes ------------------------------------------------
  function paintMine() {
    const fav = isFavourite(r!.id);
    root.querySelectorAll<HTMLElement>('[data-fav]').forEach((b) => {
      b.setAttribute('aria-pressed', String(fav));
      b.setAttribute('aria-label', fav ? 'Remove from favourites' : 'Add to favourites');
      b.innerHTML = fav ? icons.starFilled : icons.star;
    });
    const c = getCooked(r!.id);
    const todayDone = c.dates.includes(today());
    const cooked = root.querySelector<HTMLElement>('[data-cooked]')!;
    cooked.setAttribute('aria-pressed', String(todayDone));
    cooked.querySelector('span')!.textContent = todayDone ? 'Cooked today · tap to undo' : 'I cooked this today';
    root.querySelectorAll<HTMLElement>('[data-star]').forEach((b) => {
      const n = Number(b.dataset.star);
      const on = (c.rating ?? 0) >= n;
      b.innerHTML = on ? icons.starFilled : icons.star;
      b.setAttribute('aria-pressed', String(c.rating === n));
    });
    const n = c.dates.length;
    const last = c.dates[n - 1];
    root.querySelector('.made')!.textContent = n
      ? `Made ${n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`} · last made ${last === today() ? 'today' : `on ${shortDate(last)}`}${c.rating ? ` · you rated it ${c.rating} out of 5` : ''}`
      : c.rating
        ? `You rated it ${c.rating} out of 5`
        : 'Not cooked yet. Tap the button when you make it.';
  }

  const noteBox = root.querySelector<HTMLTextAreaElement>('.note')!;
  const noteStatus = root.querySelector<HTMLElement>('.note-status')!;
  noteBox.value = getNote(r.id);
  let noteTimer: number | undefined;
  const saveNoteNow = () => {
    window.clearTimeout(noteTimer);
    setNote(r!.id, noteBox.value);
    noteStatus.textContent = noteBox.value.trim() ? 'Saved on this phone' : '';
  };
  noteBox.addEventListener('input', () => {
    noteStatus.textContent = '';
    window.clearTimeout(noteTimer);
    noteTimer = window.setTimeout(saveNoteNow, 500);
  });
  noteBox.addEventListener('blur', saveNoteNow);

  // ---- taps ---------------------------------------------------------------------------------
  const onClick = (e: Event) => {
    const t = e.target as HTMLElement;
    if (t.closest('[data-back]')) {
      location.hash = ''; // home remembers its search, filter and scroll position
    } else if (t.closest('[data-clear]')) {
      clearTicks(r.id);
    } else if (t.closest('[data-reset]')) {
      setServings(r.id, null);
      drawAmounts();
    } else if (t.closest('[data-step-by]')) {
      stepServings(Number(t.closest<HTMLElement>('[data-step-by]')!.dataset.stepBy));
    } else if (t.closest('[data-units]')) {
      const u = t.closest<HTMLElement>('[data-units]')!.dataset.units as Units;
      setUnits(u);
      drawAmounts(`[data-units="${u}"]`);
    } else if (t.closest('[data-photo]')) {
      if (getPhotoKey()) choosePhoto(r, drawHero);
      else explainPhotoSetup(r);
    } else if (t.closest('[data-shop]')) {
      addToShoppingList(r, currentView(r));
    } else if (t.closest('[data-fav]')) {
      toggleFavourite(r.id);
      paintMine();
    } else if (t.closest('[data-cooked]')) {
      toggleCookedToday(r.id);
      paintMine();
    } else if (t.closest('[data-star]')) {
      const n = Number(t.closest<HTMLElement>('[data-star]')!.dataset.star);
      setRating(r.id, getCooked(r.id).rating === n ? 0 : n);
      paintMine();
    } else if (t.closest('[data-card]')) {
      closeCard = openCard(r);
    } else if (t.closest('[data-cook]')) {
      closeCook = openCookMode(r, {
        onClose: (stepNo) => {
          closeCook = null;
          paintMine();
          root.querySelector(`[data-tick="s${stepNo}"]`)?.scrollIntoView({ block: 'center' });
        },
      });
    }
  };
  page.addEventListener('click', onClick);
  drawer.addEventListener('click', onClick);

  // Slim bar with the title and a back button, shown once the photo has scrolled away
  const topbar = root.querySelector<HTMLElement>('.topbar')!;
  const heroObserver = new IntersectionObserver(([entry]) => topbar.classList.toggle('show', !entry.isIntersecting));
  heroObserver.observe(root.querySelector('.hero')!);

  // ---- ticks ---------------------------------------------------------------------------------
  bindTicks(page, r.id);
  bindTicks(drawerBody, r.id);
  function repaintTicks() {
    const ticks = paintTicks(root, r!.id);
    const gotIngredients = [...ticks].filter((k) => k.startsWith('i')).length;
    root.querySelector<HTMLElement>('[data-clear]')!.hidden = ticks.size === 0;
    const countEl = root.querySelector('.drawer-count');
    if (countEl) countEl.textContent = gotIngredients ? `${gotIngredients} of ${total}` : `${total} item${total === 1 ? '' : 's'}`;
    const cook = root.querySelector('[data-cook] span');
    const firstLeft = flattenSteps(r!).find((s) => !ticks.has(`s${s.n}`));
    if (cook) cook.textContent = ticks.size && firstLeft && firstLeft.n > 1 ? `Carry on from step ${firstLeft.n}` : 'Start cook mode';
  }
  const onTicks = (e: Event) => {
    if ((e as CustomEvent).detail === r.id) repaintTicks();
  };
  window.addEventListener('ticks', onTicks);

  drawAmounts();
  paintMine();
  keepScreenOn(true);

  return () => {
    saveNoteNow();
    closeCook?.();
    closeCard?.();
    heroObserver.disconnect();
    removeDrawer();
    window.removeEventListener('ticks', onTicks);
    keepScreenOn(false);
  };
}
