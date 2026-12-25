// Zeigt ohne Internet eine Erklärung statt einer Fehlerseite des Browsers.
// Gespeichert wird nur diese eine Seite. Persönliche Seiten und Werte landen nie im Zwischenspeicher.
const CACHE = "offline-1"; // Bei jeder Änderung an offline.html hochzählen.
const PAGE = "/offline.html";

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.add(new Request(PAGE, { cache: "reload" }))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys()
    .then((names) => Promise.all(names.filter((name) => name !== CACHE).map((name) => caches.delete(name))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", (event) => {
  // Alles außer dem Öffnen einer Seite geht seinen normalen Weg, ebenso der Download der eigenen Daten.
  if (event.request.mode !== "navigate" || new URL(event.request.url).pathname === "/konto/export") return;
  event.respondWith(fetch(event.request).catch(() => caches.match(PAGE)));
});

// Tägliche Erinnerung. Der Server schickt nie Inhalt mit, deshalb stehen auch auf dem Sperrbildschirm keine Werte.
self.addEventListener("push", (event) => {
  event.waitUntil(self.registration.showNotification("Zeit für deinen Eintrag", { body: "Tippe hier, um dein Tagebuch zu öffnen.", icon: "/symbole/app-192.png", tag: "erinnerung" }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(self.clients.matchAll({ type: "window" }).then(async ([open]) => {
    if (!open) return self.clients.openWindow("/tagebuch");
    // Zuerst nach vorn: Nur solange die Mitteilung frisch angetippt ist, darf der Service Worker das.
    await open.focus();
    // Neu laden würde einen angefangenen Eintrag verwerfen.
    if (!new URL(open.url).pathname.startsWith("/tagebuch")) await open.navigate("/tagebuch");
  }));
});
