# Let's get this Roast a-cookin'! (notes for Claude)

A family recipe book as a phone app (a PWA). Live at https://jr-04.github.io/roast-a-cookin/. Every push to `main`
rebuilds and republishes it via `.github/workflows/deploy.yml`. The owner isn't a coder: explain things in plain
English, and when they need to decide something, show options (with mockups for anything visual).

## Editing recipes (the most common job)

- One file per recipe: `recipes/<id>.json`. Categories and their order: `categories.json`. Photos: `images/`.
  The format is in README.md and `src/types.ts`.
- **Run `npm run check` after any edit.** It must pass, or the publish stops (the live app keeps the old version).
- Never rename an existing `id`: favourites, ticks, notes and servings on people's phones are keyed by it.
  `shopping-list` and `photo-setup` are reserved.
- **Every method step includes the amounts of the ingredients it uses, in bold**, e.g. "Add the **4 minced garlic cloves**
  and **1 tbsp smoked paprika**". Scaling relies on it: only bold amounts in steps are scaled.
- Ingredient lines start with the amount in bold (`**200ml** double cream`), written as numbers (`1½`, `2–3`, `400g`,
  `1 x 400g tin`). Words like `A handful` or `to taste` stay as written.
- Don't bold things that look like amounts but mustn't scale, unless they contain words the app skips (times,
  temperatures, `cm`, `each`, `times`, `sides`, `grid`, `full`, `rounds`, `per bowl`).
- Times in step text become tap-to-start timers automatically.
- British spelling and words (coriander, chilli, yoghurt, spring onions, tomato purée, grill, frying pan, double cream,
  mince). Keep amounts as the source wrote them; the app converts units. Keep recipe titles as named.
- Always keep the source credit. Use `**bold**` and `*italic*` only, never HTML.
- A "Serves"/"Makes" fact with a single number counts servings one by one. A range ("4 to 6") scales in batches.
- **Every recipe has a `card`** (the recipe card table; format in README.md). When adding a recipe, write its card;
  when changing ingredients or steps, update the card to match. Card ingredients start with the same bold amount as
  the ingredients list (the check enforces this), every ingredient appears once, steps are short and lower-case, and
  consecutive steps are joined to keep it to about 6 columns.

## The app

Vite + plain TypeScript, with no framework and no server. `npm run dev` runs it, `npm run build` builds to `dist/`
(with `sw.js` for offline use), and `npm run prototype` builds a one-file copy for sharing as a Claude artifact.

- **Screens:** `src/home.ts`, `recipe.ts`, `cook.ts`, `shopping.ts`, `setup.ts`, switched by `main.ts` on the address
  (`#<recipe-id>`, `#shopping-list`, `#photo-setup`). The recipe card (`src/card.ts`) opens over the recipe page;
  its picture is made with the `html-to-image` package.
- **Amounts:** servings and the Metric/US switch are in `src/amounts.ts`.
- **Saved on the phone:** `src/prefs.ts` (favourites, notes, cooked history, ratings, units, servings, shopping list,
  photo key), `ticks.ts`, `timers.ts`. Keep all saving in these, so syncing between devices can be added later.
- **Photos from the phone:** `src/photo.ts` shrinks the picture, then `src/github.ts` saves `images/<id>.jpg` and the
  recipe's `photo` line as one commit, using a fine-grained GitHub key the owner pastes into `#photo-setup`.
- Look: cookbook style (Oswald + Source Serif 4, self-hosted), Terracotta colours, dark mode follows the phone. The
  tokens are at the top of `src/style.css`.
- Don't commit `dist/`, `dist-prototype/` or `node_modules/`.
