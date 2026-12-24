// Garde l'appli en cache pour fonctionner hors connexion,
// sans jamais laisser la page blanche quand la connexion est lente.
// Préfixe propre à cette appli : l'appli de japonais est sur le même site, ses caches ne doivent jamais être touchés.
const PREFIX = "espagnol-";
const APP_CACHE = PREFIX + "v1";
const NETWORK_TIMEOUT_MS = 3000; // connexion lente : on sert la copie en cache au lieu d'attendre
const APP_FILES = [
  "./", "index.html", "style.css", "app.js", "music.js", "es.js", "srs.js", "manifest.webmanifest",
  "icons/icon.svg", "icons/apple-touch-icon.png", "icons/icon-192.png", "icons/icon-512.png",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(APP_CACHE).then((c) => c.addAll(APP_FILES)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  // Ne supprime que les anciens caches de cette appli ; les données (cartes, chansons) sont ailleurs et ne sont pas touchées.
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== APP_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return; // les traductions (POST) passent toujours par le réseau
  const url = new URL(req.url);

  // Fichiers de l'appli : réseau d'abord (pour les mises à jour), mais au plus 3 s d'attente
  // si une copie existe en cache ; hors ligne, la copie en cache.
  if (url.origin === self.location.origin) e.respondWith(appFile(req, e));
});

async function appFile(req, event) {
  const cached = await caches.open(APP_CACHE).then((c) => c.match(req, { ignoreSearch: true }));
  const network = fetch(req).then((res) => {
    if (res.ok) {
      const copy = res.clone();
      event.waitUntil(caches.open(APP_CACHE).then((c) => c.put(req, copy)));
    }
    return res;
  });
  const fallback = async () => {
    if (cached) return cached;
    if (req.mode === "navigate") {
      const page = await caches.open(APP_CACHE).then((c) => c.match("index.html"));
      if (page) return page;
    }
    return Response.error();
  };
  if (!cached) return network.catch(fallback);
  const timeout = new Promise((resolve) => setTimeout(() => resolve(null), NETWORK_TIMEOUT_MS));
  try {
    return (await Promise.race([network, timeout])) || cached;
  } catch {
    return fallback();
  }
}
