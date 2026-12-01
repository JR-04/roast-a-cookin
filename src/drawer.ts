// The pull-up ingredients drawer on phones. It peeks at the bottom of the screen whenever the
// ingredients list on the page is out of view, and slides up (tap or drag) to show it.
import { icons } from './icons';

type State = 'hidden' | 'peek' | 'open';

interface DrawerOptions {
  host: HTMLElement; // where the drawer is added
  page: HTMLElement; // the recipe, made inert (unreachable) while the drawer is open
  watch: HTMLElement; // the ingredients section on the page
  html: string; // the ingredients, already rendered
  count: number;
}

export function setupDrawer({ host, page, watch, html, count }: DrawerOptions): () => void {
  const wrap = document.createElement('div');
  wrap.className = 'drawer';
  wrap.innerHTML = `
    <div class="drawer-backdrop"></div>
    <div class="drawer-sheet">
      <button type="button" class="drawer-bar" aria-expanded="false" aria-controls="drawer-body">
        <span class="grip" aria-hidden="true"></span>
        <span class="drawer-label">Ingredients</span>
        <span class="drawer-count">${count} item${count === 1 ? '' : 's'}</span>
        <span class="drawer-chev">${icons.chevronUp}</span>
      </button>
      <div class="drawer-body" id="drawer-body" role="region" aria-label="Ingredients">${html}</div>
    </div>`;
  host.appendChild(wrap);

  const sheet = wrap.querySelector<HTMLElement>('.drawer-sheet')!;
  const bar = wrap.querySelector<HTMLButtonElement>('.drawer-bar')!;
  const backdrop = wrap.querySelector<HTMLElement>('.drawer-backdrop')!;

  let ingredientsInView = false;
  let state: State = 'hidden';

  const set = (next: State) => {
    state = next;
    wrap.dataset.state = next;
    const open = next === 'open';
    bar.setAttribute('aria-expanded', String(open));
    bar.setAttribute('aria-label', open ? 'Hide ingredients' : `Show ingredients, ${count} items`);
    bar.tabIndex = next === 'hidden' ? -1 : 0;
    page.inert = open;
    document.documentElement.classList.toggle('lock', open);
  };
  const close = () => set(ingredientsInView ? 'hidden' : 'peek');
  set('hidden');

  // Show the peeking bar only while the page's own ingredients list is off screen.
  // The margins ignore the strips under the top title bar and the drawer bar itself.
  const observer = new IntersectionObserver(
    ([entry]) => {
      ingredientsInView = entry.isIntersecting;
      if (state !== 'open') close();
    },
    { rootMargin: '-72px 0px -96px 0px' },
  );
  observer.observe(watch);

  // Drag the bar up or down; a plain tap toggles
  let drag: { y0: number; base: number; dy: number; moved: boolean } | null = null;
  let ignoreClick = false;
  const peekOffset = () => sheet.offsetHeight - bar.offsetHeight;

  bar.addEventListener('pointerdown', (e) => {
    if (e.button > 0) return;
    drag = { y0: e.clientY, base: state === 'open' ? 0 : peekOffset(), dy: 0, moved: false };
  });
  bar.addEventListener('pointermove', (e) => {
    if (!drag) return;
    drag.dy = e.clientY - drag.y0;
    if (!drag.moved) {
      if (Math.abs(drag.dy) < 6) return;
      drag.moved = true;
      bar.setPointerCapture(e.pointerId);
      wrap.classList.add('dragging');
    }
    const y = Math.min(Math.max(drag.base + drag.dy, 0), peekOffset());
    sheet.style.transform = `translateY(${y}px)`;
  });
  const endDrag = () => {
    if (!drag) return;
    const d = drag;
    drag = null;
    if (!d.moved) return;
    ignoreClick = true;
    wrap.classList.remove('dragging');
    sheet.style.transform = '';
    if (d.dy < -40) set('open');
    else if (d.dy > 40) close();
    else set(state);
  };
  bar.addEventListener('pointerup', endDrag);
  bar.addEventListener('pointercancel', endDrag);
  bar.addEventListener('click', () => {
    if (ignoreClick) {
      ignoreClick = false;
      return;
    }
    if (state === 'open') close();
    else set('open');
  });

  backdrop.addEventListener('click', close);
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && state === 'open') {
      close();
      bar.focus();
    }
  };
  document.addEventListener('keydown', onKey);

  // On wide screens the ingredients sit in a side column instead, so make sure the drawer is shut
  const wide = window.matchMedia('(min-width: 900px)');
  const onWide = () => {
    if (wide.matches && state === 'open') close();
  };
  wide.addEventListener('change', onWide);

  return () => {
    observer.disconnect();
    document.removeEventListener('keydown', onKey);
    wide.removeEventListener('change', onWide);
    page.inert = false;
    document.documentElement.classList.remove('lock');
    wrap.remove();
  };
}
