// Only activate a complete release. The running game already has its data in memory.
const prefix = 'noisy-bay-demo:' + self.registration.scope + ':';
const release = '76049da7763e7466a436';
const version = prefix + release;
const files = {
  "index.144x144.png": "sha256-iyA1MVgJAMMKyTSPU1sHlT9wNfpdcEzVSQSf+cJEw5g=",
  "index.180x180.png": "sha256-pXeTd6p6ERI6Hwae9Js1hawxJgWe/kdb2B8IdEa2u0M=",
  "index.192x192.png": "sha256-h5ulRiYdGIzo0n4SUybyXk5/NGZZ6pbzl2/oyWcZouc=",
  "index.512x512.png": "sha256-xL5hWSrNTwX4wkHHOctDEqkYhffV4ylJtSQJq1m1VDw=",
  "index.apple-touch-icon.png": "sha256-pXeTd6p6ERI6Hwae9Js1hawxJgWe/kdb2B8IdEa2u0M=",
  "index.audio.position.worklet.js": "sha256-lWOnHM8B5Aiyyjf1oMmUWknwPCSXHDx7iLwMjwR6dKk=",
  "index.audio.worklet.js": "sha256-W0dqnJzmQsDuQlZDbRvDHZw4+GisoPmo4qV8GNLewqM=",
  "index.html": "sha256-QjDYgZL0/OOOYb+ey+ofxV5G26luo8/tKEh6LaJBiuM=",
  "index.icon.png": "sha256-HgnwsnMnzzxwY6Zzd5OkAfMeNE4YVrWRemw8jcNPsRo=",
  "index.js": "sha256-kWPCcoPh59HNqzab8XRuyc5MFHK+UEk6QwmU425rpyg=",
  "index.manifest.json": "sha256-1t2d4EGVSsdoedQNMC1TbvOVQEjVFqnP5+JZxaNvK1U=",
  "index.pck": "sha256-z12C5LeqCo6L//x0Bao2k2RMj7RGeiJzB4ZRBK+Uhcg=",
  "index.wasm": "sha256-/5pt0ShiVoDlYUTGgUQ5fDroEY97SvI63oXlre5ERuA=",
  "licenses.txt": "sha256-NXu85dW4s+bzMDLqBwjx3z/2QiI7WKBGa18NLpX65Sg="
};
const base = new URL(self.registration.scope);
const paths = new Map(Object.entries(files).map(([name, integrity]) => [new URL(name, base).href, integrity]));

function download(path, integrity, refresh) {
    const url = new URL(path);
    // On update, a different file gets a different URL even behind a CDN.
    // The first install can revalidate the engine downloads just made by Godot.
    if (refresh) url.searchParams.set('v', integrity.slice(7));
    return new Request(url, {integrity, cache: refresh ? 'reload' : 'no-cache'});
}

self.addEventListener('install', event => {
    event.waitUntil((async () => {
        const cache = await caches.open(version);
        const previous = (await caches.keys()).find(key => key.startsWith(prefix) && key !== version);
        const old = previous && await caches.open(previous);
        const refresh = Boolean(self.registration.active) || new URL(self.location.href).searchParams.has('update');
        const missing = [];
        for (const [url, hash] of paths) {
            const request = download(url, hash, refresh);
            // Only reuse an exact, previously verified content URL. In particular
            // a new game pack need not download the same WebAssembly engine.
            const saved = old && request.url !== url && await old.match(request);
            if (saved) await cache.put(request, saved);
            else missing.push(request);
        }
        // Incomplete or mismatched downloads keep the old worker in control.
        await cache.addAll(missing);
        await self.skipWaiting();
    })());
});

self.addEventListener('activate', event => {
    event.waitUntil((async () => {
        await self.clients.claim();
        const keys = await caches.keys();
        await Promise.all(keys.filter(key => key.startsWith(prefix) && key !== version)
            .map(key => caches.delete(key)));
    })());
});

self.addEventListener('message', event => {
    if (event.data === 'bay:version') {
        event.source?.postMessage({type: 'bay:version', release});
    }
});

self.addEventListener('fetch', event => {
    const request = event.request;
    if (request.method !== 'GET' || request.headers.has('Range')) return;
    const url = new URL(request.url);
    if (url.origin !== base.origin) return;
    if (request.mode === 'navigate' && url.pathname === base.pathname) url.pathname += 'index.html';
    url.search = '';
    if (!paths.has(url.href)) return;
    event.respondWith((async () => {
        const cache = await caches.open(version);
        const cached = await cache.match(url.href, {ignoreSearch: true});
        if (cached) return cached;
        // A browser can evict individual entries. Only restore matching bytes.
        const response = await fetch(download(url.href, paths.get(url.href), true));
        if (response.ok) event.waitUntil(cache.put(url.href, response.clone()).catch(() => {}));
        return response;
    })());
});
