const CACHE_NAME = "husseiniya-school-v7";
const CORE = [
  "./",
  "./index.html",
  "./style.css",
  "./app.js",
  "./supabase-config.js",
  "./portal.html",
  "./portal.css",
  "./portal.js",
  "./forum.html",
  "./forum.css",
  "./forum.js",
  "./forum-notifications.js",
  "./school-icon.svg",
  "./school.webmanifest",
  "./guardian-notifications.html"
];

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(CORE))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

async function fetchWithTimeout(request, timeoutMs = 4500) {
  let timer;
  try {
    return await Promise.race([
      fetch(request),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("network-timeout")), timeoutMs);
      })
    ]);
  } finally {
    clearTimeout(timer);
  }
}

async function networkFirst(request, fallbackToHome = false) {
  try {
    const response = await fetchWithTimeout(request);
    if (response && response.ok) {
      const cache = await caches.open(CACHE_NAME);
      await cache.put(request, response.clone());
    }
    return response;
  } catch {
    const cached = await caches.match(request) || await caches.match(request, { ignoreSearch: true });
    if (cached) return cached;
    if (fallbackToHome) return (await caches.match("./index.html")) || Response.error();
    return Response.error();
  }
}

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (
    url.pathname.includes("/rest/v1/") ||
    url.pathname.includes("/auth/v1/") ||
    url.pathname.includes("/functions/v1/")
  ) return;

  event.respondWith(networkFirst(request, request.mode === "navigate"));
});


self.addEventListener("push", event => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { notification: { body: event.data ? event.data.text() : "" } };
  }
  const notification = payload.notification || payload.data || {};
  const title = notification.title || "مدرسة الحسينية الثانوية العسكرية";
  const options = {
    body: notification.body || "لديك إشعار جديد من المدرسة. افتح بوابة المدرسة لمراجعته.",
    icon: "./school-icon.svg",
    badge: "./school-icon.svg",
    data: { url: "guardian-notifications.html" },
    tag: payload.messageId || "husseiniya-school-notice",
    renotify: false
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", event => {
  event.notification.close();
  const target = new URL(
    (event.notification.data && event.notification.data.url) || "forum.html",
    self.location.origin
  ).href;

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(clients => {
      for (const client of clients) {
        if ("focus" in client) {
          client.navigate(target);
          return client.focus();
        }
      }
      return self.clients.openWindow(target);
    })
  );
});
