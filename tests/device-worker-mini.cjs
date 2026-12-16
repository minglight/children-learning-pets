// 一台模擬裝置(worker thread),連 mini 版同步伺服器:自己一份 localStorage,載入 App 真的
// config.js / sync-merge.js / store.js / minidb.js / family.js。fetch('/api/…') 轉到測試伺服器。
const { parentPort, workerData } = require('node:worker_threads');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const g = globalThis;
g.window = g;
const store = new Map();
g.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => { store.set(k, String(v)); },
  removeItem: (k) => { store.delete(k); },
  _dump: () => Object.fromEntries(store)
};
Object.defineProperty(g, 'navigator', { value: { userAgent: workerData.ua || 'Mozilla/5.0 (iPad)', maxTouchPoints: 5 }, configurable: true });
g.document = { visibilityState: 'visible', addEventListener() {} };
const realFetch = g.fetch;
g.offline = false;   // 測試用:true 就像連不上 mini
g.fetch = (url, opt) => {
  if (g.offline) return Promise.reject(new TypeError('fetch failed (offline)'));
  return realFetch(String(url).startsWith('/') ? workerData.base + url : url, opt);
};

function load(rel) { vm.runInThisContext(fs.readFileSync(path.join(ROOT, rel), 'utf8'), { filename: rel }); }
load('app/config.js');
for (const f of workerData.scripts) load(f);

const AsyncFunction = (async () => {}).constructor;
parentPort.on('message', async ({ id, code }) => {
  try {
    const value = await new AsyncFunction(code)();
    parentPort.postMessage({ id, value: value === undefined ? null : JSON.parse(JSON.stringify(value)) });
  } catch (e) {
    parentPort.postMessage({ id, error: (e && e.stack) || String(e) });
  }
});
parentPort.postMessage({ ready: true });
