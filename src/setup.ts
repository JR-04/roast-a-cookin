// "Add photos from this phone": a one-time setup that gives this phone a key to the recipe book.
import { getRecipe } from './data';
import { BOOK, checkKey, GitHubError } from './github';
import { esc } from './format';
import { icons } from './icons';
import { getPhotoKey, setPhotoKey } from './prefs';

const NEW_KEY_URL = 'https://github.com/settings/personal-access-tokens/new';

// The recipe whose + led here, so the setup can lead back to it (forgotten if the app is reopened)
let cameFrom: string | null = null;

/** Opens the setup from a recipe's "Photo to come" +. */
export function openSetupFrom(recipeId: string): void {
  cameFrom = recipeId;
  location.hash = 'photo-setup';
}

export function renderSetup(root: HTMLElement): () => void {
  document.title = "Add photos from this phone · Roast a-cookin'";
  const from = cameFrom ? getRecipe(cameFrom) : undefined;
  cameFrom = null;
  const backHref = from ? `#${esc(from.id)}` : '#';
  const backLabel = from ? `Back to ${esc(from.title)}` : 'Back to all recipes';

  const draw = () => {
    const connected = !!getPhotoKey();
    root.innerHTML = `
      <div class="home setup">
        <header class="shop-top">
          <a class="back-small" href="${backHref}" aria-label="${backLabel}">${icons.back}</a>
          <div>
            <p class="eyebrow">For the book's owner</p>
            <h1 class="app-title">Add photos from this phone</h1>
          </div>
        </header>
        ${
          connected
            ? `<div class="box">
                <h3>This phone is set up</h3>
                <p>On any recipe, tap the <b>+</b> where it says <i>Photo to come</i>, or <b>Change photo</b> on a
                  recipe that already has a picture.</p>
              </div>
              ${from ? `<a class="btn primary setup-return" href="${backHref}">${icons.back}<span>${backLabel}</span></a>` : ''}
              <button type="button" class="btn danger" data-act="disconnect">Disconnect this phone</button>`
            : `<p class="blurb">Photos you add go straight into the recipe book, so everyone sees them. To allow that, this phone needs a key from your GitHub account. You only do this once on each phone.</p>
              <ol class="setup-steps">
                <li>Open <a href="${NEW_KEY_URL}" target="_blank" rel="noopener">GitHub's new key page</a> and sign in as <b>${esc(BOOK.owner)}</b>.</li>
                <li><b>Token name:</b> Roast a-cookin' photos. <b>Expiration:</b> choose <i>Custom</i> and pick a date about a year away. When it runs out, you'll make a new key and paste it here again.</li>
                <li><b>Repository access:</b> choose <i>Only select repositories</i>, then <b>${esc(BOOK.repo)}</b>.</li>
                <li><b>Permissions:</b> open <i>Repository permissions</i>, find <b>Contents</b> and set it to <b>Read and write</b>. Leave everything else as it is.</li>
                <li>Tap <b>Generate token</b>, copy the key it shows (it starts with <code>github_pat_</code>), and paste it here:</li>
              </ol>
              <form class="setup-form" autocomplete="off">
                <label class="sr-only" for="photo-key">Your GitHub key</label>
                <input id="photo-key" type="password" placeholder="github_pat_…" autocomplete="off" spellcheck="false">
                <button type="submit" class="btn primary">Connect</button>
              </form>
              <p class="setup-msg" role="status"></p>
              <p class="setup-small">The key only works for this recipe book, and only lets this phone add or change its files. It's kept on this phone and nowhere else. Anyone using this phone while it's unlocked could add photos, so keep it locked.</p>`
        }
      </div>`;
  };

  const onClick = (e: Event) => {
    if ((e.target as HTMLElement).closest('[data-act="disconnect"]')) {
      setPhotoKey(null);
      draw();
    }
  };
  const onSubmit = async (e: Event) => {
    e.preventDefault();
    const input = root.querySelector<HTMLInputElement>('#photo-key')!;
    const msg = root.querySelector<HTMLElement>('.setup-msg')!;
    const key = input.value.trim();
    if (!key) {
      msg.textContent = 'Paste the key first.';
      return;
    }
    msg.textContent = 'Checking the key…';
    try {
      await checkKey(key);
      setPhotoKey(key);
      draw();
    } catch (err) {
      msg.textContent = err instanceof GitHubError ? err.message : "That didn't work. Try again.";
    }
  };
  root.addEventListener('click', onClick);
  root.addEventListener('submit', onSubmit);
  draw();
  return () => {
    root.removeEventListener('click', onClick);
    root.removeEventListener('submit', onSubmit);
  };
}
