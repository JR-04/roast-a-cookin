import { defineConfig, type Plugin } from 'vite';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

/** Every file in a folder, as paths relative to it (using forward slashes). */
function filesIn(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? filesIn(full).map((f) => `${name}/${f}`) : [name];
  });
}

/**
 * Writes sw.js, the "service worker" that keeps a copy of the whole app on the phone so it works
 * offline. Its list of files changes with every build, which is how phones notice an update:
 * the next time the app is opened online it fetches the new version and drops the old copy.
 */
function offlineCopy(): Plugin {
  return {
    name: 'offline-copy',
    apply: 'build',
    generateBundle(_options, bundle) {
      const publicFiles = filesIn('public');
      const files = ['./', ...Object.keys(bundle), ...publicFiles].map((f) => (f === './' ? f : `./${f}`));
      const hash = createHash('sha1');
      for (const f of Object.keys(bundle).sort()) hash.update(f);
      for (const f of publicFiles) hash.update(f).update(readFileSync(join('public', f)));
      const version = hash.digest('hex').slice(0, 12);
      const source = `// Made by vite.config.ts at build time. Keeps the app working offline.
const CACHE = 'roast-${version}';
const FILES = ${JSON.stringify(files)};

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  if (new URL(req.url).origin !== self.location.origin) return; // e.g. GitHub, for adding photos
  if (req.mode === 'navigate') {
    // The page itself: the newest version when online, the saved copy when offline
    e.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put('./', copy));
          return res;
        })
        .catch(() => caches.match('./')),
    );
    return;
  }
  e.respondWith(
    caches.match(req).then(
      (hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        }),
    ),
  );
});
`;
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}

/**
 * `npm run prototype` builds the whole app into one file, dist-prototype/index.html, with the
 * code, styles, fonts and photos built in. That file can be shared as a single page (for example
 * as a private Claude artifact) to try the app before it goes online.
 */
function singleFilePage(): Plugin {
  return {
    name: 'single-file-page',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const files = Object.values(bundle);
      const js = files
        .filter((f) => f.type === 'chunk')
        .map((f) => (f as { code: string }).code)
        .join('\n');
      const css = files
        .filter((f) => f.type === 'asset' && f.fileName.endsWith('.css'))
        .map((f) => String((f as { source: string | Uint8Array }).source))
        .join('\n');
      for (const name of Object.keys(bundle)) delete bundle[name];
      // A page fragment: the viewer that shows it adds the <html>, <head> and <body> itself
      const page = [
        `<meta charset="utf-8">`,
        `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">`,
        `<title>Let's get this Roast a-cookin'!</title>`,
        `<meta name="robots" content="noindex, nofollow">`,
        `<style>${css}</style>`,
        `<div id="app"></div>`,
        `<script type="module">${js.replace(/<\/script/gi, '<\\/script')}</script>`,
      ].join('\n');
      this.emitFile({ type: 'asset', fileName: 'index.html', source: page });
    },
  };
}

// base './' lets the built app run from any folder, including GitHub Pages' /<repo-name>/ address.
export default defineConfig(({ mode }) =>
  mode === 'prototype'
    ? {
        base: './',
        publicDir: false, // the prototype is one file: no icons or offline copy
        build: {
          outDir: 'dist-prototype',
          assetsInlineLimit: () => true, // fonts and photos go inside the file
          cssCodeSplit: false,
        },
        plugins: [singleFilePage()],
      }
    : {
        base: './',
        server: { port: 5173, strictPort: true },
        plugins: [offlineCopy()],
      },
);
