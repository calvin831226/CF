const STATIC_CACHE = "taitung-fire-static-v1";
const API_CACHE = "taitung-fire-api-v1";
const IMAGE_CACHE = "taitung-fire-images-v1";

const STATIC_ASSETS = [
    "./",
    "./index.html",
    "./manifest.json"
];

// 安裝時預先快取核心介面
self.addEventListener("install", (event) => {
    event.waitUntil(
        caches.open(STATIC_CACHE).then((cache) => cache.addAll(STATIC_ASSETS))
    );
    self.skipWaiting();
});

// 啟用時清理舊版快取
self.addEventListener("activate", (event) => {
    const validCaches = [STATIC_CACHE, API_CACHE, IMAGE_CACHE];
    event.waitUntil(
        caches.keys().then((keys) =>
            Promise.all(
                keys.map((key) => {
                    if (!validCaches.includes(key)) {
                        return caches.delete(key);
                    }
                })
            )
        )
    );
    self.clients.claim();
});

self.addEventListener("fetch", (event) => {
    const { request } = event;
    if (request.method !== "GET") return;

    const url = new URL(request.url);

    // 1. Workers API 資料：Network-First（優先拿最新資料，斷網時回退快取）
    if (url.hostname.includes("workers.dev")) {
        event.respondWith(
            fetch(request)
                .then((response) => {
                    if (response.ok) {
                        const clone = response.clone();
                        caches.open(API_CACHE).then((cache) => cache.put(request, clone));
                    }
                    return response;
                })
                .catch(() => caches.match(request))
        );
        return;
    }

    // 2. 圖片（R2 平面圖）：Cache-First（曾開啟過的平面圖離線直接讀取）
    if (request.destination === "image") {
        event.respondWith(
            caches.match(request).then((cached) => {
                if (cached) return cached;
                return fetch(request).then((response) => {
                    if (response.ok) {
                        const clone = response.clone();
                        caches.open(IMAGE_CACHE).then((cache) => cache.put(request, clone));
                    }
                    return response;
                });
            })
        );
        return;
    }

    // 3. 其他靜態資源（HTML / CSS / JS）：Cache-First 並於背景更新
    event.respondWith(
        caches.match(request).then((cached) => {
            const networkFetch = fetch(request)
                .then((response) => {
                    if (response.ok) {
                        const clone = response.clone();
                        caches.open(STATIC_CACHE).then((cache) => cache.put(request, clone));
                    }
                    return response;
                })
                .catch(() => cached);

            return cached || networkFetch;
        })
    );
});