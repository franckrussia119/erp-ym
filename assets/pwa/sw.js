/* YM-TRANSIT ERP · service worker (installation, hors ligne, notifications push) */
const VERSION = "ym-v44";
const STATIC = "ym-static-" + VERSION;
// Dernière version des pages de terrain (caisse, visas, pilotage), pour les ouvrir sans réseau.
// Vidé à la déconnexion et à chaque nouvelle connexion : jamais les données d'un autre compte.
const PAGES = "ym-pages";
const PRECACHE = [
  "/offline",
  "/assets/css/app.css?v=38",
  "/assets/css/clean.css?v=11",
  "/assets/css/mobile.css?v=2",
  "/assets/css/terrain.css?v=1",
  "/assets/css/parallele.css?v=3",
  "/assets/js/mobile.js?v=2",
  "/assets/js/outbox.js?v=1",
  "/assets/js/offline.js?v=1",
  "/assets/js/camera.js?v=1",
  "/assets/js/visas.js?v=1",
  "/assets/js/forms.js?v=3",
  "/assets/js/saisie.js?v=1",
  "/assets/js/codes.js?v=1",
  "/assets/js/live.js?v=3",
  "/assets/js/fil.js?v=3",
  "/vendor/instrument-sans/index.css",
  "/vendor/bootstrap/css/bootstrap.min.css",
  "/vendor/bootstrap-icons/bootstrap-icons.min.css",
  "/vendor/bootstrap/js/bootstrap.bundle.min.js",
  "/vendor/inter/index.css",
  "/assets/pwa/icon-192.png",
];
// Pages gardées pour le travail hors ligne
const OFFLINE_PAGES = ["/caisse", "/bons/visas", "/bons/provisoir/pending", "/pilotage", "/m/photo", "/dashboard", "/mon-espace", "/conteneurs", "/travaux", "/caisse/ordres"];
const NET_TIMEOUT = 6000; // réseau faible : au-delà, la page gardée s'affiche (la vraie la remplace au prochain passage)

importScripts("/assets/js/outbox.js?v=1");

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(STATIC)
      .then((c) => Promise.all(PRECACHE.map((u) => c.add(u).catch(() => null))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("ym-static-") && k !== STATIC).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

const clearPages = () => caches.delete(PAGES);

// Page gardée : on y ajoute sa date, pour que l'écran affiche « hors ligne, données du … »
async function fromCache(key) {
  const hit = await caches.open(PAGES).then((c) => c.match(key));
  if (!hit) return null;
  const when = hit.headers.get("X-YM-Saved") || new Date().toISOString();
  const text = (await hit.text()).replace("<head>", `<head><meta name="ym-cached" content="${when}">`);
  return new Response(text, { headers: { "Content-Type": "text/html; charset=utf-8" } });
}

async function savePage(key, res) {
  if (!res || !res.ok || res.redirected || !(res.headers.get("Content-Type") || "").includes("text/html")) return;
  const body = await res.clone().text();
  if (!body.includes('data-uid="') || body.includes('data-uid=""')) return; // seulement une page d'un compte connecté
  const headers = new Headers(res.headers);
  headers.set("X-YM-Saved", new Date().toISOString());
  const c = await caches.open(PAGES);
  await c.put(key, new Response(body, { headers }));
}

function pageWithFallback(event, key) {
  const net = fetch(event.request);
  event.waitUntil(net.then((res) => savePage(key, res.clone())).catch(() => {}));
  const timeout = new Promise((r) => setTimeout(r, NET_TIMEOUT, "timeout"));
  return Promise.race([net.catch(() => "fail"), timeout]).then(async (first) => {
    if (first instanceof Response) return first;
    const cached = await fromCache(key);
    if (cached) return cached;
    if (first === "timeout") { try { return await net; } catch (e) {} }
    return (await caches.match("/offline")) || Response.error();
  });
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === "navigate") {
    // Déconnexion ou page de connexion : les pages gardées sont effacées
    if (url.pathname === "/logout" || url.pathname === "/login") {
      event.respondWith(clearPages().then(() => fetch(req)).catch(() => caches.match("/offline")));
      return;
    }
    // Pages de terrain : réseau d'abord, page gardée si le réseau manque ou traîne
    if (OFFLINE_PAGES.includes(url.pathname.replace(/\/$/, "")) && !url.search.includes("format=")) {
      event.respondWith(pageWithFallback(event, url.pathname.replace(/\/$/, "")));
      return;
    }
    // Autres pages : toujours le réseau ; page hors ligne sinon
    event.respondWith(fetch(req).catch(() => caches.match("/offline")));
    return;
  }
  // Fichiers statiques : cache d'abord, mise à jour en arrière-plan
  if (url.pathname.startsWith("/vendor/") || url.pathname.startsWith("/assets/")) {
    event.respondWith(
      caches.open(STATIC).then((cache) =>
        cache.match(req).then((hit) => {
          const net = fetch(req).then((res) => { if (res.ok) cache.put(req, res.clone()); return res; }).catch(() => hit);
          return hit || net;
        })
      )
    );
  }
});

/* ---------- File d'attente hors ligne ---------- */
const tellPages = () => self.clients.matchAll({ type: "window" }).then((l) => l.forEach((c) => c.postMessage({ type: "outbox" })));
const flushOutbox = () => self.ymOutbox.flush().then((r) => { if (r.sent || r.refused) tellPages(); return r; }).catch(() => null);

self.addEventListener("sync", (event) => {
  if (event.tag === "ym-outbox") event.waitUntil(flushOutbox());
});

self.addEventListener("message", (event) => {
  const d = event.data || {};
  if (d.type === "logout") event.waitUntil(clearPages());
  if (d.type === "flush") event.waitUntil(flushOutbox());
});

/* ---------- Notifications push ---------- */
const setBadge = (n) => {
  try {
    if (!self.navigator || !self.navigator.setAppBadge) return Promise.resolve();
    return n > 0 ? self.navigator.setAppBadge(n) : self.navigator.clearAppBadge();
  } catch (e) { return Promise.resolve(); }
};

self.addEventListener("push", (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch (e) { data = { body: event.data && event.data.text() }; }
  const title = data.title || "YM-TRANSIT";
  const opts = {
    body: data.body || "",
    icon: "/assets/pwa/icon-192.png",
    badge: "/assets/pwa/badge-96.png",
    tag: data.tag || undefined,
    renotify: !!data.tag,
    vibrate: [120, 60, 120],
    data: { url: data.url || "/dashboard", bon: data.bon || null, visa: data.visa || null, uid: data.uid || null },
  };
  // Bon qui attend votre visa : boutons « Viser » et « Voir le bon » (Android, ordinateur)
  if (Array.isArray(data.actions) && data.actions.length) opts.actions = data.actions.slice(0, 2);
  event.waitUntil(Promise.all([
    self.registration.showNotification(title, opts),
    typeof data.unread === "number" ? setBadge(data.unread) : null,
  ]).then(() => self.clients.matchAll({ type: "window" }).then((list) => list.forEach((c) => c.postMessage({ type: "push" })))));
});

function openUrl(url) {
  const target = new URL(url || "/dashboard", self.location.origin).href;
  return self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
    for (const c of list) {
      if (c.url.startsWith(self.location.origin) && "focus" in c) {
        return c.focus().then(() => ("navigate" in c ? c.navigate(target) : null));
      }
    }
    return self.clients.openWindow(target);
  });
}

// « Viser » depuis la notification : le visa part tout de suite, ou par la file d'attente sans réseau
function viserDepuisNotification(d) {
  const label = "Visa " + String(d.visa).toUpperCase() + " · bon n° " + d.bon + " (depuis la notification)";
  return self.ymOutbox.send({ url: "/bons/provisoir/" + d.bon + "/tick", method: "POST", json: { tick: d.visa, set: true }, label, ref: "bon-" + d.bon, uid: d.uid })
    .then((r) => {
      tellPages();
      let body;
      if (r.queued) body = r.auth ? "Session expirée : ouvrez l'application pour vous reconnecter, le visa partira ensuite." : "Pas de réseau : le visa partira dès le retour de la connexion.";
      else if (r.ok === false) body = r.message || "Le visa n'a pas pu être posé.";
      else body = r.message || "Visa enregistré.";
      return self.registration.showNotification(r.ok === false ? "Visa non posé" : r.queued ? "Visa gardé sur le téléphone" : "Visa posé", {
        body, icon: "/assets/pwa/icon-192.png", badge: "/assets/pwa/badge-96.png", tag: "visa-" + d.bon, data: { url: "/bons/visas#bon-" + d.bon },
      });
    })
    .catch(() => openUrl("/bons/visas#bon-" + d.bon));
}

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const d = event.notification.data || {};
  if (event.action === "viser" && d.bon && d.visa) {
    event.waitUntil(viserDepuisNotification(d));
    return;
  }
  event.waitUntil(openUrl(d.url || "/dashboard"));
});
