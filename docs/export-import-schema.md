# 匯出 / 匯入 JSON Schema 說明書

> 本檔是「家長備份檔（export/import）」的權威規格。
> **每次更新功能、只要動到儲存或匯出結構,就一定要更新本檔，並把 `version` +1。**
> 相關程式:`app/store.js`(`exportAll` / `importAll` / `migratePet`)、UI 在 `index.html`。

---

## 目前版本:`version = 16`（v16 許願一天最多 3 個、偏向正在學的關卡:wish 新增 nth/doneAt/lv;v15 餵食/陪玩改真小補:care 新增 careXp,每天靠餵食/陪玩最多只能加 5 點成長值(不分次數);v14 解題長大:新增 growCele 升階慶祝待播,成長值改以過關為主;v13 聊天記憶:新增 memo/lastSeen,寵物記得發生過的事;v12 難易度分級獎勵:過關次數上限依入門/進階分層,新增 advancedFrom;v11 好友雲端同步:小朋友暱稱進正式 schema;v10 配件可收集/換裝;v9 以小孩為存檔單位:選寵物 → 養大 → 畢業珍藏）

### 為什麼需要這份規格
本 App 是純前端單機程式,進度只存在瀏覽器 `localStorage`(cache),**隨時可能被瀏覽器清除**。
家長唯一的備份方式是「匯出進度」下載 JSON 檔,日後用「匯入進度」還原。
因此**新版程式必須永遠能匯入舊版的備份檔**(向後相容),不可因缺欄位而崩潰或清空進度。

### 頂層結構
```jsonc
{
  "app": "pls",                       // 固定字串;不是 "pls" 一律拒絕匯入
  "version": 16,                      // schema 版本(= store.js 的 SCHEMA_VERSION)
  "exportedAt": "2026-06-18T08:00:00.000Z", // ISO 時間,僅供參考
  "kidL": { /* 左邊小孩的進度,見下 */ },   // v9:存檔以小孩為單位(取代 rabbit)
  "kidR": { /* 右邊小孩的進度,見下 */ },   // v9:存檔以小孩為單位(取代 hamster)
  "prizes": [                         // v2:獎品目錄(全域,兩個小孩共用;家長在家長區編輯)
    { "id": "z8a3k1", "name": "看 30 分鐘卡通", "cost": 10 }
  ],
  "rewardsHidden": false              // v2:是否隱藏整個積分 / 獎品功能(全域)
}
```

| 欄位 | 型別 | 說明 |
|---|---|---|
| `app` | string | 必須為 `"pls"`,辨識備份檔 |
| `version` | number | schema 版本號 |
| `exportedAt` | string (ISO) | 匯出時間戳 |
| `kidL` / `kidR` | object | **v9**:左 / 右兩個小孩各自的進度(結構相同) |
| `rabbit` / `hamster` | object | **v8 以前**的舊欄位;匯入時 `rabbit → kidL`、`hamster → kidR`(兔兔→左、倉倉→右),`pet` 欄位轉成 `species` |
| `prizes` | array | **v2**:獎品目錄(全域)。每項 `{ id, name, cost }`;舊檔沒有此欄位時略過 |
| `rewardsHidden` | boolean | **v2**:隱藏積分 / 獎品功能(全域);舊檔沒有時略過 |

### 單一小孩資料結構（`kidL` / `kidR`）
> v9 前是「單一寵物」結構(鍵為 `rabbit`/`hamster`),v9 起是「單一小孩」:多了 `slot`/`species`/`collection`,寵物養大畢業後 `species` 會清空待重選,但金幣 / 圖鑑 / 背包 / 關卡紀錄留給小孩。
```jsonc
{
  "_v": 2,                    // schema 版本戳記(由 save() 寫入,migratePet() 用來判斷升級)
  "slot": "kidL",             // v9:儲存分割 = 小孩("kidL" | "kidR")
  "species": "elephant",      // v9:目前在養的物種(8 種之一;null = 尚未選 / 畢業後待重選)
  "collection": [             // v9:已畢業大寶清單(本小孩專屬,只增不減);deco 可在珍藏館換成已收集的款式(v10)
    { "species": "rabbit", "deco": 0, "name": "兔兔", "date": "2026-7-5" }
  ],
  "decoDex": {                // v10:配件圖鑑 {species:[5 bool]};養大寶抽到哪款就解鎖,珍藏館換裝只能用已解鎖的(本小孩獨立)
    "rabbit": [true, false, false, true, false],
    "tabby":  [true, true, false, false, false]
  },
  "pet": "elephant",          // 相容舊欄位:save() 會同步成 = species(舊讀者用)
  "name": null,               // 自訂暱稱;null = 用預設名
  "childNickname": null,      // v11:小朋友暱稱(好友辨識用身份錨點,獨立於寵物名字/種類;slot 不變就不變,不受換寵物/畢業影響)
  "giftsGiven": 0,            // v11:拜訪好友時分享食物/玩具的次數(小統計,不影響經驗值/點數)
  "advancedFrom": "m8",       // v12:這個小孩「進階關卡」從第幾關(id)開始算(家長區可個別調整;預設 'm8')
  "points": 12,               // v2:可兌換獎品的積分(本小孩獨立,畢業不歸零)
  "hwEarned": 8,              // v2:字母手寫練習累計已給的積分(上限 100)
  "hwRound": ["A", "b"],      // v3:本輪已描完的字母(大小寫各自獨立);描滿 52 個(A–Z+a–z)才 +1 分後清空
  "inv": {                    // v4:背包(過關賺到、餵食/陪玩消耗;key -> 數量,0 會直接刪 key)
    "foods": { "sushi": 3, "boba": 1 },
    "toys":  { "doll": 2 },
    "gold":  { "sushi": 1 }   // v7:金色食物(與 foods 同 key 空間、獨立計數;餵食成長值 ×2)
  },
  "growth": { "xp": 42, "deco": null, "grownAt": null },  // v4:成長值。v8:deco=升大寶隨機配件 index(0-4)。v9:grownAt=升大寶日期(滿 3 天可畢業;未到大寶為 null)
  "care": {                   // v4:今日照顧計數(跨日歸零)。v8:新增 xpToday=今日已累積成長值(平板時間煞車用)
    "date": "2026-7-6", "fed": 1, "played": 0, "xpToday": 8,
    "careXp": 3                // v15:今日餵食/陪玩已經加了多少成長值(上限 CARE_XP_DAILY_CAP=5,跨日歸零)
  },
  "wish": {                   // v5:今日許願(null = 尚未產生;跨日由 getWish() 重新抽)
    "key": "sushi", "date": "2026-7-8", "done": false,
    "nth": 1,                 // v16:今天第幾個願望(1~wishesPerDay(),3~5)
    "doneAt": 1765000000000,  // v16:吃到的時間(ms,選填;沒吃到不會有)
    "lv": "m5"                // v16:抽到的關卡 id(選填,許願泡泡提示去哪關賺)
  },
  "dex": {                    // v5:收集圖鑑(吃過的食物 / 玩過的玩具 key;只增不減)
    "foods": ["apple", "sushi"], "toys": ["doll"]
  },
  "memo": [                   // v13:聊天記憶(寵物記得發生過的事;最多 20 筆,房間閒聊時拿出來講)
    { "k": "clear", "d": "2026-8-20", "mood": "proud",
      "sub": "math", "lv": "m3", "name": "加法", "perfect": true },
    { "k": "visitOut", "d": "2026-8-19", "mood": "proud", "who": "小美",
      "pet": "貓頭鷹", "act": "eat", "item": "草莓" },
    { "k": "giftGot", "d": "2026-8-18", "mood": "touched", "who": "小明",
      "pet": "哈哈", "act": "play", "item": "小火箭" }
  ],
  "lastSeen": "2026-8-20",    // v13:上次進房間的日期(距今 ≥2 天,寵物會說「好久不見」);null = 還沒進過
  "growCele": null,           // v14:升階慶祝待播('kid' | 'grown' | null)。升階發生在答題畫面時記在這裡,
                              //     下次進房間播完慶祝就清回 null;選寵物/畢業也會清掉
  "levels": {                 // 關卡進度:levelId -> 紀錄
    "e2": {
      "attempts": 30,         // 累計作答題數
      "bestRate": 1,          // 最佳一次答對率(0~1)
      "cleared": true,        // 是否曾通關(≥ passRate)
      "plays": 4,             // 總遊玩次數
      "clears": 4,            // 通關次數(滿 deluxeAt 次送豪華版獎勵)
      "lastClearDate": "2026-6-18" // 最後一次正式通關日期(每關每天只能正式解一次)
    }
  },
  "daily": {                  // 每日作答計數(跨日自動歸零)
    "date": "2026-6-18",      // 注意:格式為 YYYY-M-D(月/日不補零),見 store.today()
    "math": 2,
    "english": 1,
    "hw": 1                   // v2:今日字母手寫練習已給分的「輪數」(每天上限 3;一輪 = 52 個字母)
  },
  "home": {                   // v6 起不再使用(佈置功能移除);欄位保留為空格結構以相容舊備份檔
    "foods": [ { "key": null, "deluxe": false, "date": null }, /* 共 3 格,v6 起永遠為空 */ ],
    "toys":  [ { "key": null, "deluxe": false, "date": null }, /* 共 3 格,v6 起永遠為空 */ ]
  }
}
```

**展示格(slot)欄位**:`key`(寶物 id,null=空格)、`deluxe`(是否豪華版)、`date`(最後更換日期)。
**注意**:v6 起 `home` 欄位不再使用(佈置/換擺設功能已移除)。欄位結構保留以相容舊版備份檔匯入;migration 會把舊檔 `home` 各格的 key 轉進 `inv` 背包(deluxe 格算 2 份)後清空格子。

---

## 版本與相容性原則

1. **只增不改**:盡量只「新增」欄位;避免改名/刪除。新增欄位要在 `migratePet()` 補安全預設值。
2. **migratePet 是唯一入口**:`load()`(讀本機 cache)與 `importAll()`(讀備份檔)都會把資料丟進 `migratePet()` 正規化。
   舊版資料(甚至沒有 `_v` / `version`)都能被補齊後正常使用;升級階梯寫在 `migratePet()` 內的 `if (from < N)` 區塊。
3. **較新版本的檔案**:`importAll` 採「盡力匯入已知欄位」,不直接拒絕(避免家長換裝置時匯不進)。
4. **每加一個會影響存檔的功能**:`SCHEMA_VERSION` +1 → 在 `migratePet()` 加對應升級 → 更新本檔的「版本歷史」與結構說明。

## 每次改動後的驗證清單（務必執行）
- [ ] 用**前一版本**匯出的 JSON 檔,在本版執行「匯入進度」→ 成功,且進度/展示/關卡正確。
- [ ] 用**沒有新欄位**的舊檔匯入 → 新欄位被補上預設值,App 不崩潰。
- [ ] 用**本版**匯出 → 再匯入回來 → 資料一致(round-trip)。
- [ ] 若改動的檔案在 `sw.js` 的 `ASSETS` 內 → 已把 `sw.js` 的 `VERSION` +1。

---

## 版本歷史

### v1（初版,2026-06）
- 頂層:`app` / `version` / `exportedAt` / `rabbit` / `hamster`。
- 寵物:`pet` / `name` / `levels` / `daily` / `home(foods[3], toys[3])`。
- `migratePet()` 已向後相容更早期、無版本號的 `home` 格式(`{item,type,date}`、`{food,toy}`)與缺少 `clears` 的舊 `levels`。

### v2（2026-06,新增「積分 / 獎品商店」)
- **寵物**新增:`points`(可兌換積分,預設 0)、`hwEarned`(手寫練習累計給分,預設 0);`daily` 新增 `hw`(今日手寫輪數,預設 0)。
- **頂層**新增(全域,非分寵物):`prizes`(獎品目錄 `[{id,name,cost}]`)、`rewardsHidden`(布林)。
- 給分規則:數學 / 英文每關過關 +1 分(同一關第 1~10 次給分,第 11 次起不給);字母手寫練習每天最多 3 輪、累計上限 100 分。
- `migratePet()` 對舊檔自動補 `points=0`、`hwEarned=0`、`daily.hw=0`,不影響既有進度。
- `importAll()`:`prizes` 是陣列才覆寫、`rewardsHidden` 是布林才覆寫;舊檔(v1,無此兩欄)直接略過、保留現有設定。

### v3（2026-06,手寫改為「描滿一輪才給分」)
- **寵物**新增:`hwRound`(陣列,預設 `[]`)— 本輪已描完的字母清單(大小寫各自獨立)。
- 給分規則變更:字母手寫練習由「描一個字母 +1 分」改為「**描滿一整輪**(A–Z 大寫 + a–z 小寫,共 52 個)才 +1 分」;每天仍最多 3 輪、累計上限 100 分。描滿一輪後 `hwRound` 清空、`daily.hw`+1、`hwEarned`+1、`points`+1(規則在 `store.submitHwLetter()`,沿用 `awardHandwriting()` 的每日 / 上限判斷)。
- `migratePet()` 對舊檔自動補 `hwRound=[]`,不影響既有進度;舊版備份檔(無此欄位)匯入後從空的一輪開始。
- `hwRound` 跨日**不**歸零(一輪可橫跨多天慢慢描);只有 `daily` 跨日歸零。

### v4（2026-07,電子雞化:背包 / 成長 / 照顧)
- **寵物**新增:
  - `inv`(物件 `{foods:{key:數量}, toys:{key:數量}}`,預設空)— 背包。數學過關 → 該關 feast 食物進 `foods`(一般 5 份、豪華 7 份);英文過關 → 玩具進 `toys`(豪華 ×2)。在房間餵食/陪玩會消耗(數量歸 0 直接刪 key)。
  - `growth`(物件 `{xp}`,預設 0)— 成長值。餵食 +2、陪玩 +3,每天第一次各多 +1。階段:xp<30 幼幼、<100 小寶、≥100 大寶(門檻在 `store.js` 的 `GROW`)。
  - `care`(物件 `{date, fed, played}`)— 今日照顧計數,跨日歸零(load 時處理),只用於「每日首次加成」判斷。
- **migratePet 對舊檔**:補空 `inv`、`care`;`growth.xp` 用「既有各關 clears 總和 × 2、封頂 99(小寶)」換算,老玩家升級後不會從幼幼重養。
- 相關 API:`addFoods / addToy / feed / playToy / invList / invTotal / stageOf / growthInfo`(見 `store.js`)。
- 匯出/匯入沿用整包寵物物件,無需另外處理;v3(含更舊)備份檔匯入後自動補齊。

### v5（2026-07,許願 / 收集圖鑑)
- **寵物**新增:
  - `wish`(`null` 或 `{key, date, done}`)— 寵物今日想吃的食物,由 `store.getWish()` 產生(跨日重抽;池子 = 前三關 + 已解過關卡的 feast 食物,確保拿得到;v16 起一天最多 3 個、偏向正在學的關卡,見下方 v16)。餵中願望食物 → 該次餵食基礎成長值 ×2、`done=true`。
  - `dex`(`{foods:[key], toys:[key]}`,預設空)— 收集圖鑑;`feed()`/`playToy()` 自動點亮,只增不減。圖鑑畫面在 `app/dex.js`(房間點掛畫進入)。
- 其他新 API:`bonusXp(d, n)`(吃出幸運星等額外成長,約 1/8 機率在 room.js 觸發)。
- `migratePet()` 對舊檔補 `wish=null`、`dex={foods:[],toys:[]}`;v4(含更舊)備份檔匯入自動補齊。

### v6（2026-07,移除佈置/換擺設功能)
- **佈置功能移除**:`home` 欄位保留為空格結構(向後相容舊備份檔),但 v6 起 App 不再讀取或寫入任何展示格。
- **migration**:對 `_v < 6` 的舊資料,把 `home.foods` / `home.toys` 各格有 key 的項目轉進 `inv.foods` / `inv.toys` 背包(deluxe 格 +2 份、一般格 +1 份),轉完後將各格清空(`key=null, deluxe=false, date=null`)。
- **GROW 加重**:`FEED_XP` 2→4、`PLAY_XP` 3→6、`DAILY_BONUS` 1→2(食物變稀有,單次餵食/陪玩成長值加倍)。
- 相容性:v5(含更舊)備份檔匯入後自動執行上述 migration,進度不遺失;已清空的 home 欄位作為保留結構但不顯示。

### v7（2026-07,神秘金色食物)
- **寵物**新增:`inv.gold`(物件 `{key:數量}`,預設空)— 金色食物庫存,與 `inv.foods` 同 key 空間但獨立計數。
- 取得:數學過關時 **1/10 機率**整份食物獎勵變金色(`quiz.js advance()` 擲骰,`addFoods(d, keys, gold)` 收進 `inv.gold`);豐收畫面以金色渲染 + 「金色食物!」徽章。
- 消耗:房間食物托盤中金色食物排在一般食物後(金框格子),餵食走 `feed(d, key, gold=true)` → 基礎成長值 **×2**(與許願命中的 ×2 **可疊加**,即 ×4);圖鑑點亮同一個基礎 key,不另設金色圖鑑。
- `migratePet()` 對舊檔補 `inv.gold = {}`;v6(含更舊)備份檔匯入自動補齊,進度不受影響。

### v8（2026-07,成長節奏:每日成長上限 + 大寶隨機配件 + 備用物種)
- **寵物**新增:
  - `growth.deco`(number 或 null)— 升上大寶那一刻隨機抽的配件 index(0-4),固定戴到畢業;未到大寶為 null。每個物種各有 5 款配件(繪製在 `pets.js`)。
  - `care.xpToday`(number,預設 0,跨日歸零)— 今日已累積的成長值。
- **成長節奏**:`GROW` 新增 `DAILY_XP_CAP`(預設 15)= 每日成長值上限(平板時間煞車)。`gainXp()` 超過上限就不再加 xp(但餵食/陪玩的動畫、圖鑑點亮、積分照常);測試模式(`pls.testMode`)不受限。100xp ÷ 15 ≈ 7 天,最快一週長大。
- **備用物種**(`config.js` 的 `pets` 新增 `tabby`/`meerkat`/`capybara`/`husky`/`elephant`/`xmascat`)— 純繪製與主題色,不影響存檔結構;每個物種都吃 `growth.deco` 決定大寶配件。
- **migratePet 對舊檔**:補 `care.xpToday = 0`;`growth.deco` — 已是大寶(xp≥100)的舊資料補 0(第一款),否則 null。v7(含更舊)備份檔匯入自動補齊,進度不受影響。

### v9（2026-07,存檔改「以小孩為單位」+ 成長生命週期 + 珍藏館)
- **儲存分割改變**:localStorage 鍵從「以物種為單位」(`pls.rabbit`/`pls.hamster`)改成「以小孩為單位」(`pls.kidL`/`pls.kidR`)。匯出頂層 `rabbit`/`hamster` → `kidL`/`kidR`。
  - **搬遷**:首次讀取 `kidL`/`kidR` 若無資料,自動把舊的 `pls.rabbit → kidL`、`pls.hamster → kidR`(兔兔→左、倉倉→右),舊鍵保留當備份不刪。
  - **舊匯出檔**:`importAll` 仍接受舊檔的 `rabbit`/`hamster`,對應到 `kidL`/`kidR`;`migratePet` 把舊 `pet`(物種)轉成 `species`。
- **小孩**新增欄位:
  - `slot`(string)— `"kidL"` | `"kidR"`,儲存分割 id。
  - `species`(string 或 null)— 目前在養的物種(8 種之一);`null` = 尚未選 / 畢業後待重選(進 `pickpet` 畫面挑)。
  - `collection`(array)— 已畢業大寶清單,每項 `{ species, deco, name, date }`,本小孩專屬、只增不減。
  - `growth.grownAt`(string 或 null)— 升上大寶的日期(`YYYY-M-D`);大寶滿 `GRADUATE_DAYS`(3)天可畢業(測試模式即可)。
  - `pet`(舊欄位)由 `save()` 同步為 `= species`,供舊讀者相容。
- **生命週期**:`chooseSpecies(slot, species)` 從幼幼開始養(只重置 `species`/`growth`/`care`/`wish`,**保留** `points`/`prizes`/`dex`/`inv`/`levels`/`collection`);`graduate(slot)` 把 `{species,deco,name,date}` 推進 `collection`、`species` 清為 null;`canGraduate`/`graduateInfo` 判斷 3 天門檻。
- **英文玩具改全物種共用**:`config.js` 每個英文關卡新增 `toyU`(名稱)/ `toyArtU`(玩具 art key);獎勵與圖鑑改用共用玩具,不再分寵物(舊 `toy`/`toyArt` 的 rabbit/hamster 欄位保留,只為顯示舊背包既有玩具名稱)。**不影響存檔結構**。
- **新畫面**:`pickpet`(8 種選寵)、`graduate`(畢業慶祝)、`museum`(寵物珍藏館,左右兩小孩各自收藏)— 皆在 `app/lifecycle.js`。
- **migratePet 對舊檔**:補 `slot`;`species` 從舊 `pet` 推得(對不到已知物種則用預設 rabbit/hamster);補 `collection = []`;`growth.grownAt` — 已是大寶的舊資料用「今天」起算(公平),否則 null。v8(含更舊)備份檔匯入自動補齊,進度不受影響。

### v10（2026-07,配件可收集 / 珍藏館換裝)
- **小孩**新增欄位:
  - `decoDex`(object)— 配件圖鑑 `{ species: [5 個 bool] }`。每物種 5 款大寶配件,養大寶時抽到的那款會被標記為「已收集」(`true`);珍藏館換裝只能換成已收集的款式。本小孩獨立、只增不減。
- **收集/換裝規則**:
  - 升上大寶隨機抽 `growth.deco`(0-4)時,同步 `markDeco()` 解鎖 `decoDex[species][deco]`。
  - `setCollectionDeco(slot, index, decoIdx)` 換「已畢業珍藏大寶」的配件、`setCurrentDeco(slot, decoIdx)` 換「正在養大寶」的配件;兩者都只接受**已收集**的款式(`ownsDeco` 檢查),否則回 `false` 不動資料。
  - 相關 API:`decoOwned` / `ownsDeco` / `setCollectionDeco` / `setCurrentDeco` / 常數 `DECO_N`(=5)。
- **兔兔 / 倉倉補齊配件**:原本這兩隻只有 1 款大寶配件、且不吃 `growth.deco`;v10 各補到 **5 款**(`rabbitDeco` / `hamsterDeco` in `pets.js`,idx0 維持原本外觀相容舊大寶),8 種物種一致皆 5 款。
- **新畫面**:`dressup`(換裝,從珍藏館點寵物進入)— 在 `app/lifecycle.js`;珍藏館縮圖改為可點按鈕。
- **migratePet 對舊檔**:補 `decoDex = {}`;並把「目前大寶戴的配件」與「已畢業 collection 各項的配件」自動標記為已收集(idempotent,不會因升級而遺失已擁有的配件)。v9(含更舊)備份檔匯入自動補齊,進度不受影響。

### v11（2026-08,好友雲端同步 / 自動備份 — 選用附加功能)
- **小孩**新增欄位:
  - `childNickname`(string 或 null)— 好友辨識用暱稱(例如「小明」),身份錨點是**小孩(slot)**,不是寵物名字或物種:換寵物、畢業重選都不會變,好友還是認得同一個暱稱。未設定時為 `null`,好友功能會提示先請家長到家長區設定。
  - `giftsGiven`(number,預設 0)— 拜訪好友時分享食物/玩具的累計次數,純小統計,**不影響**經驗值/點數/背包。
- **本機以外的雲端資料**(選用,`app/cloud.js` + `firestore.rules`):Firestore 的 `players/{playerId}` 存一份唯讀快照(`species`/`childNickname`/`petName`/`friendCode`/`status`),供好友拜訪時顯示;**不是**本機 schema 的一部分,不進 export/import 檔,裝置本身沒網路/沒設定 `CFG.firebase` 完全不影響本機遊戲(fail-soft)。詳細集合結構見 `docs/cloud-friends-schema.md`。
- **不影響匯出/匯入邊界**:雲端功能全部透過 `slot`(`kidL`/`kidR`)存取本機資料,不新增任何本機儲存鍵、不改變既有欄位語意。
- `migratePet()` 對舊檔補 `childNickname = null`、`giftsGiven = 0`;v10(含更舊)備份檔匯入自動補齊,進度不受影響。

### v12（2026-08,難易度分級獎勵)
- **小孩**新增欄位:
  - `advancedFrom`(string,預設 `"m8"`)— 這個小孩「進階關卡」從 `config.js` `math` 陣列的哪一關(id)開始算;家長區可依小孩程度個別調整(左右小孩各自獨立)。
- **過關次數上限改分層**:同一關過關次數超過門檻就不再給點數/食物(仍可繼續玩、仍算過關)。門檻依關卡屬於「入門」(`advancedFrom` 之前)還是「進階」(`advancedFrom` 含之後)分兩組,各自預設 3 次 / 10 次,兩組門檻**全域共用**(不分小孩)、家長區可調,存在 `localStorage` 的 `pls.clearCapBasic` / `pls.clearCapAdvanced`(不進 export/import 檔,比照 `pls.dailyLimit`)。
  - 舊版只擋點數(硬寫死「過 10 次不再給點數」)、食物無上限;v12 起**同一個門檻同時擋點數與食物**。
  - 相關 API:`getClearCapBasic`/`setClearCapBasic`、`getClearCapAdvanced`/`setClearCapAdvanced`、`getAdvancedFrom`/`setAdvancedFrom`、`levelTier`、`clearCapFor`(見 `store.js`)。此變更只影響 `subject === 'math'` 的 `recordRun()`;英文關卡維持舊版「過 10 次不再給點數」規則不變。
- **`config.js` 的 `u6`–`u9` 取消 `alwaysOpen`**,恢復序列鎖(原本是期末考暫時開放),跟其他關卡一起照順序解鎖——不是存檔結構變更,但會影響「目前破到第幾關」的計算(見下一點)。
- **好友拜訪新增「獎盃」**(選用附加功能,見 `docs/cloud-friends-schema.md`):`app/cloud.js` 的 Firestore `status` 快照新增 `trophy` 欄位(數字,= 目前破到第幾關,由 `store.trophyNumber()` 計算),自己房間與好友拜訪畫面顯示同一個徽章。**不是**本機 schema 的一部分,不進 export/import 檔。
- `migratePet()` 對舊檔補 `advancedFrom = 'm8'`;v11(含更舊)備份檔匯入自動補齊,進度不受影響。

### v13（2026-08,寵物聊天系統 — 讓寵物會主動聊天、而且記得發生過的事)
- **小孩**新增欄位:
  - `memo`(陣列,預設 `[]`)— **聊天記憶**。寵物記得發生過的事,房間閒聊時抽一筆講出來,講的內容才會像「認識你」而不是罐頭。每筆 `{ k, d, mood, ...依 kind 的欄位 }`:
    - `k` 事件種類:`clear`(過關,含 `sub`/`lv`/`name`/`perfect`)、`visitOut`(去朋友家玩,含 `who`,有給東西再帶 `pet`/`act`/`item`)、`visitIn`(朋友來作客,含 `who`/`pet`/`ate`)、`giftGot`(朋友的寵物來給我吃/陪我玩,含 `who`/`pet`/`act`/`item`)、`favFood` / `goldFood`(吃過的食物,含 `item` = 食物 key)、`grow`(長大,含 `stage`)、`newDeco`(抽到大寶配件,含 `deco`/`species`)、`hwRound`(描滿一輪 A–Z)、`redeem`(換獎品,含 `item` = 獎品名)、`graduate`(有寵物畢業,含 `name`/`species`)。
    - `d` 事件日期(絕對日期字串,格式同 `store.today()` 的 `YYYY-M-D`);`mood` 當時的感覺(`happy`/`proud`/`excited`/`touched`/`miss`),供台詞語氣使用。
    - **容量規則**:總筆數上限 `MEMO_MAX = 20`;另外每種事件各有上限(`MEMO_KIND_MAX`,例如 `clear` 4 筆、`favFood` 2 筆、`grow` 1 筆),避免餵食這種高頻事件把拜訪 / 過關這種難得的回憶洗掉。超過就丟最舊的。
    - **去重**:`pushMemo(d, ev, dedupeField)` 帶 `dedupeField` 時,同 kind 且該欄位相同的舊紀錄先移除(同一關、同一種食物、同一位朋友只留最新一筆)。
    - **不隨畢業/換寵物歸零**(比照 `points` / `dex`):回憶屬於小孩,新養的寵物會提起前一隻(`graduate` 記憶)。
  - `lastSeen`(string 或 null,預設 `null`)— 上次進房間的日期。距今 ≥2 天時,寵物進門會說「好久不見~我有乖乖等你喔」。由 `store.touchSeen(slot)` 在 `room.enter()` 打卡更新。
- **不回填歷史**:`migratePet()` 對舊檔只補 `memo = []` / `lastSeen = null`,**不**從既有 `levels` / `dex` 反推假的回憶——不能讓寵物說得像它記得沒發生過的事。舊檔匯入後從「還沒有回憶」開始,玩幾次就長出來。
- **相關 API**(`store.js`):`pushMemo` / `memoList` / `touchSeen` / `levelLabel`;`redeem(d, cost, name)` 多一個選填的獎品名參數(只用來寫記憶,不影響扣點)。
- **台詞與排程**:台詞模板全部集中在 `config.js` 的 `talkCare`(新增 `greet*` 進門招呼、`chatIdle` 閒聊、`chatAsk` 會等回答的問句、`memo` 記憶模板、`state` 現況模板);挑選與代換在 `app/room.js` 的聊天引擎,排程在 `room.chatTick()`。**不是**存檔結構的一部分,改台詞不需要動 schema 版本。
- `migratePet()` 對舊檔補 `memo = []`、`lastSeen = null`;v12(含更舊)備份檔匯入自動補齊,進度不受影響。

### v13.1（2026-09,好友拜訪語意修正 — 「給朋友的寵物吃/玩」不是「送禮物」)
- **schema 版本不變(仍是 13)**:只有 `memo` 事件內容多了兩個**選填**欄位,沒有新增/改名/刪除任何小孩欄位,
  舊檔讀進來一切照常,所以 `SCHEMA_VERSION` 不 +1、`migratePet()` 也不需要新的升級階梯。
  - `pet`(string,選填)— 對方那隻寵物的**物種中文名**(例:`"貓頭鷹"`),寫在 `visitOut` / `visitIn` / `giftGot`。
  - `act`(`"eat"` | `"play"`,選填)— 那樣東西是**給牠吃**還是**陪牠玩**,寫在 `visitOut` / `giftGot`。
- **舊回憶(沒有這兩欄)照樣通順**:`app/room.js` 的 `memoLine()` 在 `m.pet` 不存在時,會**優先挑用不到
  `{pet}` 的台詞**(每組模板都留了一句),真的沒有替代句才由 `fill()` 代換成「寵物」。不會出現半截的句子。
- **語意澄清**:拜訪時挑的食物/玩具是「當場給朋友的寵物吃掉 / 陪牠玩」,**不是送禮物** ——
  東西不會進到對方背包,自己的背包也不扣(見 `docs/cloud-friends-schema.md`「拜訪分享」)。

### v14（2026-09,成長改「解題長大」)
- **新增 `growCele`**(`'kid'` | `'grown'` | `null`):升階慶祝待播。成長值現在主要來自「過關」,升階常發生在答題畫面,
  `store.gainXp()` 升階時把新階段記在這裡,`room.js enter()` 讀到就播升階慶祝、播完 `clearGrowCele()` 清回 null。
  舊檔缺這欄補 `null`;不是 `'kid'`/`'grown'` 的值一律當 `null`。
- **成長值來源改變(不改欄位、不重算舊檔的 xp)**:`store.js GROW` —
  正式過關(有獎勵)`+CLEAR_XP`(5)、滿分 `+PERFECT_XP`(7);獎勵已拿滿 / 練習模式過關 `+REPEAT_XP`(2);
  字母手寫描滿一輪 `+HW_ROUND_XP`(3);餵食 / 陪玩每天前 `CARE_XP_ACTS`(5)次(餵+玩合計)各 +1(許願/金色食物 +2),
  之後只是互動不加成長;所有來源合計每日上限 `DAILY_XP_CAP`(20)。舊的「每天第一次餵/玩多 +2」(`DAILY_BONUS`)取消。
  `recordRun()` / `submitHwLetter()` 的回傳多了 `grow`(gainXp 結果),畫面拿來畫「🌱 成長 +N」徽章。
- `care.fed` / `care.played` 欄位不變,但多了一個用途:判斷今天餵/玩的加成次數用完沒(`careXpLeft()`)。

### v15（2026-09,餵食/陪玩改真小補 — 不能只靠囤積食物養大寵物)
- **小孩 `care` 新增欄位**:`careXp`(number,預設 0,跟 `xpToday` 一樣跨日歸零)— 今天餵食/陪玩**已經**加了多少成長值。
- **上限語意改變**:v14 的「每天前 `CARE_XP_ACTS`(5)次(餵+玩合計)才加成長值」改成「每天餵食/陪玩合計最多只能加
  `GROW.CARE_XP_DAILY_CAP`(5)點成長值」——不再算次數,直接算額度。舊制金色/許願食物一次 +2,5 次全中可以衝到 10 XP/天;
  新制無論怎麼分配,`feed()`/`playToy()`/`bonusXp()`(吃出幸運星)合計每天最多 5 XP,額度用完後純互動(反應、圖鑑點亮、
  許願照樣能還願)不再加成長,逼小孩靠解題把剩下的 XP 賺完,不能光靠手上囤的食物躺著把寵物餵到大寶。
  `GROW.CARE_XP_ACTS` 常數移除,改成 `CARE_XP_DAILY_CAP`。
- **文案**:額度用完時的台詞(`config.js talkCare.eatNoGrow`/`playNoGrow`)加了「我有點飽了/我有點累了,想長大要去解題喔~」;
  解題拿到成長值時,畫面上的成長徽章(`A.growPill`)文字從「🌱 成長 +N」改成寵物第一人稱講的「🌱 我覺得我又長高了一點!」
  (純文案改動,不影響存檔結構)。
- `migratePet()` 對舊檔補 `care.careXp = 0`;v14(含更舊)備份檔匯入自動補齊,進度不受影響(舊資料沒有「今天已經餵了多少
  XP」的紀錄,一律當作今天還沒吃過,從 0 開始算額度)。

### v16（2026-12,許願一天最多 3 個、偏向正在學的關卡)
- **2026-12-22 調整(schema 不變)**:一天的願望數改成 3~5 個(`wishesPerDay()`:用小孩 slot + 日期算出固定的數,3/4/5 機率一樣,不存檔、兩台算出來一樣);
  抽願望改成各科平均——先抽科目(`tierSubject`,數學/國語)再抽關卡,下一個願望盡量換一科。`WISH.PER_DAY` 改成 `MIN_PER_DAY`/`MAX_PER_DAY`。
- **`wish` 新增欄位**:`nth`(number,今天第幾個願望)、`doneAt`(number,ms,吃到的時間;選填)、`lv`(string,抽到的關卡 id;選填)。
- **規則**(`store.js` 的 `WISH` 常數、`wishCandidates()`/`pickWish()`/`getWish()`):吃到願望後過 `NEXT_DELAY_MS`(30 秒)再許下一個,一天 3~5 個(見上)。
  抽的時候 `CUR_RATE`(75%)從「正在學的關卡」挑:關卡池最近 `ACTIVE_DAYS`(14)天內有過關(或卡著的那關玩過)時,那個池子目前卡著的關、
  最後過的關、`RECENT_DAYS`(3)天內過過的關;其餘從拿得到的關卡(已過關、已開放;鎖著的不算,舊版的「前三關」規則拿掉)挑。今天已正式過關的關卡不抽
  (再玩只算練習、沒有食物)。先抽關卡再抽食物,同一天不連續許同一個食物。答題結算用 `peekWish()` 只看現有願望,不在結算時抽新的。
  卡著的那關(open 未過)現在也在池子裡——過了就拿得到,正是要孩子去學的那一關。
- **房間**:願望還沒實現時閒聊約 3 成機率提起(`talkCare.wishNag`);在房間裡看到新願望冒出來會說一句(`talkCare.wishNew`)。
- `migratePet()` 對舊檔的 `wish` 補 `nth = 1`(每次載入都補,不靠 `from < 16` 階梯);`doneAt`/`lv` 沒有也照常(沒有 `doneAt` 的已完成願望當作很久以前吃的)。`doneAt` 比現在還晚(舊版 App 同步時把它當計數相加)→ `getWish()` 改成現在並存檔,30 秒後照常出下一個。
- **多裝置同步**:`sync-merge.js` 的 `MAX_KEYS` 加 `nth`、`doneAt`——兩台同一天各自換了願望,取大,不會相加。

### 先教再考(2026-10,schema 版本不變)
- 小孩存檔新增**選填**欄位 `lessons`(物件,`{ 關卡id: true }`):這個小孩已看過(或跳過)哪些關卡的「上課」。沒有這個欄位 = 都沒看過。
- **schema 版本不變、`migratePet()` 不需要新階梯**:欄位用到才由 `store.markLessonSeen()` 建立,`lessonSeen()` 讀不到一律當作沒看過;舊備份匯入後第一次點有上課腳本的關卡會再上一次課(可跳過)。
- **匯出 / 匯入原樣帶過**:`exportAll()` 把整個小孩物件寫進匯出檔,`importAll()` → `migratePet()` 不會刪掉不認得的欄位,所以 `lessons` 會跟著備份走;雲端備份還原(`cloud.js` 呼叫 `importAll`)同一條路。
- **匯入的防呆**:匯入檔缺 `lessons`、或值不是物件(`null`、字串、數字、陣列)都不會出錯——`lessonSeen()` 一律當作沒看過,`markLessonSeen()` 第一次寫入時重建成 `{}`(陣列也重建,不然加上去的屬性在 `JSON.stringify` 時會被丟掉)。2026-10-03 用 node 對六種值實測過 `importAll` → `markLessonSeen` → `exportAll`。
- 上課腳本在 `app/lessons.js`(key = 關卡 id),不進存檔、不進匯出檔。

### 國語(2026-10,schema 版本不變)
- `daily` 多一個**選填**欄位 `chinese`(今日國語過關次數,跨日隨 `daily` 整個重置、缺欄位當 0);`levels` 多了 `cn1`~`cn5` 的紀錄(格式同其他關卡)。舊檔匯入、沒有國語紀錄都照常。
- 不新增小孩欄位,`migratePet()` 不需要新階梯。

## 多裝置同步的本機鍵(SEC-380,2026-11,不改 SCHEMA_VERSION)

`pls.fam.<projectId>`、`pls.sync.<projectId>.*`、`pls.plink.<projectId>.*` 是多裝置同步的本機快取
(結構見 `docs/cloud-friends-schema.md`「家庭同步」)。**不進匯出檔、匯入也不讀**,跟 `pls.cloud.*` 一樣;
小孩存檔本身(`pls.kidL`/`pls.kidR`)結構沒變。匯入進度後,這台下次同步會把匯入的內容當成本機的改動:雲端這段時間沒被別台改過,就整份上傳成新版;
別台同時也改過,就照合併規則合併(數字類取兩邊的差相加)。要確定整份換成某一版,請管理員在後台還原。

## SEC-391:好友名單 `friendBook`(選填)

- 小孩存檔新增**選填**欄位 `friendBook`(陣列,`[{ code: '好友代碼 6 碼', nick: '暱稱' }]`)。沒有這個欄位 = 沒記過好友名單。不升 `SCHEMA_VERSION`。
- 寫入:`app/cloud.js` 每次備份(`flushPet`)前查一次 Firestore `players/{id}/friends`(同一個小孩 10 分鐘最多一次),把好友的代碼與暱稱記進去;**讀不到就不動原名單**,不會洗成空的。有變才存。
- 跟著走:匯出/匯入、雲端還原、mini 家庭同步都原樣帶(合併走陣列聯集)。
- 還原:家長區匯入存檔後 `PLS_CLOUD.restoreFriends(slot)` 依名單呼叫 `addFriendByCode` 把好友加回去(雙向、重複加無害);加不回的(對方代碼已不存在)只顯示人數,不報錯。
- 家長區「匯出備份」:匯出前先呼叫 `PLS_CLOUD.refreshFriendBooks()` 強制更新好友名單(最多等 4 秒,離線就用現有名單),完成後顯示「含好友 N 位」。
