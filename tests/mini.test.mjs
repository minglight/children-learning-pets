// make test-mini — mini 版同步:伺服器(server/)+ 兩台模擬裝置跑真的 store.js / minidb.js / family.js。
// 不需要 Firebase 模擬器、Java、npm install。情境與 sync.test.mjs 對應(SEC-391)。
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import { Worker } from 'node:worker_threads';
import { createServer } from '../server/server.mjs';
import { openStore } from '../server/store.mjs';

const APP = ['app/sync-merge.js', 'app/store.js', 'app/minidb.js', 'app/family.js'];
const ROOT = path.join(import.meta.dirname, '..');
let srv, base, dataDir;

function device(ua) {
  const w = new Worker(new URL('./device-worker-mini.cjs', import.meta.url), { workerData: { scripts: APP, ua, base } });
  let seq = 0; const pending = new Map();
  const ready = new Promise((resolve, reject) => {
    w.on('message', (m) => { if (m.ready) return resolve(); const p = pending.get(m.id); pending.delete(m.id); if (m.error) p.reject(new Error(m.error)); else p.resolve(m.value); });
    w.on('error', reject);
  });
  const run = async (code) => { await ready; const id = ++seq; return new Promise((resolve, reject) => { pending.set(id, { resolve, reject }); w.postMessage({ id, code }); }); };
  return { run, stop: () => w.terminate() };
}
const play = (slot, body) => `{ const ST = PLS_STORE; const d = ST.load('${slot}'); ${body}; ST.save(d); await PLS_FAMILY.flush(); await PLS_FAMILY._idle(); }`;
const sync = `await PLS_FAMILY.safePoint(); await PLS_FAMILY._idle();`;
const kid = (slot) => `return PLS_STORE.load('${slot}');`;
const post = (api, body) => fetch(base + '/api/' + api, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then(async (r) => ({ status: r.status, body: await r.json() }));

let A, B;
before(async () => {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pls-mini-'));
  srv = createServer({ root: ROOT, dataDir, port: 0 });
  const port = await srv.listen();
  base = 'http://127.0.0.1:' + port;
  A = device('Mozilla/5.0 (iPad)');
  B = device('Mozilla/5.0 (Windows NT 10.0)');
});
after(async () => { await A.stop(); await B.stop(); await srv.close(); fs.rmSync(dataDir, { recursive: true, force: true }); });

// ── 伺服器本身 ──
test('伺服器:ping、頁面、不該送出的檔案', async () => {
  assert.deepEqual((await post('nope', {})).status, 404);
  const ping = await (await fetch(base + '/api/ping')).json();
  assert.equal(ping.app, 'pls-mini');
  assert.equal((await fetch(base + '/index.html')).status, 200);
  assert.equal((await fetch(base + '/app/family.js')).status, 200);
  for (const p of ['/CLAUDE.md', '/CLAUDE.local.md', '/server/store.mjs', '/.git/config', '/tests/mini.test.mjs', '/Makefile', '/firestore.rules', '/%2e%2e/etc/passwd', '/SERVER/STORE.MJS', '/CLAUDE.MD', '/CLAUDE.LOCAL.MD', '/MAKEFILE', '/Docs/export-import-schema.md', '/FIRESTORE-DEBUG.LOG', '/TESTS/package.json']) {
    assert.equal((await fetch(base + p)).status, 404, p);
  }
});

test('伺服器:API 要 JSON、擋跨站來源', async () => {
  const h = new URL(base).host;
  const raw = (headers) => fetch(base + '/api/get', { method: 'POST', headers, body: JSON.stringify({ path: 'x/a' }) }).then((r) => r.status);
  assert.equal(await raw({ 'content-type': 'text/plain' }), 415);
  assert.equal(await raw({ 'content-type': 'application/json', origin: 'https://evil.example' }), 403);
  assert.equal(await raw({ 'content-type': 'application/json', origin: 'http://' + h }), 200);
  assert.equal(await raw({ 'content-type': 'application/json' }), 200);
});

test('伺服器:交易版本衝突整筆不寫;update 不存在的文件失敗;時間戳由伺服器填', async () => {
  assert.equal((await post('commit', { reads: [{ path: 'x/a', ver: 0 }], writes: [{ op: 'set', path: 'x/a', data: { n: 1, at: { __ts: true } } }] })).status, 200);
  const g1 = (await post('get', { path: 'x/a' })).body;
  assert.equal(g1.ver, 1); assert.equal(typeof g1.data.at, 'number');
  // 兩個人都讀了 ver 1,第二個寫入要被擋,而且同一筆裡的其他寫入也不能生效
  assert.equal((await post('commit', { reads: [{ path: 'x/a', ver: 1 }], writes: [{ op: 'update', path: 'x/a', data: { n: 2 } }] })).status, 200);
  const late = await post('commit', { reads: [{ path: 'x/a', ver: 1 }], writes: [{ op: 'set', path: 'x/b', data: { n: 9 } }, { op: 'update', path: 'x/a', data: { n: 3 } }] });
  assert.equal(late.status, 409); assert.equal(late.body.code, 'conflict');
  assert.equal((await post('get', { path: 'x/b' })).body.exists, false);
  assert.equal((await post('get', { path: 'x/a' })).body.data.n, 2);
  const miss = await post('commit', { reads: [], writes: [{ op: 'update', path: 'x/none', data: { n: 1 } }] });
  assert.equal(miss.status, 404); assert.equal(miss.body.code, 'not-found');
  assert.equal((await post('get', { path: '../etc' })).status, 400);
  assert.equal((await post('get', { path: 'x' })).status, 400);   // 集合路徑不是文件
});

test('伺服器:只列直接子文件;過期的清掉;重開資料還在', async () => {
  await post('commit', { reads: [], writes: [
    { op: 'set', path: 'f/1/kids/kidL', data: { r: 1 } }, { op: 'set', path: 'f/1/kids/kidL/history/h1', data: { expireAt: Date.now() - 1000 } },
    { op: 'set', path: 'f/1/kids/kidL/history/h2', data: { expireAt: Date.now() + 100000 } }, { op: 'set', path: 'f/1/kids/kidR', data: { r: 2 } }, { op: 'set', path: 'f/10/kids/kidL', data: { r: 3 } } ] });
  assert.deepEqual((await post('list', { path: 'f/1/kids' })).body.docs.map((d) => d.id), ['kidL', 'kidR']);
  assert.deepEqual((await post('list', { path: 'f/1/kids/kidL/history' })).body.docs.map((d) => d.id), ['h1', 'h2']);
  assert.equal(srv.store.pruneExpired(), 1);
  assert.deepEqual((await post('list', { path: 'f/1/kids/kidL/history' })).body.docs.map((d) => d.id), ['h2']);
  const again = openStore(path.join(dataDir, 'pets.db'));   // 另開一個連線 = 資料真的寫進檔案
  assert.equal(again.get('f/1/kids/kidR').data.r, 2); again.close();
});

// ── 兩台裝置同步(對應 sync.test.mjs)──
let pairCode;
test('A(原本就有進度)第一次連上 mini:自動建家庭,進度與設定上傳', async () => {
  await A.run(play('kidL', `d.species = 'rabbit'; d.points = 5; d.childNickname = '小明'; d.levels.m1 = { attempts: 1, bestRate: 1, cleared: true, clears: 1 }`)
    + ` PLS_STORE.setPrizes([{ id: 'p1', name: '冰淇淋', cost: 3 }]);`);
  await A.run(`await PLS_FAMILY.start(); await PLS_FAMILY._idle();`);
  const info = await A.run(`return PLS_FAMILY.info();`);
  assert.match(info.pairCode, /^[A-Z2-9]{10}$/);
  pairCode = info.pairCode;
  assert.equal(await A.run(`return localStorage.getItem('pls.origin.mini');`), '1');
});

test('B 輸入配對碼加入:左邊小孩換成 A 的,右邊保留 B 的;設定跟著家庭', async () => {
  await B.run(play('kidL', `d.species = 'hamster'; d.points = 2`) + play('kidR', `d.species = 'owl'; d.points = 4; d.childNickname = '小美'`));
  await B.run(`await PLS_FAMILY.start(); await PLS_FAMILY._idle();`);
  const res = await B.run(`return await PLS_FAMILY.join('${pairCode.toLowerCase()}');`);
  assert.equal(res.ok, true, JSON.stringify(res));
  assert.deepEqual(res.kept, ['kidR']);
  const bL = await B.run(kid('kidL'));
  assert.equal(bL.species, 'rabbit'); assert.equal(bL.points, 5);
  assert.deepEqual((await B.run(`return PLS_STORE.getPrizes();`)).map((p) => p.name), ['冰淇淋']);
  await A.run(sync);
  assert.equal((await A.run(kid('kidR'))).species, 'owl');
  const members = await B.run(`return await PLS_FAMILY.members();`);
  assert.equal(members.length, 2);
});

test('配對碼錯 → 不能加入', async () => {
  assert.equal((await B.run(`return await PLS_FAMILY.join('ZZZZZZZZZZ');`)).reason, 'not_found');
});

test('同一個小孩兩台都玩:點數、過關次數加總', async () => {
  await A.run(play('kidL', `d.points += 2; d.levels.m1.clears += 1`));
  await B.run(play('kidL', `d.points += 10; d.levels.m1.clears += 2`));
  await A.run(sync); await B.run(sync);
  for (const D of [A, B]) { const k = await D.run(kid('kidL')); assert.equal(k.points, 17); assert.equal(k.levels.m1.clears, 4); }
});

test('不在首頁時不合併,回首頁才合併', async () => {
  await B.run(`globalThis.PLS = { currentName: 'room' };`);
  await A.run(play('kidL', `d.points += 1`));
  await B.run(play('kidL', `d.points += 1`));
  assert.equal((await B.run(kid('kidL'))).points, 18);
  await B.run(`PLS.currentName = 'home';` + sync); await A.run(sync);
  assert.equal((await B.run(kid('kidL'))).points, 19);
  assert.equal((await A.run(kid('kidL'))).points, 19);
});

test('離線照玩;連上 mini 後補同步,不改走 Firebase、不重複計分', async () => {
  await A.run(`globalThis.offline = true;` + play('kidL', `d.points += 3`));
  assert.equal((await A.run(kid('kidL'))).points, 22);   // 本機照常
  await B.run(play('kidL', `d.points += 1`));
  await A.run(`globalThis.offline = false;` + sync); await B.run(sync);
  for (const D of [A, B]) assert.equal((await D.run(kid('kidL'))).points, 23);
});

test('開機時連不上 mini(曾連過):不改走別的後端,之後連得上再同步', async () => {
  const C = device('Mozilla/5.0 (iPad)');
  try {
    await C.run(`localStorage.setItem('pls.origin.mini', '1'); globalThis.offline = true;`);
    assert.equal(await C.run(`return await PLS_FAMILY.start();`), false);
    assert.equal(await C.run(`return PLS_FAMILY.info().ready;`), false);
  } finally { await C.stop(); }
});

test('推送其實成功、只是沒收到回應:下次同步不會把點數加兩次', async () => {
  await A.run(sync); await B.run(sync);
  await A.run(`const SK = 'pls.sync.mini.kidL'; let n = 0; const orig = localStorage.setItem;
    localStorage.setItem = (k, v) => { if (k === SK && n++ > 0) return; orig(k, v); };
    { const d = PLS_STORE.load('kidL'); d.points += 3; PLS_STORE.save(d); }
    await PLS_FAMILY.flush(); await PLS_FAMILY._idle(); localStorage.setItem = orig;`);
  await B.run(play('kidL', `d.points += 1`));
  await A.run(play('kidL', `d.points += 1`)); await A.run(sync); await B.run(sync);
  assert.equal((await A.run(kid('kidL'))).points, 28);
  assert.equal((await B.run(kid('kidL'))).points, 28);
});

test('全家設定:B 改每日上限,A 同步後一樣', async () => {
  await B.run(`PLS_STORE.setDailyLimit(7); await PLS_FAMILY.flush(); await PLS_FAMILY._idle();`);
  await A.run(sync);
  assert.equal(await A.run(`return PLS_STORE.getDailyLimit();`), 7);
});

test('維運 CLI 改小孩存檔:舊版留成歷史,兩台下次同步都換成新的;還原回舊版', async () => {
  const { execFileSync } = await import('node:child_process');
  const cli = (...a) => execFileSync('node', [path.join(ROOT, 'server/cli.mjs'), ...a], { env: Object.assign({}, process.env, { PLS_DATA: dataDir }), encoding: 'utf8' });
  const fid = await A.run(`return PLS_FAMILY.info().familyId;`);
  assert.match(cli('families'), new RegExp(pairCode));
  const cur = JSON.parse(cli('get', fid, 'kidL'));
  assert.equal(cur.points, 28);
  const edited = path.join(dataDir, 'edit.json');
  fs.writeFileSync(edited, JSON.stringify(Object.assign(cur, { points: 99, name: '改過' })));
  assert.match(cli('set', fid, 'kidL', edited), /舊版存成歷史/);
  await A.run(sync); await B.run(sync);
  for (const D of [A, B]) { const k = await D.run(kid('kidL')); assert.equal(k.points, 99); assert.equal(k.name, '改過'); }
  // 改完之後照常同步
  await B.run(play('kidL', `d.points += 1`)); await A.run(sync);
  assert.equal((await A.run(kid('kidL'))).points, 100);
  const hist = cli('history', fid, 'kidL').trim().split('\n');
  const old = hist.find((l) => l.includes('before-cli'));
  assert.ok(old);
  cli('restore', fid, 'kidL', old.split(/\s+/)[0]);
  await A.run(sync); await B.run(sync);
  assert.equal((await A.run(kid('kidL'))).points, 28);
  assert.equal((await B.run(kid('kidL'))).points, 28);
  const bak = path.join(dataDir, 'bak.db');
  cli('backup', bak);
  assert.ok(fs.statSync(bak).size > 0);
});
