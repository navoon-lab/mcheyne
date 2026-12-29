// 맥체인 2독 — 오프라인 작동용 서비스 워커
// 인터넷이 되면 GitHub의 최신 파일을 받아 쓰고, 안 되거나 느리면 저장해 둔 사본으로 실행합니다.
const PREFIX = 'mcheyne-';
const CACHE = PREFIX + 'v4';
const WAIT = 4000;   // 이 시간(ms) 안에 못 받으면 사본을 먼저 열고, 새 파일은 다음에 열 때 씀
const FILES = ['./', './index.html', './manifest.json', './icon-light-192.png', './icon-light-512.png', './icon-light-maskable-512.png', './firebase-sync.js'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'no-cache' })))));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  // 같은 주소(navoon-lab.github.io)의 다른 앱이 저장한 것은 지우지 않음
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith(PREFIX) && k !== CACHE).map(k => caches.delete(k))))
  );
  self.clients.claim();
});

// 새 파일을 끝까지 받아 저장. 정상 응답(200)만 저장함 — 오류 화면이 사본을 덮지 않게
async function fromNetwork(req) {
  // no-cache: GitHub가 허락한 10분짜리 브라우저 사본을 쓰지 않고, 바뀌었는지 열 때마다 직접 확인
  const res = await fetch(req, { cache: 'no-cache' });
  if (res.status === 200) {
    const copy = res.clone();
    try { await (await caches.open(CACHE)).put(req, copy); } catch (e) {}
  }
  return res;
}

async function fromCache(req) {
  const c = await caches.open(CACHE);
  return (await c.match(req, { ignoreSearch: true })) || (req.mode === 'navigate' ? c.match('./index.html') : undefined);
}

async function answer(req, net) {
  const hit = await fromCache(req);
  if (!hit) return net;
  return Promise.race([
    net.then(res => (res.ok || res.type === 'opaqueredirect') ? res : hit, () => hit),
    new Promise(done => setTimeout(() => done(hit), WAIT))
  ]);
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  const net = fromNetwork(req);
  e.waitUntil(net.catch(() => {}));
  e.respondWith(answer(req, net));
});
