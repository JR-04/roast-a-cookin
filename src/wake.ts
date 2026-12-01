// Keeps the phone's screen on while a recipe is open, where the phone allows it.
let sentinel: { release: () => Promise<void> } | null = null;
let wanted = false;

async function acquire() {
  if (sentinel || !wanted || document.visibilityState !== 'visible') return;
  try {
    const nav = navigator as Navigator & { wakeLock?: { request(type: 'screen'): Promise<{ release: () => Promise<void>; addEventListener: (t: string, f: () => void) => void }> } };
    if (!nav.wakeLock) return;
    const lock = await nav.wakeLock.request('screen');
    sentinel = lock;
    lock.addEventListener('release', () => {
      sentinel = null;
    });
  } catch {
    /* not allowed here (battery saver, embedded viewer): the screen just behaves normally */
  }
}

// Phones drop the lock when you switch apps; take it again when you come back
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') void acquire();
});

export function keepScreenOn(on: boolean): void {
  wanted = on;
  if (on) void acquire();
  else if (sentinel) {
    void sentinel.release().catch(() => {});
    sentinel = null;
  }
}
