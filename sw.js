
const CACHE = 'rub-shell-v30';

const FILES = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './manifest.webmanifest'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE)
      .then(cache => cache.addAll(FILES))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys =>
        Promise.all(
          keys
            .filter(key => key !== CACHE)
            .map(key => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

// Clear only application-owned transient saved-data caches. Keep the
// static shell cache intact so the portal remains fast and available offline.
self.addEventListener('message', event => {
  if (event.data?.type !== 'CLEAR_SAVED_DATA_CACHE') return;
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys
          .filter(key => key.startsWith('rub-user-data-'))
          .map(key => caches.delete(key))
      )
    )
  );
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);

  if (url.origin !== self.location.origin) return;

  // Serve the cached application shell immediately, then refresh it in
  // the background. This avoids making every page visit wait for the network.
  // The versioned URL is checked first; the unversioned precache is the
  // fallback for the first visit after a cache-version update.
  const cachePromise = caches.open(CACHE);
  const refreshPromise = cachePromise.then(cache =>
    fetch(event.request).then(response => {
      if (response && response.ok) {
        return cache.put(event.request, response.clone()).then(() => response);
      }
      return response;
    })
  );
  // Register the background refresh while the fetch event is still active.
  event.waitUntil(refreshPromise.catch(() => undefined));

  event.respondWith((async () => {
    const cache = await cachePromise;
    const canonicalPath = url.pathname.endsWith('/')
      ? './index.html'
      : '.' + url.pathname;
    const cached = await cache.match(event.request) || await cache.match(canonicalPath);
    if (cached) return cached;

    try {
      return await refreshPromise;
    } catch (error) {
      const fallback = await cache.match(canonicalPath);
      if (fallback) return fallback;
      throw error;
    }
  })());
});
