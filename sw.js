const CACHE_NAME = "husseiniya-school-offline-v10";

const CORE = [
  "./",
  "./index.html",
  "./about.html",
  "./activities.html",
  "./calendar.html",
  "./complaints.html",
  "./contact.html",
  "./faq.html",
  "./forum.html",
  "./gallery.html",
  "./honors.html",
  "./library.html",
  "./news.html",
  "./portal.html",
  "./privacy.html",
  "./results.html",
  "./services.html",
  "./student-corner.html",
  "./teachers.html",
  "./terms.html",
  "./timetable.html",
  "./guardian-notifications.html",
  "./style.css",
  "./app.js",
  "./portal.css",
  "./portal.js",
  "./forum.css",
  "./forum.js",
  "./forum-notifications.js",
  "./public-notification-optin.js",
  "./guardian-notifications.js",
  "./supabase-config.js",
  "./visit-tracker.js",
  "./school-icon.svg",
  "./school.webmanifest",
  "./assets/section-thumbnails.svg",
  "./assets/student-union-emblem.svg"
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
        keys.filter(key => key.startsWith("husseiniya-school-") && key !== CACHE_NAME)
          .map(key => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

async function fetchWithTimeout(request, timeoutMs = 3500) {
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
  const cache = await caches.open(CACHE_NAME);
  try {
    const response = await fetchWithTimeout(request);
    if (response && response.ok) {
      await cache.put(request, response.clone());
    }
    return response;
  } catch {
    const cached = await caches.match(request, { ignoreSearch: true });
    if (cached) return cached;
    if (fallbackToHome) {
      return (await caches.match("./index.html")) || Response.error();
    }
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

  if (request.mode === "navigate") {
    event.respondWith(networkFirst(request, true));
    return;
  }

  // Prefer the latest deployed asset, while retaining an offline cache fallback.
  event.respondWith(networkFirst(request));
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
    data: { url: payload.url || notification.url || "news.html" },
    tag: payload.messageId || "husseiniya-school-notice",
    renotify: false
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", event => {
  event.notification.close();
  const requested = (event.notification.data && event.notification.data.url) || "news.html";
  const targetUrl = new URL(requested, self.location.origin);
  const target = targetUrl.origin === self.location.origin ? targetUrl.href : new URL("news.html", self.location.origin).href;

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
