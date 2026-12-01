// Starts the app and switches between the home screen (no #) and recipe pages (#<recipe-id>).
// Only the Latin character set of each font is bundled: it covers English plus accents like é and ñ.
import '@fontsource/oswald/latin-500.css';
import '@fontsource/oswald/latin-600.css';
import '@fontsource/oswald/latin-700.css';
import '@fontsource/source-serif-4/latin-400.css';
import '@fontsource/source-serif-4/latin-400-italic.css';
import '@fontsource/source-serif-4/latin-600.css';
import '@fontsource/source-serif-4/latin-600-italic.css';
import './style.css';
import { homeState, renderHome } from './home';
import { renderRecipe } from './recipe';
import { renderShopping } from './shopping';
import { renderSetup } from './setup';
import { initTimers } from './timers';

const root = document.getElementById('app')!;
initTimers();
try {
  history.scrollRestoration = 'manual';
} catch {
  /* some embedded viewers don't allow this; scrolling still works */
}

let cleanup: () => void = () => {};
let current: 'home' | 'recipe' | null = null;

/** The recipe id in the address, if any. Accepts "#leek-potato-soup" and the older "#/r/leek-potato-soup". */
function recipeIdFromHash(): string | null {
  const m = location.hash.match(/^#(?:\/r\/)?([a-z0-9]+(?:-[a-z0-9]+)*)\/?$/);
  return m ? m[1] : null;
}

function route() {
  if (current === 'home') homeState.scrollY = window.scrollY;
  cleanup();

  const id = recipeIdFromHash();
  if (id === 'shopping-list' || id === 'photo-setup') {
    current = null;
    cleanup = id === 'shopping-list' ? renderShopping(root) : renderSetup(root);
    window.scrollTo(0, 0);
  } else if (id) {
    current = 'recipe';
    cleanup = renderRecipe(root, id);
    window.scrollTo(0, 0);
  } else {
    current = 'home';
    cleanup = renderHome(root);
    window.scrollTo(0, homeState.scrollY);
  }
}

window.addEventListener('hashchange', route);
route();

// Works offline and updates itself: the service worker keeps a copy of the app on the phone.
// (Not in the one-file prototype, where Claude's viewer doesn't allow it.)
if (import.meta.env.PROD && import.meta.env.MODE !== 'prototype' && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      /* offline copy unavailable; the app still works online */
    });
  });
}
