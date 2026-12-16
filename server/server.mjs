// server.mjs — 寵物小學堂 mini 版伺服器:同一個 port 提供頁面(靜態檔)和同步 API(/api/*)。
// 只聽 127.0.0.1,經 `tailscale serve` 讓 Tailscale 內網連得到。沒有套件依賴(Node 22+ 內建 sqlite)。
// 環境變數:PORT(預設 8880)、PLS_DATA(資料夾,預設 ~/.pets-data)、PLS_ROOT(頁面資料夾,預設本檔的上一層)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { openStore, StoreError } from './store.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.xml': 'application/xml; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml',
  '.webp': 'image/webp', '.ico': 'image/x-icon', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
delete MIME['.mjs'];   // 白名單:只送這些副檔名(程式 .mjs/.cjs、筆記 .md、log、備份一律不送)
// 不當成頁面送出去的東西(程式、測試、筆記、備份、隱藏檔)
const DENY = /(^|\/)\.|^\/(server|tests|docs|scraps|uploads|screenshots|room-design|node_modules)(\/|$)|\.(md|log|pid|toml|bak|mjs|cjs)$|(^|\/)(Makefile|firebase\.json|firestore\.rules)$/;

export function createServer({ root, dataDir, port }) {
  fs.mkdirSync(dataDir, { recursive: true });
  const store = openStore(path.join(dataDir, 'pets.db'));
  store.pruneExpired();
  const pruneTimer = setInterval(() => { try { store.pruneExpired(); } catch (e) { console.error('prune', e.message); } }, 6 * 3600 * 1000);
  pruneTimer.unref();

  function json(res, status, body) {
    const s = JSON.stringify(body);
    res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
    res.end(s);
  }
  function readBody(req, limit = 2 * 1024 * 1024) {
    return new Promise((resolve, reject) => {
      let n = 0; const chunks = [];
      req.on('data', (c) => { n += c.length; if (n > limit) { reject(new StoreError('too-large', 'body too large', 413)); req.destroy(); } else chunks.push(c); });
      req.on('end', () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); } catch (e) { reject(new StoreError('bad-json', 'bad json', 400)); } });
      req.on('error', reject);
    });
  }

  async function api(req, res, url) {
    if (url.pathname === '/api/ping') return json(res, 200, { app: 'pls-mini', v: 1, now: Date.now() });
    if (req.method !== 'POST') return json(res, 405, { error: 'POST only', code: 'method' });
    // 擋跨站寫入:要 application/json(別的網頁的簡單請求送不了),而且有 Origin 的話必須跟自己的 Host 相同
    if (!/^application\/json\b/i.test(req.headers['content-type'] || '')) return json(res, 415, { error: 'json only', code: 'content-type' });
    if (req.headers.origin) {
      let oh = ''; try { oh = new URL(req.headers.origin).host; } catch (e) { /* 當成不符 */ }
      if (oh !== req.headers.host) return json(res, 403, { error: 'bad origin', code: 'origin' });
    }
    const body = await readBody(req);
    if (url.pathname === '/api/get') return json(res, 200, store.get(body.path));
    if (url.pathname === '/api/list') return json(res, 200, { docs: store.list(body.path) });
    if (url.pathname === '/api/commit') { store.commit(body.reads || [], body.writes || []); return json(res, 200, { ok: true }); }
    if (url.pathname === '/api/id') return json(res, 200, { id: store.newId() });
    return json(res, 404, { error: 'no such api', code: 'not-found' });
  }

  function serveStatic(req, res, url) {
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
    let p;
    try { p = decodeURIComponent(url.pathname); } catch (e) { res.writeHead(400); return res.end(); }
    if (p.endsWith('/')) p += 'index.html';
    // APFS 不分大小寫:一律轉小寫再比對,而且副檔名要在白名單裡(fail closed)
    const lp = p.toLowerCase();
    if (DENY.test(lp) || p.includes('..') || !MIME[path.extname(lp)]) { res.writeHead(404); return res.end('not found'); }
    const file = path.join(root, p);
    if (!file.startsWith(root + path.sep)) { res.writeHead(404); return res.end('not found'); }
    fs.stat(file, (err, st) => {
      if (err || !st.isFile()) { res.writeHead(404); return res.end('not found'); }
      // 頁面程式每次都向伺服器確認(離線快取由 sw.js 管),避免新舊檔案混著
      res.writeHead(200, { 'content-type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'content-length': st.size, 'cache-control': 'no-cache' });
      if (req.method === 'HEAD') return res.end();
      fs.createReadStream(file).pipe(res);
    });
  }

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://x');
      if (url.pathname.startsWith('/api/')) return await api(req, res, url);
      return serveStatic(req, res, url);
    } catch (e) {
      if (e instanceof StoreError) return json(res, e.status, { error: e.message, code: e.code });
      console.error(new Date().toISOString(), req.method, req.url, e);
      if (!res.headersSent) json(res, 500, { error: 'server error', code: 'internal' });
    }
  });
  return { server, store, listen: () => new Promise((r) => server.listen(port, '127.0.0.1', () => r(server.address().port))), close: () => new Promise((r) => { clearInterval(pruneTimer); server.close(() => { store.close(); r(); }); }) };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = path.resolve(process.env.PLS_ROOT || path.join(HERE, '..'));
  const dataDir = process.env.PLS_DATA || path.join(os.homedir(), '.pets-data');
  const port = Number(process.env.PORT || 8880);
  const s = createServer({ root, dataDir, port });
  s.listen().then((p) => console.log(new Date().toISOString(), 'pets server on 127.0.0.1:' + p, 'root', root, 'data', dataDir));
  for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => s.close().then(() => process.exit(0)));
}
