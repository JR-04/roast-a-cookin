// Personal things saved on this phone: favourites, notes, "cooked it" history and ratings,
// the units choice, servings, and the shopping list. Nothing here leaves the phone (yet):
// everything goes through this one file so syncing between devices can be added later.
import { loadJson, loadText, remove, saveJson, saveText, today } from './store';

/** Tells open screens that something changed, e.g. { what: 'favourites' }. */
function changed(what: string, id?: string) {
  window.dispatchEvent(new CustomEvent('prefs', { detail: { what, id } }));
}

// ---- favourites ---------------------------------------------------------------
const FAV_KEY = 'roast:favourites';

export function favourites(): string[] {
  const list = loadJson<unknown>(FAV_KEY, []);
  return Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string') : [];
}
export function isFavourite(id: string): boolean {
  return favourites().includes(id);
}
export function toggleFavourite(id: string): boolean {
  const list = favourites();
  const on = !list.includes(id);
  saveJson(FAV_KEY, on ? [...list, id] : list.filter((x) => x !== id));
  changed('favourites', id);
  return on;
}

// ---- notes ----------------------------------------------------------------------
export function getNote(id: string): string {
  return loadText(`roast:note:${id}`) ?? '';
}
export function setNote(id: string, text: string): void {
  if (text.trim()) saveText(`roast:note:${id}`, text);
  else remove(`roast:note:${id}`);
}

// ---- cooked history and rating ----------------------------------------------------------
export interface Cooked {
  dates: string[]; // days you cooked it, oldest first
  rating?: number; // 1 to 5
}

export function getCooked(id: string): Cooked {
  const c = loadJson<Cooked>(`roast:cooked:${id}`, { dates: [] });
  return { dates: Array.isArray(c.dates) ? c.dates : [], rating: c.rating };
}
function saveCooked(id: string, c: Cooked) {
  saveJson(`roast:cooked:${id}`, c);
  changed('cooked', id);
}
/** Marks the recipe as cooked today, or unmarks it if it already was. Returns the new state. */
export function toggleCookedToday(id: string): boolean {
  const c = getCooked(id);
  const day = today();
  const on = !c.dates.includes(day);
  c.dates = on ? [...c.dates, day].sort() : c.dates.filter((d) => d !== day);
  saveCooked(id, c);
  return on;
}
export function markCookedToday(id: string): void {
  if (!getCooked(id).dates.includes(today())) toggleCookedToday(id);
}
export function setRating(id: string, stars: number): void {
  const c = getCooked(id);
  c.rating = stars > 0 ? stars : undefined;
  saveCooked(id, c);
}

// ---- units --------------------------------------------------------------------------------
export type Units = 'original' | 'metric' | 'us';
const UNITS_KEY = 'roast:units';

export function getUnits(): Units {
  const u = loadText(UNITS_KEY);
  return u === 'metric' || u === 'us' ? u : 'original';
}
export function setUnits(u: Units): void {
  saveText(UNITS_KEY, u);
  changed('units');
}

// ---- servings (kept for the day, like ticks) --------------------------------------------
interface SavedServings {
  day: string;
  value: number;
}
/** The servings (or, for recipes without a "Serves" fact, the batch multiplier) chosen today. */
export function getServings(id: string): number | null {
  const s = loadJson<SavedServings | null>(`roast:servings:${id}`, null);
  return s && s.day === today() && typeof s.value === 'number' ? s.value : null;
}
export function setServings(id: string, value: number | null): void {
  if (value === null) remove(`roast:servings:${id}`);
  else saveJson(`roast:servings:${id}`, { day: today(), value } satisfies SavedServings);
  changed('servings', id);
}

// ---- shopping list ---------------------------------------------------------------------
export interface ShopItem {
  id: string;
  text: string;
  done: boolean;
  recipeId?: string; // missing for things you typed in yourself
}
const SHOP_KEY = 'roast:shopping';

export function getShopping(): ShopItem[] {
  const list = loadJson<unknown>(SHOP_KEY, []);
  return Array.isArray(list) ? list.filter((x): x is ShopItem => !!x && typeof (x as ShopItem).text === 'string') : [];
}
export function saveShopping(items: ShopItem[]): void {
  saveJson(SHOP_KEY, items);
  changed('shopping');
}
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

/** Puts a recipe's ingredients on the list, replacing any it already had there. */
export function addRecipeToShopping(recipeId: string, texts: string[]): void {
  const others = getShopping().filter((i) => i.recipeId !== recipeId);
  saveShopping([...others, ...texts.map((text) => ({ id: newId(), text, done: false, recipeId }))]);
}
export function addOwnShoppingItem(text: string): void {
  saveShopping([...getShopping(), { id: newId(), text, done: false }]);
}
export function shoppingCount(): number {
  return getShopping().filter((i) => !i.done).length;
}

// ---- adding photos from this phone ---------------------------------------------------------
// The key lets this phone save photos into the recipe book on GitHub. Only the owner sets it up.
const KEY_KEY = 'roast:github-key';
export const getPhotoKey = (): string | null => loadText(KEY_KEY);
export function setPhotoKey(key: string | null): void {
  if (key) saveText(KEY_KEY, key);
  else remove(KEY_KEY);
  changed('photo-key');
}

/** A photo just added from this phone, shown here straight away while the live app rebuilds. */
interface PendingPhoto {
  dataUrl: string;
  at: number;
}
const PENDING_HOURS = 2;
export function getPendingPhoto(recipeId: string): string | null {
  const p = loadJson<PendingPhoto | null>(`roast:new-photo:${recipeId}`, null);
  if (!p || Date.now() - p.at > PENDING_HOURS * 3600_000) return null;
  return p.dataUrl;
}
export function setPendingPhoto(recipeId: string, dataUrl: string): void {
  saveJson(`roast:new-photo:${recipeId}`, { dataUrl, at: Date.now() } satisfies PendingPhoto);
  changed('photo', recipeId);
}
