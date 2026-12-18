// Saves the app files in the browser, so the app opens with no internet.
// The server data (/api/) is never cached. The app keeps the notebook itself.

const CACHE = 'nl-notebook-v1'

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE)
      const shell = await fetch('/')
      const html = await shell.clone().text()
      await cache.put('/', shell)
      // Save the built files that index.html asks for.
      const files = Array.from(html.matchAll(/\/assets\/[^"'\s>]+/g), (match) => match[0])
      await cache.addAll(files)
      await self.skipWaiting()
    })(),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  if (url.pathname.startsWith('/api/')) return

  // Try the network first. Fall back to the saved copy when offline.
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone()
          void caches.open(CACHE).then((cache) => cache.put(request, copy))
        }
        return response
      })
      .catch(async () => {
        const saved = await caches.match(request)
        if (saved) return saved
        if (request.mode === 'navigate') {
          const shell = await caches.match('/')
          if (shell) return shell
        }
        return new Response('Offline', { status: 503, headers: { 'Content-Type': 'text/plain' } })
      }),
  )
})
