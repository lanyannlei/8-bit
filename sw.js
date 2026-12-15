/* 《沁沁的游戏世界冒险》Service Worker —— OPT-06（v3.2.0）
 * Cache-First 静态缓存：弱网 / 飞行模式下主屏幕 PWA 可完整离线游玩
 * 发版时必须递增 CACHE_VERSION（见项目说明「发布前 Checklist」） */
const CACHE_VERSION = "eightbit-cache-v3.2.0";
const PRECACHE = [
  "./",
  "index.html",
  "manifest.webmanifest",
  "css/style.css",
  "js/audio.js",
  "js/sprites.js",
  "js/levels.js",
  "js/game.js",
  "assets/cutscene.jpg",
  "assets/hero/hero_portrait.png",
  "assets/hero/hero_idle.png",
  "assets/hero/hero_run_1.png",
  "assets/hero/hero_run_2.png",
  "assets/hero/hero_jump.png",
  "assets/hero/hero_attack.png",
  "assets/hero/hero_hurt.png",
  "assets/hero/hero_victory.png",
  "assets/hero/manifest.json",
  "assets/heroes/guardian/guardian_strip_128px.png",
  "assets/heroes/guardian/guardian_portrait_512.png",
  "assets/heroes/mage/mage_strip_128px.png",
  "assets/heroes/mage/mage_portrait_512.png",
  "assets/icons/icon-192.png",
  "assets/icons/icon-512.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then((cache) => cache.addAll(PRECACHE)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // 只缓存同源静态资源

  event.respondWith(
    caches.match(req, { ignoreSearch: url.pathname === "/" || url.pathname.endsWith("/index.html") }).then((cached) => {
      if (cached) return cached;
      return fetch(req)
        .then((res) => {
          if (res && res.status === 200 && res.type === "basic") {
            const copy = res.clone();
            caches.open(CACHE_VERSION).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() => caches.match("./"));
    })
  );
});
