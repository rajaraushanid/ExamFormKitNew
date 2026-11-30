// ============================================================
// ExamFormKit - Service Worker (Offline / PWA Support)
// ============================================================

const CACHE_NAME = "examformkit-v21";
const ASSETS = [
  "./",
  "./index.html",
  "./bihar-rtps-helper.html",
  "./bihar-rtps-helper.js",
  "./about.html",
  "./contact.html",
  "./privacy-policy.html",
  "./terms.html",
  "./ssc-photo-resizer.html",
  "./bpsc-photo-resizer.html",
  "./bssc-photo-resizer.html",
  "./bihar-police-photo-resizer.html",
  "./rrb-photo-resizer.html",
  "./tailwind.generated.css",
  "./style.css",
  "./script.js",
  "./image-utils.js",
  "./manifest.json",
  "./icon-192.png",
  "./icon-512.png",
  "./pwa-install.js",
  "./vendor/heic2any.min.js",
  "./vendor/cropper.min.css",
  "./vendor/cropper.min.js",
  "./vendor/jszip.min.js",
  "./vendor/jspdf.umd.min.js",
  "./vendor/lucide.min.js"
];

// Install: cache core assets
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(ASSETS).catch((err) => {
        console.warn("Some assets failed to cache:", err);
      });
    })
  );
  self.skipWaiting();
});

// Activate: clean old caches
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      );
    })
  );
  self.clients.claim();
});

// Fetch: cache-first, fallback to network
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);

  // Skip non-GET requests and chrome-extension
  if (event.request.method !== "GET") return;
  if (url.protocol === "chrome-extension:") return;

  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request).then((response) => {
        // Don't cache non-successful responses
        if (!response || response.status !== 200 || response.type !== "basic") {
          return response;
        }
        const responseClone = response.clone();
        caches.open(CACHE_NAME).then((cache) => {
          cache.put(event.request, responseClone);
        });
        return response;
      }).catch(() => {
        // Offline fallback for HTML navigation
        if (event.request.mode === "navigate") {
          return caches.match("./index.html");
        }
      });
    })
  );
});
