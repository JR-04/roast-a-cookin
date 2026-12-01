// A short message that pops up at the bottom of the screen, e.g. "19 items added · View list".
import { esc } from './format';

let current: HTMLElement | null = null;
let timer: number | undefined;

export function showToast(message: string, link?: { label: string; href: string }): void {
  current?.remove();
  window.clearTimeout(timer);
  const el = document.createElement('div');
  el.className = 'toast';
  el.setAttribute('role', 'status');
  el.innerHTML = `<span>${esc(message)}</span>${link ? `<a href="${esc(link.href)}">${esc(link.label)}</a>` : ''}`;
  document.body.appendChild(el);
  current = el;
  requestAnimationFrame(() => el.classList.add('show'));
  timer = window.setTimeout(() => {
    el.classList.remove('show');
    window.setTimeout(() => el.remove(), 300);
    if (current === el) current = null;
  }, 4500);
}
