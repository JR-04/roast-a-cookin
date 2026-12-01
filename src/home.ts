// The home screen: search bar, category filter buttons, and two views (photo cards or list).
import { categories, recipes, matches, photoUrl } from './data';
import { esc } from './format';
import { icons } from './icons';
import type { Recipe } from './types';
import { loadText as loadSetting, saveText as saveSetting } from './store';
import { favourites, getCooked, shoppingCount } from './prefs';

const FAVS = 'Favourites';

type View = 'cards' | 'list';
const VIEW_KEY = 'roast:view';

/** Kept while the app is open, so coming back from a recipe returns you to where you were. */
export const homeState = {
  query: '',
  category: 'All',
  view: (loadSetting(VIEW_KEY) === 'list' ? 'list' : 'cards') as View,
  scrollY: 0,
};

const usedCategories = categories.filter((c) => recipes.some((r) => r.category === c));

function thumb(r: Recipe, kind: 'card' | 'row'): string {
  const url = photoUrl(r);
  if (url) {
    return `<img class="thumb thumb-${kind}" src="${esc(url)}" alt="" loading="lazy" decoding="async">`;
  }
  return kind === 'card'
    ? `<div class="thumb thumb-card placeholder"><span>Photo to come</span></div>`
    : `<div class="thumb thumb-row placeholder">${icons.camera}</div>`;
}

/** A small star before favourite recipes' names. */
const star = (r: Recipe) => (favourites().includes(r.id) ? `<span class="fav-mark" aria-label="Favourite">${icons.starFilled}</span>` : '');

function card(r: Recipe): string {
  return `<li><a class="card" href="#${esc(r.id)}">
    ${thumb(r, 'card')}
    <h3 class="card-title">${star(r)}${esc(r.title)}</h3>
    ${r.tagline ? `<p class="card-tag">${esc(r.tagline)}</p>` : ''}
  </a></li>`;
}

function row(r: Recipe): string {
  return `<li><a class="row" href="#${esc(r.id)}">
    ${thumb(r, 'row')}
    <span class="row-text"><span class="row-title">${star(r)}${esc(r.title)}</span><span class="row-cat">${esc(r.category)}${madeText(r)}</span></span>
    <span class="row-go">${icons.chevronRight}</span>
  </a></li>`;
}

/** " · made 3 times" for the list view. */
function madeText(r: Recipe): string {
  const n = getCooked(r.id).dates.length;
  return n ? ` · made ${n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`}` : '';
}

function filtered(): Recipe[] {
  const favs = favourites();
  return recipes.filter(
    (r) =>
      (homeState.category === 'All' || r.category === homeState.category || (homeState.category === FAVS && favs.includes(r.id))) &&
      matches(r, homeState.query),
  );
}

function resultsHtml(): string {
  const list = filtered();
  const q = homeState.query.trim();

  if (list.length === 0) {
    return `<div class="empty">
      <p>No recipes match ${q ? `“${esc(q)}”` : 'this filter'}${q && homeState.category !== 'All' ? ` in ${esc(homeState.category)}` : ''}.</p>
      <button type="button" class="btn" data-action="reset">Show all recipes</button>
    </div>`;
  }

  if (homeState.view === 'list') {
    return `<ul class="rows">${list.map(row).join('')}</ul>`;
  }

  return categories
    .map((c) => {
      const inCat = list.filter((r) => r.category === c);
      if (!inCat.length) return '';
      return `<section class="group">
        <h2 class="cat">${esc(c)}</h2>
        <ul class="cards">${inCat.map(card).join('')}</ul>
      </section>`;
    })
    .join('');
}

function countText(): string {
  const q = homeState.query.trim();
  if (!q) return '';
  const n = filtered().length;
  return `${n} recipe${n === 1 ? '' : 's'} match “${q}”`;
}

export function renderHome(root: HTMLElement): () => void {
  document.title = "Let's get this Roast a-cookin'!";
  const hasFavs = favourites().length > 0;
  if (homeState.category === FAVS && !hasFavs) homeState.category = 'All';
  const toBuy = shoppingCount();
  root.innerHTML = `
    <div class="home">
      <header class="home-top">
        <div>
          <p class="eyebrow">Our kitchen, written down</p>
          <h1 class="app-title">Let's get this Roast a-cookin'!</h1>
        </div>
        <div class="home-tools">
          <div class="view-switch" role="group" aria-label="How to show recipes">
            <button type="button" data-view="cards" aria-label="Photo cards">${icons.grid}</button>
            <button type="button" data-view="list" aria-label="List">${icons.list}</button>
          </div>
          <a class="shop-link" href="#shopping-list" aria-label="Shopping list${toBuy ? `, ${toBuy} to get` : ''}">${icons.cart}${toBuy ? `<span class="badge">${toBuy}</span>` : ''}</a>
        </div>
      </header>
      <div class="home-sticky">
        <label class="search">
          ${icons.search}
          <input type="search" placeholder="Search recipes or ingredients" aria-label="Search recipes or ingredients" autocomplete="off" enterkeyhint="search" value="${esc(homeState.query)}">
          <button type="button" class="search-clear" aria-label="Clear search" hidden>${icons.close}</button>
        </label>
        <div class="chips" role="group" aria-label="Filter by category">
          ${['All', ...(hasFavs ? [FAVS] : []), ...usedCategories]
            .map((c) => `<button type="button" class="chip" data-cat="${esc(c)}">${c === FAVS ? icons.starFilled : ''}${esc(c)}</button>`)
            .join('')}
        </div>
      </div>
      <p class="count" aria-live="polite"></p>
      <main class="results"></main>
      ${import.meta.env.MODE === 'prototype' ? '' : `<footer class="home-foot"><a href="#photo-setup">${icons.camera}<span>Add photos from your phone</span></a></footer>`}
    </div>`;

  const input = root.querySelector<HTMLInputElement>('input[type=search]')!;
  const clear = root.querySelector<HTMLButtonElement>('.search-clear')!;
  const results = root.querySelector<HTMLElement>('.results')!;
  const count = root.querySelector<HTMLElement>('.count')!;

  const update = () => {
    results.innerHTML = resultsHtml();
    count.textContent = countText();
    clear.hidden = homeState.query === '';
    root.querySelectorAll<HTMLButtonElement>('.chip').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.cat === homeState.category)));
    root.querySelectorAll<HTMLButtonElement>('[data-view]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === homeState.view)));
  };

  input.addEventListener('input', () => {
    homeState.query = input.value;
    update();
  });
  // On phones, "Search" on the keyboard closes the keyboard so you can see the results
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') input.blur();
  });
  clear.addEventListener('click', () => {
    homeState.query = '';
    input.value = '';
    update();
    input.focus();
  });

  root.querySelector<HTMLElement>('.home')!.addEventListener('click', (e) => {
    const t = (e.target as HTMLElement).closest<HTMLElement>('[data-cat],[data-view],[data-action]');
    if (!t) return;
    if (t.dataset.cat) {
      homeState.category = t.dataset.cat;
      t.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
    } else if (t.dataset.view) {
      homeState.view = t.dataset.view as View;
      saveSetting(VIEW_KEY, homeState.view);
    } else if (t.dataset.action === 'reset') {
      homeState.query = '';
      homeState.category = 'All';
      input.value = '';
    }
    update();
  });

  update();
  return () => {};
}
