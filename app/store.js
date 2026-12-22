// store.js — 本機進度(localStorage,兩個小孩各自獨立存檔)
// ⚠ 改動儲存/匯出結構前,務必閱讀 docs/export-import-schema.md 與 CLAUDE.md 的相容規則。
(function () {
  const KEY = function (slot) { return 'pls.' + slot; };

  // v9:存檔改成「以小孩為單位」。slot = 左/右小孩(pls.kidL / pls.kidR);
  //     species = 這個小孩目前在養的物種(可從 8 種挑,大寶畢業後重選)。
  const SLOTS = ['kidL', 'kidR'];
  const SLOT_NAMES = { kidL: '左邊', kidR: '右邊' };
  // 舊版以物種為鍵(pls.rabbit / pls.hamster)→ 對應到左/右小孩,首次讀取時自動搬遷。
  const LEGACY_SLOT = { kidL: 'rabbit', kidR: 'hamster' };

  // 目前匯出檔的 schema 版本。動到結構就 +1,並更新 docs/export-import-schema.md。
  // v2:每筆寵物新增 points(可兌換積分)、hwEarned(手寫練習累計給分),daily 新增 hw(今日手寫輪數)。
  // v3:每筆寵物新增 hwRound(本輪已描完的字母清單;描滿 A–Z 大寫+a–z 小寫共 52 個才 +1 分)。
  // v4:電子雞化 — 新增 inv(背包:食物/玩具數量)、growth(成長值 xp)、care(今日餵食/陪玩計數)。
  // v5:新增 wish(寵物今日許願的食物;餵中成長值加倍)、dex(圖鑑:吃過的食物/玩過的玩具)。
  // v6:移除佈置/換擺設功能 — migration 把 home 各格的食物/玩具轉進 inv 背包(deluxe 算 2 份)後清空格子。
  //     GROW 加重:FEED_XP 4、PLAY_XP 6、DAILY_BONUS 2。
  // v7:神秘金色食物 — inv 新增 gold(金色食物數量,與 foods 同 key 空間);
  //     數學過關 1/10 機率整份獎勵變金色,餵金色食物成長值 ×2(與許願加倍可疊)。
  // v8:成長節奏 — growth 新增 deco(升大寶隨機抽的配件 index 0-4,固定到畢業);
  //     care 新增 xpToday(今日已累積成長值,跨日歸零);GROW 加 DAILY_XP_CAP(每日成長上限=平板時間煞車)。
  // v9:存檔改「以小孩為單位」— slot(kidL/kidR)取代物種當儲存鍵;新增 species(目前養的物種)、
  //     collection(已畢業大寶清單 [{species,deco,date}])、growth.grownAt(升大寶日期,滿 3 天可畢業)。
  //     畢業/換寵物只重置 species+growth+care+wish;points/dex/inv/levels/collection 留給小孩。
  //     英文玩具改「全物種共用一套」(config 的 toyU/toyArtU)。
  // v10:配件可收集 — 每小孩新增 decoDex({species:[5 bool]}),養大寶抽到哪款就解鎖那款;
  //     珍藏館可把已畢業大寶(及正在養的大寶)換成「已收集」的配件。每物種各 5 款(兔兔/倉倉也補到 5)。
  // v11:好友雲端同步 — 每小孩新增 childNickname(好友辨識用暱稱,獨立於寵物名字/種類,slot 不變則暱稱不變、
  //     不受換寵物/畢業影響)、giftsGiven(拜訪好友分享食物/玩具的次數小統計,不影響經驗值/點數)。
  // v12:難度分級獎勵 — 每小孩新增 advancedFrom(這個小孩「進階關卡」從第幾關開始算,預設 'm8';
  //     家長區可依小孩程度個別調整)。過關次數上限改依入門/進階分層(clearCapBasic/clearCapAdvanced,
  //     全域、家長區可調),同一門檻現在**同時**擋點數與食物(舊版只擋點數)。u6–u9 取消 alwaysOpen,
  //     恢復序列鎖,「目前破到第幾關」(trophyNumber)才有意義——同步曝光給好友拜訪當「獎盃」。
  // v13:聊天記憶 — 每小孩新增 memo(寵物記得的事件,最多 20 筆,閒聊時拿出來講)、
  //     lastSeen(上次進房間日期,給「好久不見」的招呼用)。兩者都是本機聊天素材,
  //     不影響成長/積分/關卡;舊檔缺欄位補空即可(不回填歷史,不騙小孩說記得沒發生的事)。
  // v14:成長改「解題長大」— 新增 growCele(升階慶祝待播:'kid'|'grown'|null;升階發生在答題畫面時,
  //     回房間再播升階慶祝,播完清掉)。成長值的來源改成過關為主(見 GROW 常數),餵食/陪玩只是小補;
  //     舊檔的 xp 數字原樣保留,不重算。
  // v15:餵食/陪玩的「小補」改成真正的小補 — 原本每天前 5 次(餵+玩合計)各能加成長值,金色/許願食物
  //     一次還能到 +2,一天最多能靠純餵食拿到 10 XP,長期靠囤積食物不解題也能養大寵物。
  //     改成 care 新增 careXp(今日餵食/陪玩已經拿到的成長值,跨日歸零),直接限制「今天餵/玩總共最多
  //     能加 CARE_XP_DAILY_CAP(5)點成長值」,吃滿後純互動(反應、圖鑑、許願照常)不再加成長。
  //     GROW.CARE_XP_ACTS(次數)改成 CARE_XP_DAILY_CAP(XP 總量),語意從「次數」變「額度」。
  // v18(邏輯變動,schema 不變):過關獎勵「食物與積分拆開」— 正式過關一律給食物(不再有次數上限),
  //     只有積分(可兌換獎品的稀缺資源)才吃入門/進階分層上限;成長值(CLEAR_XP/PERFECT_XP)跟著積分走,
  //     不是跟著食物走。canEarnNow 加一條「今天成長值沒到頂」(!xpFull),只邀「去解真的會升級」的關。
  //     不影響任何存檔欄位/匯出入結構,所以沒有新的 SCHEMA_VERSION,細節見 recordRun/canEarnNow 註解。
  // v16(2026-12):許願一天最多 3 個、偏向正在學的關卡 — wish 多三個欄位:nth(今天第幾個願望)、
  //     doneAt(吃到的時間,ms;過一會兒才許下一個)、lv(抽到的關卡 id,提示去哪關賺)。舊檔補 nth=1,
  //     doneAt/lv 沒有也照常運作。同步合併時 nth/doneAt 取大(sync-merge.js MAX_KEYS)。
  const SCHEMA_VERSION = 16;
  const GRADUATE_DAYS = 1;   // 大寶停留幾天後可畢業入珍藏(測試版不限)

  // 一輪手寫 = 26 個大寫 + 26 個小寫 = 52 個字母,全描完才得 1 分。
  const HW_ROUND_TOTAL = 52;

  // ── 成長系統常數(v4;v16 改「解題長大」)──
  // 階段門檻:xp < KID_AT = 幼幼;< GROWN_AT = 小寶;之後 = 大寶。
  // 成長值主要來自「解題」:正式過關 +CLEAR_XP(滿分 +PERFECT_XP);同一關再解(獎勵已拿滿 / 練習模式)
  // 過關也有 +REPEAT_XP;字母手寫描滿一輪 +HW_ROUND_XP。
  // 餵食 / 陪玩只是小補:每天最多合計加 CARE_XP_DAILY_CAP 點成長值(不分次數,吃到額度就停;許願食物、
  // 金色食物每次 +FEED_SPECIAL_XP,否則 +FEED_XP / +PLAY_XP),額度用完後再餵/玩只有互動(圖鑑、許願、
  // 回憶照常),不加成長——逼小孩靠解題,不能靠囤積食物幹坐著餵。
  // DAILY_XP_CAP = 每日成長值上限(所有來源合計;平板時間煞車):100 ÷ 20 = 一天解 4 關,5 天養到大寶;測試模式不限。
  const GROW = {
    KID_AT: 30, GROWN_AT: 100,
    CLEAR_XP: 5, PERFECT_XP: 7, REPEAT_XP: 2, HW_ROUND_XP: 3,
    FEED_XP: 1, FEED_SPECIAL_XP: 2, PLAY_XP: 1, CARE_XP_DAILY_CAP: 5,
    DAILY_XP_CAP: 20
  };
  const STAGE_NAMES = { baby: '幼幼', kid: '小寶', grown: '大寶' };

  // ── v13:聊天記憶(memo)──
  // 寵物「記得發生過的事」,房間閒聊時抽一筆出來講(台詞模板在 config.js talkCare.memo)。
  // 總筆數上限 MEMO_MAX;另外每種事件各有上限 MEMO_KIND_MAX,免得餵食這種高頻事件
  // 把拜訪/過關這種難得的回憶洗掉。每筆 { k, d(日期), mood, ...依 kind 的欄位 }。
  const MEMO_MAX = 20;
  const MEMO_KIND_MAX = {
    clear: 4, visitOut: 3, visitIn: 3, giftGot: 3, favFood: 2,
    goldFood: 1, grow: 1, newDeco: 1, hwRound: 1, redeem: 2, graduate: 2
  };

  function today() {
    const d = new Date();
    return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  }

  function emptySlot() { return { key: null, deluxe: false, date: null }; }

  function blank(slot, species) {
    return {
      slot: slot || 'kidL',       // v9:儲存分割 = 小孩(kidL/kidR)
      species: species || null,   // v9:目前在養的物種(null = 尚未選,進 pickpet 挑一隻)
      pet: species || slot,       // 相容舊欄位:盡量放物種(舊讀者/舊匯出檔用)
      name: null,                 // null = 用預設名
      childNickname: null,        // v11:小朋友暱稱(好友辨識用身份錨點,獨立於寵物名字/種類,slot 不變就不變)
      giftsGiven: 0,               // v11:拜訪好友時分享食物/玩具的次數(小統計,不影響經驗值/點數)
      advancedFrom: 'm8',         // v12:這個小孩「進階關卡」從第幾關(id)開始算,家長區可個別調整
      collection: [],             // v9:已畢業大寶 [{species, deco, date}](本小孩專屬,只增不減)
      levels: {},                 // levelId -> {attempts, bestRate, cleared, plays}
      points: 0,                  // 可兌換獎品的積分(本小孩獨立,畢業不歸零)
      hwEarned: 0,                // 字母手寫練習累計已給的積分(上限 100)
      hwRound: [],                // v3:本輪已描完的字母(描滿 52 個才 +1 分)
      daily: { date: today(), math: 0, english: 0, hw: 0 },
      inv: { foods: {}, toys: {}, gold: {} },  // v4:背包(key -> 數量);過關賺到、餵食/陪玩消耗。v7:gold=金色食物
      growth: { xp: 0, deco: null, grownAt: null },  // v4:成長值。v8:deco=大寶配件 index。v9:grownAt=升大寶日期
      decoDex: {},                // v10:配件圖鑑 {species:[5 bool]};養大寶抽到的款式會解鎖,珍藏館換裝只能用已解鎖的
      care: { date: today(), fed: 0, played: 0, xpToday: 0, careXp: 0 },  // v4:今日照顧計數(跨日歸零)。v8:xpToday=今日已累積成長值。v15:careXp=今日餵食/陪玩已加的成長值
      memo: [],                      // v13:聊天記憶(最多 20 筆事件,閒聊時拿出來講)
      growCele: null,                // v14:升階慶祝待播('kid'|'grown'),答題畫面升階 → 回房間播完清掉
      lastSeen: null,                // v13:上次進房間的日期(給「好久不見」的招呼用)
      wish: null,                    // v5:今日許願 {key, date, done};由 getWish() 產生
      dex: { foods: [], toys: [] },  // v5:圖鑑(吃過的食物 / 玩過的玩具 key 清單,畢業不歸零)
      home: {                     // 家裡展示:3 食物格 + 3 玩具格(各格每天可換一次)
        foods: [emptySlot(), emptySlot(), emptySlot()],
        toys:  [emptySlot(), emptySlot(), emptySlot()]
      }
    };
  }

  // 把 home 結構統一成新版 {foods[3], toys[3]};相容所有舊版格式
  function migrateHome(h) {
    if (!h || typeof h !== 'object') {
      return { foods: [emptySlot(), emptySlot(), emptySlot()], toys: [emptySlot(), emptySlot(), emptySlot()] };
    }
    // 最舊格式: { item, type, date }
    if ('item' in h && !('food' in h) && !('foods' in h)) {
      var out0 = { foods: [emptySlot(), emptySlot(), emptySlot()], toys: [emptySlot(), emptySlot(), emptySlot()] };
      out0[h.type === 'toy' ? 'toys' : 'foods'][0] = { key: h.item || null, deluxe: false, date: h.date || null };
      return out0;
    }
    // 舊格式: { food:{...}, toy:{...} }
    if (('food' in h || 'toy' in h) && !('foods' in h) && !('toys' in h)) {
      var out1 = { foods: [emptySlot(), emptySlot(), emptySlot()], toys: [emptySlot(), emptySlot(), emptySlot()] };
      if (h.food && h.food.key) out1.foods[0] = { key: h.food.key, deluxe: !!h.food.deluxe, date: h.food.date || null };
      if (h.toy  && h.toy.key)  out1.toys[0]  = { key: h.toy.key,  deluxe: !!h.toy.deluxe,  date: h.toy.date  || null };
      return out1;
    }
    // 新格式:確保 3 格
    if (!Array.isArray(h.foods)) h.foods = [emptySlot(), emptySlot(), emptySlot()];
    if (!Array.isArray(h.toys))  h.toys  = [emptySlot(), emptySlot(), emptySlot()];
    while (h.foods.length < 3) h.foods.push(emptySlot());
    while (h.toys.length  < 3) h.toys.push(emptySlot());
    h.foods = h.foods.map(function (s) { return (s && s.key !== undefined) ? s : emptySlot(); });
    h.toys  = h.toys.map(function  (s) { return (s && s.key !== undefined) ? s : emptySlot(); });
    return h;
  }

  // ── 測試版 / 正式版(全域,非分寵物)──
  // 測試版:解除關卡鎖定與每日限制,方便檢查內容
  function isTest() {
    try { return localStorage.getItem('pls.testMode') === '1'; } catch (e) { return false; }
  }
  function setTest(on) {
    try { localStorage.setItem('pls.testMode', on ? '1' : '0'); } catch (e) {}
  }

  // 把單一寵物資料正規化/升級到目前結構;向後相容所有舊版(localStorage 或匯出檔)。
  // 規則:缺的欄位補安全預設值,絕不因缺欄位而丟掉既有進度。
  function migratePet(p, slot, defaultSpecies) {
    if (!p || typeof p !== 'object') return blank(slot, defaultSpecies || null);
    var from = (typeof p._v === 'number') ? p._v : 0;   // 來源 schema 版本(無戳記視為 0=最舊)

    // ── 版本升級階梯:每次 SCHEMA_VERSION +1 就在這裡加一段 if (from < N) {...} ──
    // 目前的相容處理(對 from 0~1 都適用):缺欄位補預設、舊結構轉新結構。
    // ── v9:小孩存檔分割 ──
    // slot = 儲存鍵(kidL/kidR);species = 目前養的物種。
    // 舊資料的 p.pet 就是物種('rabbit'/'hamster'…),沿用它當 species。
    if (!p.slot) p.slot = slot || 'kidL';
    // 只有「沒有 species 欄位」的舊資料才推斷物種;v9 存檔的 species:null(畢業後待重選)要保留 null。
    if (!('species' in p) || p.species === undefined) {
      p.species = (p.pet && window.PLS_CONFIG && PLS_CONFIG.pets && PLS_CONFIG.pets[p.pet])
        ? p.pet : (defaultSpecies || null);
    }
    if (!Array.isArray(p.collection)) p.collection = [];   // v9:已畢業大寶清單
    if (!p.pet) p.pet = p.species || slot;
    if (!('name' in p)) p.name = null;
    // ── v11:好友雲端同步 ──
    if (!('childNickname' in p) || !p.childNickname) p.childNickname = null;
    if (typeof p.giftsGiven !== 'number') p.giftsGiven = 0;
    // ── v12:難度分級獎勵 ──
    if (typeof p.advancedFrom !== 'string') p.advancedFrom = 'm8';
    if (!p.levels || typeof p.levels !== 'object') p.levels = {};
    // 舊資料補 clears 欄位(由 cleared 推回)
    Object.keys(p.levels).forEach(function (k) {
      var r = p.levels[k];
      if (r && r.clears == null) r.clears = r.cleared ? 1 : 0;
    });
    if (!p.daily || typeof p.daily !== 'object') p.daily = { date: today(), math: 0, english: 0, hw: 0 };
    if (typeof p.daily.hw !== 'number') p.daily.hw = 0;          // v2:今日手寫輪數
    if (typeof p.points !== 'number') p.points = 0;             // v2:可兌換積分
    if (typeof p.hwEarned !== 'number') p.hwEarned = 0;         // v2:手寫練習累計給分
    if (!Array.isArray(p.hwRound)) p.hwRound = [];             // v3:本輪已描完的字母
    // ── v4:背包 / 成長 / 照顧 ──
    if (!p.inv || typeof p.inv !== 'object') p.inv = {};
    if (!p.inv.foods || typeof p.inv.foods !== 'object') p.inv.foods = {};
    if (!p.inv.toys || typeof p.inv.toys !== 'object') p.inv.toys = {};
    if (!p.inv.gold || typeof p.inv.gold !== 'object') p.inv.gold = {};   // v7:金色食物
    if (!p.growth || typeof p.growth !== 'object' || typeof p.growth.xp !== 'number') {
      // 老玩家補償:依既有過關次數換算成長值(每次過關 +2),封頂 99(小寶),
      // 讓玩很久的孩子升級後不會從幼幼重養。
      var totalClears = 0;
      Object.keys(p.levels).forEach(function (k) {
        var r = p.levels[k];
        if (r) totalClears += (r.clears != null ? r.clears : (r.cleared ? 1 : 0));
      });
      p.growth = { xp: Math.min(99, totalClears * 2) };
    }
    if (!p.care || typeof p.care !== 'object') p.care = { date: today(), fed: 0, played: 0, xpToday: 0, careXp: 0 };
    if (typeof p.care.fed !== 'number') p.care.fed = 0;
    if (typeof p.care.played !== 'number') p.care.played = 0;
    if (typeof p.care.xpToday !== 'number') p.care.xpToday = 0;   // v8:今日已累積成長值
    if (typeof p.care.careXp !== 'number') p.care.careXp = 0;     // v15:今日餵食/陪玩已加的成長值(額度 CARE_XP_DAILY_CAP)
    // v8:大寶配件 index。舊的大寶資料沒有 → 給 0(第一款);還沒到大寶 → null
    if (typeof p.growth.deco !== 'number') p.growth.deco = (p.growth.xp >= GROW.GROWN_AT) ? 0 : null;
    // v9:升大寶日期。已是大寶但沒記日期的舊資料 → 用今天起算 GRADUATE_DAYS 天畢業(公平);還沒大寶 → null
    if (typeof p.growth.grownAt !== 'string') p.growth.grownAt = (p.growth.xp >= GROW.GROWN_AT) ? today() : null;
    // ── v10:配件圖鑑 ──
    if (!p.decoDex || typeof p.decoDex !== 'object') p.decoDex = {};
    // 相容/修正:目前的大寶 + 已畢業珍藏戴過的配件,一律算「已收集」(idempotent,每次載入補一次無妨)
    if (p.species && p.growth.xp >= GROW.GROWN_AT && typeof p.growth.deco === 'number') markDeco(p.decoDex, p.species, p.growth.deco);
    if (Array.isArray(p.collection)) p.collection.forEach(function (e) { if (e) markDeco(p.decoDex, e.species, e.deco); });
    // ── v5:許願 / 圖鑑 ──
    if (!('wish' in p) || (p.wish && (typeof p.wish !== 'object' || !p.wish.key))) p.wish = null;
    if (p.wish && typeof p.wish.nth !== 'number') p.wish.nth = 1;   // v16:今天第幾個願望(舊檔一律當第 1 個)
    if (!p.dex || typeof p.dex !== 'object') p.dex = {};
    if (!Array.isArray(p.dex.foods)) p.dex.foods = [];
    if (!Array.isArray(p.dex.toys)) p.dex.toys = [];
    // ── v13:聊天記憶 ──
    if (!Array.isArray(p.memo)) p.memo = [];
    if (typeof p.lastSeen !== 'string') p.lastSeen = null;
    // ── v14:升階慶祝待播 ──
    if (p.growCele !== 'kid' && p.growCele !== 'grown') p.growCele = null;
    p.home = migrateHome(p.home);
    // ── v6:移除佈置功能 — 把家裡擺出的食物/玩具轉進背包(deluxe 算 2 份),格子清空 ──
    if (from < 6) {
      ['foods', 'toys'].forEach(function (kind) {
        (p.home[kind] || []).forEach(function (s) {
          if (s && s.key) {
            var box = kind === 'foods' ? p.inv.foods : p.inv.toys;
            box[s.key] = (box[s.key] || 0) + (s.deluxe ? 2 : 1);
            s.key = null; s.deluxe = false; s.date = null;
          }
        });
      });
    }

    p._v = SCHEMA_VERSION;   // 升級完成,標記為目前版本
    return p;
  }

  function load(slot) {
    slot = slot || 'kidL';
    try {
      var raw = localStorage.getItem(KEY(slot));
      // v9:新鍵不存在 → 試著搬遷舊的物種鍵(pls.rabbit → kidL、pls.hamster → kidR)
      if (!raw && LEGACY_SLOT[slot]) {
        var lraw = localStorage.getItem(KEY(LEGACY_SLOT[slot]));
        if (lraw) {
          var ld = migratePet(JSON.parse(lraw), slot, LEGACY_SLOT[slot]);
          save(ld);                       // 寫進新鍵(舊鍵保留不動,當備份)
          raw = localStorage.getItem(KEY(slot));
        }
      }
      if (!raw) { const b = blank(slot, null); stamp(b, slot, null); return b; }   // 全新小孩:尚未選寵物(species = null)
      const d = migratePet(JSON.parse(raw), slot, LEGACY_SLOT[slot] || null);
      if (d.daily.date !== today()) d.daily = { date: today(), math: 0, english: 0, hw: 0 };  // 跨日歸零
      if (d.care.date !== today()) d.care = { date: today(), fed: 0, played: 0, xpToday: 0, careXp: 0 };   // v4:照顧計數跨日歸零(v8:含 xpToday;v15:含 careXp)
      stamp(d, slot, raw);
      return d;
    } catch (e) { return blank(slot, null); }
  }

  // ── SEC-380 舊物件保護 ──
  // 家庭同步換掉本機存檔(replaceSlot)時,畫面手上可能還拿著換之前 load() 的物件;它之後 save() 會把雲端進度蓋回去。
  // 每次 load() 在物件上偷偷記「第幾代」與當時的原始內容(不可列舉,不進 JSON);save() 發現是舊一代的物件,
  // 就用三方合併(當時內容 → 這個物件 → 現在的存檔)寫入,兩邊的改動都留下。
  var gens = {};
  function stamp(d, slot, raw) {
    try {
      Object.defineProperty(d, '__gen', { value: gens[slot] || 0, writable: true, enumerable: false, configurable: true });
      Object.defineProperty(d, '__raw', { value: raw, writable: true, enumerable: false, configurable: true });
    } catch (e) {}
  }
  function resolveStale(d) {
    var slot = d.slot || 'kidL';
    if (d.__gen === undefined || d.__gen === (gens[slot] || 0) || !window.PLS_MERGE) return d;
    try {
      var cur = load(slot);
      var base = d.__raw ? JSON.parse(d.__raw) : JSON.parse(JSON.stringify(blank(slot, null)));   // 拿的時候還沒有存檔 → 以空白小孩為準
      var merged = window.PLS_MERGE.merge3(base, JSON.parse(JSON.stringify(d)), JSON.parse(JSON.stringify(cur)));
      d.__raw = JSON.stringify(d);   // 這個舊物件下次再存,只算這次之後的改動
      merged.slot = slot;
      return merged;
    } catch (e) { return d; }
  }
  function saveQuiet(d) {
    d = resolveStale(d);
    try {
      // 蓋上 schema 版本戳記,讓日後升級可判斷來源版本做 migrate。只升不降:多裝置同步時還沒更新的舊版
      // 可能拿到新版寫的資料,不能把版本號改小(新版會誤以為要再 migrate 一次)。
      d._v = Math.max(typeof d._v === 'number' ? d._v : 0, SCHEMA_VERSION);
      d.pet = d.species || d.slot;   // 保持相容欄位同步
      var json = JSON.stringify(d);
      localStorage.setItem(KEY(d.slot || 'kidL'), json);
      if (d.__gen !== undefined) d.__raw = json;   // 舊物件保護:之後只算這次存檔以後的改動
    } catch (e) {}
  }
  function save(d) {
    saveQuiet(d);
    // v11:好友雲端同步(選用附加功能)— 每次存檔都標記「待上傳」,由 cloud.js 背景節流合併備份。
    // cloud.js 未載入/未設定/離線時 markDirty 不存在或安靜失敗,完全不影響本機存檔。
    if (window.PLS_CLOUD && PLS_CLOUD.markDirty) PLS_CLOUD.markDirty(d.slot || 'kidL');
    // SEC-380 家庭同步:同一份存檔推到家庭雲端(app/family.js),其他裝置下次回首頁就拿到。
    if (window.PLS_FAMILY && PLS_FAMILY.markDirty) PLS_FAMILY.markDirty(d.slot || 'kidL');
  }

  // ── SEC-391 好友名單(選填欄位 friendBook:[{code,nick}])──
  // cloud.js 每次備份前把目前的好友(好友代碼+暱稱)記進存檔,匯出/匯入/mini 同步都會一起帶著;
  // 匯入存檔後由 cloud.restoreFriends 依名單把好友加回去。沒變就不存,避免重複同步。
  function friendBookOf(slot) {
    var b = load(slot).friendBook;
    return Array.isArray(b) ? b.filter(function (x) { return x && typeof x.code === 'string'; }) : [];
  }
  function setFriendBook(slot, list) {
    var d = load(slot);
    if (JSON.stringify(d.friendBook || []) === JSON.stringify(list)) return false;
    d.friendBook = list;
    save(d);
    return true;
  }

  // ── SEC-380 家庭同步用(app/family.js)──
  // 用雲端版整份換掉本機這個小孩(經 migratePet 補欄位,不觸發再上傳),回傳換上去之後的存檔。
  function replaceSlot(slot, data) {
    var d = migratePet(JSON.parse(JSON.stringify(data || {})), slot, LEGACY_SLOT[slot] || null);
    d.slot = slot;
    gens[slot] = (gens[slot] || 0) + 1;   // 之前 load() 出去的物件都變成舊一代
    saveQuiet(d);
    return load(slot);
  }
  // 這個存檔有沒有「值得保留」的進度(選過寵物、過過關、有點數或成長、有珍藏)
  function hasProgress(d) {
    if (!d || typeof d !== 'object') return false;
    if (d.species) return true;
    if ((d.points || 0) > 0) return true;
    if (d.growth && (d.growth.xp || 0) > 0) return true;
    if (Array.isArray(d.collection) && d.collection.length) return true;
    return !!(d.levels && Object.keys(d.levels).length);
  }

  // 上課(先教再考)看過沒:d.lessons = { 關卡id: true }。欄位用到才建立,舊檔不用 migrate、不升 SCHEMA_VERSION。
  // 匯入檔裡的 lessons 可能不是物件(null / 字串 / 陣列…):讀的時候一律當沒看過,寫的時候重建成 {}。
  // 陣列要特別擋:陣列上加 'g2c8' 這種屬性,JSON.stringify 會整個丟掉,看過的課就永遠存不進去。
  function lessonsObj(d) { return d.lessons && typeof d.lessons === 'object' && !Array.isArray(d.lessons); }
  function lessonSeen(d, id) { return !!(lessonsObj(d) && d.lessons[id] === true); }
  function markLessonSeen(d, id) {
    if (lessonSeen(d, id)) return;
    if (!lessonsObj(d)) d.lessons = {};
    d.lessons[id] = true;
    save(d);
  }

  // 關卡狀態:'cleared' | 'open' | 'locked'
  // 規則:第一關永遠開;之後「上一關 cleared(≥90%)」才開;config locked:true 一律鎖
  function levelState(d, list, idx) {
    const lv = list[idx];
    const rec = d.levels[lv.id];
    // 測試版:一律解鎖(已通關仍顯示金框)
    if (isTest()) return (rec && rec.cleared) ? 'cleared' : 'open';
    if (lv.locked || lv.soon) return 'locked';
    if (rec && rec.cleared) return 'cleared';
    if (lv.alwaysOpen) return 'open';
    if (idx === 0) return 'open';
    const prev = d.levels[list[idx - 1].id];
    return (prev && prev.cleared) ? 'open' : 'locked';
  }

  // ── 每日關卡上限(家長可在家長區調整,存在 localStorage)──
  function getDailyLimit() {
    try {
      const v = parseInt(localStorage.getItem('pls.dailyLimit'), 10);
      return isNaN(v) || v < 1 ? (window.PLS_CONFIG.dailyLimit || 10) : v;
    } catch (e) { return window.PLS_CONFIG.dailyLimit || 10; }
  }
  function setDailyLimit(n) {
    try { localStorage.setItem('pls.dailyLimit', String(n)); } catch (e) {}
    settingsChanged();
  }

  function remainToday(d, subject) {
    if (isTest()) return 99;
    return Math.max(0, getDailyLimit() - (d.daily[subject] || 0));
  }

  // ── 家裡展示寶物(食物 / 玩具 各自每天只能換一次，各格獨立)──
  // slot: 'food' | 'toy', idx: 0‥2
  function canSwitchHome(d, slot, idx) {
    if (isTest()) return true;
    idx = idx || 0;
    var arr = slot === 'food' ? (d.home && d.home.foods) : (d.home && d.home.toys);
    var s = arr && arr[idx];
    return !s || s.date !== today();
  }
  function setHomeItem(d, slot, idx, key, deluxe) {
    d.home = migrateHome(d.home);
    var arr = slot === 'food' ? d.home.foods : d.home.toys;
    arr[idx] = { key: key, deluxe: !!deluxe, date: isTest() ? (arr[idx] && arr[idx].date) : today() };
    save(d);
  }

  // 每關解完幾次(過 90%):相容沒有 clears 欄位的舊資料
  function clearCount(d, levelId) {
    const r = d.levels[levelId];
    if (!r) return 0;
    return r.clears != null ? r.clears : (r.cleared ? 1 : 0);
  }
  // 這一關今天是否已經「正式」解過(每關一天只能解一次,當天再玩算練習)
  function clearedToday(d, levelId) {
    if (isTest()) return false;
    const r = d.levels[levelId];
    return !!(r && r.lastClearDate === today());
  }
  function deluxeAt() { return window.PLS_CONFIG.deluxeAt || 10; }

  // ── v12:難度分級獎勵(家長區可調,全域共用;不分小孩)──
  function getClearCapBasic() {
    try {
      const v = parseInt(localStorage.getItem('pls.clearCapBasic'), 10);
      return isNaN(v) || v < 1 ? (window.PLS_CONFIG.clearCapBasic || 3) : v;
    } catch (e) { return window.PLS_CONFIG.clearCapBasic || 3; }
  }
  function setClearCapBasic(n) {
    try { localStorage.setItem('pls.clearCapBasic', String(n)); } catch (e) {}
    settingsChanged();
  }
  function getClearCapAdvanced() {
    try {
      const v = parseInt(localStorage.getItem('pls.clearCapAdvanced'), 10);
      return isNaN(v) || v < 1 ? (window.PLS_CONFIG.clearCapAdvanced || 10) : v;
    } catch (e) { return window.PLS_CONFIG.clearCapAdvanced || 10; }
  }
  function setClearCapAdvanced(n) {
    try { localStorage.setItem('pls.clearCapAdvanced', String(n)); } catch (e) {}
    settingsChanged();
  }
  // 這個小孩「進階關卡」從第幾關(id)開始算(家長區可個別調整,預設沿用 config 裡的小二起點 'm8')
  function getAdvancedFrom(slot) { return load(slot).advancedFrom || 'm8'; }
  function setAdvancedFrom(slot, levelId) {
    const d = load(slot);
    d.advancedFrom = levelId || 'm8';
    save(d);
  }
  // 數學全部關卡(依 config.js mathTiers:math → math2 → mathspace 的順序串起來)
  function mathLevels() {
    const C = window.PLS_CONFIG || {};
    return (C.mathTiers || ['math', 'math2']).reduce(function (all, t) { return all.concat(C[t] || []); }, []);
  }
  // 某關對這個小孩來說是「入門」還是「進階」(依 config.js math 陣列的序列位置比對 advancedFrom)
  // math 以外的獨立關卡池(math2 二年級上學期、mathspace 拼拼轉轉)不在這條序列裡,一律當「進階」
  // (用 clearCapAdvanced,比較寬鬆的獎勵次數)。
  function levelTier(d, levelId) {
    const C = window.PLS_CONFIG || {};
    const others = (C.mathTiers || ['math', 'math2']).filter(function (t) { return t !== 'math'; });
    if (others.some(function (t) { return (C[t] || []).some(function (lv) { return lv.id === levelId; }); })) return 'advanced';
    const math = (window.PLS_CONFIG && window.PLS_CONFIG.math) || [];
    const advIdx = math.findIndex(function (lv) { return lv.id === (d.advancedFrom || 'm8'); });
    const lvIdx = math.findIndex(function (lv) { return lv.id === levelId; });
    if (lvIdx < 0) return 'basic';
    return (advIdx >= 0 && lvIdx >= advIdx) ? 'advanced' : 'basic';
  }
  // 這一關、這個小孩,過幾次後不再給獎勵(點數/食物)
  function clearCapFor(d, levelId) {
    return levelTier(d, levelId) === 'advanced' ? getClearCapAdvanced() : getClearCapBasic();
  }
  // 依科目算過關次數上限:數學走上面的難易度分層,英文沒有分級設定、固定 10 次
  // (跟 deluxeAt() 剛好同值是巧合,語意不同,不要合併成同一個常數)。
  function capFor(d, subject, levelId) {
    return (subject === 'math' || subject === 'chinese') ? clearCapFor(d, levelId) : 10;
  }
  // 關卡池(tier)屬於哪個科目(每日額度 daily[subject] 用):config.js tierSubject 沒列的一律 'math'。
  function subjectOfTier(tier) {
    const m = (window.PLS_CONFIG && window.PLS_CONFIG.tierSubject) || {};
    return m[tier] || 'math';
  }
  // 這一關「現在」再解一次,recordRun 還會不會真的給積分(1 點)、真的會長大?
  // v18:食物不再設上限,光是「拿得到食物」不足以構成邀請理由——寵物只邀「去解會真的升級」的關,
  // 所以判斷式維持「積分/正式成長可賺」(跟 recordRun 給積分的條件一致),再加一條今天成長值沒到頂
  // (!xpFull):成長值到頂時,就算積分/食物都還拿得到,解了也不會馬上長大,邀請就沒有意義。
  // 供寵物聊天邀請跳關前檢查用——不然小孩會被邀去一關「解完也不會長大」的關,誤以為是 bug。
  function canEarnNow(d, subject, levelId) {
    if (clearedToday(d, levelId)) return false;
    if (remainToday(d, subject) <= 0) return false;
    if (xpFull(d)) return false;
    const nextClears = clearCount(d, levelId) + 1;
    return nextClears <= capFor(d, subject, levelId) || nextClears === deluxeAt();
  }

  // 「破到第幾關」獎盃數字:list 陣列是序列解鎖(上一關過關才開下一關),
  // 從頭數到「第一個沒過關」為止的關卡數,代表目前的學習進度深度。math/english 共用同一套算法
  // (english 沒有 alwaysOpen 插隊關卡,序列位置本來就單純;math 是 v12 拿掉 alwaysOpen 後才成立)。
  function trophyNumberFor(d, list) {
    let n = 0;
    for (let i = 0; i < list.length; i++) {
      const r = d.levels[list[i].id];
      if (r && r.cleared) n = i + 1; else break;
    }
    return n;
  }
  // v14:math2/english2(二年級上學期,獨立關卡池)加進來後,獎盃數字改成「各池破關數相加」——
  //     否則已經破完基礎 10 關、正在玩二上的小孩,獎盃會卡在 10 不再往上動,好友也看不到二上的進度。
  //     數學的池子照 config.js mathTiers(2026-10 多了 mathspace 拼拼轉轉)。
  function trophyNumber(d) {
    const C = window.PLS_CONFIG || {};
    return (C.mathTiers || ['math', 'math2']).reduce(function (n, t) { return n + trophyNumberFor(d, C[t] || []); }, 0);
  }
  function trophyNumberEnglish(d) {
    return trophyNumberFor(d, (window.PLS_CONFIG && window.PLS_CONFIG.english) || [])
      + trophyNumberFor(d, (window.PLS_CONFIG && window.PLS_CONFIG.english2) || []);
  }

  // 過關門檻:首次答對率 ≥ passRate(預設 90%)。題數少於 10 題的關卡(英文 8/6/5 題)
  // 按比例算會變成「一題都不能錯」,所以統一換算成「最多可以錯幾題」、至少允許錯 1 題——
  // 10 題就是錯 1 題(跟原本 90% 一樣),8 題也是錯 1 題,而不是 7/8=87.5% 就不過。
  function passCheck(firstTryCorrect, total) {
    const passRate = window.PLS_CONFIG.passRate || 0.9;
    const allowMiss = Math.max(1, Math.floor(total * (1 - passRate) + 1e-9));
    return (total - firstTryCorrect) <= allowMiss;
  }

  // 記錄一次完整關卡結果。回 { rate, passed, feast, deluxe, capped, clears, point, grow }:
  //   passed = 這次有過關(答對率達標);feast = 有給獎勵食物/玩具;point = 這次有沒有加積分(1/0);
  //   capped = 過關了,但這關的積分已經拿滿(食物仍照給 —— v18 起 capped 不再等於「沒有獎勵」)。
  //   練習模式 feast/point/capped 三者皆 false。
  // v18:食物與積分拆開 —— 食物(電子雞互動素材,不稀缺)只要是正式過關就給,不再吃次數上限;
  //   只有「積分」(可兌換獎品的稀缺資源)才吃入門/進階分層上限(capFor)+ 第 10 次豪華里程碑,規則與以前相同。
  // 每日「正式」次數(daily[subject],平板時間煞車)照樣只在有給食物時才扣——現在正式過關幾乎都會給食物,
  // 這條煞車實質上變成「只要是正式過關就扣」,跟畫面上「今天還可以賺 N 次」的說法一致。
  function recordRun(d, subject, levelId, firstTryCorrect, total, practice) {
    const rate = firstTryCorrect / total;
    const rec = d.levels[levelId] || { attempts: 0, bestRate: 0, cleared: false, plays: 0, clears: 0, lastClearDate: null };
    if (rec.clears == null) rec.clears = rec.cleared ? 1 : 0;   // 舊資料補欄位
    rec.plays++;
    rec.attempts += total;
    if (rate > rec.bestRate) rec.bestRate = rate;
    let feast = false, deluxe = false, point = 0, capped = false;
    const passed = passCheck(firstTryCorrect, total);   // 練習模式也算「有沒有過關」(過關就 +REPEAT_XP)
    if (!practice) {
      if (passed) {
        rec.cleared = true;
        rec.clears = (rec.clears || 0) + 1;
        if (!isTest()) rec.lastClearDate = today();   // 測試版不鎖每日
        feast = true;   // v18:正式過關一律給食物,不再受次數上限卡住
        // v12:積分次數超過門檻(入門/進階分層,家長區可調)就不再給積分;仍可繼續玩、仍算過關、仍給食物。
        // 但「滿 10 次送豪華版」這個里程碑不受這個門檻擋——不然入門關卡預設門檻只有 3 次,凡是
        // 早該在門檻調整前就快集滿 10 次的小孩(例如已經 9 次),之後就再也碰不到豪華版了,等於
        // 調整難度分級反而把原本快到手的獎勵沒收掉。所以第 10 次通關這一下永遠照給,其餘次數才吃門檻。
        const cap = capFor(d, subject, levelId);
        const hitDeluxeMilestone = rec.clears === deluxeAt();
        deluxe = hitDeluxeMilestone;
        if (rec.clears <= cap || hitDeluxeMilestone) {
          d.points = (d.points || 0) + 1; point = 1;
        } else {
          capped = true;   // v18:積分拿滿了(食物 = feast 仍是 true,跟以前「capped = 沒獎勵」不同)
        }
        d.daily[subject] = (d.daily[subject] || 0) + 1;
        // v13:記進寵物的回憶 — 之後閒聊時會誇這一關,並邀主人再去解一次(泡泡可點,直接跳關)。
        // 同一關只留最新一筆,免得反覆刷同一關把其他回憶擠掉。
        var lvName = levelLabel(subject, levelId);
        if (lvName) {
          pushMemo(d, {
            k: 'clear', mood: rate >= 1 ? 'proud' : 'happy',
            sub: subject, lv: levelId, name: lvName, perfect: rate >= 1
          }, 'lv');
        }
      }
    }
    d.levels[levelId] = rec;
    // v18:成長值跟著「積分」走,不是跟著「食物」走 —— 只有這次真的拿到積分的正式過關,
    // 才 +CLEAR_XP(滿分 +PERFECT_XP);積分已拿滿的正式過關 / 練習模式過關,一律只 +REPEAT_XP。
    // 沒過關 0(答對題數會顯示在結果畫面,鼓勵再挑戰)。gainXp 會吃每日上限。
    let grow = null;
    if (passed) {
      const xp = point > 0 ? (rate >= 1 ? GROW.PERFECT_XP : GROW.CLEAR_XP) : GROW.REPEAT_XP;
      grow = gainXp(d, xp);
    }
    save(d);
    return { rate: rate, passed: passed, feast: feast, deluxe: deluxe, capped: capped, clears: rec.clears, point: point, grow: grow };
  }

  // ── 積分(過關 / 手寫練習累積,可兌換獎品;本寵物獨立)──
  function getPoints(d) { return (d && typeof d.points === 'number') ? d.points : 0; }

  // 字母手寫練習給分:每天最多 3 輪、累計上限 100 分(測試版不受限,方便預覽)。
  // 回 { awarded, capped, dailyLeft, earned }。
  function awardHandwriting(d) {
    if (typeof d.points !== 'number') d.points = 0;
    if (typeof d.hwEarned !== 'number') d.hwEarned = 0;
    if (typeof d.daily.hw !== 'number') d.daily.hw = 0;
    var capped = d.hwEarned >= 100;
    if (!isTest() && (capped || d.daily.hw >= 3)) {
      return { awarded: false, capped: capped, dailyLeft: Math.max(0, 3 - d.daily.hw), earned: d.hwEarned };
    }
    d.daily.hw += 1;
    d.hwEarned += 1;
    d.points += 1;
    save(d);
    return { awarded: true, capped: d.hwEarned >= 100, dailyLeft: isTest() ? 3 : Math.max(0, 3 - d.daily.hw), earned: d.hwEarned };
  }
  function hwDailyLeft(d) {
    if (isTest()) return 3;
    if (!d.daily || typeof d.daily.hw !== 'number') return 3;
    return Math.max(0, 3 - d.daily.hw);
  }

  // 本輪手寫進度:回 { count, total, letters }(letters 為已描完字母,含大小寫各自獨立)。
  function hwRoundProgress(d) {
    var arr = Array.isArray(d.hwRound) ? d.hwRound : [];
    return { count: arr.length, total: HW_ROUND_TOTAL, letters: arr.slice() };
  }

  // 描完一個字母:記進本輪。描滿一輪(52 個)才呼叫 awardHandwriting 給 1 分並重置本輪。
  // 回 { complete, count, total, awarded, capped, dailyLeft }。
  function submitHwLetter(d, ch) {
    if (!Array.isArray(d.hwRound)) d.hwRound = [];
    if (ch && d.hwRound.indexOf(ch) < 0) d.hwRound.push(ch);
    if (d.hwRound.length >= HW_ROUND_TOTAL) {
      var res = awardHandwriting(d);     // 套用每天 3 輪 / 累計上限 100 規則(內含 save)
      d.hwRound = [];                    // 不論有沒有拿到分,完成一輪就開始新的一輪
      pushMemo(d, { k: 'hwRound', mood: 'proud' });   // v13:描滿 A–Z 一整輪,值得記住
      res.grow = gainXp(d, GROW.HW_ROUND_XP);          // v16:描滿一輪也會長大(吃每日上限)
      save(d);
      res.complete = true;
      res.count = HW_ROUND_TOTAL;
      res.total = HW_ROUND_TOTAL;
      return res;
    }
    save(d);
    return {
      complete: false, count: d.hwRound.length, total: HW_ROUND_TOTAL,
      awarded: false, capped: d.hwEarned >= 100, dailyLeft: hwDailyLeft(d)
    };
  }

  // ════════════════════════════════════════════════════
  // v4 電子雞化:背包(inv)+ 成長(growth)+ 照顧(care)
  // ════════════════════════════════════════════════════

  // xp → 成長階段
  function stageOf(xp) { return xp >= GROW.GROWN_AT ? 'grown' : xp >= GROW.KID_AT ? 'kid' : 'baby'; }

  // ── v10:配件圖鑑(每物種 5 款,養大寶抽到才解鎖)──
  const DECO_N = 5;   // 每物種配件款數(8 隻都是 5)
  function markDeco(dex, sp, idx) {          // 在圖鑑上把某物種的某款配件標記為已收集
    if (!dex || sp == null || typeof idx !== 'number' || idx < 0 || idx >= DECO_N) return;
    if (!Array.isArray(dex[sp])) { dex[sp] = []; for (var i = 0; i < DECO_N; i++) dex[sp][i] = false; }
    dex[sp][idx] = true;
  }
  // SEC-386:升大寶抽配件 — 先從這物種還沒收集的款式抽;5 款收齊才全部亂抽。rand 可注入(測試用)。
  function pickDeco(dex, sp, rand) {
    var r = rand || Math.random, a = dex && dex[sp], pool = [], i;
    for (i = 0; i < DECO_N; i++) if (!(Array.isArray(a) && a[i])) pool.push(i);
    if (!pool.length) for (i = 0; i < DECO_N; i++) pool.push(i);
    return pool[Math.min(pool.length - 1, Math.floor(r() * pool.length))];
  }
  function ownsDeco(d, sp, idx) { var a = d && d.decoDex && d.decoDex[sp]; return !!(Array.isArray(a) && a[idx]); }
  // 回某物種已收集的配件 index 清單(如 [0,2,4])
  function decoOwned(d, sp) {
    var a = d && d.decoDex && d.decoDex[sp], out = [];
    if (Array.isArray(a)) for (var i = 0; i < DECO_N; i++) if (a[i]) out.push(i);
    return out;
  }
  // 換「已畢業珍藏大寶」的配件(index=collection 索引);只能換成已收集的。回成功與否。
  function setCollectionDeco(slot, index, decoIdx) {
    var d = load(slot);
    if (!Array.isArray(d.collection) || !d.collection[index]) return false;
    if (!ownsDeco(d, d.collection[index].species, decoIdx)) return false;
    d.collection[index].deco = decoIdx; save(d); return true;
  }
  // 換「正在養的大寶」的配件;只能換成已收集的、且必須已是大寶。回成功與否。
  function setCurrentDeco(slot, decoIdx) {
    var d = load(slot);
    if (!d.species || stageOf(d.growth.xp) !== 'grown') return false;
    if (!ownsDeco(d, d.species, decoIdx)) return false;
    d.growth.deco = decoIdx; save(d); return true;
  }

  // 成長總覽:{ xp, stage, stageZh, next(下一階門檻,大寶為 null), progress(本階段進度 0~1) }
  function growthInfo(d) {
    var xp = (d.growth && typeof d.growth.xp === 'number') ? d.growth.xp : 0;
    var stage = stageOf(xp);
    var lo = stage === 'baby' ? 0 : stage === 'kid' ? GROW.KID_AT : GROW.GROWN_AT;
    var next = stage === 'baby' ? GROW.KID_AT : stage === 'kid' ? GROW.GROWN_AT : null;
    return {
      xp: xp, stage: stage, stageZh: STAGE_NAMES[stage], next: next,
      deco: (d.growth && typeof d.growth.deco === 'number') ? d.growth.deco : 0,  // v8:大寶配件 index
      progress: next ? Math.min(1, (xp - lo) / (next - lo)) : 1
    };
  }

  // ── v9:成長生命週期(選寵物 → 養大 → 大寶滿 GRADUATE_DAYS 天畢業入珍藏 → 重選)──
  // today() 格式 'Y-M-D'(月/日不補零),用 UTC 換算避開時區問題。
  function dateNum(s) { var p = (s || '').split('-'); return p.length === 3 ? Date.UTC(+p[0], +p[1] - 1, +p[2]) : NaN; }
  function daysSince(s) { var n = dateNum(s); return isNaN(n) ? 0 : Math.floor((dateNum(today()) - n) / 86400000); }

  // ── v13:聊天記憶 API ──────────────────────────────
  // 記一件事。dedupeField 有給時,同 kind 且該欄位相同的舊紀錄會先被移除(只留最新一筆),
  // 例如同一種食物、同一關、同一個朋友不重複佔位。不自己 save,由呼叫端既有的 save 帶走。
  function pushMemo(d, ev, dedupeField) {
    if (!d || !ev || !ev.k) return;
    if (!Array.isArray(d.memo)) d.memo = [];
    if (dedupeField) {
      d.memo = d.memo.filter(function (m) {
        return !(m && m.k === ev.k && m[dedupeField] === ev[dedupeField]);
      });
    }
    ev.d = today();
    d.memo.push(ev);
    // 同一種事件超過自己的上限 → 丟掉最舊的那幾筆
    var cap = MEMO_KIND_MAX[ev.k];
    if (cap) {
      var n = 0;
      for (var i = d.memo.length - 1; i >= 0; i--) {
        if (d.memo[i] && d.memo[i].k === ev.k) { n++; if (n > cap) d.memo.splice(i, 1); }
      }
    }
    while (d.memo.length > MEMO_MAX) d.memo.shift();
  }
  // 全部記憶(新的在後面);kinds 有給時只回那幾種。
  function memoList(d, kinds) {
    var arr = (d && Array.isArray(d.memo)) ? d.memo : [];
    if (!kinds || !kinds.length) return arr.slice();
    return arr.filter(function (m) { return m && kinds.indexOf(m.k) >= 0; });
  }
  // 進房間時打卡:回「距上次進來幾天」(第一次進來回 0),順便把日期更新成今天。
  function touchSeen(slot) {
    var d = load(slot);
    var prev = d.lastSeen;
    var gap = prev ? daysSince(prev) : 0;
    if (prev !== today()) { d.lastSeen = today(); save(d); }
    return gap;
  }
  // 關卡短名(記憶用;數學/英文共用;數學要 mathTiers 每個池都找一次)。
  // 泡泡是單行、台詞要壓在 20 字內,所以名字要短:「Unit3 這是什麼?」→「這是什麼」、「課6 買東西」→「買東西」
  // (去掉英文/課次前綴和句尾標點);「加法」這種 2 字名字加上短副標才分得出是哪一關 →「加法(10 以內)」。
  function shortLevelName(lv) {
    var name = String(lv.name || '');
    var m = name.match(/^(?:[A-Za-z][A-Za-z0-9' ]*|課\d+)\s+(.+)$/);   // "Unit3 這是什麼?" / "My School Bag 我的書包" / "課6 買東西"
    if (m) name = m[1];
    name = name.replace(/[?？!！。.]+$/g, '');
    if (name.length <= 3 && lv.sub && lv.sub.length <= 6) name += '(' + lv.sub + ')';
    return name;
  }
  function levelLabel(subject, levelId) {
    var list = subject === 'english'
      ? ((window.PLS_CONFIG && window.PLS_CONFIG.english) || []).concat((window.PLS_CONFIG && window.PLS_CONFIG.english2) || [])
      : mathLevels();
    for (var i = 0; i < list.length; i++) if (list[i].id === levelId) return shortLevelName(list[i]);
    return null;
  }

  function speciesOf(slot) { return load(slot).species; }

  // 這個小孩選了(或畢業後重選)一隻物種,從幼幼開始養。
  // 只重置寵物本身:species / growth / care / wish;points / dex / inv / levels / collection 全部保留給小孩。
  function chooseSpecies(slot, species) {
    var d = load(slot);
    d.species = species || null;
    d.name = null;                 // 用新物種的預設名
    d.growth = { xp: 0, deco: null, grownAt: null };
    d.care = { date: today(), fed: 0, played: 0, xpToday: 0, careXp: 0 };
    d.wish = null;
    d.growCele = null;
    save(d);
    return d;
  }

  // 大寶滿 GRADUATE_DAYS 天才能畢業(測試版即可)。回 { can, grown, daysLeft }。
  function graduateInfo(d) {
    var grown = !!(d.growth && stageOf(d.growth.xp) === 'grown');
    if (!grown) return { can: false, grown: false, daysLeft: 0 };
    if (isTest()) return { can: true, grown: true, daysLeft: 0 };
    var since = d.growth.grownAt ? daysSince(d.growth.grownAt) : 0;
    var left = Math.max(0, GRADUATE_DAYS - since);
    return { can: left <= 0, grown: true, daysLeft: left };
  }
  function canGraduate(d) { return graduateInfo(d).can; }

  // 畢業:把「大寶的樣子 + 抽到的配件 + 日期」永久收進本小孩的 collection,寵物 slot 重置成需重選。
  // 回 collection entry(成功)或 null(還不能畢業)。
  function graduate(slot) {
    var d = load(slot);
    if (!canGraduate(d)) return null;
    var entry = {
      species: d.species,
      deco: (d.growth && typeof d.growth.deco === 'number') ? d.growth.deco : 0,
      name: d.name || (window.PLS_CONFIG && PLS_CONFIG.pets[d.species] && PLS_CONFIG.pets[d.species].name) || null,
      date: today()
    };
    if (!Array.isArray(d.collection)) d.collection = [];
    d.collection.push(entry);
    markDeco(d.decoDex || (d.decoDex = {}), entry.species, entry.deco);  // v10:確保畢業戴的配件已收集
    // v13:回憶留給小孩(memo 跟 points/dex 一樣不隨畢業歸零),之後養的新寵物會提起這位前輩。
    pushMemo(d, { k: 'graduate', mood: 'miss', name: entry.name, species: entry.species });
    d.species = null;              // 需要重新選一隻
    d.growth = { xp: 0, deco: null, grownAt: null };
    d.care = { date: today(), fed: 0, played: 0, xpToday: 0, careXp: 0 };
    d.wish = null;
    d.growCele = null;
    save(d);
    return entry;
  }

  function collectionOf(slot) { var c = load(slot).collection; return Array.isArray(c) ? c : []; }

  // 背包清單(依 key 排序,回 [{key, n}];n > 0 才列)
  function invList(d, kind) {
    var bag = (d.inv && d.inv[kind]) || {};
    return Object.keys(bag).sort().filter(function (k) { return bag[k] > 0; })
      .map(function (k) { return { key: k, n: bag[k] }; });
  }
  function invTotal(d, kind) {
    return invList(d, kind).reduce(function (s, it) { return s + it.n; }, 0);
  }

  // 過關收穫:食物(陣列,可重複 key)/ 玩具(單一 key × n 個)進背包
  // v7:gold=true 時整份收進金色食物庫存(inv.gold)
  function addFoods(d, keys, gold) {
    if (!d.inv) d.inv = { foods: {}, toys: {}, gold: {} };
    if (gold && (!d.inv.gold || typeof d.inv.gold !== 'object')) d.inv.gold = {};
    var box = gold ? d.inv.gold : d.inv.foods;
    (keys || []).forEach(function (k) { if (k) box[k] = (box[k] || 0) + 1; });
    save(d);
  }
  function addToy(d, key, n) {
    if (!d.inv) d.inv = { foods: {}, toys: {} };
    if (key) d.inv.toys[key] = (d.inv.toys[key] || 0) + Math.max(1, n | 0);
    save(d);
  }

  // 加成長值(內部):回 { gain, capped, xp, stage, grew(有沒有升階), stageZh, deco }
  // v8:每日成長上限(平板時間煞車)。超過上限的部分不再加 xp(但呼叫端動畫/圖鑑/積分照常);測試模式不限。
  // v16:升階時順便記 growCele —— 升階可能發生在答題畫面(過關長大),回房間才播升階慶祝。
  function gainXp(d, base) {
    var before = stageOf(d.growth.xp);
    var want = base;
    var gain = want;
    if (!isTest()) {
      if (typeof d.care.xpToday !== 'number') d.care.xpToday = 0;
      var room = Math.max(0, GROW.DAILY_XP_CAP - d.care.xpToday);
      gain = Math.min(want, room);
      d.care.xpToday += gain;
    }
    d.growth.xp += gain;
    var after = stageOf(d.growth.xp);
    var grew = after !== before;
    // v8:第一次升上大寶 → 隨機抽一款配件(0-4)存住,固定戴到畢業
    // v10:抽到的那款同時在配件圖鑑上解鎖(之後珍藏館可換成已解鎖的)
    if (grew && after === 'grown' && d.growth.deco == null) {
      d.growth.deco = pickDeco(d.decoDex, d.species);
      markDeco(d.decoDex || (d.decoDex = {}), d.species, d.growth.deco);
      pushMemo(d, { k: 'newDeco', mood: 'excited', deco: d.growth.deco, species: d.species });   // v13
    }
    if (grew) {
      pushMemo(d, { k: 'grow', mood: 'proud', stage: after, stageZh: STAGE_NAMES[after] });   // v13:長大是大事
      d.growCele = after;   // v14 schema:回房間播升階慶祝(room.js enter 讀到就播、播完 clearGrowCele)
    }
    // v9:第一次升上大寶 → 記日期,開始 GRADUATE_DAYS 天畢業倒數
    if (grew && after === 'grown' && !d.growth.grownAt) d.growth.grownAt = today();
    return { gain: gain, capped: gain < want, xp: d.growth.xp, stage: after, stageZh: STAGE_NAMES[after], grew: grew, deco: d.growth.deco };
  }

  // 餵食:消耗 1 個食物,今天 care 額度(CARE_XP_DAILY_CAP)還有剩才加成長值;餵中今日許願的食物 → 該次 +FEED_SPECIAL_XP。
  // v7:gold=true 消耗金色食物(inv.gold),同樣算 +FEED_SPECIAL_XP(與許願不疊加)。
  // 沒有該食物回 null;成功回 gainXp 的結果(含 grew 供升階慶祝、wishGranted 供許願慶祝)。
  // 今天的成長值已經到頂(DAILY_XP_CAP)?(成長條文案用;測試模式永遠 false)
  function xpFull(d) {
    if (isTest()) return false;
    return ((d.care && d.care.xpToday) || 0) >= GROW.DAILY_XP_CAP;
  }
  // 今天餵食 / 陪玩還剩多少成長值額度(v15:額度用完前每次都能加,用完就是純互動)。測試模式不限。
  function careXpLeft(d) {
    if (isTest()) return 99;
    return Math.max(0, GROW.CARE_XP_DAILY_CAP - ((d.care && d.care.careXp) || 0));
  }
  // 沒加成長值時回一個「長得像 gainXp 結果」的物件,呼叫端不用分兩套判斷
  function noGain(d) {
    var st = stageOf(d.growth.xp);
    return { gain: 0, capped: false, xp: d.growth.xp, stage: st, stageZh: STAGE_NAMES[st], grew: false, deco: d.growth.deco, noCare: true };
  }

  function feed(d, key, gold) {
    var box = gold ? (d.inv && d.inv.gold) : (d.inv && d.inv.foods);
    if (!box || !(box[key] > 0)) return null;
    var careRoom = careXpLeft(d);   // 先算,下面 fed++ 之前
    box[key]--;
    if (box[key] <= 0) delete box[key];
    d.care.fed++;
    // v5:許願命中 → 基礎成長值 ×2,並把願望標記完成(金色也算,加倍可疊)
    var wishGranted = !!(d.wish && d.wish.date === today() && !d.wish.done && d.wish.key === key);
    if (wishGranted) { d.wish.done = true; d.wish.doneAt = Date.now(); }   // v16:doneAt 決定下一個願望何時出現
    // v15:餵食只是小補 — 今天的 care 額度(CARE_XP_DAILY_CAP)還有剩才加,額度不夠就只給剩下的那一點,
    // 用完純互動不加成長
    var want = (wishGranted || gold) ? GROW.FEED_SPECIAL_XP : GROW.FEED_XP;
    var res = careRoom > 0 ? gainXp(d, Math.min(want, careRoom)) : noGain(d);
    if (res.gain > 0) d.care.careXp = (d.care.careXp || 0) + res.gain;
    res.wishGranted = wishGranted;
    res.gold = !!gold;
    if (d.dex.foods.indexOf(key) < 0) d.dex.foods.push(key);   // v5:圖鑑點亮
    // v13:記進回憶(同一種食物只留最新一筆)。金色食物是難得的大事,獨立記一種。
    pushMemo(d, { k: gold ? 'goldFood' : 'favFood', mood: gold ? 'excited' : 'happy', item: key }, 'item');
    save(d);
    return res;
  }

  // 陪玩:消耗 1 個玩具,今天 care 額度還有剩才加成長值(見 feed() 的 v15 說明)。
  function playToy(d, key) {
    if (!d.inv || !d.inv.toys || !(d.inv.toys[key] > 0)) return null;
    var careRoom = careXpLeft(d);
    d.inv.toys[key]--;
    if (d.inv.toys[key] <= 0) delete d.inv.toys[key];
    d.care.played++;
    var res = careRoom > 0 ? gainXp(d, Math.min(GROW.PLAY_XP, careRoom)) : noGain(d);
    if (res.gain > 0) d.care.careXp = (d.care.careXp || 0) + res.gain;
    if (d.dex.toys.indexOf(key) < 0) d.dex.toys.push(key);     // v5:圖鑑點亮
    save(d);
    return res;
  }

  // 額外成長值(吃出幸運星等驚喜):也算餵食觸發的成長,一樣吃 care 每日額度(v15),
  // 不然額度用完了還能靠幸運星繞過上限。回 gainXp 結果(可能觸發升階)。
  function bonusXp(d, n) {
    var careRoom = careXpLeft(d);
    var res = careRoom > 0 ? gainXp(d, Math.min(Math.max(1, n | 0), careRoom)) : noGain(d);
    if (res.gain > 0) d.care.careXp = (d.care.careXp || 0) + res.gain;
    save(d);
    return res;
  }
  // 升階慶祝已經播過 → 清掉待播旗標
  function clearGrowCele(slot) {
    var d = load(slot);
    if (d.growCele) { d.growCele = null; save(d); }
  }

  // ── v5:寵物許願(想吃的食物;餵中成長值加倍)──
  // v16(2026-12):一天 3~5 個願望(wishesPerDay:每個小孩每天固定一個數,3/4/5 機率一樣)——
  // 吃到一個,過 NEXT_DELAY_MS 再許下一個;
  // 抽的時候偏向「正在學的關卡」的食物(CUR_RATE 的機率),其餘從以前過過的關挑當複習。
  //   正在學 = 這個關卡池最近在玩(ACTIVE_DAYS 內有過關,或卡關那一關有玩過)時的:
  //            目前卡著的那關(open 未過)+ 最後過的那關 + RECENT_DAYS 內過過的關。
  //   拿得到 = 已過關或已開放(每個池子第一關一定開,新來的小孩也有願望可許;鎖著的關不提示)。
  //            卡著的那關也算,因為過了就拿得到——這正是要孩子去學的那一關。
  //   今天已經正式過關的關卡不拿來抽(今天再玩只算練習、沒有食物),但仍留在 pool 裡,
  //   已經許下的願望不會因為孩子剛過了那關就被換掉。
  // 各科平均(2026-12-22 Hank):先抽科目(數學/國語…,依 tierSubject),再抽那科的關卡,最後抽食物——
  // 關卡多的科目、食物種類多的關卡都不會比較常被抽到;下一個願望盡量換一科(兩科就一科一個輪流),
  // 同一天不連續許同一個食物(有別的可選時)。英文過關給玩具不給食物,不在願望裡。
  var WISH = { MIN_PER_DAY: 3, MAX_PER_DAY: 5, NEXT_DELAY_MS: 30 * 1000, CUR_RATE: 0.75, RECENT_DAYS: 3, ACTIVE_DAYS: 14 };
  // 這個小孩今天最多幾個願望:用「小孩 slot + 日期」算出固定的 3~5(不用存檔,兩台裝置算出來一樣)
  function wishesPerDay(d, dateStr) {
    var str = String((d && d.slot) || '') + '|' + String(dateStr || today()), h = 5381;
    for (var i = 0; i < str.length; i++) h = ((h * 33) ^ str.charCodeAt(i)) >>> 0;
    return WISH.MIN_PER_DAY + (h % (WISH.MAX_PER_DAY - WISH.MIN_PER_DAY + 1));
  }
  // 'YYYY-M-D' 是幾天前(壞格式/null → Infinity)
  function daysAgo(s, now) {
    var p = String(s || '').split('-');
    if (p.length !== 3) return Infinity;
    var then = new Date(+p[0], +p[1] - 1, +p[2]);
    if (isNaN(then.getTime())) return Infinity;
    var n = now || new Date();
    var mid = new Date(n.getFullYear(), n.getMonth(), n.getDate());
    return Math.round((mid - then) / 86400000);
  }
  // 回 { pool: {食物key: 關卡}, cur: [正在學的關卡], rest: [其他拿得到的關卡], subOf: {關卡id: 科目} }
  // (cur/rest 不含今天已過關的;subOf 含所有拿得到的關卡)
  function wishCandidates(d, now) {
    var C = window.PLS_CONFIG || {};
    var pool = {}, cur = [], rest = [], subOf = {};
    (C.mathTiers || ['math', 'math2']).forEach(function (t) {
      var sub = subjectOfTier(t);
      var list = C[t] || [];
      var active = false, frontier = [], recent = [], reach = [], lastCleared = null;
      list.forEach(function (lv, i) {
        if (!lv.feast || !lv.feast.items || !lv.feast.items.length) return;
        var st = levelState(d, list, i), r = d.levels[lv.id];
        if (!(st === 'cleared' || st === 'open')) return;
        lv.feast.items.forEach(function (k) { if (!pool[k]) pool[k] = lv; });
        subOf[lv.id] = sub;
        if (!clearedToday(d, lv.id)) reach.push(lv);
        if (st === 'cleared') {
          lastCleared = lv;
          var ago = daysAgo(r && r.lastClearDate, now);
          if (ago <= WISH.ACTIVE_DAYS) active = true;
          if (ago <= WISH.RECENT_DAYS) recent.push(lv);
        } else if (st === 'open') {
          frontier.push(lv);
          if (r && r.plays > 0) active = true;   // 一直卡在這關、一直在練,也算正在學
        }
      });
      var mine = active ? frontier.concat(recent, lastCleared ? [lastCleared] : []) : [];
      reach.forEach(function (lv) { (mine.indexOf(lv) >= 0 ? cur : rest).push(lv); });
    });
    return { pool: pool, cur: cur, rest: rest, subOf: subOf };
  }
  // 從候選抽一個願望 { key, lv };avoid = 不想重複的食物 key,avoidSub = 上一個願望的科目(有別科就換一科)。
  // 沒得抽回 null。
  function pickWishFrom(c, rand, avoid, avoidSub) {
    rand = rand || Math.random;
    // 只有 avoid 這一種食物的關卡先拿掉(都拿掉就沒得選了,才照原本的抽)
    var other = function (lv) { return lv.feast.items.some(function (k) { return k !== avoid; }); };
    var cur = c.cur.filter(other), rest = c.rest.filter(other);
    if (!cur.length && !rest.length) { cur = c.cur; rest = c.rest; }
    var group = (cur.length && (!rest.length || rand() < WISH.CUR_RATE)) ? cur : rest;
    if (!group.length) return null;
    var subOf = c.subOf || {};
    var subs = group.map(function (l) { return subOf[l.id] || 'math'; }).filter(function (x, i, a) { return a.indexOf(x) === i; });
    var fresh = subs.filter(function (x) { return x !== avoidSub; });
    if (fresh.length) subs = fresh;
    var sub = subs[Math.floor(rand() * subs.length)];
    var inSub = group.filter(function (l) { return (subOf[l.id] || 'math') === sub; });
    var lv = inSub[Math.floor(rand() * inSub.length)];
    var items = lv.feast.items.filter(function (k, i, a) { return a.indexOf(k) === i; });
    var ok = items.filter(function (k) { return k !== avoid; });
    var from = ok.length ? ok : items;
    return { key: from[Math.floor(rand() * from.length)], lv: lv.id };
  }
  function pickWish(d, rand, now, avoid, avoidSub) { return pickWishFrom(wishCandidates(d, now), rand, avoid, avoidSub); }
  // 只看現在的願望、不抽新的(答題結算用:孩子沒看過的新願望不能當場自動實現)。回 { key } 或 null。
  function peekWish(d) {
    var w = d && d.wish;
    return (w && w.date === today() && !w.done && w.key) ? { key: w.key } : null;
  }
  // 回 { key, date, done, nth, perDay, levelName }(levelName = 可以賺到這個食物的關卡,給小朋友提示)。
  // 房間每一幀都會呼叫:只有真的換願望時才存檔。
  function getWish(d) {
    var nowD = new Date(), c = wishCandidates(d, nowD), w = d.wish, nth = 0, avoid = null, avoidSub = null;
    var perDay = wishesPerDay(d, today());
    // doneAt 比現在還晚(舊版 App 把它當計數相加過)→ 改成現在並存起來,當作剛吃到;不讓下一個願望拖好幾小時
    if (w && w.done && typeof w.doneAt === 'number' && w.doneAt > nowD.getTime()) { w.doneAt = nowD.getTime(); save(d); }
    if (!w || w.date !== today()) nth = 1;
    else if (!w.done && !c.pool[w.key]) nth = w.nth || 1;   // 防呆:願望的食物不在池子裡 → 重抽,不算新的一個
    else if (w.done && (w.nth || 1) < perDay && nowD.getTime() - (w.doneAt || 0) >= WISH.NEXT_DELAY_MS) {
      nth = (w.nth || 1) + 1; avoid = w.key; avoidSub = (w.lv && c.subOf[w.lv]) || null;
    }
    if (nth) {
      var p = pickWishFrom(c, Math.random, avoid, avoidSub);
      if (!p) { if (d.wish !== null) { d.wish = null; save(d); } return null; }
      d.wish = { key: p.key, date: today(), done: false, nth: nth, lv: p.lv };
      save(d);
      w = d.wish;
    }
    var lv2 = null;
    if (w.lv) {
      mathLevels().some(function (lv) {
        if (lv.id === w.lv && lv.feast && lv.feast.items.indexOf(w.key) >= 0) { lv2 = lv; return true; }
        return false;
      });
    }
    lv2 = lv2 || c.pool[w.key];
    return {
      key: w.key, date: w.date, done: !!w.done, nth: w.nth || 1, perDay: perDay,
      levelName: lv2 ? (lv2.name + '(' + lv2.sub + ')') : null
    };
  }

  // ── 獎品目錄(全域,所有寵物共用;只存名稱與所需點數)──
  function getPrizes() {
    try {
      var arr = JSON.parse(localStorage.getItem('pls.prizes') || '[]');
      if (!Array.isArray(arr)) return [];
      return arr.filter(function (p) { return p && p.name; }).map(function (p, i) {
        return {
          id: p.id || ('z' + i),   // 固定的 id:全家設定同步要比對內容,每次讀都換隨機 id 會永遠「不一樣」
          name: String(p.name).slice(0, 24),
          cost: Math.max(1, parseInt(p.cost, 10) || 1)
        };
      });
    } catch (e) { return []; }
  }
  function setPrizes(arr) {
    try { localStorage.setItem('pls.prizes', JSON.stringify(Array.isArray(arr) ? arr : [])); } catch (e) {}
    settingsChanged();
  }

  // 兌換獎品:扣本寵物積分,成功回 true(點數不足回 false)。
  // v13:name(獎品名稱,選填)只用來記進寵物的回憶,不影響扣點邏輯。
  function redeem(d, cost, name) {
    cost = Math.max(0, parseInt(cost, 10) || 0);
    if ((d.points || 0) < cost) return false;
    d.points = (d.points || 0) - cost;
    if (name) pushMemo(d, { k: 'redeem', mood: 'happy', item: String(name).slice(0, 24) }, 'item');
    save(d);
    return true;
  }

  // ── 隱藏整個積分 / 獎品功能(全域開關,家長區可切換)──
  function rewardsHidden() {
    try { return localStorage.getItem('pls.rewardsHidden') === '1'; } catch (e) { return false; }
  }
  function setRewardsHidden(on) {
    try { localStorage.setItem('pls.rewardsHidden', on ? '1' : '0'); } catch (e) {}
    settingsChanged();
  }

  // ── SEC-380 全家共用設定(家庭同步)──
  // 家長在任何一台改了獎品目錄、隱藏獎品、每日上限、過關上限,都同步到同一個家庭的其他裝置。
  // testMode 只是 QA 開關,刻意不同步。
  var applyingSettings = false;
  function settingsChanged() {
    if (applyingSettings) return;
    if (window.PLS_FAMILY && PLS_FAMILY.markSettingsDirty) PLS_FAMILY.markSettingsDirty();
  }
  function getSettings() {
    return {
      prizes: getPrizes(), rewardsHidden: rewardsHidden(), dailyLimit: getDailyLimit(),
      clearCapBasic: getClearCapBasic(), clearCapAdvanced: getClearCapAdvanced()
    };
  }
  function applySettings(o) {
    if (!o || typeof o !== 'object') return;
    applyingSettings = true;
    try {
      if (Array.isArray(o.prizes)) setPrizes(o.prizes);
      if (typeof o.rewardsHidden === 'boolean') setRewardsHidden(o.rewardsHidden);
      if (typeof o.dailyLimit === 'number') setDailyLimit(o.dailyLimit);
      if (typeof o.clearCapBasic === 'number') setClearCapBasic(o.clearCapBasic);
      if (typeof o.clearCapAdvanced === 'number') setClearCapAdvanced(o.clearCapAdvanced);
    } finally { applyingSettings = false; }
  }

  // 匯出 / 匯入(家長區)— schema 細節見 docs/export-import-schema.md
  function exportAll() {
    return JSON.stringify({
      app: 'pls', version: SCHEMA_VERSION, exportedAt: new Date().toISOString(),
      kidL: load('kidL'), kidR: load('kidR'),
      prizes: getPrizes(), rewardsHidden: rewardsHidden()      // v2:獎品目錄與隱藏設定(全域)
    }, null, 2);
  }
  // 向後相容:任何舊版(含沒有 version 欄位)的備份檔都先經 migratePet 正規化再存。
  // v9:新檔用 kidL/kidR;舊檔用 rabbit/hamster → 對應到 左/右 小孩(兔兔→左、倉倉→右)。
  // 較新版本(version > SCHEMA_VERSION)則盡力匯入已知欄位,不直接拒絕。
  function importAll(json) {
    const d = JSON.parse(json);
    if (!d || d.app !== 'pls') throw new Error('不是寵物小學堂的備份檔');
    if (d.kidL) save(migratePet(d.kidL, 'kidL', 'rabbit'));
    else if (d.rabbit) save(migratePet(d.rabbit, 'kidL', 'rabbit'));       // 舊檔:兔兔 → 左小孩
    if (d.kidR) save(migratePet(d.kidR, 'kidR', 'hamster'));
    else if (d.hamster) save(migratePet(d.hamster, 'kidR', 'hamster'));    // 舊檔:倉倉 → 右小孩
    if (Array.isArray(d.prizes)) setPrizes(d.prizes);                       // 舊檔沒有就略過
    if (typeof d.rewardsHidden === 'boolean') setRewardsHidden(d.rewardsHidden);
  }

  // 申請「持久化儲存」:讓瀏覽器永遠記住資料、不要自動清掉(家長把它當 iPad App 用)。
  // 加到主畫面的 PWA 通常會自動獲得持久化;這裡再主動申請一次當保險。
  if (navigator.storage && navigator.storage.persist) {
    try {
      navigator.storage.persisted().then(function (already) {
        if (!already) navigator.storage.persist();   // 尚未持久化才申請,避免重複
      }).catch(function () { navigator.storage.persist(); });
    } catch (e) {}
  }

  window.PLS_STORE = {
    SLOTS: SLOTS, SLOT_NAMES: SLOT_NAMES,
    // v9:小孩存檔 / 成長生命週期
    speciesOf: speciesOf, chooseSpecies: chooseSpecies,
    graduate: graduate, canGraduate: canGraduate, graduateInfo: graduateInfo, collectionOf: collectionOf,
    // v10:配件圖鑑 / 換裝
    DECO_N: DECO_N, pickDeco: pickDeco, decoOwned: decoOwned, ownsDeco: ownsDeco,
    setCollectionDeco: setCollectionDeco, setCurrentDeco: setCurrentDeco,
    load: load, save: save, levelState: levelState,
    // SEC-380 家庭同步
    friendBookOf: friendBookOf, setFriendBook: setFriendBook,
    replaceSlot: replaceSlot, hasProgress: hasProgress, getSettings: getSettings, applySettings: applySettings,
    remainToday: remainToday, recordRun: recordRun,
    exportAll: exportAll, importAll: importAll, today: today,
    isTest: isTest, setTest: setTest,
    canSwitchHome: canSwitchHome, setHomeItem: setHomeItem,
    clearCount: clearCount, clearedToday: clearedToday, deluxeAt: deluxeAt,
    getDailyLimit: getDailyLimit, setDailyLimit: setDailyLimit,
    // v12:難度分級獎勵
    getClearCapBasic: getClearCapBasic, setClearCapBasic: setClearCapBasic,
    getClearCapAdvanced: getClearCapAdvanced, setClearCapAdvanced: setClearCapAdvanced,
    getAdvancedFrom: getAdvancedFrom, setAdvancedFrom: setAdvancedFrom,
    levelTier: levelTier, clearCapFor: clearCapFor, capFor: capFor, canEarnNow: canEarnNow, trophyNumber: trophyNumber, trophyNumberEnglish: trophyNumberEnglish,
    trophyNumberFor: trophyNumberFor,
    getPoints: getPoints, awardHandwriting: awardHandwriting, hwDailyLeft: hwDailyLeft,
    hwRoundProgress: hwRoundProgress, submitHwLetter: submitHwLetter,
    getPrizes: getPrizes, setPrizes: setPrizes, redeem: redeem,
    rewardsHidden: rewardsHidden, setRewardsHidden: setRewardsHidden,
    // v4:背包 / 成長 / 照顧
    GROW: GROW, GRADUATE_DAYS: GRADUATE_DAYS, xpFull: xpFull, careXpLeft: careXpLeft, clearGrowCele: clearGrowCele, passCheck: passCheck,
    stageOf: stageOf, growthInfo: growthInfo,
    invList: invList, invTotal: invTotal,
    addFoods: addFoods, addToy: addToy, feed: feed, playToy: playToy,
    // v5:驚喜加成 / 許願
    bonusXp: bonusXp, getWish: getWish, peekWish: peekWish, pickWish: pickWish, wishCandidates: wishCandidates, wishesPerDay: wishesPerDay, WISH: WISH,
    // v13:聊天記憶
    subjectOfTier: subjectOfTier,
    lessonSeen: lessonSeen, markLessonSeen: markLessonSeen,
    mathLevels: mathLevels,
    pushMemo: pushMemo, memoList: memoList, touchSeen: touchSeen, levelLabel: levelLabel
  };
})();
