const CACHE_NAME = "dots-app-v1";
const ASSETS = [
  "./",
  "./index.html",
  "./manifest.json",
  "./context_sync.json",
  "./css/styles.css",
  "./css/avatars-anim.css",
  "./js/dots_prompts.js",
  "./js/gemini_engine.js",
  "./js/sync_bridge.js",
  "./js/avatars_renderer.js",
  "./js/app.js"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)).catch(() => {})
  );
});

self.addEventListener("fetch", (event) => {
  event.respondWith(
    caches.match(event.request).then((cached) => cached || fetch(event.request))
  );
});
