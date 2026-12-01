// Adding a photo to a recipe from the phone: take or choose a picture, shrink it, check it,
// then save it into the recipe book on GitHub so everyone sees it once the app has rebuilt.
import { addPhotoToBook, GitHubError } from './github';
import { esc } from './format';
import { icons } from './icons';
import { getPhotoKey, setPendingPhoto } from './prefs';
import { openSetupFrom } from './setup';
import { showToast } from './toast';
import type { Recipe } from './types';

const MAX_SIDE = 1600; // pixels along the longest side: sharp on any phone, small to download
const QUALITY = 0.82;

/** Shrinks a photo from the camera (often 4–12 MB) to a sensible JPEG, turned the right way up. */
export async function shrinkPhoto(file: Blob): Promise<{ dataUrl: string; base64: string; kb: number }> {
  let bitmap: ImageBitmap | HTMLImageElement;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    // Older phones: fall back to loading it as a normal picture
    bitmap = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("That file doesn't look like a photo."));
      img.src = URL.createObjectURL(file);
    });
  }
  const w = 'naturalWidth' in bitmap ? bitmap.naturalWidth : bitmap.width;
  const h = 'naturalHeight' in bitmap ? bitmap.naturalHeight : bitmap.height;
  const scale = Math.min(1, MAX_SIDE / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const dataUrl = canvas.toDataURL('image/jpeg', QUALITY);
  const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
  return { dataUrl, base64, kb: Math.round((base64.length * 3) / 4 / 1024) };
}

/** Opens the phone's camera / photo picker, then shows the photo for a final check. */
export function choosePhoto(r: Recipe, onAdded: () => void): void {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/*';
  input.addEventListener('change', () => {
    const file = input.files?.[0];
    if (file) void offerPhoto(r, file, onAdded);
  });
  input.click();
}

/** Tapping + on a phone that isn't set up: explains why, and offers the one-time setup. */
export function explainPhotoSetup(r: Recipe): void {
  const opener = document.activeElement as HTMLElement | null;
  const el = document.createElement('div');
  el.className = 'sheet-wrap';
  el.innerHTML = `
    <div class="sheet" role="dialog" aria-modal="true" aria-labelledby="photo-h">
      <h2 id="photo-h" class="sheet-title">Add a photo to ${esc(r.title)}</h2>
      <p class="sheet-note">Photos go straight into the recipe book for everyone, so they can only be added from a phone
        that's been set up by the book's owner. It's a one-time setup and takes about two minutes.</p>
      <div class="sheet-actions">
        <button type="button" class="btn" data-act="cancel">Not now</button>
        <button type="button" class="btn primary" data-act="setup">Set up this phone</button>
      </div>
    </div>`;
  document.body.appendChild(el);
  document.documentElement.classList.add('lock');
  el.querySelector<HTMLElement>('[data-act="setup"]')!.focus();

  const close = () => {
    window.removeEventListener('hashchange', close);
    el.remove();
    document.documentElement.classList.remove('lock');
  };
  window.addEventListener('hashchange', close);
  el.addEventListener('click', (e) => {
    const act = (e.target as HTMLElement).closest<HTMLElement>('[data-act]')?.dataset.act;
    if (act === 'setup') {
      openSetupFrom(r.id); // closes this as the page changes
    } else if (act === 'cancel' || e.target === el) {
      close();
      opener?.focus?.();
    }
  });
  el.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      close();
      opener?.focus?.();
    }
  });
}

/** Shrinks a chosen photo and asks "Add this photo?" */
export async function offerPhoto(r: Recipe, file: Blob, onAdded: () => void): Promise<void> {
  try {
    const photo = await shrinkPhoto(file);
    confirmPhoto(r, photo, onAdded);
  } catch (e) {
    showToast(e instanceof Error ? e.message : "That photo couldn't be opened.");
  }
}

function confirmPhoto(r: Recipe, photo: { dataUrl: string; base64: string }, onAdded: () => void) {
  const opener = document.activeElement as HTMLElement | null;
  const el = document.createElement('div');
  el.className = 'sheet-wrap';
  el.innerHTML = `
    <div class="sheet" role="dialog" aria-modal="true" aria-labelledby="photo-h">
      <h2 id="photo-h" class="sheet-title">Add this photo to ${esc(r.title)}?</h2>
      <img class="sheet-photo" src="${photo.dataUrl}" alt="The photo you chose">
      <p class="sheet-note">It goes into the recipe book for everyone, and replaces any photo already there.</p>
      <p class="sheet-error" role="alert" hidden></p>
      <div class="sheet-actions">
        <button type="button" class="btn" data-act="cancel">Cancel</button>
        <button type="button" class="btn primary" data-act="add">${icons.camera}<span>Add to the book</span></button>
      </div>
    </div>`;
  document.body.appendChild(el);
  document.documentElement.classList.add('lock');
  const add = el.querySelector<HTMLButtonElement>('[data-act="add"]')!;
  const error = el.querySelector<HTMLElement>('.sheet-error')!;
  add.focus();

  const close = () => {
    window.removeEventListener('hashchange', onLeave);
    el.remove();
    document.documentElement.classList.remove('lock');
    opener?.focus?.();
  };
  // Going to another page (e.g. the phone's back gesture) closes this, unless a photo is being sent
  const onLeave = () => {
    if (!add.disabled) close();
  };
  window.addEventListener('hashchange', onLeave);

  el.addEventListener('click', async (e) => {
    const act = (e.target as HTMLElement).closest<HTMLElement>('[data-act]')?.dataset.act;
    if (act === 'cancel' || e.target === el) {
      if (!add.disabled) close();
      return;
    }
    if (act !== 'add') return;
    const key = getPhotoKey();
    if (!key) {
      error.hidden = false;
      error.textContent = "This phone isn't set up to add photos yet.";
      return;
    }
    add.disabled = true;
    add.querySelector('span')!.textContent = 'Adding…';
    error.hidden = true;
    try {
      await addPhotoToBook(key, r.id, r.title, photo.base64);
      setPendingPhoto(r.id, photo.dataUrl);
      close();
      onAdded();
      showToast('Photo added. Everyone will see it in a couple of minutes.');
    } catch (err) {
      add.disabled = false;
      add.querySelector('span')!.textContent = 'Try again';
      error.hidden = false;
      error.textContent = err instanceof GitHubError ? err.message : 'Something went wrong. Try again.';
    }
  });
  el.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !add.disabled) close();
  });
}
