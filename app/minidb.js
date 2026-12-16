// minidb.js — 連 mini 自己 host 的同步伺服器(server/server.mjs),介面刻意做成 family.js 用到的那一小部分 Firestore:
// collection().doc().get/set/update/delete、collection().get()、runTransaction。
// 只有頁面是從 mini 開的(同網域有 /api/ping 回 pls-mini)才會啟用;從 GitHub Pages 開時 ready() 回 null,family.js 改走 Firebase。
// ⚠ fail-soft:連不上就回 null / 丟錯,由 family.js 安靜略過,絕不影響本機遊戲。
(function () {
  var MARK = 'pls.origin.mini';        // 這個網域確認過是 mini 版之後記下來,之後離線開也知道要等 mini、不改走 Firebase
  var TIMEOUT_MS = 15000;
  var MAX_TX_TRIES = 6;

  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function randId(n) {
    var chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789', s = '';
    for (var i = 0; i < n; i++) s += chars[Math.floor(Math.random() * chars.length)];
    return s;
  }
  function deviceUid() {
    var u = lsGet('pls.mini.uid');
    if (!u) { u = 'd' + randId(19); lsSet('pls.mini.uid', u); }
    return u;
  }

  function post(api, body) {
    var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = ctl ? setTimeout(function () { ctl.abort(); }, TIMEOUT_MS) : null;
    return fetch('/api/' + api, {
      method: api === 'ping' ? 'GET' : 'POST', headers: { 'content-type': 'application/json' },
      body: api === 'ping' ? undefined : JSON.stringify(body || {}), cache: 'no-store', signal: ctl ? ctl.signal : undefined
    }).then(function (res) {
      return res.json().then(function (j) {
        if (!res.ok) { var e = new Error((j && j.error) || ('http ' + res.status)); e.code = (j && j.code) || ('http-' + res.status); e.status = res.status; throw e; }
        return j;
      });
    }).then(function (j) { if (timer) clearTimeout(timer); return j; }, function (e) { if (timer) clearTimeout(timer); throw e; });
  }

  function snap(path, r) {
    var id = path.split('/').pop();
    return { exists: !!r.exists, id: id, ref: docRef(path), ver: r.ver || 0, data: function () { return r.exists ? r.data : undefined; } };
  }
  function docRef(path) {
    var ref = {
      id: path.split('/').pop(), path: path,
      collection: function (name) { return collRef(path + '/' + name); },
      get: function () { return post('get', { path: path }).then(function (r) { return snap(path, r); }); },
      set: function (data) { return post('commit', { reads: [], writes: [{ op: 'set', path: path, data: data }] }).then(function () {}); },
      update: function (data) { return post('commit', { reads: [], writes: [{ op: 'update', path: path, data: data }] }).then(function () {}); },
      delete: function () { return post('commit', { reads: [], writes: [{ op: 'delete', path: path }] }).then(function () {}); }
    };
    return ref;
  }
  function collRef(path) {
    return {
      path: path,
      doc: function (id) { return docRef(path + '/' + (id || randId(20))); },
      add: function (data) { var r = docRef(path + '/' + randId(20)); return r.set(data).then(function () { return r; }); },
      get: function () {
        return post('list', { path: path }).then(function (r) {
          var docs = r.docs.map(function (d) { return snap(path + '/' + d.id, { exists: true, data: d.data, ver: d.ver }); });
          return { size: docs.length, empty: !docs.length, docs: docs, forEach: function (fn) { docs.forEach(fn); } };
        });
      }
    };
  }

  // 交易:讀的文件記下版本,寫入時伺服器確認版本沒變才成功;被別台搶先(409)就整個重跑
  function runTransaction(fn) {
    function attempt(n) {
      var reads = {}, writes = [];
      var tx = {
        get: function (ref) {
          return post('get', { path: ref.path }).then(function (r) { reads[ref.path] = r.ver || 0; return snap(ref.path, r); });
        },
        set: function (ref, data) { writes.push({ op: 'set', path: ref.path, data: data }); return tx; },
        update: function (ref, data) { writes.push({ op: 'update', path: ref.path, data: data }); return tx; },
        delete: function (ref) { writes.push({ op: 'delete', path: ref.path }); return tx; }
      };
      return Promise.resolve(fn(tx)).then(function (result) {
        // 沒讀過就要寫的文件(例如 set 新文件)當成「必須還不存在」會太嚴格,所以只檢查有讀過的
        var rs = Object.keys(reads).map(function (p) { return { path: p, ver: reads[p] }; });
        return post('commit', { reads: rs, writes: writes }).then(function () { return result; });
      }).catch(function (e) {
        if (e && e.code === 'conflict' && n < MAX_TX_TRIES) return attempt(n + 1);
        throw e;
      });
    }
    return attempt(1);
  }

  var db = { collection: collRef, runTransaction: runTransaction };
  var envP = null;

  // 回 env({db, uid, projectId:'mini', mini:true, ts, expireAt}),不是 mini 版就回 null
  function ready() {
    if (envP) return envP;
    envP = post('ping').then(function (j) {
      if (j && j.app === 'pls-mini') {
        lsSet(MARK, '1');
        return { db: db, uid: deviceUid(), projectId: 'mini', mini: true, ts: function () { return { __ts: true }; }, expireAt: function (ms) { return ms; } };
      }
      return null;
    }, function () { return null; }).then(function (e) { if (!e) envP = null; return e; });
    return envP;
  }
  window.PLS_MINIDB = { ready: ready, isMiniOrigin: function () { return lsGet(MARK) === '1' || /\.ts\.net$/.test(location.hostname); }, _db: db };
})();
