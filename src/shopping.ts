// The shopping list: ingredients added from recipes (at the servings and units showing at the time),
// plus anything you type in yourself. Saved on this phone.
import { adjustIngredient, type View } from './amounts';
import { getRecipe } from './data';
import { esc, plain } from './format';
import { icons } from './icons';
import { addOwnShoppingItem, addRecipeToShopping, getShopping, saveShopping, type ShopItem } from './prefs';
import { showToast } from './toast';
import type { Recipe } from './types';

/** Adds a recipe's ingredients, as currently shown, to the list. */
export function addToShoppingList(r: Recipe, view: View): void {
  const texts = r.ingredients.flatMap((g) => g.items).map((i) => plain(adjustIngredient(i, view)));
  const already = getShopping().some((i) => i.recipeId === r.id);
  addRecipeToShopping(r.id, texts);
  showToast(already ? `Shopping list updated with ${r.title}` : `${texts.length} items added to your shopping list`, {
    label: 'View list',
    href: '#shopping-list',
  });
}

function itemHtml(i: ShopItem): string {
  return `<li data-item="${i.id}" class="${i.done ? 'done' : ''}" role="checkbox" aria-checked="${i.done}" tabindex="0">
    <span class="tickbox" aria-hidden="true"></span><span class="txt">${esc(i.text)}</span>
  </li>`;
}

function listText(items: ShopItem[]): string {
  const groups = new Map<string, ShopItem[]>();
  for (const i of items.filter((x) => !x.done)) {
    const key = i.recipeId ? getRecipe(i.recipeId)?.title ?? 'Other' : 'Other things';
    groups.set(key, [...(groups.get(key) ?? []), i]);
  }
  return ['Shopping list', ...[...groups].map(([title, list]) => `\n${title}\n${list.map((i) => `- ${i.text}`).join('\n')}`)].join('\n');
}

export function renderShopping(root: HTMLElement): () => void {
  document.title = "Shopping list · Roast a-cookin'";
  root.innerHTML = `
    <div class="home shop">
      <header class="shop-top">
        <a class="back-small" href="#" aria-label="Back to all recipes">${icons.back}</a>
        <div>
          <p class="eyebrow">Saved on this phone</p>
          <h1 class="app-title">Shopping list</h1>
        </div>
      </header>
      <form class="shop-add" autocomplete="off">
        <label class="sr-only" for="shop-new">Add something to the list</label>
        <input id="shop-new" type="text" placeholder="Add something, e.g. kitchen roll" enterkeyhint="done">
        <button type="submit" class="shop-add-btn" aria-label="Add to list">${icons.plus}</button>
      </form>
      <div class="shop-body"></div>
    </div>`;

  const body = root.querySelector<HTMLElement>('.shop-body')!;
  const input = root.querySelector<HTMLInputElement>('#shop-new')!;
  let confirmClear = false;

  const draw = () => {
    const items = getShopping();
    if (!items.length) {
      body.innerHTML = `<div class="empty">
        <p>Your shopping list is empty.</p>
        <p>Open a recipe and tap <b>Add to shopping list</b>, or type something above.</p>
        <a class="btn" href="#">Browse recipes</a>
      </div>`;
      return;
    }
    const byRecipe = new Map<string, ShopItem[]>();
    const own: ShopItem[] = [];
    for (const i of items) {
      if (i.recipeId) byRecipe.set(i.recipeId, [...(byRecipe.get(i.recipeId) ?? []), i]);
      else own.push(i);
    }
    const left = items.filter((i) => !i.done).length;
    body.innerHTML = `
      <p class="count">${left ? `${left} thing${left === 1 ? '' : 's'} to get` : 'All ticked off'}</p>
      ${[...byRecipe]
        .map(([id, list]) => {
          const r = getRecipe(id);
          return `<section class="shop-group">
            <div class="shop-group-head">
              <h2 class="cat">${r ? `<a href="#${esc(id)}">${esc(r.title)}</a>` : 'A recipe that has been removed'}</h2>
              <button type="button" class="clear-ticks" data-remove="${esc(id)}">Remove</button>
            </div>
            <ul class="ing tickable">${list.map(itemHtml).join('')}</ul>
          </section>`;
        })
        .join('')}
      ${own.length ? `<section class="shop-group"><div class="shop-group-head"><h2 class="cat">Other things</h2></div><ul class="ing tickable">${own.map(itemHtml).join('')}</ul></section>` : ''}
      <div class="shop-actions">
        <button type="button" class="btn" data-act="copy">${icons.copy}<span>Copy list</span></button>
        <button type="button" class="btn" data-act="ticked">Clear ticked</button>
        <button type="button" class="btn danger" data-act="all">${confirmClear ? 'Tap again to clear everything' : 'Clear all'}</button>
      </div>
      <textarea class="copy-fallback" readonly hidden aria-label="Shopping list text"></textarea>`;
  };

  const toggle = (id: string) => {
    saveShopping(getShopping().map((i) => (i.id === id ? { ...i, done: !i.done } : i)));
  };

  body.addEventListener('click', async (e) => {
    const t = e.target as HTMLElement;
    const item = t.closest<HTMLElement>('[data-item]');
    if (item) return toggle(item.dataset.item!);
    const remove = t.closest<HTMLElement>('[data-remove]');
    if (remove) return saveShopping(getShopping().filter((i) => i.recipeId !== remove.dataset.remove));
    const act = t.closest<HTMLElement>('[data-act]')?.dataset.act;
    if (act === 'ticked') saveShopping(getShopping().filter((i) => !i.done));
    else if (act === 'all') {
      if (confirmClear) {
        confirmClear = false;
        saveShopping([]);
      } else {
        confirmClear = true;
        draw();
        window.setTimeout(() => {
          if (confirmClear) {
            confirmClear = false;
            draw();
          }
        }, 4000);
      }
    } else if (act === 'copy') {
      const text = listText(getShopping());
      try {
        await navigator.clipboard.writeText(text);
        showToast('Shopping list copied. Paste it into a message or notes.');
      } catch {
        // Copying isn't allowed here: show the text so it can be selected and copied by hand
        const box = body.querySelector<HTMLTextAreaElement>('.copy-fallback')!;
        box.value = text;
        box.hidden = false;
        box.focus();
        box.select();
        showToast('Select the text below and copy it.');
      }
    }
  });
  body.addEventListener('keydown', (e) => {
    const item = (e.target as HTMLElement).closest<HTMLElement>('[data-item]');
    if (item && (e.key === ' ' || e.key === 'Enter')) {
      e.preventDefault();
      toggle(item.dataset.item!);
    }
  });

  root.querySelector('form')!.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    addOwnShoppingItem(text);
    input.value = '';
    input.focus();
  });

  const onPrefs = (e: Event) => {
    if ((e as CustomEvent).detail?.what === 'shopping') draw();
  };
  window.addEventListener('prefs', onPrefs);
  draw();
  return () => window.removeEventListener('prefs', onPrefs);
}
