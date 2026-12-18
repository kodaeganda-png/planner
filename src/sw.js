// 서비스 워커: 알림 받기 + 앱 화면 저장(오프라인에서도 열리게)
importScripts('./config.js');
import { initializeApp } from 'firebase/app';
import { getMessaging, onBackgroundMessage } from 'firebase/messaging/sw';

const VER = 'planner-app-v6';
const SHELL = ['./', './index.html', './app.js?v=6', './config.js', './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VER).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VER).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// 같은 주소의 파일은 새 버전을 먼저 받아오고, 인터넷이 없으면 저장해 둔 것을 씀
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => {
    if (r.ok) { const c = r.clone(); caches.open(VER).then(x => x.put(e.request, c)); }
    return r;
  }).catch(() => caches.match(e.request).then(r => r || caches.match('./index.html'))));
});

const app = initializeApp(self.PLANNER.firebase);
const messaging = getMessaging(app);
// 알림 내용이 들어 있는 메시지는 Firebase가 알아서 띄움. 데이터만 온 경우 직접 띄움
onBackgroundMessage(messaging, m => {
  if (m.notification) return;
  const d = m.data || {};
  if (d.title) self.registration.showNotification(d.title, { body: d.body || '', icon: './icon-192.png', badge: './icon-192.png', data: { link: './' } });
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => {
    for (const c of cs) if ('focus' in c) return c.focus();
    return self.clients.openWindow('./');
  }));
});
