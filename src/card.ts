// The recipe card: the whole recipe as one table, with the ingredients down the left and each step to the
// right of the things it combines (like the cards on cookingforengineers.com). The layout is written by hand
// in each recipe file's "card" (see types.ts); this file draws it, follows the servings and units chosen on
// the recipe page, and turns it into a picture to save or share.
import { toBlob } from 'html-to-image';
import { adjustIngredient, adjustStep, chosenServings, currentView, multiplierLabel, servingsInfo, servingsText, type View } from './amounts';
import { esc, inline } from './format';
import { icons } from './icons';
import { showToast } from './toast';
import type { CardItem, CardStep, Recipe } from './types';

interface Cell {
  row: number;
  col: number;
  rows: number;
  cols: number;
  kind: 'ing' | 'step' | 'gap';
  text?: string;
}

/** How many columns of steps a box needs: 0 for an ingredient, 1 for a step on ingredients, and so on. */
const height = (item: CardItem): number => (typeof item === 'string' ? 0 : 1 + Math.max(...item.from.map(height)));

/**
 * Works out where every box goes. Ingredients sit in column 0, one per row. A step sits in the column just
 * after the tallest thing it combines and spans the rows of everything in it, so steps stay as close to
 * their ingredients as they can. Any space left before the next step along is an empty box.
 */
export function layoutCard(root: CardStep): { cells: Cell[]; rows: number; cols: number } {
  const cells: Cell[] = [];
  let row = 0;
  function place(item: CardItem, parentCol: number) {
    const start = row;
    const col = height(item);
    if (typeof item === 'string') {
      cells.push({ row, col: 0, rows: 1, cols: 1, kind: 'ing', text: item });
      row++;
    } else {
      for (const child of item.from) place(child, col);
      cells.push({ row: start, col, rows: row - start, cols: 1, kind: 'step', text: item.do });
    }
    const gap = parentCol - col - 1;
    if (gap > 0) cells.push({ row: start, col: col + 1, rows: row - start, cols: gap, kind: 'gap' });
  }
  const cols = height(root) + 1;
  place(root, cols);
  return { cells, rows: row, cols };
}

/** The card as HTML: a title line, the table, and the credit. */
export function cardSheetHtml(r: Recipe, view: View): string {
  const card = r.card!;
  const { cells, rows, cols } = layoutCard(card.steps);
  // Text sits in a <div> inside each cell: its max-width (in style.css) is what makes long names wrap
  const wide = (cls: string) => (t: string) =>
    `<tr><td class="${cls}" colspan="${cols}"><div>${inline(adjustStep(t, view))}</div></td></tr>`;
  const body: string[] = [];
  for (let i = 0; i < rows; i++) {
    const inRow = cells.filter((c) => c.row === i).sort((a, b) => a.col - b.col);
    body.push(
      `<tr>${inRow
        .map((c) => {
          const span = `${c.rows > 1 ? ` rowspan="${c.rows}"` : ''}${c.cols > 1 ? ` colspan="${c.cols}"` : ''}`;
          if (c.kind === 'gap') return `<td class="c-gap"${span}></td>`;
          const text = c.kind === 'ing' ? adjustIngredient(c.text!, view) : adjustStep(c.text!, view);
          return `<td class="c-${c.kind}"${span}><div>${inline(text)}</div></td>`;
        })
        .join('')}</tr>`,
    );
  }

  // "Serves 6", "Makes 18 rolls" or "Amounts ×2", as chosen on the recipe page
  const info = servingsInfo(r);
  let amounts = '';
  if (info) amounts = `${info.label} ${servingsText(info, chosenServings(r, info))}`;
  else if (view.factor !== 1) amounts = `Amounts ${multiplierLabel(view.factor)}`;
  const units = view.units === 'metric' ? 'Metric' : view.units === 'us' ? 'US units' : '';
  const meta = [amounts, units].filter(Boolean).join(' · ');

  return `<div class="card-sheet">
    <div class="card-top">
      <h2 class="card-title">${esc(r.title)}</h2>
      ${meta ? `<p class="card-meta">${esc(meta)}</p>` : ''}
    </div>
    <table class="card-table">
      <tbody>
        ${(card.before ?? []).map(wide('c-wide')).join('')}
        ${body.join('')}
        ${(card.after ?? []).map(wide('c-wide c-after')).join('')}
      </tbody>
    </table>
    <div class="card-foot">
      <span>${r.credit ? inline(r.credit) : ''}</span>
      <span class="card-brand">Roast a-cookin'</span>
    </div>
  </div>`;
}

// ---- the full-screen card ----------------------------------------------------------------------

export function openCard(r: Recipe): () => void {
  const app = document.getElementById('app')!;
  const opener = document.activeElement as HTMLElement | null;
  // Pictures can't be saved or shared from inside the Claude artifact prototype, so the button is left out there
  const canShare = import.meta.env.MODE !== 'prototype';
  const el = document.createElement('div');
  el.className = 'cardview';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  el.setAttribute('aria-label', `Recipe card: ${r.title}`);
  el.innerHTML = `
    <div class="cardview-head">
      <button type="button" class="cook-icon" data-act="close" aria-label="Close the recipe card">${icons.close}</button>
      <p class="cardview-label">Recipe card</p>
      ${canShare ? `<button type="button" class="cardview-share" data-act="share" disabled>${icons.share}<span>Getting picture ready…</span></button>` : ''}
    </div>
    <div class="cardview-body">${cardSheetHtml(r, currentView(r))}</div>
    <p class="cardview-hint" hidden>Turn your phone sideways, or scroll the card, to see all of it.</p>`;
  document.body.appendChild(el);
  app.inert = true;
  document.documentElement.classList.add('lock');

  const body = el.querySelector<HTMLElement>('.cardview-body')!;
  const hint = el.querySelector<HTMLElement>('.cardview-hint')!;
  const share = el.querySelector<HTMLButtonElement>('[data-act="share"]');
  const fitHint = () => {
    hint.hidden = body.scrollWidth <= body.clientWidth + 2;
  };
  fitHint();
  window.addEventListener('resize', fitHint);

  // Make the picture as soon as the card opens, so tapping Share can open the share menu straight away
  // (phones only allow that right after a tap, not after a long wait).
  let picture: Blob | null = null;
  let closed = false;
  const ready = canShare ? makePicture(r).then((b) => {
    picture = b;
    if (share && !closed) {
      share.disabled = false;
      share.querySelector('span')!.textContent = 'Save / share picture';
    }
    return b;
  }).catch(() => {
    if (share && !closed) {
      share.disabled = false;
      share.querySelector('span')!.textContent = 'Try making the picture again';
    }
    return null;
  }) : Promise.resolve(null);

  async function sharePicture() {
    const blob = picture ?? (await ready) ?? (await makePicture(r).catch(() => null));
    if (!blob) {
      showToast("Sorry, the picture couldn't be made. Try closing the card and opening it again.");
      return;
    }
    picture = blob;
    const name = `${r.id}-recipe-card.png`;
    const file = new File([blob], name, { type: 'image/png' });
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: `${r.title} recipe card` });
      } catch (e) {
        if ((e as Error).name !== 'AbortError') showToast("The share menu didn't open. Try again.");
      }
      return;
    }
    // Computers: download the picture instead
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
    showToast('Picture saved to your downloads');
  }

  el.addEventListener('click', (e) => {
    const act = (e.target as HTMLElement).closest<HTMLElement>('[data-act]')?.dataset.act;
    if (act === 'close') cleanup();
    else if (act === 'share') void sharePicture();
  });
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') cleanup();
  };
  document.addEventListener('keydown', onKey);

  function cleanup() {
    if (closed) return;
    closed = true;
    document.removeEventListener('keydown', onKey);
    window.removeEventListener('resize', fitHint);
    el.remove();
    app.inert = false;
    document.documentElement.classList.remove('lock');
    opener?.focus?.();
  }

  el.querySelector<HTMLElement>('[data-act="close"]')!.focus();
  return cleanup;
}

/**
 * Draws the card into a PNG picture. It always uses the light colours, so it looks the same however it's
 * shared or printed. The card is copied into an off-screen holder at its full width, so nothing is cut off.
 */
async function makePicture(r: Recipe): Promise<Blob> {
  const holder = document.createElement('div');
  holder.className = 'card-offscreen';
  holder.innerHTML = cardSheetHtml(r, currentView(r));
  document.body.appendChild(holder);
  const sheet = holder.querySelector<HTMLElement>('.card-sheet')!;
  sheet.classList.add('card-print');
  try {
    await document.fonts?.ready;
    const options = { pixelRatio: 2, backgroundColor: '#fffaf4' };
    // Safari sometimes leaves the fonts out of the first picture it makes, so make it twice
    await toBlob(sheet, options).catch(() => null);
    const blob = await toBlob(sheet, options);
    if (!blob) throw new Error('No picture');
    return blob;
  } finally {
    holder.remove();
  }
}
