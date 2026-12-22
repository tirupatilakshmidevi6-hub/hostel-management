/* Push notifications, loaded into the app's service worker (vite.config.js -> workbox.importScripts).
   - "push": shows the notification sent by the backend ({ title, body, link, tag }) with the app icon
     and tells open app windows to refresh the bell count.
   - "notificationclick": opens the app at the notification's link, or focuses an open app window. */

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : '' };
  }

  event.waitUntil(
    (async () => {
      await self.registration.showNotification(data.title || 'Hostel Manager', {
        body: data.body || '',
        icon: '/icons/icon-192.png',
        badge: '/icons/icon-192.png',
        tag: data.tag,
        data: { link: data.link || '/' },
      });
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      windows.forEach((client) => client.postMessage({ type: 'hm-notification' }));
    })()
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  // Only pages of this app (the link is a path like "/payments?status=due")
  const link = String(event.notification.data?.link || '/');
  const url = new URL(link.startsWith('/') ? link : '/', self.location.origin).href;

  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const open = windows.find((client) => new URL(client.url).origin === self.location.origin);
      if (open) {
        await open.focus();
        if ('navigate' in open) await open.navigate(url);
        return;
      }
      await self.clients.openWindow(url);
    })()
  );
});
