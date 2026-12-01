// Kitchen timers. Tap a time in a recipe to start one. Running timers sit in a bar pinned to the
// top of the screen on every page, survive closing the app, and beep and flash when they finish.
import { getRecipe } from './data';
import { esc } from './format';
import { icons } from './icons';
import { loadJson, saveJson } from './store';
import { shortDuration } from './timetext';

interface Timer {
  id: string;
  recipeId: string;
  step: number;
  total: number; // seconds it was set for
  endsAt: number | null; // when it finishes (null while paused)
  left: number; // milliseconds left while paused
  done: boolean;
}

const KEY = 'roast:timers';
let timers: Timer[] = loadJson<Timer[]>(KEY, []).filter((t) => t && t.id);
let bar: HTMLElement;
let announcer: HTMLElement;
let ticking: number | undefined;
let audio: AudioContext | undefined;
let lastBeep = 0;
let ringingSince = 0;

const save = () => saveJson(KEY, timers);
const remaining = (t: Timer) => (t.done ? 0 : t.endsAt ? Math.max(0, t.endsAt - Date.now()) : t.left);

function clock(ms: number): string {
  const s = Math.ceil(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
}

function nameOf(t: Timer): string {
  const title = getRecipe(t.recipeId)?.title ?? '';
  return t.step ? `Step ${t.step} · ${title}` : title;
}

// ---- sound -----------------------------------------------------------------
// Phones only allow sound after a tap, so the sound is switched on by the tap that starts a timer.
function unlockAudio() {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!audio && Ctx) audio = new Ctx();
    if (audio?.state === 'suspended') void audio.resume();
  } catch {
    /* no sound available; the bar still flashes */
  }
}

function beep() {
  if (!audio) return;
  let t = audio.currentTime + 0.02;
  for (let i = 0; i < 3; i++) {
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.frequency.value = 880;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.5, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    osc.connect(gain).connect(audio.destination);
    osc.start(t);
    osc.stop(t + 0.22);
    t += 0.3;
  }
  navigator.vibrate?.([200, 100, 200, 100, 200]);
}

// ---- the bar -----------------------------------------------------------------
function render() {
  bar.innerHTML = timers
    .map((t) => {
      const paused = !t.done && t.endsAt === null;
      return `<div class="timer${t.done ? ' done' : ''}${paused ? ' paused' : ''}" data-id="${t.id}">
        <button type="button" class="timer-info" data-act="open" aria-label="Go to ${esc(nameOf(t))}">
          <span class="timer-label">${esc(nameOf(t))}</span>
          <span class="timer-time">${t.done ? 'Time’s up' : clock(remaining(t))}</span>
        </button>
        <button type="button" class="timer-btn" data-act="add">+1 min</button>
        ${t.done ? '' : `<button type="button" class="timer-btn icon-only" data-act="pause" aria-label="${paused ? 'Resume' : 'Pause'} timer">${paused ? icons.play : icons.pause}</button>`}
        <button type="button" class="timer-btn icon-only" data-act="stop" aria-label="${t.done ? 'Stop' : 'Cancel'} timer">${icons.close}</button>
      </div>`;
    })
    .join('');
  document.documentElement.classList.toggle('has-timers', timers.length > 0);
  if (timers.length) startTicking();
}

function tick() {
  const now = Date.now();
  let finished: Timer | undefined;
  for (const t of timers) {
    if (!t.done && t.endsAt !== null && t.endsAt <= now) {
      t.done = true;
      finished = t;
    }
  }
  if (finished) {
    save();
    render();
    announcer.textContent = `Time's up: ${nameOf(finished)}`;
    ringingSince = now;
  }
  // Ring every 2 seconds for up to 2 minutes, until the finished timer is stopped
  if (timers.some((t) => t.done) && now - ringingSince < 120_000 && now - lastBeep > 2000) {
    lastBeep = now;
    beep();
  }
  bar.querySelectorAll<HTMLElement>('.timer').forEach((row) => {
    const t = timers.find((x) => x.id === row.dataset.id);
    const time = row.querySelector('.timer-time');
    if (t && !t.done && time) time.textContent = clock(remaining(t));
  });
  if (!timers.length) stopTicking();
}

function startTicking() {
  if (ticking === undefined) ticking = window.setInterval(tick, 250);
}
function stopTicking() {
  if (ticking !== undefined) window.clearInterval(ticking);
  ticking = undefined;
}

export function startTimer(recipeId: string, step: number, secs: number): void {
  unlockAudio();
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  timers.push({ id, recipeId, step, total: secs, endsAt: Date.now() + secs * 1000, left: secs * 1000, done: false });
  save();
  render();
  announcer.textContent = `${shortDuration(secs)} timer started for ${nameOf(timers[timers.length - 1])}`;
}

function act(id: string, action: string) {
  const t = timers.find((x) => x.id === id);
  if (!t) return;
  unlockAudio();
  if (action === 'stop') {
    timers = timers.filter((x) => x !== t);
  } else if (action === 'add') {
    if (t.done) {
      t.done = false;
      t.endsAt = Date.now() + 60_000;
    } else if (t.endsAt === null) t.left += 60_000;
    else t.endsAt += 60_000;
  } else if (action === 'pause' && !t.done) {
    if (t.endsAt === null) t.endsAt = Date.now() + t.left;
    else {
      t.left = Math.max(0, t.endsAt - Date.now());
      t.endsAt = null;
    }
  } else if (action === 'open') {
    if (!document.documentElement.classList.contains('cooking')) location.hash = t.recipeId;
    return;
  }
  save();
  render();
}

export function initTimers(): void {
  bar = document.createElement('div');
  bar.className = 'timers';
  bar.setAttribute('role', 'region');
  bar.setAttribute('aria-label', 'Timers');
  announcer = document.createElement('div');
  announcer.className = 'sr-only';
  announcer.setAttribute('aria-live', 'assertive');
  document.body.append(bar, announcer);

  // Keep the page content below the bar, however many timers are running
  new ResizeObserver(() => {
    document.documentElement.style.setProperty('--tb', `${bar.offsetHeight}px`);
  }).observe(bar);

  bar.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
    const row = btn?.closest<HTMLElement>('.timer');
    if (btn && row) act(row.dataset.id!, btn.dataset.act!);
  });

  // Any time button anywhere in the app starts a timer
  document.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('button.tm');
    if (!b) return;
    startTimer(b.dataset.recipe ?? '', Number(b.dataset.step) || 0, Number(b.dataset.secs) || 60);
    b.classList.add('pressed');
    setTimeout(() => b.classList.remove('pressed'), 400);
  });

  // Timers that finished while the app was closed show as done, without ringing
  for (const t of timers) if (!t.done && t.endsAt !== null && t.endsAt <= Date.now()) t.done = true;
  ringingSince = -Infinity;
  if (timers.length) document.addEventListener('pointerdown', unlockAudio, { once: true });
  render();
}
