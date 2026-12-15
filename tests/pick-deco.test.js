// node --test tests/ — SEC-386:升大寶抽配件先抽未收集款式(app/store.js 的 pickDeco)。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), vm = require('vm'), path = require('path');
const win = { addEventListener() {}, localStorage: { getItem() { return null; }, setItem() {}, removeItem() {} } };
const ctx = { window: win, localStorage: win.localStorage, console, document: {}, navigator: {}, location: { search: '' } };
ctx.self = ctx.globalThis = win;
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../app/store.js'), 'utf8'), ctx);
const { pickDeco, DECO_N } = win.PLS_STORE;

test('只剩一款沒收集 → 一定抽到那款', () => {
  const dex = { rabbit: [true, true, false, true, true] };
  for (const r of [0, 0.3, 0.99]) assert.equal(pickDeco(dex, 'rabbit', () => r), 2);
});
test('已收集的款式永遠不會被抽到', () => {
  const dex = { rabbit: [true, false, true, false, false] };
  for (let i = 0; i < 200; i++) assert.ok([1, 3, 4].includes(pickDeco(dex, 'rabbit')));
});
test('沒有圖鑑 / 別的物種有收集 → 5 款都抽得到', () => {
  const seen = new Set();
  for (let i = 0; i < DECO_N; i++) seen.add(pickDeco({ hamster: [true, true, true, true, true] }, 'rabbit', () => i / DECO_N));
  assert.equal(seen.size, DECO_N);
  assert.equal(pickDeco(null, 'rabbit', () => 0), 0);
});
test('5 款收齊 → 全部亂抽,仍在 0–4', () => {
  const dex = { rabbit: [true, true, true, true, true] };
  const seen = new Set();
  for (let i = 0; i < DECO_N; i++) seen.add(pickDeco(dex, 'rabbit', () => i / DECO_N));
  assert.equal(seen.size, DECO_N);
  assert.ok(pickDeco(dex, 'rabbit', () => 0.9999999) <= 4);
});
