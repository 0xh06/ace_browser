/**
 * Service Worker for browser website
 * Provides offline caching for static assets
 * Version: 1.0.0
 */

const CACHE_NAME = 'browser-v1';
const STATIC_CACHE_NAME = 'browser-static-v1';
const DYNAMIC_CACHE_NAME = 'browser-dynamic-v1';

// Assets to cache on install
const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/locales/fr.json',
  '/locales/en.json',
  '/api/locales/fr',
  '/api/locales/en',
  '/icon-192.png',
  '/badge-96.png'
];

// Cache strategies
const CACHE_STRATEGIES = {
  // Cache first - for static assets (fonts, images, CSS, JS)
  cacheFirst: async (request, cacheName) => {
    const cache = await caches.open(cacheName);
    const cachedResponse = await cache.match(request);
    if (cachedResponse) {
      return cachedResponse;
    }
    try {
      const networkResponse = await fetch(request);
      if (networkResponse.ok) {
        cache.put(request, networkResponse.clone());
      }
      return networkResponse;
    } catch (error) {
      // Return offline fallback for HTML pages
      if (request.mode === 'navigate') {
        return cache.match('/index.html');
      }
      throw error;
    }
  },

  // Network first - for API calls
  networkFirst: async (request, cacheName) => {
    const cache = await caches.open(cacheName);
    try {
      const networkResponse = await fetch(request);
      if (networkResponse.ok) {
        cache.put(request, networkResponse.clone());
      }
      return networkResponse;
    } catch (error) {
      const cachedResponse = await cache.match(request);
      if (cachedResponse) {
        return cachedResponse;
      }
      // Return offline response for API
      return new Response(JSON.stringify({ error: 'Offline', offline: true }), {
        status: 503,
        headers: { 'Content-Type': 'application/json' }
      });
    }
  },

  // Stale while revalidate - for locale data
  staleWhileRevalidate: async (request, cacheName) => {
    const cache = await caches.open(cacheName);
    const cachedResponse = await cache.match(request);

    const fetchPromise = fetch(request).then(networkResponse => {
      if (networkResponse.ok) {
        cache.put(request, networkResponse.clone());
      }
      return networkResponse;
    }).catch(() => cachedResponse);

    return cachedResponse || fetchPromise;
  }
};

// Install event - cache static assets
self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(STATIC_CACHE_NAME);
      await cache.addAll(STATIC_ASSETS);
      // Skip waiting to activate immediately
      self.skipWaiting();
    })()
  );
});

// Activate event - clean up old caches
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      // Delete old caches
      const cacheNames = await caches.keys();
      await Promise.all(
        cacheNames
          .filter(name => name !== STATIC_CACHE_NAME && name !== DYNAMIC_CACHE_NAME)
          .map(name => caches.delete(name))
      );
      // Claim all clients immediately
      await self.clients.claim();
    })()
  );
});

// Fetch event - handle requests with appropriate strategy
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Skip non-GET requests
  if (request.method !== 'GET') {
    return;
  }

  // Skip cross-origin requests (except fonts from gstatic)
  if (url.origin !== location.origin && !url.hostname.includes('fonts.gstatic.com')) {
    return;
  }

  // Determine cache strategy based on request
  if (url.pathname.startsWith('/api/locales/')) {
    // Locale data - stale while revalidate
    event.respondWith(CACHE_STRATEGIES.staleWhileRevalidate(request, DYNAMIC_CACHE_NAME));
  } else if (url.pathname.startsWith('/api/')) {
    // API calls - network first
    event.respondWith(CACHE_STRATEGIES.networkFirst(request, DYNAMIC_CACHE_NAME));
  } else if (
    url.pathname.endsWith('.js') ||
    url.pathname.endsWith('.css') ||
    url.pathname.endsWith('.svg') ||
    url.pathname.endsWith('.png') ||
    url.pathname.endsWith('.jpg') ||
    url.pathname.endsWith('.woff') ||
    url.pathname.endsWith('.woff2') ||
    url.hostname.includes('fonts.gstatic.com')
  ) {
    // Static assets - cache first
    event.respondWith(CACHE_STRATEGIES.cacheFirst(request, STATIC_CACHE_NAME));
  } else if (request.mode === 'navigate' || url.pathname === '/' || url.pathname.endsWith('.html')) {
    // HTML pages - network first with offline fallback
    event.respondWith(CACHE_STRATEGIES.networkFirst(request, DYNAMIC_CACHE_NAME));
  } else {
    // Default - network first
    event.respondWith(CACHE_STRATEGIES.networkFirst(request, DYNAMIC_CACHE_NAME));
  }
});

// Background sync for analytics (when online)
self.addEventListener('sync', (event) => {
  if (event.tag === 'analytics-sync') {
    event.waitUntil(syncAnalytics());
  }
});

// Push notification handling (future use)
self.addEventListener('push', (event) => {
  if (event.data) {
    const data = event.data.json();
    const options = {
      body: data.body,
      icon: '/icon-192.png', // Will be cached by service worker
      badge: '/badge-96.png', // Will be cached by service worker
      vibrate: [100, 50, 100],
      data: data.data,
      actions: data.actions || []
    };
    event.waitUntil(
      self.registration.showNotification(data.title, options)
    );
  }
});

// Notification click handling
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  if (event.action) {
    // Handle action buttons
    clients.openWindow(event.action);
  } else {
    // Default click - open app
    event.waitUntil(
      clients.matchAll({ type: 'window' }).then(clientList => {
        for (const client of clientList) {
          if (client.url === '/' && 'focus' in client) {
            return client.focus();
          }
        }
        return clients.openWindow('/');
      })
    );
  }
});

// Sync analytics queue when online
async function syncAnalytics() {
  try {
    const cache = await caches.open(DYNAMIC_CACHE_NAME);
    const requests = await cache.keys();
    const analyticsRequests = requests.filter(req => req.url.includes('/api/analytics'));

    for (const request of analyticsRequests) {
      try {
        await fetch(request);
        await cache.delete(request);
      } catch (error) {
        // Keep in cache for next sync
        console.log('Analytics sync failed, will retry:', error);
      }
    }
  } catch (error) {
    console.error('Analytics sync error:', error);
  }
}

// Message handling from main thread
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }

  if (event.data && event.data.type === 'GET_VERSION') {
    event.ports[0].postMessage({ version: CACHE_NAME });
  }

  if (event.data && event.data.type === 'CLEAR_CACHE') {
    caches.keys().then(names => {
      names.forEach(name => caches.delete(name));
    });
  }
});

console.log('[SW] Service Worker loaded:', CACHE_NAME);