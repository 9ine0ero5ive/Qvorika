"use strict";
/// <reference lib="webworker" />
const worker = globalThis;
const offlinePage = '/offline.html';
const cacheName = 'qvorika-offline-v2';
worker.addEventListener('install', (event) => {
    event.waitUntil(caches.open(cacheName).then((cache) => cache.add(new Request(offlinePage, { cache: 'reload' })))
        .then(() => worker.skipWaiting()));
});
worker.addEventListener('activate', (event) => {
    event.waitUntil((async () => {
        const names = await caches.keys();
        await Promise.all(names.filter((name) => name.startsWith('qvorika-offline-') && name !== cacheName)
            .map((name) => caches.delete(name)));
        await worker.clients.claim();
    })());
});
worker.addEventListener('fetch', (event) => {
    const { request } = event;
    const url = new URL(request.url);
    if (request.method !== 'GET' || request.mode !== 'navigate' || url.origin !== worker.location.origin ||
        url.pathname.startsWith('/api/'))
        return;
    event.respondWith(fetch(request, { cache: 'no-store' }).catch(async () => (await caches.match(offlinePage, { cacheName })) ?? Response.error()));
});
