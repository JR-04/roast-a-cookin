# Let's get this Roast a-cookin'!

Our family recipe book as a phone app. Open it at **https://jr-04.github.io/roast-a-cookin/**, then use your browser's
*Add to Home Screen* (on iPhone: Share → Add to Home Screen) to install it. It works offline once it has been opened.

Everything personal (favourites, ticks, notes, ratings, the shopping list) is saved on each phone and nowhere else.
The recipes themselves live in this repository, which is public.

## Adding or changing a recipe

The easy way: ask Claude in a chat. Paste a link, a screenshot or your notes, and say which recipe to add or change.
Claude edits the files in `recipes/`, the app checks them, and the live app updates itself a minute or two later.

Each recipe is one file: `recipes/<id>.json`. The id is lower-case words joined by hyphens, and it must match the file
name (for example `recipes/leek-potato-soup.json` has `"id": "leek-potato-soup"`). Don't rename an existing id: people's
favourites, ticks and notes are saved against it. `shopping-list` and `photo-setup` are taken by the app's own screens.

```json
{
  "id": "creamy-garlic-chicken",
  "title": "Creamy Garlic Chicken",
  "category": "Weeknight Suppers",
  "order": 4,
  "tagline": "Spiced thighs in a parmesan cream sauce",
  "blurb": "A quick, cosy dinner of golden spiced chicken in a parmesan cream sauce.",
  "photo": "images/creamy-garlic-chicken.jpg",
  "facts": [
    { "label": "Serves", "value": "4" },
    { "label": "Cook", "value": "35 mins" }
  ],
  "ingredients": [
    { "group": "For the chicken", "items": ["**8** boneless chicken thighs", "**4 tbsp** olive oil"] }
  ],
  "sections": [
    {
      "heading": "Method",
      "steps": ["Mix the **8 boneless chicken thighs** with **4 tbsp olive oil**.", "Cook for **6–8 minutes** on each side."]
    }
  ],
  "credit": "Adapted from @cookingwithzainab"
}
```

| Field | Needed? | What it's for |
| --- | --- | --- |
| `id`, `title`, `category`, `order` | yes | `category` must be one of the names in `categories.json`. `order` sets the position within the category. |
| `ingredients` | yes | Groups, each with optional `group` (a sub-heading) and `items`. |
| `sections` | yes | Method sections, each with `heading`, optional `sublabel`, `steps`, and an optional `note` box (`title`, `text`). |
| `tagline`, `blurb` | no | A short line for the home screen, and a line or two under the title. |
| `facts` | no | Label/value pairs. A `Serves` or `Makes` fact gets the − / + servings buttons. |
| `photo`, `photoAlt` | no | `images/<file>.jpg` (or png/webp), and a description of the photo. Without a photo, "Photo to come" shows. |
| `timeline` | no | Label/text pairs shown in a dark box (e.g. Day 1 / Overnight / Day 2). |
| `kit` | no | A "You'll need" list. |
| `notes` | no | Boxes with `title` plus `text` (or a list of `items`). Add `"place": "after-ingredients"` to show one under the ingredients; otherwise it goes after the method. |
| `card` | no | The layout of the recipe card (see below). Without one, the recipe has no *Recipe card* button. |
| `credit` | no | Where the recipe came from. Keep it. |

A step can be plain text, or an object with `text` plus any of: `list` (a short bulleted list), `aside` (a muted
note), `ticks` (`{ "label": "Tick off:", "count": 4, "text": "…" }` tick boxes) or `stages`
(`[{ "value": "8 mins", "text": "at 240°C", "dark": false }]` boxes).

### The recipe card

The *Recipe card* button shows the whole recipe as one table: the ingredients down the left, and each step to the right
of the things it combines, with the last step at the far right. It follows the servings and units chosen on the recipe
page, and *Save / share picture* turns it into an image (always in the light colours).

The layout is written by hand in `card`. `steps` is the **last** step; its `from` lists what goes into it, which can be
ingredients (text) or earlier steps (more `{ "do", "from" }`). `before` and `after` are optional full-width rows.

```json
"card": {
  "before": ["Preheat the oven to 180°C"],
  "steps": { "do": "fold; bake 55 min", "from": [
    { "do": "mash until smooth", "from": [
      { "do": "mash", "from": ["**2** ripe bananas"] },
      { "do": "melt", "from": ["**90g** butter"] },
      "**1 tsp** vanilla extract"
    ] },
    { "do": "whisk", "from": ["**170g** plain flour", "**130g** sugar"] }
  ] },
  "after": ["Cool 10 min in the tin, then on a rack"]
}
```

- Ingredients on the card start with the same bold amount as in the ingredients list (the check makes sure they
  match). Every ingredient should appear once.
- Keep step text short and lower-case, like "whisk" or "simmer 10 min". Bold amounts in steps scale; times don't.
- Join steps that follow each other ("brown the beef, then add the onion") to keep the card narrow: about 6 columns at
  most. The check warns above 8.

### Writing rules

- Use `**bold**` for amounts and `*italic*` for asides. No HTML.
- **Every method step includes the amounts of the ingredients it uses, in bold**, e.g. "Add the **4 minced garlic
  cloves** and **1 tbsp smoked paprika**". The servings buttons rely on this to scale the method too.
- Start each ingredient with its amount in bold: `"**200ml** double cream"`. Write amounts as numbers (`1½`, `2–3`,
  `400g`, `1 x 400g tin`) so they can be scaled and converted. Words like `A handful` are left as they are.
- Times in steps (`15 minutes`, `2–3 hours`, `30 seconds`) automatically become tap-to-start timers.
- British spelling and words (coriander, chilli, yoghurt, spring onions, tomato purée, grill). Amounts stay as the source
  wrote them; the app's Metric / US switch converts them.
- Keep every recipe's credit.

## Photos

- **From your phone:** open a recipe and tap the **+** where it says *Photo to come* (or *Change photo* on one that
  already has a picture). The first time, the phone needs setting up: tapping + offers it, or use *Add photos from your
  phone* at the bottom of the home screen (it needs a key from GitHub; the screen walks you through it). The photo is
  shrunk on the phone and saved as `images/<id>.jpg`, and everyone sees it a couple of minutes later.
- **Any other way:** put the picture in `images/` (around 1600 pixels on the longest side keeps it quick to load) and set
  `"photo": "images/<file>.jpg"` in the recipe.

## Checking and publishing

- `npm run check` checks every recipe file and explains any problem in plain English. Publishing runs it first, so a
  broken file never reaches the live app (the previous version stays up until it's fixed).
- Every change to the `main` branch is published automatically by `.github/workflows/deploy.yml` to GitHub Pages.

## Working on the app itself

```
npm install
npm run dev        # http://localhost:5173
npm run build      # the finished app, in dist/
npm run prototype  # the whole app as one file in dist-prototype/, for sharing as a Claude artifact
```

The app is plain TypeScript built with Vite, with no server. The code is in `src/`:

- `main.ts` switches pages.
- `home.ts`, `recipe.ts`, `cook.ts`, `shopping.ts` and `setup.ts` are the screens. `card.ts` is the recipe card.
- `amounts.ts` handles servings and units.
- `timers.ts`, `ticks.ts` and `prefs.ts` handle what's saved on the phone.
- `github.ts` and `photo.ts` handle adding photos.
- `style.css` has the look.
