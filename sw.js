/* Service Worker для «Наша Верея» — фоновые push-уведомления и офлайн-кэш оболочки */
const CACHE_NAME = "nasha-vereya-shell-v1";
const SHELL_FILES = ["./", "./index.html", "./manifest.json"];

self.addEventListener("install", function (event) {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return cache.addAll(SHELL_FILES).catch(function () {});
    })
  );
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(
        keys.map(function (key) {
          if (key !== CACHE_NAME) return caches.delete(key);
        })
      );
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener("fetch", function (event) {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.origin !== location.origin) return;

  event.respondWith(
    fetch(event.request)
      .then(function (networkResp) {
        const clone = networkResp.clone();
        caches.open(CACHE_NAME).then(function (cache) {
          cache.put(event.request, clone);
        });
        return networkResp;
      })
      .catch(function () {
        return caches.match(event.request);
      })
  );
});

/* Приём фоновых Web Push уведомлений (когда приложение свёрнуто или закрыто) */
self.addEventListener("push", function (event) {
  let payload = {
    title: "Наша Верея",
    body: "Новое обновление в городском путеводителе",
    url: "./",
    icon: "./icon-192.png"
  };

  if (event.data) {
    try {
      const raw = event.data.json();
      if (raw.title) payload.title = raw.title;
      if (raw.body || raw.alert || raw.message) {
        payload.body = raw.body || raw.alert || raw.message;
      }
      if (raw.url || (raw.custom && raw.custom.u)) {
        payload.url = raw.url || raw.custom.u;
      }
      if (raw.icon) payload.icon = raw.icon;
    } catch (e) {
      const txt = event.data.text();
      if (txt) payload.body = txt;
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: payload.icon,
      badge: payload.icon,
      vibrate: [200, 100, 200],
      tag: "nasha-vereya-update",
      renotify: true,
      data: { url: payload.url || "./" }
    })
  );
});

/* Открытие приложения при нажатии на системное пуш-уведомление */
self.addEventListener("notificationclick", function (event) {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || "./";

  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then(function (clientList) {
      for (const client of clientList) {
        if ("focus" in client) {
          if ("navigate" in client) {
            client.navigate(targetUrl).catch(function () {});
          }
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
    })
  );
});
