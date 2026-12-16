// store.mjs — 寵物小學堂 mini 版的文件資料庫(SQLite)。
// 長得像 Firestore 的一小部分:文件路徑 `families/<id>/kids/kidL`、集合列表、
// 「讀了某版本、寫入時版本沒變才成功」的交易(commit)。給 app/minidb.js 用。
import { DatabaseSync } from 'node:sqlite';
import { randomBytes } from 'node:crypto';

const SEG = /^[A-Za-z0-9_-]{1,64}$/;
export const MAX_DOC_BYTES = 1024 * 1024;

export class StoreError extends Error {
  constructor(code, message, status) { super(message || code); this.code = code; this.status = status || 400; }
}

function segs(path) {
  const a = String(path || '').split('/');
  if (!a.length || !a.every((s) => SEG.test(s))) throw new StoreError('bad-path', 'bad path: ' + path);
  return a;
}
function docPath(path) { const a = segs(path); if (a.length % 2 !== 0) throw new StoreError('bad-path', 'not a document path: ' + path); return a.join('/'); }
function collPath(path) { const a = segs(path); if (a.length % 2 !== 1) throw new StoreError('bad-path', 'not a collection path: ' + path); return a.join('/'); }

// 資料裡的 {__ts:true} 換成伺服器時間(毫秒);只看最上層欄位
function stamp(data, now) {
  if (data === null || typeof data !== 'object' || Array.isArray(data)) throw new StoreError('bad-data', 'data must be an object');
  const out = {};
  for (const k of Object.keys(data)) {
    const v = data[k];
    out[k] = v && typeof v === 'object' && !Array.isArray(v) && v.__ts === true && Object.keys(v).length === 1 ? now : v;
  }
  return out;
}

export function openStore(file) {
  const db = new DatabaseSync(file);
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS docs(path TEXT PRIMARY KEY, data TEXT NOT NULL, ver INTEGER NOT NULL, updated INTEGER NOT NULL);`);
  const qGet = db.prepare('SELECT data, ver FROM docs WHERE path = ?');
  const qPut = db.prepare('INSERT INTO docs(path, data, ver, updated) VALUES(?,?,?,?) ON CONFLICT(path) DO UPDATE SET data=excluded.data, ver=excluded.ver, updated=excluded.updated');
  const qDel = db.prepare('DELETE FROM docs WHERE path = ?');
  const qList = db.prepare("SELECT path, data, ver FROM docs WHERE path >= ?1 AND path < ?2 AND instr(substr(path, length(?1) + 1), '/') = 0 ORDER BY path");

  function get(path) {
    const p = docPath(path);
    const row = qGet.get(p);
    return row ? { exists: true, data: JSON.parse(row.data), ver: row.ver } : { exists: false, data: null, ver: 0 };
  }
  function list(path) {
    const c = collPath(path) + '/';
    const hi = c.slice(0, -1) + '0';   // '/' 的下一個字元,涵蓋所有 c 開頭的路徑
    return qList.all(c, hi).map((r) => ({ id: r.path.slice(c.length), data: JSON.parse(r.data), ver: r.ver }));
  }
  function put(p, data, ver, now) {
    const s = JSON.stringify(data);
    if (Buffer.byteLength(s) > MAX_DOC_BYTES) throw new StoreError('too-large', 'document too large', 413);
    qPut.run(p, s, ver, now);
  }

  // reads: [{path, ver}] 讀的時候看到的版本(0=不存在);writes: [{op:'set'|'update'|'delete', path, data}]
  // 全部在同一個 IMMEDIATE 交易裡:任一個讀的版本對不上就整筆不寫,回 conflict。
  function commit(reads, writes, now = Date.now()) {
    if (!Array.isArray(reads) || !Array.isArray(writes) || writes.length > 50 || reads.length > 50) throw new StoreError('bad-request', 'bad commit');
    db.exec('BEGIN IMMEDIATE');
    try {
      for (const r of reads) {
        const cur = qGet.get(docPath(r.path));
        if ((cur ? cur.ver : 0) !== (r.ver | 0)) { db.exec('ROLLBACK'); throw new StoreError('conflict', 'version changed: ' + r.path, 409); }
      }
      for (const w of writes) {
        const p = docPath(w.path);
        const cur = qGet.get(p);
        if (w.op === 'delete') { qDel.run(p); continue; }
        const data = stamp(w.data, now);
        if (w.op === 'set') { put(p, data, (cur ? cur.ver : 0) + 1, now); continue; }
        if (w.op === 'update') {
          if (!cur) throw new StoreError('not-found', 'no document to update: ' + p, 404);
          put(p, Object.assign(JSON.parse(cur.data), data), cur.ver + 1, now);
          continue;
        }
        throw new StoreError('bad-request', 'bad op: ' + w.op);
      }
      db.exec('COMMIT');
    } catch (e) {
      try { db.exec('ROLLBACK'); } catch (_) { /* 已經 rollback 了 */ }
      throw e;
    }
  }

  // 過期的歷史(docs 的 expireAt 欄位,毫秒)定期清掉
  function pruneExpired(now = Date.now()) {
    const r = db.prepare("DELETE FROM docs WHERE json_valid(data) AND json_type(data, '$.expireAt') IN ('integer','real') AND json_extract(data, '$.expireAt') < ?").run(now);
    return Number(r.changes);
  }
  function newId() { return randomBytes(15).toString('base64url').slice(0, 20); }
  return { get, list, commit, pruneExpired, newId, close: () => db.close(), raw: db };
}
