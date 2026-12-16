#!/usr/bin/env node
// cli.mjs — 直接讀寫 mini 上的寵物小學堂存檔(給秘書維運用,不經網路)。
// 用法:node server/cli.mjs <指令> …    資料夾用環境變數 PLS_DATA(預設 ~/.pets-data)
//   families                          列出家庭(配對碼、小孩進度摘要)
//   show [fid] [slot]                 看小孩存檔摘要(物種、積分、配件圖鑑、珍藏)
//   get <fid> <slot>                  印出整份小孩存檔 JSON
//   set <fid> <slot> <file.json>      用檔案換掉小孩存檔:舊的先存成歷史(before-cli),各裝置下次同步會整份換成新的
//   history <fid> <slot>              列歷史
//   restore <fid> <slot> <historyId>  還原成某筆歷史(同 set,來源是歷史)
//   backup <file>                     用 SQLite VACUUM INTO 備份整個資料庫
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { openStore } from './store.mjs';

const dataDir = process.env.PLS_DATA || path.join(os.homedir(), '.pets-data');
const [cmd, ...args] = process.argv.slice(2);
const HISTORY_KEEP_MS = 30 * 86400000;

function famIds(store) { return store.raw.prepare("SELECT DISTINCT substr(path, 10, instr(substr(path, 10), '/') - 1) AS id FROM docs WHERE path LIKE 'families/%/%' ").all().map((r) => r.id); }
function summary(d) {
  if (!d) return '(沒有資料)';
  const deco = d.decoDex || {};
  return `物種 ${d.species || '-'}｜積分 ${d.points ?? '-'}｜暱稱 ${d.childNickname || '-'}｜目前頭飾 ${d.growth && d.growth.deco != null ? d.growth.deco : '-'}｜圖鑑 ${Object.keys(deco).map((k) => k + ':' + (deco[k] || []).map((b) => (b ? '●' : '○')).join('')).join(' ') || '-'}｜珍藏 ${(d.collection || []).length} 隻`;
}
function die(msg) { console.error(msg); process.exit(1); }

function setKid(store, fid, slot, data, reason) {
  const p = `families/${fid}/kids/${slot}`;
  const cur = store.get(p);
  if (!cur.exists) die('找不到小孩存檔 ' + p);
  const now = Date.now();
  const hid = store.newId();
  store.commit([{ path: p, ver: cur.ver }], [
    { op: 'set', path: `${p}/history/${hid}`, data: { rev: cur.data.rev, data: cur.data.data, at: { __ts: true }, by: 'cli', reason, expireAt: now + HISTORY_KEEP_MS } },
    { op: 'update', path: p, data: { data, rev: cur.data.rev + 1, updatedAt: { __ts: true }, by: 'cli', restoredAt: now } }
  ], now);
  console.log(`已寫入 ${p}:rev ${cur.data.rev} → ${cur.data.rev + 1};舊版存成歷史 ${hid}(${reason})`);
}

const store = openStore(path.join(dataDir, 'pets.db'));
try {
  if (cmd === 'families') {
    for (const id of famIds(store)) {
      const f = store.get('families/' + id);
      if (!f.exists) continue;
      console.log(`家庭 ${id}  配對碼 ${f.data.pairCode}  裝置 ${store.list(`families/${id}/members`).length} 台`);
      for (const slot of ['kidL', 'kidR']) { const k = store.get(`families/${id}/kids/${slot}`); console.log(`  ${slot} rev ${k.exists ? k.data.rev : '-'}：${summary(k.exists ? k.data.data : null)}`); }
    }
  } else if (cmd === 'show') {
    const ids = args[0] ? [args[0]] : famIds(store).filter((i) => store.get('families/' + i).exists);
    for (const id of ids) for (const slot of args[1] ? [args[1]] : ['kidL', 'kidR']) { const k = store.get(`families/${id}/kids/${slot}`); console.log(`${id}/${slot} rev ${k.exists ? k.data.rev : '-'}：${summary(k.exists ? k.data.data : null)}`); }
  } else if (cmd === 'get') {
    const k = store.get(`families/${args[0]}/kids/${args[1]}`);
    if (!k.exists) die('找不到'); console.log(JSON.stringify(k.data.data, null, 2));
  } else if (cmd === 'set') {
    const data = JSON.parse(fs.readFileSync(args[2], 'utf8'));
    if (!data || typeof data !== 'object' || Array.isArray(data)) die('檔案內容不是小孩存檔物件');
    if (typeof data._v !== 'number') die('缺 _v(schema 版本),看起來不是完整的小孩存檔,不寫入');
    setKid(store, args[0], args[1], data, 'before-cli');
  } else if (cmd === 'history') {
    for (const h of store.list(`families/${args[0]}/kids/${args[1]}/history`).reverse()) console.log(`${h.id}  rev ${h.data.rev}  ${new Date(h.data.at).toLocaleString('zh-TW')}  ${h.data.reason}  ${summary(h.data.data)}`);
  } else if (cmd === 'restore') {
    const h = store.get(`families/${args[0]}/kids/${args[1]}/history/${args[2]}`);
    if (!h.exists) die('找不到這筆歷史'); setKid(store, args[0], args[1], h.data.data, 'before-cli-restore');
  } else if (cmd === 'backup') {
    if (!args[0] || fs.existsSync(args[0])) die('請給一個還不存在的檔名');
    store.raw.exec(`VACUUM INTO '${args[0].replace(/'/g, "''")}'`); console.log('已備份到 ' + args[0]);
  } else {
    console.log(fs.readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(1, 11).join('\n').replace(/^\/\/ ?/gm, ''));
  }
} finally { store.close(); }
