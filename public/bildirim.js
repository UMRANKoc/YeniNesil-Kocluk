// Hatırlatmayı telefonda gösterir. Servis çalışanına vite.config.ts ile eklenir.
self.addEventListener('push', (e) => {
  let v = {};
  try {
    v = e.data.json();
  } catch {
    /* Boş gelirse de bir şey gösterilir, yoksa tarayıcı izni kapatır. */
  }
  e.waitUntil(self.registration.showNotification('Yeni Nesil Koçluk', { body: v.metin || 'Yeni bir haber var.', tag: v.tur || 'haber', icon: 'simge-192.png', lang: 'tr', data: { yol: v.yol || '' } }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const { yol } = e.notification.data;
  e.waitUntil((async () => {
    const [acik] = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (!acik) return self.clients.openWindow(self.registration.scope + '#/' + yol);
    await acik.focus();
    acik.postMessage({ hatirlatma: yol });
  })());
});
