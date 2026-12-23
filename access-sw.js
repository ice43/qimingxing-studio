// A network-first lifeline for repeat visits only. Never cache builds, media,
// game responses, or downloads. A first-time visitor can use the shared card.
const root = new URL(self.registration.scope);
const rescue = new URL('download.html', root).href;
const pages = new Set(['', 'index.html', 'preview', 'preview/', 'preview/index.html', 'download.html']
  .map(path => new URL(path, root).pathname));
const cacheName = 'qimingxing-download-v1';

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const response = await fetch(rescue, { cache: 'reload', credentials: 'omit', redirect: 'error' });
    if (!response.ok || !response.headers.get('content-type')?.includes('text/html') ||
        !(await response.clone().text()).includes('https://pan.baidu.com/s/10hQ0WVx37UEAsKHYAJt9TA?pwd=f66t')) {
      throw new Error('Download card not ready');
    }
    const cache = await caches.open(cacheName);
    await cache.put(rescue, response);
  })());
});

async function openPage(request) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  let response, failure;
  try {
    response = await fetch(request, { signal: controller.signal });
    if (response.ok) {
      // Finish the small HTML response within the timeout, even when only
      // headers arrived. This handler never receives builds or assets.
      await response.clone().arrayBuffer();
      return response;
    }
    if (response.status < 500 && ![404, 408, 429].includes(response.status)) return response;
  } catch (error) {
    failure = error;
  } finally {
    clearTimeout(timer);
  }
  const fallback = await caches.match(rescue, { cacheName }).catch(() => undefined);
  if (fallback) return fallback;
  if (response && !failure) return response;
  // Browser storage may have been evicted. Do not impose our timeout in that case.
  if (controller.signal.aborted) return fetch(request);
  throw failure;
}

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.mode !== 'navigate' || request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== root.origin || !pages.has(url.pathname) || url.searchParams.get('online') === '1') return;
  event.respondWith(openPage(request));
});
