// Life Blueprint Project — service worker. The build fills in the version and the file list
// (see `serviceWorker()` in vite.config.ts); this file is a template and is not served as is.
//
// What it does: after the first visit the app opens without a connection. Every file of a
// release is saved on install under that release's name. Pages come from the network first, so a
// new release shows up at once when online; offline, the saved page of the running release is
// used. The new worker waits until every tab of the old one is closed, then removes old releases.
// Ledger data never passes through here: it lives in the browser's own database (IndexedDB), and
// the app itself talks to the server.
// Saved files are matched by address only: a module script asks with an Origin header that the
// install request did not send, and a `Vary: Origin` reply would otherwise never match offline.

const VERSION = '__FD_VERSION__';
const FILES = __FD_FILES__;
const CACHE = `finans-defterim-${VERSION}`;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(['/', ...FILES])));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('finans-defterim-') && key !== CACHE)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(() =>
        caches
          .open(CACHE)
          .then((cache) => cache.match('/', { ignoreVary: true }))
          .then((page) => page ?? Response.error()),
      ),
    );
    return;
  }

  event.respondWith(
    caches
      .open(CACHE)
      .then((cache) => cache.match(request, { ignoreVary: true }))
      .then((saved) => saved ?? fetch(request)),
  );
});
