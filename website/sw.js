// Service Worker for browser.dev PWA
// Provides offline support and caching for better PWA experience

const CACHE_NAME = 'browser-dev-v1';
const URLs_TO_CACHE = [
  '/',
  '/index.html',
  '/styles.css',
  '/manifest.json',
  '/app.js'
];

// Pre-cache assets during installation
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => {
        return cache.addAll(URLs_TO_CACHE);
      })
  );
  // Force the waiting service worker to become active
  self.skipWaiting();
});

// Activate event - clean up old caches
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cacheName) => {
          // Delete old caches except the current one
          if (cacheName !== CACHE_NAME) {
            return caches.delete(cacheName);
          }
        })
      );
    })
  );
  // Take control of the page
  self.clients.claim();
});

// Clone response for caching
async function cacheResponse(request, response) {
  try {
    const cache = await caches.open(CACHE_NAME);
    await cache.put(request, response.clone());
  } catch (e) {
    // Cache operation failed, ignore silently
  }
}

// Security: Check if response has appropriate security headers
function isValidCacheResponse(response) {
  if (!response || response.status !== 200) {
    return false;
  }

  // Only cache basic responses (from same origin)
  // This prevents caching of error pages or redirects
  if (response.type !== 'basic' && response.type !== 'cors') {
    return false;
  }

  // Security headers to validate
  const cspHeader = response.headers.get('content-security-policy');
  // Block responses without CSP (potential security issue)
  if (!cspHeader) {
    console.warn('[SW] Response missing CSP header, not caching');
    return false;
  }

  return true;
}

// Handle WASM module requests (dynamic imports)
async function handleWasmRequest(event) {
  const url = new URL(event.request.url);

  // Handle WASM pkg directory requests
  if (url.pathname.startsWith('/pkg/')) {
    try {
      const response = await fetch(event.request);

      // Validate response before caching
      if (isValidCacheResponse(response)) {
        await cacheResponse(event.request, response);
      }

      return response;
    } catch (e) {
      // Network failed, try cache
      const cached = await caches.match(event.request);
      if (cached) return cached;

      // No cached version, return error
      return new Response('WASM module unavailable offline', {
        status: 503,
        statusText: 'WASM module unavailable',
        headers: { 'Content-Type': 'text/plain' }
      });
    }
  }
}

// Fetch event - serve from cache, fall back to network with security checks
self.addEventListener('fetch', (event) => {
  // Only handle GET requests
  if (event.request.method !== 'GET') {
    return;
  }

  const requestUrl = event.request.url;

  // Handle WASM module requests
  if (requestUrl.includes('/pkg/') || requestUrl.includes('.wasm')) {
    event.respondWith(handleWasmRequest(event));
    return;
  }

  // Handle locale API requests with network-first strategy
  if (requestUrl.includes('/api/locales/')) {
    event.respondWith(
      fetch(event.request)
        .then((response) => {
          // Cache successful responses
          if (isValidCacheResponse(response)) {
            void cacheResponse(event.request, response);
          }
          return response;
        })
        .catch(() => {
          // Serve stale content if available
          return caches.match(event.request)
            .then((cachedResponse) => {
              return cachedResponse || new Response(JSON.stringify({ error: 'Offline' }), {
                status: 503,
                headers: { 'Content-Type': 'application/json' }
              });
            });
        })
    );
    return;
  }

  // Handle analytics requests - network only (privacy)
  if (requestUrl.includes('/api/analytics')) {
    // Don't cache analytics requests for privacy
    event.respondWith(fetch(event.request));
    return;
  }

  // Network-first strategy for other requests with security validation
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        // Validate response before caching
        if (isValidCacheResponse(response)) {
          void cacheResponse(event.request, response);
        }

        return response;
      })
      .catch(() => {
        // Fallback to cache
        return caches.match(event.request);
      })
  );
});

// Handle messages from the client
self.addEventListener('message', (event) => {
  switch (event.data?.type) {
    case 'SKIP_WAITING':
      self.skipWaiting();
      break;
    case 'CACHE_URLS':
      // Allow clients to dynamically cache URLs
      if (event.data?.urls && Array.isArray(event.data.urls)) {
        caches.open(CACHE_NAME).then(cache => cache.addAll(event.data.urls));
      }
      break;
    case 'CLEAR_CACHE':
      // Allow clients to clear the cache (for updates)
      caches.keys().then(cacheNames => {
        return Promise.all(cacheNames.map(cacheName => caches.delete(cacheName)));
      });
      break;
  }
});