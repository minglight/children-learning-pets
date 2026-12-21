// node --test tests/ — v16 許願:一天最多 3 個、偏向正在學的關卡(app/store.js 的 wishCandidates / pickWish / getWish)。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), vm = require('vm'), path = require('path');
const mem = {};
const ls = { getItem(k) { return k in mem ? mem[k] : null; }, setItem(k, v) { mem[k] = String(v); }, removeItem(k) { delete mem[k]; } };
const win = { addEventListener() {}, localStorage: ls };
const ctx = { window: win, localStorage: ls, console, document: {}, navigator: {}, location: { search: '' } };
ctx.self = ctx.globalThis = win;
vm.createContext(ctx);
const lv = (id, items) => ({ id, name: id, sub: 's', feast: { items } });
win.PLS_CONFIG = {
  mathTiers: ['math', 'math2'],
  math: [lv('m1', ['apple']), lv('m2', ['orange']), lv('m3', ['cake']), lv('m4', ['sushi']), lv('m5', ['pizza']), lv('m6', ['bao'])],
  math2: [lv('n1', ['donut', 'mochi']), lv('n2', ['mango']), lv('n3', ['hotdog'])]
};
vm.runInContext(fs.readFileSync(path.join(__dirname, '../app/store.js'), 'utf8'), ctx);
const ST = win.PLS_STORE;
const NOW = new Date(2026, 11, 21, 12);
const day = (ago) => { const d = new Date(2026, 11, 21 - ago); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
const cleared = (ago) => ({ attempts: 10, bestRate: 1, cleared: true, plays: 1, clears: 1, lastClearDate: day(ago) });
function kid(levels) { const d = ST.load('kidL'); d.levels = levels; d.wish = null; return d; }
const ids = (a) => Array.from(a, (x) => x.id).sort();   // vm 裡的陣列換成這邊的,deepEqual 才比得了

test('正在學 = 卡著的那關 + 最後過的 + 最近 3 天過過的;很久沒碰的池子不算', () => {
  // math:m1–m4 都過了(m4 昨天過),卡在 m5;math2:n1 一個月前過,之後沒碰
  const d = kid({ m1: cleared(40), m2: cleared(30), m3: cleared(20), m4: cleared(1), n1: cleared(30) });
  const c = ST.wishCandidates(d, NOW);
  assert.deepEqual(ids(c.cur), ['m4', 'm5']);
  assert.deepEqual(ids(c.rest), ['m1', 'm2', 'm3', 'n1', 'n2']);   // m6、n3 還鎖著,拿不到
  assert.ok(!c.pool.bao && !c.pool.hotdog);
});

test('卡在第一關一直練(plays>0)也算正在學', () => {
  const d = kid({ n1: { attempts: 20, bestRate: 0.7, cleared: false, plays: 2, clears: 0, lastClearDate: null } });
  const c = ST.wishCandidates(d, NOW);
  assert.deepEqual(ids(c.cur), ['n1']);
});

test('抽願望大約 75% 來自正在學的關卡', () => {
  const d = kid({ m1: cleared(40), m2: cleared(30), m3: cleared(20), m4: cleared(1), n1: cleared(30) });
  const curFoods = new Set(['sushi', 'pizza']);
  let hit = 0; const N = 4000;
  for (let i = 0; i < N; i++) if (curFoods.has(ST.pickWish(d, Math.random, NOW).key)) hit++;
  assert.ok(hit / N > 0.7 && hit / N < 0.8, 'rate ' + hit / N);
});

test('新來的小孩(什麼都沒玩)也有願望,只從開著的第一關挑,不提示鎖著的關', () => {
  const d = kid({});
  for (let i = 0; i < 50; i++) assert.ok(['m1', 'n1'].includes(ST.pickWish(d, Math.random, NOW).lv));
});

test('今天已經過關的關卡不拿來抽(再玩只算練習),但已許的願望不會被換掉', () => {
  const d = kid({ m1: cleared(1), m2: cleared(0), n1: cleared(1) });
  for (let i = 0; i < 200; i++) assert.notEqual(ST.pickWish(d, Math.random, NOW).lv, 'm2');
  d.wish = { key: 'orange', date: ST.today(), done: false, nth: 1, lv: 'm2' };
  assert.equal(ST.getWish(d).key, 'orange');
});

test('答題結算用 peekWish:只看現有願望,不抽新的', () => {
  const d = kid({ m1: cleared(1) });
  assert.equal(ST.peekWish(d), null);
  assert.equal(d.wish, null);
  d.wish = { key: 'apple', date: ST.today(), done: false, nth: 1 };
  assert.equal(ST.peekWish(d).key, 'apple');
  d.wish.done = true;
  assert.equal(ST.peekWish(d), null);
});

test('doneAt 在未來(舊版 App 相加過)→ 當作剛吃到,30 秒後照常出下一個,不會拖好幾小時', () => {
  const d = kid({ m1: cleared(1), n1: cleared(1) });
  ST.getWish(d);
  d.wish.done = true; d.wish.doneAt = Date.now() + 5 * 3600 * 1000;
  assert.equal(ST.getWish(d).done, true, '剛吃到,先等一下');
  // 把 vm 裡的時鐘往前撥 31 秒
  vm.runInContext(`(function(){ var R = Date; var off = ${ST.WISH.NEXT_DELAY_MS + 1000};
    function F(...a) { return a.length ? new R(...a) : new R(R.now() + off); }
    F.now = function () { return R.now() + off; }; F.prototype = R.prototype; Date = F; })()`, ctx);
  try { assert.equal(ST.getWish(d).nth, 2); }
  finally { vm.runInContext('Date = Object.getPrototypeOf(new Date(0)).constructor', ctx); }
});

test('一天最多 3 個願望:吃到後過一陣子才許下一個', () => {
  const d = kid({ m1: cleared(1), m2: cleared(1), n1: cleared(1) });
  const w1 = ST.getWish(d);
  assert.equal(w1.nth, 1); assert.equal(w1.perDay, 3); assert.ok(w1.levelName);
  assert.equal(ST.getWish(d).key, w1.key, '同一天沒吃到不換');
  d.wish.done = true; d.wish.doneAt = Date.now();
  assert.equal(ST.getWish(d).done, true, '剛吃到,還不會馬上許下一個');
  d.wish.doneAt = Date.now() - ST.WISH.NEXT_DELAY_MS - 1;
  const w2 = ST.getWish(d);
  assert.equal(w2.nth, 2); assert.equal(w2.done, false);
  d.wish.done = true; d.wish.doneAt = 0;
  assert.equal(ST.getWish(d).nth, 3);
  d.wish.done = true; d.wish.doneAt = 0;
  const w4 = ST.getWish(d);
  assert.equal(w4.nth, 3); assert.equal(w4.done, true, '第 3 個吃完今天就沒了');
  d.wish.date = '2026-1-1';
  assert.equal(ST.getWish(d).nth, 1, '換日重新算');
});

test('舊存檔的 wish 沒有 nth → 載入後補 1', () => {
  mem['pls.kidR'] = JSON.stringify({ _v: 15, wish: { key: 'apple', date: '2026-12-20', done: false } });
  const d = ST.load('kidR');
  assert.equal(d.wish.nth, 1);
  assert.equal(d._v, 16);
});
