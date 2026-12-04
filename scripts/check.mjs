// Checks every recipe file before the app is built, so a broken edit can't reach the live app.
// Run with: npm run check   (it also runs automatically as part of npm run build)
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const errors = [];
const warnings = [];

function readJson(rel) {
  try {
    return JSON.parse(readFileSync(join(root, rel), 'utf8'));
  } catch (e) {
    errors.push(`${rel}: is not valid JSON (${e.message}). Look for a missing comma, quote or bracket.`);
    return undefined;
  }
}

// ---- small helpers -------------------------------------------------------
const isStr = (v) => typeof v === 'string' && v.trim().length > 0;
const isArr = (v) => Array.isArray(v) && v.length > 0;

function checkKeys(where, obj, allowed) {
  for (const k of Object.keys(obj)) {
    if (!allowed.includes(k)) errors.push(`${where}: unknown field "${k}". Allowed fields: ${allowed.join(', ')}.`);
  }
}

function checkText(where, v, { required = true } = {}) {
  if (v === undefined && !required) return;
  if (!isStr(v)) {
    errors.push(`${where}: should be some text.`);
    return;
  }
  if ((v.match(/\*\*/g) || []).length % 2 !== 0) {
    errors.push(`${where}: has an unmatched "**" (bold markers must come in pairs): ${v}`);
  }
  if (/<[a-z/!]/i.test(v)) {
    errors.push(`${where}: contains HTML ("<"). Use **bold** and *italic* instead.`);
  }
}

function checkTextList(where, v, { required = true } = {}) {
  if (v === undefined && !required) return;
  if (!isArr(v)) {
    errors.push(`${where}: should be a list with at least one item.`);
    return;
  }
  v.forEach((s, i) => checkText(`${where} item ${i + 1}`, s));
}

function checkTextOrList(where, v) {
  if (Array.isArray(v)) checkTextList(where, v);
  else checkText(where, v);
}

function checkObject(where, v) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) {
    errors.push(`${where}: should be an object ({ ... }).`);
    return false;
  }
  return true;
}

// ---- categories ----------------------------------------------------------
const categories = readJson('categories.json');
if (categories !== undefined) {
  if (!isArr(categories) || !categories.every(isStr)) {
    errors.push('categories.json: should be a list of category names, e.g. ["Soups", "Bakery"].');
  } else if (new Set(categories).size !== categories.length) {
    errors.push('categories.json: a category name appears twice.');
  }
}

// ---- recipes -------------------------------------------------------------
const recipeFiles = readdirSync(join(root, 'recipes')).filter((f) => f.endsWith('.json'));
if (recipeFiles.length === 0) errors.push('recipes/: there are no recipe files.');

const seenIds = new Map();
const usedImages = new Set();

for (const file of recipeFiles) {
  const rel = `recipes/${file}`;
  const r = readJson(rel);
  if (r === undefined || !checkObject(rel, r)) continue;

  checkKeys(rel, r, [
    'id', 'title', 'category', 'order', 'tagline', 'blurb', 'facts', 'photo', 'photoAlt',
    'timeline', 'ingredients', 'kit', 'notes', 'sections', 'card', 'credit',
  ]);

  // id must match the file name, so links and saved favourites stay stable
  const expectedId = basename(file, '.json');
  if (!isStr(r.id) || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(r.id)) {
    errors.push(`${rel}: "id" should be lower-case words joined by hyphens, e.g. "leek-potato-soup".`);
  } else if (r.id === 'shopping-list' || r.id === 'photo-setup') {
    errors.push(`${rel}: "${r.id}" is the address of one of the app's own screens. Pick another id (and file name).`);
  } else if (r.id !== expectedId) {
    errors.push(`${rel}: "id" is "${r.id}" but the file is called ${file}. They must match.`);
  } else if (seenIds.has(r.id)) {
    errors.push(`${rel}: id "${r.id}" is already used by ${seenIds.get(r.id)}.`);
  } else {
    seenIds.set(r.id, rel);
  }

  checkText(`${rel} "title"`, r.title);
  checkText(`${rel} "tagline"`, r.tagline, { required: false });
  checkText(`${rel} "blurb"`, r.blurb, { required: false });
  checkText(`${rel} "credit"`, r.credit, { required: false });
  checkText(`${rel} "photoAlt"`, r.photoAlt, { required: false });

  if (!isStr(r.category)) errors.push(`${rel}: "category" is missing.`);
  else if (Array.isArray(categories) && !categories.includes(r.category)) {
    errors.push(`${rel}: category "${r.category}" isn't in categories.json. Add it there, or fix the spelling.`);
  }

  if (typeof r.order !== 'number' || !Number.isFinite(r.order)) {
    errors.push(`${rel}: "order" should be a number (it sets where the recipe appears in its category).`);
  }

  if (r.photo !== undefined) {
    if (!isStr(r.photo) || !/^images\/[^/]+\.(jpe?g|png|webp|avif)$/i.test(r.photo)) {
      errors.push(`${rel}: "photo" should look like "images/my-photo.jpg" (jpg, png, webp or avif).`);
    } else if (!existsSync(join(root, r.photo))) {
      errors.push(`${rel}: photo ${r.photo} doesn't exist. Add the file to the images folder, or fix the name.`);
    } else {
      usedImages.add(basename(r.photo));
    }
  }

  if (r.facts !== undefined) {
    if (!Array.isArray(r.facts)) errors.push(`${rel}: "facts" should be a list.`);
    else r.facts.forEach((f, i) => {
      const w = `${rel} fact ${i + 1}`;
      if (!checkObject(w, f)) return;
      checkKeys(w, f, ['label', 'value']);
      checkText(`${w} "label"`, f.label);
      checkText(`${w} "value"`, f.value);
    });
  }

  if (r.timeline !== undefined) {
    if (!isArr(r.timeline)) errors.push(`${rel}: "timeline" should be a list.`);
    else r.timeline.forEach((t, i) => {
      const w = `${rel} timeline ${i + 1}`;
      if (!checkObject(w, t)) return;
      checkKeys(w, t, ['label', 'text']);
      checkText(`${w} "label"`, t.label);
      checkText(`${w} "text"`, t.text);
    });
  }

  if (!isArr(r.ingredients)) {
    errors.push(`${rel}: "ingredients" should be a list of groups, each with "items".`);
  } else r.ingredients.forEach((g, i) => {
    const w = `${rel} ingredient group ${i + 1}`;
    if (!checkObject(w, g)) return;
    checkKeys(w, g, ['group', 'items']);
    checkText(`${w} "group"`, g.group, { required: false });
    checkTextList(`${w} "items"`, g.items);
  });

  checkTextList(`${rel} "kit"`, r.kit, { required: false });

  if (r.notes !== undefined) {
    if (!isArr(r.notes)) errors.push(`${rel}: "notes" should be a list.`);
    else r.notes.forEach((n, i) => {
      const w = `${rel} note ${i + 1}`;
      if (!checkObject(w, n)) return;
      checkKeys(w, n, ['title', 'sublabel', 'text', 'items', 'place']);
      checkText(`${w} "title"`, n.title);
      checkText(`${w} "sublabel"`, n.sublabel, { required: false });
      if (n.text === undefined && n.items === undefined) errors.push(`${w}: needs "text" or "items".`);
      if (n.text !== undefined) checkTextOrList(`${w} "text"`, n.text);
      checkTextList(`${w} "items"`, n.items, { required: false });
      if (n.place !== undefined && !['after-ingredients', 'after-method'].includes(n.place)) {
        errors.push(`${w}: "place" should be "after-ingredients" or "after-method".`);
      }
    });
  }

  if (!isArr(r.sections)) {
    errors.push(`${rel}: "sections" should be a list of method sections, each with "heading" and "steps".`);
  } else r.sections.forEach((s, i) => {
    const w = `${rel} section ${i + 1}`;
    if (!checkObject(w, s)) return;
    checkKeys(w, s, ['heading', 'sublabel', 'steps', 'note']);
    checkText(`${w} "heading"`, s.heading);
    checkText(`${w} "sublabel"`, s.sublabel, { required: false });
    if (s.note !== undefined && checkObject(`${w} "note"`, s.note)) {
      checkKeys(`${w} "note"`, s.note, ['title', 'text']);
      checkText(`${w} note "title"`, s.note.title);
      checkTextOrList(`${w} note "text"`, s.note.text);
    }
    if (!isArr(s.steps)) {
      errors.push(`${w}: "steps" should be a list with at least one step.`);
      return;
    }
    s.steps.forEach((step, j) => {
      const ws = `${w} step ${j + 1}`;
      if (typeof step === 'string') return checkText(ws, step);
      if (!checkObject(ws, step)) return;
      checkKeys(ws, step, ['text', 'list', 'aside', 'ticks', 'stages']);
      checkText(`${ws} "text"`, step.text);
      checkTextList(`${ws} "list"`, step.list, { required: false });
      checkText(`${ws} "aside"`, step.aside, { required: false });
      if (step.ticks !== undefined && checkObject(`${ws} "ticks"`, step.ticks)) {
        checkKeys(`${ws} "ticks"`, step.ticks, ['label', 'count', 'text']);
        checkText(`${ws} ticks "label"`, step.ticks.label, { required: false });
        checkText(`${ws} ticks "text"`, step.ticks.text, { required: false });
        const c = step.ticks.count;
        if (!Number.isInteger(c) || c < 1 || c > 20) errors.push(`${ws}: ticks "count" should be a whole number from 1 to 20.`);
      }
      if (step.stages !== undefined) {
        if (!isArr(step.stages)) errors.push(`${ws}: "stages" should be a list.`);
        else step.stages.forEach((st, k) => {
          const wst = `${ws} stage ${k + 1}`;
          if (!checkObject(wst, st)) return;
          checkKeys(wst, st, ['value', 'text', 'dark']);
          checkText(`${wst} "value"`, st.value);
          checkText(`${wst} "text"`, st.text);
          if (st.dark !== undefined && typeof st.dark !== 'boolean') errors.push(`${wst}: "dark" should be true or false.`);
        });
      }
    });
  });

  if (r.card !== undefined) checkCard(rel, r);
}

// ---- recipe cards --------------------------------------------------------
// A card is a tree: the last step holds the steps before it, down to the ingredients on the left.
// (function declarations, because the recipe loop above calls them before this point in the file)
function firstBold(s) {
  return s.match(/^\s*\*\*(.+?)\*\*/)?.[1].trim().toLowerCase();
}

function checkCard(rel, r) {
  const w = `${rel} "card"`;
  if (!checkObject(w, r.card)) return;
  checkKeys(w, r.card, ['before', 'steps', 'after']);
  checkTextList(`${w} "before"`, r.card.before, { required: false });
  checkTextList(`${w} "after"`, r.card.after, { required: false });

  // Amounts written on the card must be amounts from the ingredients list, so the two can't drift apart.
  const amounts = new Set();
  if (Array.isArray(r.ingredients)) {
    for (const g of r.ingredients) {
      for (const i of g?.items ?? []) {
        if (typeof i === 'string') for (const m of i.matchAll(/\*\*(.+?)\*\*/g)) amounts.add(m[1].trim().toLowerCase());
      }
    }
  }
  let ingredientsOnCard = 0;

  // Returns how many columns of steps this box needs (0 for an ingredient)
  function walk(item, where) {
    if (typeof item === 'string') {
      checkText(where, item);
      ingredientsOnCard++;
      const a = firstBold(item);
      if (a && !amounts.has(a)) {
        errors.push(`${where}: the amount "${a}" isn't in this recipe's ingredients. Make the card match the ingredients list.`);
      }
      return 0;
    }
    if (!checkObject(where, item)) return 0;
    checkKeys(where, item, ['do', 'from']);
    checkText(`${where} "do"`, item.do);
    if (!isArr(item.from)) {
      errors.push(`${where}: "from" should list the ingredients or steps that go into "${item.do ?? 'this step'}".`);
      return 1;
    }
    return 1 + Math.max(...item.from.map((x, i) => walk(x, `${where} › ${i + 1}`)));
  }

  if (r.card.steps === undefined || Array.isArray(r.card.steps)) {
    errors.push(`${w}: needs "steps": the last step, e.g. { "do": "bake 55 min", "from": [ … ] }.`);
    return;
  }
  const columns = walk(r.card.steps, `${w} steps`);
  if (columns > 8) warnings.push(`${w} is ${columns} steps wide, which is hard to read on a phone. Try joining some steps.`);
  if (ingredientsOnCard === 0) errors.push(`${w}: has no ingredients.`);
}

// ---- images nobody uses (just a heads-up) ---------------------------------
if (existsSync(join(root, 'images'))) {
  for (const img of readdirSync(join(root, 'images'))) {
    if (!usedImages.has(img) && !img.startsWith('.')) warnings.push(`images/${img} isn't used by any recipe.`);
  }
}

// ---- report --------------------------------------------------------------
for (const w of warnings) console.log(`Note: ${w}`);
if (errors.length) {
  console.error(`\n✗ Found ${errors.length} problem${errors.length === 1 ? '' : 's'} in the recipe files:\n`);
  for (const e of errors) console.error(`  • ${e}`);
  console.error('\nThe app was not built. Fix the problems above and try again.\n');
  process.exit(1);
}
console.log(`✓ ${recipeFiles.length} recipes and ${Array.isArray(categories) ? categories.length : 0} categories look good.`);
