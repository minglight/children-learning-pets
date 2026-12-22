# 寵物小學堂 — 專案 AI 規則

> 本檔為「修改本專案前必讀」的事項。每次動到資料/功能都要回來對照這份規則。

## 協作 / Git（開工前必讀）
- **此 repo 兩邊共用**：多台機器 / 多帳號都會開發並 push 同一個遠端。
- **開始開發前一定要先 `git pull`**，避免分叉與衝突；收工 commit 後記得 push，讓另一邊拿得到最新版。
- 預設分支是 **`master`**（不是 `main`）。

## 專案性質
- **純前端、單機 App**（HTML + Canvas + 原生 JS，PWA / 可離線）。
- **核心玩法沒有後端、沒有伺服器、沒有帳號**。玩的時候一律讀寫裝置本機（`localStorage`），離線照樣能玩。
- **例外(v11,選用附加功能)**：好友雲端同步 / 自動備份 / 維運後台(`app/cloud.js`、`firestore.rules`、`admin.html`)是額外疊加的一層,詳見下方「好友雲端同步」章節。這層**完全 fail-soft**——沒設定 `CFG.firebase` 或離線時安靜不做事,絕不影響數學/英文/手寫/積分/電子雞養成等既有功能。
- **多裝置同步(SEC-380,2026-11,`app/family.js`)改了「權威來源」**:有網路時,**每個小孩的進度以雲端 `families/{fid}/kids/{slot}` 為準**,本機 `localStorage` 是快取＋離線時的工作副本;兩台都改過就三方合併(`app/sync-merge.js`),不會整份蓋掉。離線、Firebase 沒設定時行為跟以前一樣(本機就是全部)。詳見下方「多裝置同步」章節。

## 資料儲存（最重要）
- 進度與設定**只能存在瀏覽器 cache**（`localStorage`，鍵名 `pls.*`，見 `app/store.js`）。
  - **存檔以「小孩」為單位（v9）**：兩個小孩各自獨立 → `pls.kidL`（左邊小孩）、`pls.kidR`（右邊小孩）；另有 `pls.dailyLimit`、`pls.testMode`。**鍵名代表「哪個小孩的存檔槽（slot）」，不是物種**；小孩正在養的物種存在該筆的 `species` 欄位。
  - 舊版鍵 `pls.rabbit`／`pls.hamster` 仍相容：首次載入時 `load('kidL')` 會自動認領 `pls.rabbit`（`pls.hamster`→`kidR`）搬進新鍵，舊鍵保留當備份（`LEGACY_SLOT` 映射）。**新程式不要再讀寫 `pls.rabbit`／`pls.hamster`。**
  - 每筆存檔都帶 `_v`（schema 版本戳記），由 `save()` 寫入、`migratePet()` 讀取。
- **持久化（當成 iPad App、永遠不要被清掉）**：
  - `app/store.js` 啟動時呼叫 `navigator.storage.persist()` 申請持久化儲存。
  - Service Worker 為 **cache-first**（`sw.js`），沒更新時一律吃本機快取、可離線、不重抓。
  - **不可**寫任何「定時清快取 / 清 localStorage」的邏輯。SW 的 `activate` 只清「舊版本的 asset 快取」，**絕不可動 localStorage**（使用者資料）。
- **備份**：cache 仍可能被使用者手動清除或系統極端回收，所以家長可**匯出 JSON 檔**（家長區「匯出進度」）保險，日後「匯入進度」還原。邏輯在 `exportAll()` / `importAll()`，UI 在 `index.html`。

## 以「小孩」為單位的存檔 + 寵物生命週期（v9，`app/lifecycle.js`）
- **核心概念:一個小孩(slot)＝一個存檔;物種(species)只是這個存檔目前養的外觀。** 過去 `petId` 一詞同時代表「存檔鍵＋物種外觀＋玩具組」三種身分,v9 已拆開:
  - 各畫面裡 `this.petId` = **slot**（`'kidL'`／`'kidR'`,拿去 `ST.load(slot)`／存檔）。
  - `this.species` = **外觀**（`ST.load(slot).species`,拿去 `P.draw(species, ...)`、查物種名）。**畫寵物一律用 species,不要再用 slot/petId 當物種。**
- **10 種可養物種**（`config.js PLS_CONFIG.pets`）：rabbit 兔兔、hamster 倉倉、tabby 斑斑、meerkat 蒙蒙、capybara 豚豚、husky 哈哈、elephant 象象、xmascat 橘橘、chick 小雞、owl 貓頭鷹（後兩隻 v12 新增，幼幼從蛋孵化）。
- **生命週期**（三個畫面都在 `app/lifecycle.js`）：
  1. `pickpet`（選寵物）：空的小孩卡點「＋ 選寵物」進來,4×2 顯示 8 種幼幼 → 點一隻 → `ST.chooseSpecies(slot, species)` → 進房間從幼幼養起。`chooseSpecies` **只重置 species/growth/care/wish**,**保留** points/dex/inv/各關 clears/collection（金幣圖鑑背包全留給小孩）。
  2. 養大到大寶（`growth.xp ≥ 100`），記 `growth.grownAt`（升上大寶那天）。
  3. `graduate`（畢業）：大寶滿 `GRADUATE_DAYS`（3 天,測試版即可）後,房間出金色「🎓 讓牠畢業」鈕 → 慶祝畫面 → `ST.graduate(slot)` 把 `{species, deco, name, date}` 推進該小孩的 `collection[]`、species 歸 null → 回去 `pickpet` 再選新的一隻。
  4. `museum`（珍藏館）：首頁左下角「🏅 寵物珍藏館」進入,左右兩欄各一小孩,上「正在養」+ 成長條,下「已畢業珍藏」大寶牆（含當初配件/暱稱/日期）。
- **成長規則(v16「解題長大」,常數全在 `store.js GROW`)**:成長值**主要來自解題**——正式過關(有獎勵)`+CLEAR_XP`(5)、滿分 `+PERFECT_XP`(7);獎勵已拿滿 / 練習模式過關也有 `+REPEAT_XP`(2);字母手寫描滿一輪 `+HW_ROUND_XP`(3)。餵食/陪玩只是小補:每天前 `CARE_XP_ACTS`(5)次(餵+玩合計)各 +1(許願/金色食物 +2),之後再餵/玩**照樣吃/玩、圖鑑許願回憶照常,但不加成長**,寵物吃完會說 `talkCare.eatNoGrow`/`playNoGrow` 把主人推去解題。所有來源合計每日上限 `DAILY_XP_CAP = 20`(記在 `care.xpToday`,跨日歸零;100 ÷ 20 = 一天解 4 關、**5 天養到大寶**;測試模式不限)。`recordRun()`/`submitHwLetter()` 回傳的 `grow` 給 `feast`/`etoy`/`result`/`eresult`/`hwpass` 畫「🌱 成長 +N」徽章(`A.growPill`)。
- **升階慶祝待播 `pet.growCele`(schema v14)**:升階常發生在答題畫面,`gainXp` 升階時記 `'kid'|'grown'`,`room.js enter()` 讀到就播 `drawGrow` 慶祝並 `ST.clearGrowCele(slot)`;在房間裡餵出升階則當場播、順手清掉。選寵物/畢業會重置為 null。
- **房間左欄成長卡**(`GROWTH_CARD`,y=560)多一行「解題就會長大:過關 +5・滿分 +7」;可畢業時畢業卡接在同一個位置、成長卡不畫(以前兩張會疊在一起)。寵物今天還沒過關時會用 `talkCare.solveNag` 邀主人去解題(機率 35%,比撒嬌優先)。
- **畢業天數 `GRADUATE_DAYS`(目前 1 天)有匯出 `ST.GRADUATE_DAYS`**,畫面文案一律用它組字串,不要寫死「3 天」。
- **長大配件**：每物種 5 款（`growth.deco` 0–4,升上大寶時隨機抽一款,由 `P.draw` 的 `o.growDeco` 畫出;各物種的 `xxxDeco(ctx, i, fx)` 在 `pets.js`,**8 隻都有 5 款**,兔兔/倉倉的是 `rabbitDeco`/`hamsterDeco`)。
- **配件可收集/換裝(v10)**：每小孩有 `pet.decoDex = {species:[5 bool]}` 配件圖鑑;養大寶抽到哪款就**解鎖**那款(`gainXp` 抽 deco 時 `markDeco`)。**珍藏館(museum)點寵物 → `dressup` 換裝畫面**,只能換成「已收集」的款式(`ST.setCollectionDeco`/`setCurrentDeco`,內部 `ownsDeco` 檢查;未收集顯示 🔒)。API:`decoOwned`/`ownsDeco`/`setCollectionDeco`/`setCurrentDeco`/`DECO_N`。**畫珍藏縮圖/換裝格用 `PET_SPAN`(≈366,含最高兔耳)反推縮放,避免頭被 clip 切掉。**
- **英文玩具改全物種共用一套**（v9）：6 個新物種沒有專屬玩具美術 → 10 個英文關卡各自的 `toyU`／`toyArtU`（`config.js`）為**共用玩具**,`english.js`／`dex.js`／`screens.js` 玩具查詢都走 `toyU`／`toyArtU`;舊的物種專屬玩具名保留純為相容顯示。
- **`store.js` 相關 API**：`SLOTS`／`SLOT_NAMES`／`LEGACY_SLOT`、`speciesOf(slot)`、`chooseSpecies(slot, species)`、`graduateInfo(d)`／`canGraduate(d)`、`graduate(slot)`、`collectionOf(slot)`。

## 向前 / 向後相容（硬性要求）
- **App 更新時要能 migrate 本來的 cache**：`load()` 每次讀取都會把本機 `localStorage` 資料丟進 `migratePet()` 升級到目前結構（缺欄位補預設、舊結構轉新結構），使用者進度不會因改版而遺失或歸零。
- **cache 結構與 import 一定要做成可向前相容的版本**：
  - 新版程式讀到**舊版**的 localStorage 資料或**舊版**匯出檔時，**必須能正常載入、不可崩潰、不可清空使用者進度**。
  - 缺少的新欄位要用安全預設值補上（參考 `migrateHome()`、`recordRun()` 補欄位的做法）。
- 任何會改變儲存結構的修改（新增/改名/刪欄位、改 slot 數量、改鍵名…）都要：
  1. 在 `app/store.js` 增加對應的 **migration**（依 `version` 升級舊資料）。
  2. **更新 `docs/export-import-schema.md`**（schema 說明書），並把 `version` +1。
  3. **驗證舊版匯出檔可匯入本版**（見下方檢查清單）。

## 每次「更新功能」後的必做清單
1. ☐ 是否動到 localStorage 或匯出/匯入結構？若有 → 走上面的相容流程。
2. ☐ 已更新 `docs/export-import-schema.md`（含新版本號與欄位說明、migration 說明）。
3. ☐ 已用**前一版本的 export 檔**實測 `importAll()`，確認能成功匯入且資料正確。
4. ☐ 動到任何被 `sw.js` 快取的檔案（含 `index.html`、`app/*.js`）→ **把 `sw.js` 的 `VERSION` +1**，否則使用者會拿到舊快取。

## 字體 / 英文字母字形
- 英文字母字形用 **Andika**（識字教學字體，單層 a/g），中文 fallback 到 **Huninn**。字體堆疊：`"Andika","Huninn","Baloo 2",sans-serif`（見 `app/art.js`、`scenes.js`、`index.html`）。
- 字母是用 **canvas `ctx.fillText`** 繪製，**無法套用 OpenType 替代字**（`font-feature-settings` 對 canvas 無效）；UI 文字用 Andika 字型即可。
- **筆順字母引擎：`app/letters.js`（`window.PLS_LETTERS`）**。用「中心線 SVG path 骨架」自繪字母,圓頭粗線=課本描寫體,並自動標筆順數字徽章＋方向箭頭。字形完全自控(正常 G、有頂橫 J、單層 g)。
  - 新增/修改字母只改 `GLYPHS` 那張表(座標系:CAP=0 / x-height頂=50 / baseline=100 / 下伸部≈128),render 不用動。
  - `trace`(描寫)模式已接上:`q.letter` 有定義就用骨架+筆順引導,沒定義 fallback 回字型。目前**大寫 A–Z + 小寫 a–z 全套已做**(曲線字母如 a b d e f p q r s 為手調座標,字形要微調就改 `GLYPHS`)。
  - 描寫卡有**四線格**(cap / x-height / baseline / descender),字母按基線定位(引擎以 y=50 的 x-height 線對到傳入的 cy)。
  - **筆順動畫**:`draw()` 傳 `opts.reveal`(0~1)即依筆順累計畫出該比例 + 筆尖圓點(`penColor`)。描寫關卡新字母會自動示範一次,並有「看筆順」鈕重播(`startDemo()`)。`letters-preview.html` 也有「▶ 播放筆順動畫」可預覽。
  - **英文二上 `qa` 玩法的手寫題(2026-10 改版,取代 v15 的整句描寫)**:整句描寫太長、描完記不住,改成**單字抄寫,一題一個字**——上方直接印出單字(拼讀唸到的字母變色)+ 提示圖 `CFG.wordPics`/顏色色塊/中文意思(人名的 zh 跟 en 一樣就不顯示),下面空白四線格、沒有虛線,照著寫。題目出現先唸單字、再一個一個唸字母(例如 fish → f, i, s, h,唸到的字母那格亮框;`PLS.sayQueue` + `saySpell()`),喇叭重聽也一樣。一般 qa 關每關 `CFG.qaHwCount`(4)題抄寫、4 個不同單字,位置隨機,其餘是選擇題(`enter()` 排進 `hwPlan`,`kind: 'copy'`)。單字池 `hwWords()`:這一課的字(`spellPool()` = 關卡的 `spellWords`,沒有就取 bank 裡只有一個單字的題目、去句尾標點)全部先放,多於題數就隨機抽;不夠才從同一個清單前面的關補,越近的課越先補(目前每課都至少 4 個字,實際上還不會補)。版面仍走 `buildTraceLayout()`(字母一格、每格 `need` 依格子大小換算;`traceFits` 擋排不下的長字)。
    - **判定**:按完成後每格用 `app/handwriting.js`(`PLS_HW.check`)比對像不像那個字母;沒過的格子紅色虛線框、清掉重寫,寫對的格子打勾、不再收筆畫。寫錯第 2 次 → 沒過的格子出現筆順骨架改成描寫,並拼讀一次;第 `HW_GIVE_UP`(3)次還沒過就放行(防比對誤判把小朋友卡死)。**首次答對** = 2 次內寫對且沒出現提示(寫歪一個字母不該讓整關過不了)。寫對後再拼讀一次,唸完才換題(另有保底計時,iOS 語音事件不一定會來)。
    - **手寫比對 `app/handwriting.js`(`window.PLS_HW`)**:$P+ 點雲辨識(Vatavu 2017),範本 = `letters.js` 骨架(`PLS_LETTERS.strokesOf`)+ 幾種常見寫法(`ALT`:沒橫的 I、雙層 a、沒鉤的 t…)。不看筆順/方向/筆數,但分得出 b/d、p/q;只跟同大小寫比,大小寫同形(c/C、o/O…)視為同一字。門檻 `TUNE` 刻意偏寬鬆(模擬手寫:中等歪斜約 97% 寫對會過、寫錯約 5% 被放過,i↔l、n↔o 這種本來就像的最常放過)。**試寫、即時調門檻、重跑校準用 `handwriting-preview.html`**(跟 `letters-preview.html` 一樣不進 `sw.js` ASSETS),頁面的「模擬手寫自我測試」就是當初校準的方法。目前只有 english2 手寫題接上;`write`/`wword`/`epractice` 仍只看筆畫長度,要接也是呼叫 `PLS_HW.check`。
  - **全手寫關(`hwOnly`,2026-10)**:english2 是「一課一關」,唯一的全手寫關是 Unit2 後面的 `e2c3n` 數字單字 one~ten——10 題全是抄寫、10 個字各一次,只用自己的字、不從別課補。**只練英文單字手寫,不寫阿拉伯數字**(Hank 明講不需要)。顏色單字在 Unit4 `e2c5` 的抄寫題裡練。`noColorHint: true`(Unit4 `e2c5`)= 選擇題選項不放顏色圓點(題目「紅色」旁邊畫紅點等於送答案);抄寫題照放(單字已經印在上面,圓點只是意思)。人名題(中英同形)在選擇題一律「只聽不顯示」聽音辨字(`q.listenOnly`)。
  - **字母手寫練習**:首頁 `emenu`(A–Z 字母格)→ 描寫頁 `epractice`(`app/english.js`),房間左欄「字母手寫練習」卡(`app/room.js`)進入。可切大小寫、上一個/下一個字母、清除、看筆順。**描滿一整輪(A–Z 大寫 + a–z 小寫共 52 個)才 +1 分**(本輪進度存 `pet.hwRound`,規則在 `store.submitHwLetter()`);隱藏獎品功能時無「寫好了」鈕、純自由練習。`emenu`/`epractice` 都顯示本輪進度,已描完的字母打勾。描寫卡渲染由共用函式 `renderTraceCard()` 處理(關卡與練習共用,字形/版面一致)。

## 積分 / 獎品商店（`app/points.js`）
- **積分本小孩獨立**：存在該小孩存檔的 `pet.points`（schema v2；v9 起「本寵物」＝「本小孩」，畢業重選寵物時**保留**）。給分集中在 `store.recordRun()`（數學/英文過關 +1,同一關第 1~10 次給分,第 11 次起不給）與 `store.submitHwLetter()`（字母手寫練習:**描滿一整輪 A–Z 大寫 + a–z 小寫共 52 個才 +1 分**,不是寫一個就一分;本輪進度存 `pet.hwRound`,描滿後清空並沿用 `awardHandwriting()` 的「每天 3 輪、累計上限 100 分」規則,計數 `pet.daily.hw` / `pet.hwEarned`)。
- **獎品目錄與隱藏開關是全域**（不分寵物,類似 `pls.dailyLimit`）：`pls.prizes`(`[{id,name,cost}]`)、`pls.rewardsHidden`。家長區（`index.html`）可編輯目錄與切換隱藏。
- **全域積分 HUD**：`window.PLS_POINTS`,在 `main.js` 主迴圈最上層每幀繪製(右上角,`quiz`/`eplay`/`epractice` 會往左讓位避開既有控制鈕),讀 `PLS.activePet`(由 `PLS.go` 維護;首頁為 null → 不顯示);分數變動時播 +N / −N 飄字。**點金幣 HUD 直接進獎品商店**(`main.js` 的 pointer 事件優先 `PLS_POINTS.hitTest` → `tap()`;房間沒有獨立的「獎品商店」卡)。隱藏功能(`rewardsHidden`)時 HUD 與手寫「寫好了」鈕(`english.js` epractice)都不出現,自然也就沒有進商店的入口。
- 兌換在 `shop` 畫面(`points.js`),`store.redeem()` 扣本寵物點數;手寫過關小慶祝在 `hwpass` 畫面。
- 動到 `pet.points` / `daily.hw` / `hwEarned` / `hwRound` / `prizes` / `rewardsHidden` → 已是 schema **v3**(v3 新增 `pet.hwRound`),migration 與匯出入相容見 `store.js` 與 `docs/export-import-schema.md`。

## 電子雞化:背包 / 餵食 / 成長(schema v4,v6/v8/v9 調整;v9 起「本寵物」欄位＝掛在「本小孩」存檔下)
- **背包本小孩獨立**(v9 起「本寵物」＝「本小孩」,畢業重選寵物時保留):`pet.inv = {foods:{key:數量}, toys:{key:數量}, gold:{key:數量}}`。**v6 起獎勵一次只給 1 個**:數學過關 → 從該關 `feast.items` 抽 **1 個**食物進 `foods`(**滿分(10 題第一次全對)或豪華(第 10 次通關)→ 2 個**;若寵物今日許願食物在這關且未完成,優先給它 — 邏輯在 `quiz.js advance()`);英文過關 → 玩具 1 個進 `toys`(豪華 ×2,`english.js advance()`)。豐收畫面(`feast`)以 `params.items` 顯示實拿的 1–2 個,滿分標題「滿分收穫!」+ ×2 徽章(徽章在標題右側,W/2,252 有寵物對話泡泡別壓到)。
- **神秘金色食物(v7)**:數學過關 **1/10 機率**整份食物獎勵變金色(`quiz.js advance()` 擲骰 → `store.addFoods(d, keys, gold)` 進 `inv.gold`,與 `foods` 同 key 空間、獨立計數)。餵金色食物 `store.feed(d, key, gold=true)` → 基礎成長值 **×2**(與許願命中 ×2 **可疊 ×4**),圖鑑點亮同一基礎 key。渲染用 `art.js drawFoodGold`(離屏 source-atop 鍍金 + 閃星,做法同 `toys.js` 豪華玩具);豐收畫面金色徽章在標題**左**側(右側是 ×2 徽章),房間托盤金色食物排在一般食物後、金框格子,開吃語錄 `config.talkCare.goldFood`。
- **餵食 / 陪玩在房間**(`app/room.js`):點房間前緣的「食物籃 / 玩具箱」開背包托盤 → 點一個道具 → 寵物走過去吃(三口吃完)/ 玩(玩具彈跳),**消耗 1 個**。**托盤一頁 7×2=14 格,超過就分頁(`trayGrid()`,匯出在 `PLS_ROOM2` 給 `visit.js` 共用;翻頁鈕 `_trayPrev`/`_trayNext`,`trayPage` 開托盤時歸 0)**——食物已有 24 種 + 金色食物,以前只畫前 14 格,排在後面的永遠點不到。資料在點下去那一刻就由 `store.feed()` / `store.playToy()` 扣掉,動畫只是演出。點寵物本體 = 摸摸牠(純互動)。
- **房間是 2.5D**(v6):寵物在整片地板漫遊(`room.js updateWander`,狀態存 `this._wander`),z=0 靠牆 ~ z=1 前緣,`scAt(z)` 近大遠小,**點地板可叫牠走過去**。**視角**:`pets.js draw()` 的 `o.dir`('front'|'side'|'back') — 走遠看到背面(屁股尾巴/耳背/無臉),橫走看到 3/4 側面(五官前移、兔耳後倒、露尾巴;預設朝右,`petAt` 只在 side 時用 `face=-1` 翻面朝左),停下/吃玩回正面;方向由 `room.js dirOf()`(移動向量縱橫比)決定。其他畫面不傳 `dir` = 正面,不受影響。食物墊/遊戲墊(`station()`)只是餵食/陪玩定點(`matZ=0.34`);畫在寵物頭上的東西(照顧圖示/許願泡泡/對話泡泡)都要用 `_petX`/`_petY`/`_petS` 隨深度縮放定位。
- **成長**:`pet.growth.xp`(**v16 起以解題為主**,規則見上面「成長規則」;`pet.care.fed/played` 仍每天計數,現在也用來算餵/玩的加成次數 `careXpLeft()`)。階段門檻在 `store.js` 的 `GROW`:<30 幼幼(0.85×+呆毛)、<100 小寶、≥100 大寶(1.12×+每物種 5 款配件其一)。**大寶配件 `growth.deco`(0–4)升上大寶時決定並固定**。外觀由 `pets.js` 的 `draw(species, ctx, t, {stage, dir, growDeco})` 處理,**所有畫寵物的地方都要帶 species(不是 slot)+ stage + growDeco**(stage 用 `store.growthInfo(d).stage`、growDeco 用 `d.growth.deco`)。升階時房間會播全螢幕慶祝(`room.js drawGrow`)。
- **佈置(換擺設)已移除**(v6):`app/shelf.js` 已刪除(但 `shelf` 畫面本身仍定義並註冊在 `app/screens.js`,尚未清乾淨);`pet.home` 欄位保留 `{foods:[3], toys:[3]}` 空格結構(各格 `{key, deluxe, date}`),`migrateHome()`／`setHomeItem()` 都還健在,v6 migration 會把舊檔擺出的食物/玩具轉進背包(deluxe 算 2 份)。**現階段不要讓任何畫面讀寫 `home` 的格子**——這組結構是「展示櫃」功能的預留地(見 `docs/design-brief.md` 相關計畫),要動之前先確認範圍。
- **老玩家補償**:`migratePet()` 對無 `growth` 的舊資料,用「各關 clears 總和 × 2、封頂 99」換算初始 xp。
- **許願(v5;schema v16 起一天 3~5 個、偏向正在學的關卡、各科平均)**:`pet.wish` 由 `store.getWish()` 抽「拿得到的」食物(已過關或已開放的關卡;75% 從正在學的關卡挑:卡著的關、最後過的關、3 天內過的關;今天已過關的不抽;先抽科目再抽關卡,下一個盡量換一科;吃到後 30 秒再許下一個,一天幾個由 `wishesPerDay()` 依小孩+日期算 3~5,常數在 `store.js WISH`,細節見 `docs/export-import-schema.md` v16)。答題結算用 `peekWish()`(不抽新的);房間閒聊會提願望(`talkCare.wishNag`),新願望冒出來會講一句(`wishNew`);房間寵物旁有許願泡泡(點了提示去哪一關賺),餵中 → 成長加倍 + `wishGranted` 慶祝。
- **吃完隨機小反應(v5)**:room.js `startFeed()` 抽 burp / spin(轉圈) / hops / hearts,1/8 出「幸運星」→ `store.bonusXp(d,1)`;語錄在 `config.talkCare`。
- **雙寵物互訪(無 schema 變更)**:每次進房 **1/3 機率**(測試版必來),另一隻寵物過 6~14 秒從房間邊緣走進來作客(`room.js` 的 `this._visit` 狀態機:wait→in→stay→join→leave,`updateVisit()`)。作客期間在地板漫遊(與主寵物共用 `wanderStep()`)、**餵食時走到食物墊右側一起咀嚼**(主寵物站 -64、訪客站 +64)、陪玩時在旁邊蹦跳加油、可以點牠摸摸;約 45 秒後道別走出房間。**純演出,不讀寫任何存檔**(訪客外觀 stage 進房時讀一次)。語錄在 `config.talkCare.visit*`(`{name}` 會代換成訪客名);訪客有自己的泡泡(`sayG()`/`gBubble`),兩隻寵物繪製依 z 深度排序(遠的先畫)。
- **收集圖鑑(v5)**:`pet.dex`(吃過/玩過自動點亮,`feed()`/`playToy()` 寫入),畫面在 `app/dex.js`(房間點掛畫進入)。**新增畫面檔要同時加進 `index.html` 的 script 與 `sw.js` 的 ASSETS。**
- **答題遊戲感**:quiz/eplay 有連對 combo 徽章(streak≥2)、同一題錯 2 次給提示並重唸、最後一題答對加大慶祝。
- 動到 `inv` / `growth` / `care` / `wish` / `dex` / `home` / `species` / `slot` / `collection` / `decoDex` → 已是 schema **v10**(v6 移除佈置、home 轉背包、GROW 加重;v7 新增 `inv.gold` 金色食物;v8 加 `care.xpToday` + `DAILY_XP_CAP` 每日成長上限;**v9 改以小孩為單位**:鍵改 `pls.kidL`/`pls.kidR`、新增 `species`/`slot`/`collection`/`growth.grownAt`/`growth.deco`,舊 rabbit/hamster 鍵與匯出檔自動搬遷;**v10 配件可收集**:新增 `decoDex` 配件圖鑑、兔兔/倉倉補到 5 款、珍藏館可換裝),migration 與匯出入相容見 `store.js` 與 `docs/export-import-schema.md`。目前整體 schema 是 **v14**(v11 疊加「好友雲端同步」章節的 `childNickname`/`giftsGiven`;v12 新增小雞/貓頭鷹 2 物種 + 過關獎勵依難易度分級 + 破關獎盃 + 好友圖鑑/珍藏館瀏覽;**v13 新增 `memo` 聊天記憶 + `lastSeen`**,見「寵物聊天系統」章節;**v14 新增 `growCele` 升階慶祝待播**,成長改以解題為主),電子雞化本身的欄位在 v10 就已經穩定。

## 過關獎勵的次數上限與豪華版(v12)
- **過關次數上限依難易度分層**:`clearCapBasic`(入門關,預設 3)／`clearCapAdvanced`(進階關,預設 10),存在 `pls.clearCapBasic`／`pls.clearCapAdvanced`(全域,家長區可改,需密碼);「進階關卡從第幾關開始算」兩個小孩可各自設定。超過上限後仍可繼續玩,只是不再給點數/食物。
- **豪華版獎勵**:`CFG.deluxeAt = 10` — 同一關正式解滿 10 次後改送豪華版(`FOODS_DELUXE` / `drawToyDeluxe`)。
- `deluxeAt`(10)跟 `clearCapBasic`(3)的衝突已由 `store.js recordRun` 的 `hitDeluxeMilestone` 處理:第 10 次通關永遠照給豪華版,不受入門上限擋;第 4~9 次沒獎勵,豐收畫面的文案會老實寫「這關還能再拿 N 次獎勵・第 10 次有豪華大豐收」。
- **過關判定(v15 起數學/英文一致)**:`store.passCheck(firstTryCorrect, total)` — 最多可以錯 `max(1, floor(total × (1 − passRate)))` 題(10 題錯 1 題、8/6/5 題也是錯 1 題)。**英文以前寫死成 `count/count` 永遠過關,已改成真的看首次答對數**。`recordRun` 回 `{passed, feast, capped, deluxe, …}`:`passed` 過關、`feast` 有給獎勵、`capped` 過關但這關獎勵次數已拿滿。結果畫面(`result`/`eresult`)三種情況文案不同(練習 / 過關但拿滿 / 沒過關),沒過關會顯示答對幾題。
- **每日額度(`daily.math`/`daily.english`)只在真的給獎勵時才扣**:關卡圖上寫的是「今天還可以賺 N 次食物」,沒過關 / 獎勵拿滿的那一次不算掉,小朋友可以馬上再挑戰(所以文案不要說「明天」)。
- **破關獎盃**:房間右上角 `trophyBadge()`(`app/room.js`)顯示數學/英文各自「目前破到第幾關」,自己房間與好友拜訪畫面共用同一個繪製。

## 數學的獨立關卡池 / 拼拼轉轉(`mathspace`,2026-10)
- **數學有三個獨立關卡池**:`math`(基礎挑戰)、`math2`(二年級上學期)、`mathspace`(拼拼轉轉),清單在 `config.js mathTiers`。各池有自己的解鎖鏈(選挑戰畫面 `tierPick` 三張卡),共用 `map`/`quiz`/`feast`/`result` 畫面與 `daily.math` 額度,不是新科目、存檔結構不變。要列出「全部數學關卡」的地方(圖鑑、獎盃、許願池、關卡短名、寵物邀請跳關、寶物清單)一律走 `ST.mathLevels()`/`CFG.mathTiers`,**新增關卡池只要加進 `mathTiers`**,不要再寫 `CFG.math.concat(CFG.math2)`。`math` 以外的池在 `levelTier` 一律算「進階」。
- **轉轉看(`kind: 'rotate'`,`gen.js rotate4a~rotate6b`)**:題目一塊方格形狀,選出「只是轉了方向」的同一塊,干擾是翻面(鏡像)的同一塊,入門關(a)其中一個干擾換成別的形狀。形狀只收「翻面後轉不回原樣」的(有左右之分),6 格的再要求四個方向都不同;形狀工具在 `PLS_GEN.poly`(`rot`/`flip`/`key`/`fromKey`),選項與答案是形狀 key 字串。繪製:`PLS_VIS.drawPoly`/`polyUnit`;上課用的 visual `{ kind:'poly', shapes:[{cells, rot?, flip?, label?, anim?:'rotate'|'flip'}] }`(anim 用 `PLS.t` 循環播放)。
- 6 關 `sp1`~`sp6`:4 格 → 5 格 → 6 格、最後一關四選一;第一關 `sp1` 掛上課(`lessons.js L.sp1`:轉一轉 vs 翻面)。獎勵是 6 種新食物(`art.js` lollipop/swissroll/cinnamonroll/pretzel/churro/tanghulu,名字在 `screens.js FOOD_NAMES`)。七巧板(拖拉/旋轉/吸附)還沒做。

## 寵物聊天系統(v13,`app/config.js` talkCare + `app/room.js` 聊天引擎)
- **起因**:小朋友回饋「寵物跟主人說話太少了,要有聊天的感覺」。舊版只有事件回應(餵食/陪玩/摸摸/升階/訪客)加兩句撒嬌,而且撒嬌條件是 `care.fed === 0` —— **餵過之後整天再也不說話**,進房間也不打招呼。完整企劃見 `docs/pet-chat-design.md`。
- **說什麼(素材三層,全部集中在 `config.js` 的 `talkCare`)**:
  - `memo` **記憶** — 寵物記得發生過的事(去誰家玩、誰來過、上次哪一關全對、吃過什麼、誰送了什麼)。這層才是「聊天感」的來源:對方記得你。
  - `state` **現況** — 此刻的存檔數字(金幣、圖鑑種類數、成長階段)。
  - `chatIdle` / `chatAsk` **閒聊** — 罐頭陳述句,以及**會等主人回答的問句**。
  - 另有 `greet` / `greetMorning` / `greetNoon` / `greetEvening` / `greetBack` 進門招呼。
- **何時說**:`room.chatTick()`,每 12~20 秒一句(有訪客在場時 ×1.6 拉長,免得兩隻寵物的泡泡一直撞在一起)。撒嬌機率刻意壓低(沒餵 35% / 沒玩 20%),其餘時間都拿來聊天。`pickLine()` 會避開「剛剛才講過的那一句」——素材再多,連著講兩次一樣的話就整個破功。
- **回話(一來一往)**:`chatAsk` 的問句會在**房間下緣中央**排一列選項鈕(`drawAsk()`,跟食物籃/玩具箱同一排),點了寵物再回一句。**鈕不跟著泡泡走**——泡泡在寵物頭上會飄,鈕會壓到寵物的臉和地墊標籤;固定在下緣不擋任何東西、位置穩定、小手好點。命中判定在 `tap()`,用上一幀 `drawAsk` 記下的 `_askRects`(同 `_wishRect` 的模式)。
- **可點的邀請**:`clear` 記憶有一半機率不是誇獎,而是真的邀主人再去一次(`clearAsk`),選項「🚀 走!」直接 `PLS.go('quiz'/'eplay', {levelIdx, practice})` 跳進那一關。跳關前會用 `levelJump()` 檢查關卡沒被鎖,`practice` 判斷跟 `screens.js tapNode` 同一套規則。
- **泡泡是單行不換行**(`art.js bubble` 寬度隨字數線性長)→ **台詞一律控制在 16 字以內,最長不超過 20 字**;含 `{who}`/`{item}` 佔位符的模板要用「代換後」的長度算。關卡名走 `store.levelLabel()` → `shortLevelName()`:去掉「Unit3 / 課6 / My School Bag」這類前綴與句尾標點,2 字名字(加法/減法)補短副標「加法(10 以內)」,不要直接拿 `lv.name` 塞進台詞。
- **`pet.memo` 的容量規則**(`store.js`):總筆數 `MEMO_MAX = 20`,另有每種事件各自的 `MEMO_KIND_MAX`(`clear` 4、`favFood` 2、`grow` 1…),**免得餵食這種高頻事件把拜訪/過關這種難得的回憶洗掉**。`pushMemo(d, ev, dedupeField)` 帶 dedupe 時,同一關/同一種食物/同一位朋友只留最新一筆。
- **不回填歷史**:migration 只補 `memo = []`,**不**從既有 `levels`/`dex` 反推假的回憶——不能讓寵物說得像它記得沒發生過的事。
- **記憶寫入點**:`store.js` 的 `recordRun`(過關)/ `feed`(食物、金色食物)/ `gainXp`(長大、抽到配件)/ `submitHwLetter`(描滿一輪)/ `redeem`(換獎品,多一個選填的 `name` 參數)/ `graduate`(畢業);`room.js` 的 `updateVisit` leave(誰來作客)與 `checkVisitLog`(收到誰的分享);`visit.js` 的 `enter`/`confirmShare`(去誰家玩、送了什麼)。**新增記憶種類要同時加 `MEMO_KIND_MAX` 與 `talkCare.memo` 的台詞模板。**
- **改台詞不用動 schema**:台詞在 `config.js`,不是存檔結構。動到 `pet.memo`/`lastSeen` 的**結構**才要走 migration + `docs/export-import-schema.md`(目前 schema **v13**)。

## 寵物 actor 架構(v13,新制 — 新增/重做寵物一律走這條)
- **問題背景**:舊制 `app/pets.js` 所有物種共用 `face()`／`motion()`／`shadow()` 三個模板,動作只有 `idle/chew/happy/sad`、視角只有 `front/side/back`、成長只有全域 ×0.85／×1.12。結果每隻都是「同一具骨架換配色」——哈士奇畫不出狗該有的桶身、長吻、四肢。`docs/design-brief.md` 舊版 C1 還明文要求設計端「造型要是一團可以被壓扁拉長的結構,不要有依賴精確比例才成立的細節」,等於從 prompt 端就把物種特徵封死。
- **新制拆法**:`app/actor.js`(`window.PLS_ACTOR`)只管**所有動物都一樣的時基**(動作切換、持續時間、走路/擺尾相位、傾斜緩動、自發行為排程);**造型與動作表現 100% 下放給物種自己**,每隻一個檔案 `app/actors/<species>.js`。
  - **物種之間不共用任何造型函式,重複的程式碼是刻意的。** 哈士奇的腿跟小雞的腿本來就不該是同一段程式。要抄可以抄,但不要抽共用。
  - 座標契約:**原點 = 腳底中心,y 向上為負**(跟舊制的「中心原點 + 腳底 y=146」不同)。每隻自己報 `bounds {top,bottom,halfWidth}`,沒有全物種共用的 366 總高。
  - 語意動作 10 個:`idle/walk/eat/play/happy/sad/sleep/rest/stretch/greet`。**畫面只講語意,不講怎麼演。**
  - `spec` 欄位:`draw(ctx,t,st)`、`bounds`、`mirror`、`locomotion{speed,legFreq,tailFreq,lean,gait}`、`ambient{min,max,pool}`、`holds`。**沒有 `stages` 欄位**——三個成長階段的比例差異是每個物種自己在 `draw()` 內部讀局部 `STAGES` 常數處理,傳進 `spec.stages` 引擎不會讀(舊版 `husky.js`/`chick.js` 曾經誤傳過,已清掉)。
  - `define()` 會做**執行期驗證**(`bounds` 型別/方向、`holds`/`ambient.pool` 的動作名稱合不合法、有沒有誤傳 `stages`),不合法只 `console.error` 警告、**不會中斷載入**(fail-soft,一隻新物種寫錯欄位不該讓所有小孩的 App 白屏)。
- **已搬家**:`husky`、`chick`。**其餘 8 隻自動走 legacy adapter**(包一層舊 `PLS_PETS.draw`,輸出與改版前逐格相同),可以一隻一隻慢慢搬,不用一次到齊。
- **畫寵物的統一入口**:`PLS_ACTOR.drawAt(ctx, species, t, cx, footY, s, o)`(靜態一張圖)與 `PLS_ACTOR.create(species)`→`actor.act()/update()/render()`(房間裡活的)。縮圖反推縮放用 `PLS_ACTOR.spanOf(species)`,**不要再寫死 `PET_SPAN = 366`**。房間走位在 `app/room.js` 的 `petAt()`／`wanderStep()`,走多快由 `locomotion.speed` 決定(每隻不同)。**`quiz.js`/`points.js`/`english.js` 也已經改走 `ACT.drawAt()`**(跟 `room.js`/`dex.js`/`lifecycle.js`/`screens.js` 一致),目前所有畫寵物的地方都統一走 `PLS_ACTOR`,新畫面不要再直接呼叫 `window.PLS_PETS.draw()`。
- **新舊座標換算常數 `PLS_ACTOR.UNIT = 1.9`**(舊制 366 ÷ 哈士奇 194)。這是**單位換算**不是「把每隻拉成一樣高」——所以小雞就是比哈士奇小一半,體型差異會如實呈現。
- 預覽頁 `actor-preview.html`(10 個動作 × 走路 × 三階段 × 配件,含 legacy 對照組 + `_template.js` 樣板),跟 `debug.html` 一樣**不進 `sw.js` 的 ASSETS**。
- **新增一隻物種完整 SOP(欄位表/執行期驗證規則/常見誤區/驗收清單)見 `docs/actor-schema.md`**——之後任何要新增/重做寵物的工作,先看那份文件,不要只憑這裡的摘要動工;起手式是複製 `app/actors/_template.js`。摘要:`app/actors/<species>.js`(新檔,cp `_template.js`)＋ `config.js PLS_CONFIG.pets`(名字/主題色)＋ `index.html` script ＋ `sw.js` ASSETS 與 `VERSION` +1 ＋ **`SCENE_ROOM` 專屬房間場景(必做,不是選用;`app/screens.js` 的 `PLS_SCENE_ROOM`,外包走 `docs/design-brief.md` C1+C2 一起委託)** ＋ **`actor-preview.html` 加 `panel(...)`(必做,不是選用;永久留著,不是測完就刪——靜態一張圖看不出動起來時脖子/長肢接縫順不順,一定要點過 10 個動作 + 走路的動畫才算驗收過)**。
- **`app/lifecycle.js` 的選寵物物種清單是自動推導的**(`SPECIES = Object.keys(CFG.pets)`),新物種只要進了 `config.js` 就會自動出現在 `pickpet` 畫面,不用另外維護清單;`pickpet` grid 也已改成可捲動(照抄 `app/dex.js` 的 scroll 元件),裝不下畫面會自動往下捲,不會有新物種被排到螢幕外點不到的問題。

## 視覺 / 美術升級
- 要外包設計（新寵物、新房間場景、新獎品道具、UI 改版）一律走 **`docs/design-brief.md`** 的 prompt 模板,不要臨時發明說法。裡面有各類資產的座標系、必要變體、回傳格式與驗收清單。
- **`Path2D` 可以直接吃 SVG path 字串畫進 canvas**,`app/letters.js:169` 已經在用(`ctx.stroke(new Path2D(st.d))`)。所以可交付的視覺範圍不限於實色+圓角,任何向量圖形都行。
- **點陣 sprite 實質上不可行**:寵物有 3 視角 × 3 成長階段 × 10 物種,外加 10 個 `xxxDeco()` × 5 款 = 50 組寫死的配件座標,且 sprite 無法套用 `motion()` 的擠壓拉伸。要換媒材只能走 SVG path + 維持既有的程序化變形。
- **升階慶祝 `room.js drawGrow` 也走 `ACT.drawAt`**(v15 前直接呼叫 `P.draw`,長頸鹿升階會畫成兔子)。目前 `room.js` 只剩 `petAt()` 的 legacy 分支還會碰 `P.draw`,新程式一律不要再直接呼叫。
- **寵物的美術升級走上面的「寵物 actor 架構」章節**,`design-brief.md` 的 C1 模板已同步改寫成「交一組動作表 + 節奏參數 + 自己的 bounds」,不再要求三視角與固定外框。

## 好友雲端同步 / 自動備份(選用附加功能,v11,`app/cloud.js`)
- **身份錨點是「小孩存檔 slot」（`kidL`/`kidR`），不是物種**:物種(`species`)是小孩底下會換的屬性(換寵物/畢業都會變),雲端好友代碼/還原碼/暱稱一律跟著 slot 走,不跟著物種走。所有 `app/cloud.js` 的方法第一個參數都是 `slot`。
- **小朋友暱稱**:`pet.childNickname`(schema v11,好友辨識用,獨立於寵物名字/種類;換寵物/畢業都不變)是本機 schema 的正式欄位,會隨「匯出進度」/「匯入進度」/還原碼一起搬家。`pet.giftsGiven` 是拜訪分享次數的小統計,不影響經驗值/點數。
- **Firestore 集合**(`players`/`friendCodes`/`friends`/`visits`/`visitLog`/`backups`)的完整結構、權限規則、節流節奏見 **`docs/cloud-friends-schema.md`**(權威規格)與 `firestore.rules`。`players`/`backups` 這些集合不是進度的權威來源,只是鏡射備份 + 唯讀拜訪快照;進度的權威來源是「多裝置同步」的 `families/*/kids/*`(見下方章節)。
- **拜訪好友是互動式的**(`app/room.js` 房間左欄「好友」卡 → `window.PLS_FRIENDS.open(slot)` → `app/visit.js`):帶著自己的寵物走進朋友房間(重用 `app/room.js` 匯出的 `window.PLS_ROOM2` 共用繪製元件,不另外重畫一套房間美術),可以從自己背包(`inv.foods`/`inv.gold`/`inv.toys`)挑一項給朋友的寵物,**一次拜訪限一次**。寫入只會落在朋友的 `visitLog` 子集合,結構上(Firestore 規則層級)就不可能碰到朋友的 `status`/`points`/成長進度。
- ⚠ **「給朋友的寵物吃/玩」不是「送禮物」**(v14 澄清,小朋友的原始設計意圖):挑的那樣東西是**當場給對方的寵物吃掉 / 陪牠玩**(所以 `visit.js` 有走過來吃三口 / 玩玩具的演出),**不會進到對方背包,也不從自己背包扣**。動到這塊時文案一律用「給牠吃 / 陪牠玩」,不要再寫成送禮/收禮。
- **朋友家要看起來不一樣**:`visit.js` 跟 `room.js` 一樣查 `window.PLS_SCENE_ROOM[species]`,朋友養的物種有專屬場景就畫牠的;挑東西的介面就是自己房間那套背包托盤(食物/玩具兩個入口、7×2 格、數量徽章、金色食物金框)——**不要再退回「只放得下幾格」的排排站清單**,那會讓玩具永遠被食物擠掉。
- **主人端通知**:小孩下次打開房間(`room.js enter()`)會呼叫 `PLS_CLOUD.checkVisitLog(slot)`,把新的紀錄疊成可點掉的橫幅「🐾 OO家的XX 來過我們家 / 給小白吃了『YY』」(左邊畫來訪的寵物、右邊畫那樣道具)。已讀游標純本機判斷,不寫回 Firestore。**真正的回饋是寵物自己記得**:同一批紀錄會寫成 `giftGot` 回憶(帶 `pet` 物種名 + `act` = eat/play),之後閒聊就會講「小宇家的哈哈給我吃鯛魚燒!」。
- **好友來我家作客時,寵物會講出朋友的近況**(`room.js friendNewsLines()` + `config.js talkCare.friendNews`):「聽說阿翔破到第 9 關了!」素材**全部**來自該好友的 `status` 快照,快照沒有的欄位就不生成那句 —— **寧可少講,也不要讓寵物講出沒發生過的事**。
- **家長區的存檔讀寫一律用 `ST.SLOTS`(kidL/kidR)**:學習狀況、寵物名字都以小孩為單位(v15 前還在讀 `pls.rabbit`/`pls.hamster`,所以數字永遠是 0、改名字寫到沒人讀的舊鍵)。
- **好友清單(`index.html`)每列要畫出朋友的寵物**(縮圖 + 成長階段 + 兩科獎盃 + 珍藏數):這些資料 `status` 快照本來就有,不露出來等於白同步。
- **維運後台**(`admin.html`+`app/admin.js`,Email/Password 登入,跟小孩的匿名登入是不同帳號系統):**只有 `firestore.rules` 裡 `isAdmin()` 寫死的單一 email 能登入看到資料**,不是「每個家長都有 admin 權限」;一般家長全程匿名登入,不會意外拿到後台存取權。`admin.html`/`app/admin.js` 刻意不進 `sw.js` 的 `ASSETS`(不支援離線,後台本來就要即時連網)。
- **改動這組功能的檢查清單**:動到 Firestore 欄位/集合 → 同步更新 `docs/cloud-friends-schema.md` 與 `firestore.rules`;動到本機 `childNickname`/`giftsGiven` 欄位結構 → 照最上面「向前/向後相容」章節走 `store.js` migration + `docs/export-import-schema.md`。

## 多裝置同步(家庭配對碼,SEC-380,`app/family.js` + `app/sync-merge.js`)
- **模型**:一個家庭 = 一組 10 碼配對碼(只在家長區看得到)。每台裝置第一次連上雲端就自動建一個家庭;家長在另一台輸入配對碼,那台就加進同一個家庭。**兩個小孩(`kidL`/`kidR`)各自同步、各自合併**,全家設定(獎品、每日上限、過關門檻、隱藏獎勵)跟著家庭走、最後寫的贏;`pls.testMode` 只留本機。
- **雲端為準,rev 每次 +1**:`kids/{slot}` 存整份小孩存檔 + `rev`,規則強制每次寫入 rev 剛好 +1(交易裡讀寫)。本機記 `pls.sync.<projectId>.<slot>` = 上次同步的 rev 與 base(合併的共同祖先)。
- **推送要能重做(憲法第 8 條)**:交易送出前本機先記 `pending = {wid, rev, data}`,雲端文件留最近 8 次寫入的 `wids`。推送其實成功、只是沒收到回應(iPad 切背景被凍結、斷線)時,下次看到自己的 wid 就把那版當 base,不會把這段的點數再加一次。
- **只在安全時機拉資料**:開機、`PLS.go('home')`(`main.js` 尾端呼叫 `PLS_FAMILY.safePoint`)、在首頁時切回前景。玩到一半(不在首頁)只推不合併,遠端有新版就等回首頁再合併——避免畫面手上的物件被換掉。推送:存檔後 15 秒節流、每 90 秒、切到背景時。
- **合併規則(`merge3(base, local, remote)`)**:計數類數字(點數、過關次數、成長值…)兩邊的差都加上去;`_v`/`bestRate`/`nth`/`doneAt` 取大(後兩個是 wish 的);`cleared` 取 OR;帶日期的物件取日期新的;布林陣列逐格 OR;其他陣列聯集(`memo` 最多 20);`deco` 跟本機;其他純量本機贏。改合併規則要先在 `tests/sync-merge.test.js` 加情境。
- **舊物件保護(`store.js`)**:`load()` 會在物件上記隱藏的 `__gen`/`__raw`;同步用 `replaceSlot()` 換掉存檔時 generation +1,之後有畫面拿舊物件 `save()`,會跟目前存檔三方合併而不是蓋掉。新增畫面照常 `ST.load`/`ST.save` 即可,不用管這件事。
- **加入家庭時**:這台某個小孩有進度、雲端那個小孩還是空的 → 保留這台的;否則這台的先存成一筆歷史(`join-replaced`)再換成雲端的。先讀完兩個小孩、歷史都寫成功才改本機,中途失敗本機不動;加入後一律回首頁。
- **開機連不上**(離線、網路抖):不建新家庭、不放棄;30 秒後的下一個安全時機重試(`cloud.js` 的匿名登入失敗也會重試)。只有規則明確拒絕讀自己的成員資格(被管理員移除)才重建家庭。
- **歷史與還原**:雲端每小時最多記一筆 `hourly` 歷史,加上加入/還原時的保險版本;每筆帶 `expireAt`(30 天後)。過期的由後台在「看歷史」時順手刪(`PLS_ADMIN_FAMILY.pruneExpired`;Firestore TTL 要開帳單才能用,免費方案不能開)。玩到一半不套用還原,回首頁才換。管理員在 `admin.html`「家庭與存檔還原」用好友代碼或暱稱找人 → 打開家庭 → 看歷史 → 還原;還原會寫 `restoredAt`,各裝置下次同步看到就整份換成那一版(本機原本的先存成 `restore-replaced` 歷史)。
- **Firestore 結構與規則**見 `docs/cloud-friends-schema.md`「家庭同步」。**改 `firestore.rules` 後要把整份貼到 Firebase Console**(`children-pet` 與 `children-pet-dev` 兩個專案都要),而且要**先貼規則、再 push 程式**,否則新程式寫家庭會被舊規則擋(fail-soft,不會壞,但不會同步)。以後如果升級成付費方案(Blaze),可以在 Google Cloud Console → Firestore → Time-to-live 對集合群組 `history` 的 `expireAt` 開 TTL,後台清理照留著也沒關係。
- **測試**:`make test`(= `test-unit` 合併規則、`test-rules` 規則、`test-sync` 兩台模擬裝置+管理員走完整流程)。後兩個跑 Firebase 模擬器(`tests/` 底下 `npm install` 過、本機要有 Java 21),只連 `demo-pets` 假專案,不碰正式資料。

## QA 測試工具(`debug.html`)
- **獨立頁面,刻意不進 `sw.js` 的 `ASSETS`**(跟 `admin.html` 同套模式,不支援離線),給 QA/開發用來一鍵灌測試資料(物種/成長階段/積分/背包/圖鑑/配件圖鑑/畢業珍藏/暱稱/關卡進度/測試模式)、跳進 App 內特定畫面、測試好友拜訪與來訪通知流程。
- **跳畫面機制**:寫一個一次性標記到 `localStorage`(`pls.debug.jump = {screen, params}`)後導向 `index.html`;`index.html` 開機跑完 `PLS.go('home')` 後會檢查這個 key,讀到就 `PLS.go(screen, params)` 並立刻刪掉。一般玩家永遠不會有這個 key,對正常流程零影響。
- **雲端環境隔離(重要)**:`debug.html` 在載入 `app/cloud.js` 之前,用行內 `<script>` 把 `window.PLS_CONFIG.firebase` 覆寫成獨立的 **`children-pet-dev`** 測試專案,不是正式的 `children-pet`。**切換環境的機制是「開哪個 html 檔案」,不是 runtime 開關**——`index.html` 永遠讀 `app/config.js` 原本的正式設定,`debug.html` 永遠覆寫成測試專案,沒有中間狀態、也沒有頁面內按鈕可以切換。
  - `app/cloud.js` 的本機連結快取(`pls.cloud.*`,存 playerId/好友代碼/還原碼)依 `CFG.firebase.projectId` 分 key(`localKey()`),避免 `debug.html` 跟 `index.html` 同源共用 `localStorage` 時,測試環境誤用到正式的 playerId(或反過來)。正式環境(`children-pet`)第一次讀取時,會自動把舊版無命名空間的鍵搬進新鍵(舊鍵保留當備份),不影響既有好友代碼——這個搬遷邏輯**只認 `projectId === 'children-pet'`**,新增/更換測試專案不會誤觸發。
  - `children-pet-dev` 專案(Firestore + 匿名登入 + `firestore.rules`)要在 Firebase Console 手動建立/維護,跟正式專案一樣沒有 CLI 存取權;規則內容應與這個 repo 的 `firestore.rules` 保持一致,改動時兩邊都要更新。
- **本機小孩存檔(`pls.kidL`/`pls.kidR`)沒有做環境隔離,仍然是同一份**:`debug.html` 本質上就是要讀寫「這個瀏覽器」的真實存檔來灌測試資料,跟 `index.html` 完全共用 `localStorage`。**絕對不要在小孩實際在用的裝置/瀏覽器上開 `debug.html`**,否則會直接覆蓋小孩的真實進度。
- **登入門檻(email/password)**:`debug.html` 全頁工具(含本機存檔按鈕)預設隱藏在 `#qa-body`,要先用 Firebase **Email/Password** 登入通過才顯示——帳號建立在 `children-pet-dev` 專案的 Authentication(手動建立,跟正式帳號系統無關)。實作用「第二個具名 app」(`firebase.initializeApp(CFG.firebase, 'debugGate')`)單純驗證登入者,**不影響**下方雲端模擬功能用的預設 app / 匿名登入(`app/cloud.js` 的 `init()`),兩者互不干擾。`admin.html` 本來就有等價的 Email/Password 登入(`app/admin.js`,權限邊界在 `firestore.rules` 的 `isAdmin()`)。**因為兩頁都有登入門檻,`.github/workflows/static.yml` 才放心整包(`path: '.'`)部署到 GitHub Pages,不用特別排除 `debug.html`/`admin.html`。**

## 本機開發
- `make start` / `make stop` / `make status`:背景啟動/停止靜態伺服器(`python3 -m http.server`),PID 記在 `.server.pid`(已加進 `.gitignore`)。**故意不用 80xx 系列 port**(容易跟其他專案的伺服器搞混)，改用 `4173`。
- `make debug` / `make admin` / `make open`:啟動後直接用預設瀏覽器開對應頁面。
- `make serve`:前景啟動(看得到 log,Ctrl+C 結束),不透過 PID 檔案管理。

## 其他
- 遵循 `~/.claude/CLAUDE.md` 全域規則（繁中、簡潔、破壞性操作需核准等）。
- 讀檔用 `Read`、搜尋用 `Grep`/`Glob`、改檔用 `Edit`/`Write`。

## 國語(`chinese` 關卡池 + 獨立科目 `chinese`,2026-10)
- **房間多一張「國語教室」卡**(`room.js` NAV,卡片超過 4 張時縮成 70 高以免壓到成長卡),直接進 `map`(`tier: 'chinese'`,返回鈕回房間,沒有選挑戰那層)。關卡池 `config.js chinese`(5 關 `cn1`~`cn5`),**放在 `mathTiers` 裡**——所以圖鑑/獎盃/許願/關卡短名/寵物邀請跳關都自動算進去;但選挑戰畫面用 `screens.js TIER_GROUPS`(明列),國語不會出現在數學餐廳裡。
- **獨立科目**:`config.js tierSubject` 把關卡池對到科目(沒列的一律 `math`),`ST.subjectOfTier(tier)` 取科目;`quiz`/`map`/`feast`/`room levelJump` 的每日額度(`daily.chinese`,用到才建立,`|| 0` 讀)、過關次數上限(`capFor`,國語照數學的入門/進階分層、池外一律「進階」)都走科目,**不再寫死 `'math'`**。每日上限 `dailyLimit` 兩科共用同一個設定、各自計數。
- **題型 = 一般選擇題**(`kind: 'text'`,3 選項):`app/chinese.js` 的 `cnRadical1/cnRadical2`(部首,正向「這個字的部首」+反向「哪個字的部首是它」)、`cnRadicalMeaning`(部首猜意思)、`cnPickChar`(選字:同音/形近字句子挖空)、`cnMeasure`(選字:量詞)。**加字只改 chinese.js 的資料表**(`RADICALS`/`SEL`/`MEASURE`),每個出題器的不同題目數都 ≥ 50。題目回傳 `big: true`(選項字放大到 110px,`quiz.js drawTile`)與 `hint`(第二次答錯的提示)。
- **新 visual**(`visuals.js`):`bigchar`(`{ text, sub }` 一個大字)、`chars`(`{ chars, mark, caption }` 一排字,mark 的部首紅字標在角落),給題目卡和上課用。部首字是 CJK 部首區字元(氵扌艹忄),iPad 字型有。
- **現在是通用二年級內容,沒有照課本**(`chinese.js` 檔頭註明);之後 Hank 拍課本生字頁,再加「課本生字」關卡(新 gen + 資料表,掛在 `chinese` 陣列尾端)。`cn1`/`cn2` 掛上課(`lessons.js`)。
- 食物 5 種新設計(中式點心 `art.js` tangyuan/mooncake/zongzi/doufu/scallionpancake,名字在 `screens.js FOOD_NAMES`)。
