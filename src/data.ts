// Loads the recipe files and photos. They are bundled in when the app is built,
// so adding or changing a recipe file updates the app without any code change.
import categoriesJson from '../categories.json';
import type { Recipe } from './types';
import { normalise, plain } from './format';
import { getPendingPhoto } from './prefs';

const recipeModules = import.meta.glob<Recipe>('../recipes/*.json', { eager: true, import: 'default' });
const imageModules = import.meta.glob<string>('../images/*', { eager: true, query: '?url', import: 'default' });

export const categories: string[] = categoriesJson;

const categoryIndex = (c: string) => {
  const i = categories.indexOf(c);
  return i === -1 ? categories.length : i;
};

export const recipes: Recipe[] = Object.values(recipeModules).sort(
  (a, b) => categoryIndex(a.category) - categoryIndex(b.category) || a.order - b.order || a.title.localeCompare(b.title),
);

const byId = new Map(recipes.map((r) => [r.id, r]));

export function getRecipe(id: string): Recipe | undefined {
  return byId.get(id);
}

export function photoUrl(r: Recipe): string | undefined {
  // A photo just added from this phone shows straight away, before the live app has rebuilt
  return getPendingPhoto(r.id) ?? (r.photo ? imageModules[`../${r.photo}`] : undefined);
}

export function ingredientCount(r: Recipe): number {
  return r.ingredients.reduce((n, g) => n + g.items.length, 0);
}

/** Everything a search can match: name, description, category and every ingredient. */
const searchText = new Map(
  recipes.map((r) => [
    r.id,
    normalise(
      plain(
        [r.title, r.tagline ?? '', r.blurb ?? '', r.category, ...r.ingredients.flatMap((g) => g.items), ...(r.kit ?? [])].join(' '),
      ),
    ),
  ]),
);

export function matches(r: Recipe, query: string): boolean {
  const words = normalise(query).split(/\s+/).filter(Boolean);
  const hay = searchText.get(r.id) ?? '';
  return words.every((w) => hay.includes(w));
}
