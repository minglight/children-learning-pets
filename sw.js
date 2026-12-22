// sw.js — 離線快取(cache-first)
const VERSION = 'pls-v98';
const ASSETS = [
  '.',
  'index.html',
  'manifest.json',
  'icon-192.png',
  'icon-512.png',
  'app/config.js',
  'app/gen.js',
  'app/chinese.js',
  'app/bank.js',
  'app/store.js',
  'app/cloud.js',
  'app/minidb.js',
  'app/sync-merge.js',
  'app/family.js',
  'app/art.js',
  'app/pets.js',
  'app/actor.js',
  'app/actors/husky.js',
  'app/actors/chick.js',
  'app/actors/giraffe.js',
  'app/toys.js',
  'app/visuals.js',
  'app/main.js',
  'app/points.js',
  'app/dex.js',
  'app/screens.js',
  'app/room.js',
  'app/visit.js',
  'app/lifecycle.js',
  'app/lessons.js',
  'app/quiz.js',
  'app/lesson.js',
  'app/letters.js',
  'app/handwriting.js',
  'app/english.js',
  'questions/unit6.xml',
  'questions/unit7.xml',
  'questions/unit8.xml',
  'questions/unit9.xml'
  // admin.html / app/admin.js 刻意不放進來:後台本來就需要即時連網,不需要離線支援。
];

self.addEventListener('install', function (e) {
  e.waitUntil(
    // cache:'reload' 跳過瀏覽器 HTTP 快取:不然新 SW 可能把「新舊混著」的檔案存進新版快取(部分檔案是舊的 → 畫面缺東西)
    caches.open(VERSION).then(function (c) {
      return Promise.all(ASSETS.map(function (u) {
        return fetch(new Request(u, { cache: 'reload' })).then(function (res) {
          if (!res.ok) throw new Error('sw install: ' + u + ' ' + res.status);
          return c.put(u, res);
        });
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== VERSION; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (e) {
  // 同步 API 不走快取(連不上就讓 fetch 自己失敗,family.js 會安靜略過)
  if (new URL(e.request.url).pathname.indexOf('/api/') === 0) return;
  // Firebase／Google 的連線(Firestore 串流、登入)一律不經 SW,免得串流被快取或改寫
  var host = new URL(e.request.url).hostname;
  if (host.indexOf('googleapis.com') >= 0 || host.indexOf('firebaseio.com') >= 0 || host.indexOf('google.com') >= 0) return;
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then(function (hit) {
      if (hit) return hit;
      return fetch(e.request).then(function (res) {
        // 跑過一次就把字體等外部資源也存起來,確保離線可用
        if (res.ok && (e.request.url.indexOf('fonts.g') >= 0 || e.request.url.indexOf(self.location.origin) === 0)) {
          const clone = res.clone();
          caches.open(VERSION).then(function (c) { c.put(e.request, clone); });
        }
        return res;
      }).catch(function () { return caches.match('index.html'); });
    })
  );
});
