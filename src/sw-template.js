/* Philip service worker — generated at build time from src/sw-template.js. */
const PRECACHE = __PRECACHE__;
const VERSION = __VERSION__;
const CACHE = `philip-${VERSION}`;

// Story 29 (D-052, item 3): no automatic skipWaiting. An open page keeps the old worker and its cache (old
// chunk names keep loading) until the page asks for the update with {type: 'SKIP_WAITING'}.
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(PRECACHE)));
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('philip-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Only same-origin requests. Gemini and other APIs go straight to the network.
  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    // App shell: network first so updates arrive, cached shell when offline.
    event.respondWith(
      fetch(req)
        .then((res) => {
          // Story 39 (F-B8): only a real page becomes the offline app. An error page or a 503 from the
          // host used to be cached as the shell, so the next cold start opened that instead of Philip.
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put('./', copy));
          }
          return res;
        })
        .catch(() => caches.match('./', { ignoreVary: true }).then((r) => r || Response.error())),
    );
    return;
  }

  // Story 34.1: ignoreVary. The dev/preview server answers with `Vary: Origin`, and a module import from
  // the page carries a different Origin header than the request the install stored, so a precached chunk
  // never matched and the fetch fell through to the network — the app broke on a cold offline start.
  event.respondWith(
    caches.match(req, { ignoreVary: true }).then(
      (cached) =>
        cached ||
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

/* Rest alerts (Story 6 §8.2): "Time's up." pushed by the rest-alert Worker at the end of a rest. */
self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = {};
  }
  // Story 27 (OBS-7E4681): tell an open Philip a push arrived, so Settings › Send a test can say it reached the phone.
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((wins) => wins.forEach((w) => w.postMessage({ type: 'push-seen', kind: data.type || '' }))),
  );
  // Story 11: "Philip has your plan." when a queued goal plan is ready (opens Home, which shows it).
  if (data.type === 'coach') {
    event.waitUntil(
      self.registration.showNotification(data.title || 'Philip has your plan.', {
        body: data.body || '',
        tag: 'coach',
        icon: './icon-192.png',
        badge: './icon-192.png',
        data: { url: './#/home' },
      }),
    );
    return;
  }
  // Story 23: reminders (a meal not logged, a workout still open). Always shown: Safari revokes push
  // permission when a push shows nothing. `silent` follows Settings › Reminders › Sound and vibration.
  if (data.type === 'reminder') {
    event.waitUntil(
      self.registration.showNotification(data.title || 'Philip', {
        body: data.body || '',
        tag: data.tag || 'reminder',
        renotify: true,
        silent: !!data.silent,
        icon: './icon-192.png',
        badge: './icon-192.png',
        data: { url: data.url || './#/home' },
      }),
    );
    return;
  }
  if (data.type !== 'rest') return;
  // Story 23: always shown, even with Philip open (Safari revokes push for a push that shows nothing).
  // The push is now the 10-second warning; the app's own "Time's up" banner comes at the end.
  event.waitUntil(
    self.registration.showNotification(data.title || 'Time’s up.', {
      body: data.body || '',
      tag: 'rest',
      renotify: true,
      silent: !!data.silent,
      icon: './icon-192.png',
      badge: './icon-192.png',
      data: { url: './#/workout' },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL((event.notification.data && event.notification.data.url) || './#/workout', self.registration.scope).href;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((wins) => {
      const win = wins[0];
      if (win) return win.focus().then((w) => (w && 'navigate' in w ? w.navigate(url) : undefined));
      return self.clients.openWindow(url);
    }),
  );
});
