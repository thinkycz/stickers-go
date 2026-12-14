/* global version, files */
const appPath = /^\/(?:studio(?:\/[\w-]+)?|templates|presets|help|privacy|terms|assets|trash|backup)?$/;
self.addEventListener('install', (event) => {
    event.waitUntil(
        (async () => {
            const cache = await caches.open(version);
            const shell = await fetch('/', { credentials: 'omit', cache: 'reload' });
            if (!shell.ok || !(await shell.clone().text()).includes('data-page="app"')) throw Error('Missing shell');
            await cache.addAll(files);
            await cache.put('/', shell);
        })(),
    );
});
self.addEventListener('message', (e) => {
    if (e.data === 'update') void self.skipWaiting();
});
self.addEventListener('activate', (event) =>
    event.waitUntil(
        (async () => {
            for (const key of await caches.keys())
                if (key.startsWith('stickers-') && key !== version) await caches.delete(key);
            await self.clients.claim();
        })(),
    ),
);
self.addEventListener('fetch', (event) => {
    const req = event.request,
        u = new URL(req.url);
    if (req.method !== 'GET' || u.origin !== self.location.origin) return;
    if (files.includes(u.pathname)) {
        event.respondWith(caches.open(version).then(async (cache) => (await cache.match(u.pathname)) ?? fetch(req)));
        return;
    }
    const inertia = req.headers.has('X-Inertia');
    if (!(req.mode === 'navigate' || inertia) || !appPath.test(u.pathname)) return;
    event.respondWith(
        fetch(req).catch(async () => {
            const cache = await caches.open(version);
            const shell = await cache.match('/');
            if (!shell) return Response.error();
            const html = await shell.text();
            const data = html.match(/<script data-page="app" type="application\/json">([^<]+)<\/script>/)[1];
            const json = JSON.stringify({ ...JSON.parse(data), url: u.pathname }).replaceAll('<', '\\u003c');
            if (inertia)
                return new Response(json, { headers: { 'Content-Type': 'application/json', 'X-Inertia': 'true' } });
            return new Response(
                html.replace(data, () => json),
                { headers: { 'Content-Type': 'text/html;charset=UTF-8' } },
            );
        }),
    );
});
