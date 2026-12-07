# 專案決策紀錄

最後核對日期：2026-11-23（Phase 6A：D-015／D-017／D-018 部署狀態、D-016 匯入器修正、F-04）

本文件記錄目前仍有效、已被使用者確認或由正式程式與測試明確保障的長期決策。除非使用者明確改變決策，Codex 與 Claude 不得因個人偏好推翻。若決策改變，應更新本文件並記錄原因。

## D-001：深色與米色雙主題

- 網站提供深色與柔和米色主題。
- 主題選擇保存在同一瀏覽器，跨頁與重新整理後維持。
- 兩個主題使用相同 typography、結構與互動，只調整對應色彩 token。

## D-002：手機優先，桌面維持高資訊密度

- 手機須適合單手操作、無水平 overflow、保有足夠觸控範圍。
- 桌面應有效利用空間，但不能以縮小文字或塞滿資訊犧牲閱讀性。
- 收藏桌面可使用高資訊密度列表；平板與手機維持適合各自寬度的卡片呈現。

## D-003：收藏代表原裝產品

- 收藏保存原裝產品與數量，產品型號有意義。
- 原裝配置由正式型錄自動帶入；手動模式只在使用者主動切換時使用。
- 原裝配置資料服務收藏顯示與帶入，不參與主觀性能評分。

## D-004：收藏零件顯示順序

- BX／UX：上蓋 → 固鎖 → 軸心。
- CX：紋章鎖 → 主要戰刃或金屬戰刃 → 超越戰刃 → 輔助戰刃 → 固鎖 → 軸心。
- 超越戰刃與輔助戰刃相鄰，且超越在前。
- 不存在的零件直接略過，不顯示空標籤。
- BX／UX／CX 系列標籤與零件分類色彩保留；不得改回難讀的舊灰色摘要。

## D-005：額外零件庫存

- 顯示分類固定為：全部、上蓋、固鎖、軸心、CX 分件。
- CX 分件依 type 判斷，包含紋章鎖、主要戰刃、金屬戰刃、超越戰刃、輔助戰刃，不以名稱硬編碼。
- 零件類型標籤是必要資訊；數量維持靠右對齊，長名稱只能在名稱區自然換行。
- 桌面庫存維持雙欄 Grid，手機維持單欄；不得因其他頁面的卡片調整而改變欄位結構。
- 持有總數、使用中與可用必須沿用既有配置占用計算，不建立第二套規則。

## D-006：配置是自訂組合

- 配置不再要求使用者輸入產品型號；收藏與配置的語意不同。
- 舊配置資料仍須向下相容，不能因 UI 移除欄位而刪除舊資料。
- 配置列表使用 compact 設計：主要名稱、清楚的零件摘要及 `⋯` 管理選單。
- 配置卡不顯示 BX／UX／CX 裝飾性系列 Badge；不得因收藏卡保留系列識別而將它重新加回配置。
- 修改／刪除收在 `⋯` 選單，刪除保留確認流程；不恢復永久大型操作按鈕或重複零件類型標籤。

## D-007：中文名稱與型錄優先

- 主要顯示以正式中文名稱為主，英文／日文名稱與別名用於對照、搜尋與資料整理。
- 不得以臆測名稱覆蓋正式型錄；名稱合併需保留來源與相容性。
- 使用者確認的型號、繁中與英文對照基準為 `beyblade_x_model_chinese_english_2026-08-29.json`；社群翻譯不得直接覆蓋已確認名稱。
- 競賽統計的軸心維持英文縮寫。

## D-008：競賽統計只呈現客觀資料

- 競賽統計展示來源可追溯的參賽、使用與名次等客觀資訊。
- 不重新加入 Tier、主觀配置推薦、推估勝率或已退役分析頁。
- 歷史研究資料可保留於資料檔，但不能未經新決策直接成為正式 UI 功能。

## D-009：Firebase 使用者隔離

- 正式 project 為 `k89150-web-login`，資料庫為 Cloud Firestore。
- 使用者資料路徑為 `users/{uid}/appData/main`。
- Firebase UID 是資料擁有權依據；一般使用者只能讀寫自己的資料。
- 管理員介面只讀，不得變成無限制代寫工具。
- Firebase Rules、資料結構、migration 與正式資料刪除必須先提計畫並取得使用者確認。

## D-010：資料相容性優先

- 不清除或重建既有收藏、庫存、配置、歷史測試與賽事資料。
- 不任意重新命名欄位或變更資料型別。
- 跨頁 Firestore 寫入必須使用 merge 並尊重欄位所有權，避免互相覆蓋。
- 顯示層可以演進，舊資料仍必須可讀、可編輯與可刪除。

## D-011：賽事與競賽統計分工

- 賽事是使用者個人紀錄，保存於自己的 Firestore 文件。
- 競賽統計是客觀彙整頁，不是使用者個人同步資料。
- 賽事支援輪空／對方未到等不戰晉級情境，最終成績由賽程資料計算。

## D-012：舊 RTDB 保持封鎖與保留

- 舊 project：`beyblade-wangbaboa`。
- 舊 RTDB：`beyblade-wangbaboa-default-rtdb`。
- 根規則維持 `.read: false`、`.write: false`。
- 不重新開放，不刪除保留資料，不擅自 migration。

## D-013：部署需明確授權

- GitHub Pages production 由 `main` 分支根目錄提供。
- 未經使用者明確同意，不 commit、push、tag、deploy 或發布 Firebase Rules。
- 部署後必須實際檢查正式網站，不只看 CI 或命令結果。

## D-014：官方型錄與競賽統計獨立更新

- TAKARA TOMY 官方原裝配置與 MetaBeys／Beywatch 競賽統計是兩條獨立流程，不得互相覆蓋資料責任。
- 更新必須保留歷史快照、來源時間、canonical 主資料、現有 JSON schema 與已確認繁中名稱。
- 週排程是 repository 之外的運作設定。未經明確授權，Codex 與 Claude 不得執行、重建、修改或取代。

## D-015：舊收藏的手動內容優先保留

> 狀態：**已部署**。Phase 2 實作於 commit `f9c9ea8`（2026-10-29），已在 `origin/main`。2026-11-23 唯讀確認正式網站載入 `script.js?v=20261030-phase5b`（含此保護）。

### 已確認的正式資料政策

- 只有 `stockAutoFilled` 明確為 `true` 的收藏，才可依官方型錄自動升級。本站自身儲存的字串 `"true"` 視為同一個明確標記；其他任何值都不是。
- `stockAutoFilled` 為 `false`、缺少、無效或無法判定時，一律保留原始內容，不得自動升級，也不得補成 `true`。
- 不得只因型號唯一匹配、零件名稱相似或其他推測，把手動資料視為自動填入。
- 只有使用者明確選擇官方商品，或原資料已有明確自動填入標記，才可套用官方配置。
- 不執行任何收藏批次 migration；未來若需要升級或復原流程，必須另行核准。

### 目前程式實作

- `chooseStockProductForStoredItem()` 與 `upgradeStoredStockItem()` 先檢查 `isExplicitStockAutoFilled()`；未明確為 `true` 的收藏不選任何型錄商品、不改內容、不計入自動回寫。
- 明確自動填入的收藏：有 `stockRecordId` 時只以 recordId 識別（BX-00、CX-00 等共用型號），recordId 已不存在於型錄時不改用型號推測；沒有 recordId 的舊自動資料，只有型號唯一對應一筆商品時才升級，多筆候選一律不處理。
- 手動新增的收藏會寫入 `stockAutoFilled: "false"`；從官方型錄選擇的商品維持 `stockAutoFilled: "true"` 與 `stockRecordId`。
- 收藏列保留本頁不管理的欄位（使用者自訂欄位、`stockAutoFilled: false` 等 falsy metadata），存檔時原樣寫回。
- 管理員唯讀檢視 `user-view.js` 採相同規則，手動收藏顯示原始資料。
- 自動升級後的 `saveData()` 仍受 Phase 1 的 ready、UID、generation、readonly 防護；cache snapshot 不會觸發寫入。
- 行為測試：`tests/collection-autofill-safety.test.mjs`（實際執行 `script.js`／`user-view.js` 程式與正式型錄 JSON，含 mutation 檢查）。

### 尚未處理與殘留風險

- `f9c9ea8` 上線前的舊版曾可能自動改寫手動收藏；過去可能已被改寫的收藏未辨識、未復原，需要歷史備份才能比對，另案授權處理。
- `stockAutoFilled` 若為非字串的 truthy 值（例如數字 `1`），使用者之後手動存檔時會以字串形式寫回；值本身不會被視為 `true`。

## D-016：競賽統計歷史快照保留於 Git

- 日期化競賽統計 JSON 必須保留在 Git 專案中；新版統計新增快照，不覆蓋或自動刪除既有歷史快照。
- 不另建與現有 canonical 主資料及競賽統計契約互不相干的第二套統計資料庫。

> 狀態：**匯入器已依此決策修正並於本機 commit**（Phase 6A，2026-11-23）：程式 `ed4fee9`；6 份被舊匯入器移除的快照（2026-08-29～10-14）以原始 Git blob 補回於 `e6adf58`。（2026-12-06 狀態更正：已隨 Phase 6D-2 於 2026-11-23 push 並部署，release `2c8e4a8`、Pages deployment `7986025514`。）

### 匯入規則（`scripts/import-competition-statistics.mjs`）

- R-1 永不刪除：匯入器不刪除、不覆寫任何既有快照；唯一的刪除只限本次建立的鎖檔與主資料暫存檔。
- R-2 版本身分：以 `SHA-256(JSON.stringify(competitionStatistics))` 判定是否同一版本（與 `competitionStatisticsImport.sha256` 相同算法），不以檔名或檔案位元組判定。
- R-3 檔名：`beyblade_x_competition_statistics_YYYY-MM-DD.json`，日期必須等於 `metadata.generatedAt`（整理完成日期，不是來源或 commit 日期）。
- R-4 去重：與整個歷史目錄比對。等於最新快照且主資料已是該版本時完全不寫入；等於較舊快照時拒絕，不回退主資料；日期必須新於最新快照。
- 同日期不同內容：中止，不寫入任何檔案；需要同日修訂時由使用者另行決定。
- R-5 寫入：所有驗證完成後才寫入；新快照以排他建立（`wx`）；主資料先寫同目錄 `.tmp` 暫存檔，改名前確認主資料未被其他程序修改，再以改名取代。快照與主資料是兩次檔案操作，**不是原子交易**。
- R-6 中斷恢復：快照已建立但主資料未更新時，只有「同檔名、內容完全相同、主資料停在前一份快照」才會只補寫主資料；其他狀態一律停止並要求人工確認。
- 開始前驗證：歷史目錄只能有日期化快照（混入其他檔案、損毀、日期不符即停止）；主資料的 `competitionStatistics` 必須符合 `competitionStatisticsImport.sha256`，且對應快照存在、hash 相符。
- 同時執行：以 `.competition-statistics-import.lock` 排他鎖互斥；中斷後殘留的鎖需人工確認後移除。
- 測試：`tests/competition-statistics.test.mjs` 的 R3-1～R3-13 在獨立暫存目錄執行真實匯入器（`COMPETITION_IMPORT_FAULT` 僅供測試注入中斷，只在含 `.competition-import-test-workspace` 標記且不是 Git 檢出的暫存目錄生效；其他地方設定此變數會在寫入前直接停止）。

### M-6 動態驗證（2026-12-06 M-6B 實作；2026-12-07 M-6B／R1／FINAL 主審 PASS，M-6C 正式提交）

匯入器原本以照抄 2026-10-18 那一期的固定數字（5433、123/34/50/14、136 頁、998/510/535、特定零件名稱與 hash）驗證輸入，下一期資料一定會被拒絕。M-6B 改為三層驗證；R-1～R-6、鎖、`wx`、暫存檔＋比對＋改名的寫入段落**不變**（鎖段落只是縮排移入 `else` 分支，`git diff -w` 可核對）。

- **第一層：規格與內部一致性（任何參數都不能放行）。**
  - metadata 必填欄位、日期有效、`generatedAt` 等於檔名日期，所有日期不得晚於 `generatedAt`。
  - `contentScope`、只接受已支援的 `schemaVersion`、未知的 `displayStatus`、統計狀態、身分狀態、型錄狀態一律拒絕。歷史上用過的值保持相容：Beywatch 無資料狀態有 `no_data`、`no_statistics`、`no_available_competition_statistics` 三種；輔助戰刃 category 有 `assistBlade`、`assist_blade` 兩種。
  - 來源：MetaBeys 只接受 `https://www.metabeys.com`，Beywatch 只接受 `https://beywatch.gg`，Beywatch 頁面限 `/blades/<slug>`。主機名稱完全相等（不用包含或後綴比對），不得有連接埠或帳號；query string 可自由改變。列的 `source` 必須是 `MetaBeys`。
  - 禁用欄位：規則與 `tests/retirement.test.mjs` 完全相同（測試會比對兩邊的正規式），只檢查欄位名稱，不檢查備註或名稱文字。只有快照列本身的來源 `rank` 可以使用這個名稱。
  - MetaBeys：
    - 四類固定，名次 1..n 連續且不重複，名稱不重複，出場次數是非負整數且依名次不增加；同次數並列時名次仍連續。
    - 各類筆數等於 `collectionTotals`，`uniqueEvents`／`uniquePlayers` 不大於出場次數。
    - Part Popularity 介於 0–100，且與「出場次數 ÷ 類別總數」的差不超過來源顯示精度的半個單位（例：顯示 2 位小數容許 ±0.005）。七份歷史快照實測的最大誤差為容許值的 0.998 倍。
    - 只有完整配置口徑（`all_time_complete_combos`）要求上蓋、固鎖、軸心三類總數都等於 `leaderboardCompleteCombos`。輔助戰刃不要求，不強制 317 等於 318。
    - Wheel 只能出現在輔助戰刃。`alias_exact` 必須以 `sourceAliasOf` 指向同類別的另一列；只有 `exact` 必須有 canonicalId，6 筆 `alias_exact` 本來就沒有。
  - Beywatch：
    - 頁面網址不重複。有統計的頁面要有百分比與 Top Cuts 數字；排名頁的名次為 1..N 各一次，未排名頁的名次為 null。
    - 無資料頁的所有數值都是 null，所有列表都是空的。
    - 明細列格式合法，`collectionTotals` 八個數字都等於實際計數。
    - 既有 exact 頁面的 canonical 與中文名稱不得退步（原有檢查保留）。
- **第二層：與綁定基準和歷史比對。** 只有在 D-016 綁定檢查（主資料 hash 等於紀錄、對應快照存在且 hash 相符）通過後，才以主資料的 `competitionStatistics` 作為比對基準。
  - 需要分項確認的合法變化：
    - MetaBeys 筆數減少（`--accept-count-decrease`）
    - 出場總數或 `sourceTotals` 減少（`--accept-total-decrease`）
    - 零件消失（`--accept-part-removal`）
    - Beywatch 頁面消失（`--accept-source-page-removal`）
    - `nameCatalog` 有任何變更（`--accept-name-catalog-change`）
    - schemaVersion、口徑、來源網址或定義改變（`--accept-coverage-change`）
  - Beywatch 明細列總數只回報、不設關卡。2026-09-20 固鎖列從 498 自然減為 497，回放時證實這是正常變化。
  - Beywatch 頁面消失（頁面總數下降一定伴隨網址消失）需要 `--accept-source-page-removal`。原本有統計（ranked、unranked_or_insufficient_sample）的頁面變成合法的無資料狀態（三種歷史標籤皆可）時，需要 `--accept-coverage-change`。原本就無資料的頁面維持無資料，即使換了歷史標籤也不需要確認（M-6B-FINAL）。
  - 身分保護（任何參數都不能放行），以「截至基準為止、所有已驗證快照中每筆紀錄最後一次出現的狀態」為準，因此暫時消失後重新出現的零件仍受保護：
    - `exact` 只能維持 `exact`，或改為同一 canonical 的 `alias_exact`。
    - `alias_exact` 的狀態、`sourceAliasOf`、canonical 都不得改變，22 筆 `alias_exact` 都受保護。
    - 已確認型錄狀態（exact、alias_exact、model_verified_alias、user_confirmed、user_confirmed_alias）的中文名稱不得被改寫或取消確認。
    - 不只看 `exactMatches` 總數。`identityReport.exactMatches` 與 `nameCatalog.matchCounts` 在歷史上已過時、無法重算，只驗證 `unresolvedCount` 等於列表長度。
  - 本次不提供「已確認中文名稱更正」流程。
- **第三層：CLI 與雜湊綁定。**
  - `node scripts/import-competition-statistics.mjs <檔案> --check`：唯讀，不建立鎖或任何檔案。它和正式匯入跑同一套核心（同一個 `run()`，在寫入段落前停止），輸出 JSON 報告，內容包括：
    - 輸入檔整檔的 SHA-256 與基準的 SHA-256
    - 基準快照與各項日期
    - 筆數與總數差異，以及新增、移除、重新出現的身分
    - nameCatalog 差異
    - 錯誤與需要的確認
    - 預期結果：`created`、`recovered`、`unchanged`、`requires-acceptance`、`rejected` 或 `unstable`
  - 鎖存在時，或檢查期間鎖、輸入、主資料、歷史目錄的檔名清單有任何改變時，結果無效。M-6B-FINAL 起，本次讀取的每份歷史快照內容（`SHA-256(JSON.stringify(整份快照))`）也會在輸出報告前重新讀取比對，內容改變、消失或無法讀取都標記為 `unstable`。
  - 確認參數必須同時附上三個雜湊，並在鎖內重新計算比對：
    - `--input-sha256`：輸入檔整檔位元組的 SHA-256。
    - `--baseline-sha256`：主資料 `competitionStatistics` 的 SHA-256（意義不變，等於 `competitionStatisticsImport.sha256`）。
    - `--history-sha256`（M-6B-FINAL 新增）：實際參與身分比對的歷史語料，也就是截至綁定基準為止的每份快照「檔名＋`competitionStatistics` 雜湊」清單的 SHA-256。待恢復的快照不在其中，所以正常的中斷恢復會沿用同一個值。
  - 輸入的位元組、基準或任何一份較早的快照只要改變，就必須重新執行 `--check`。
  - 只能給 `--check` 列出的確認，多給也會拒絕。未知、格式錯誤或重複的參數一律拒絕；沒有 `--force`、`--skip-validation`、`--accept-all` 或任何通用略過參數。
  - 不帶參數的原本指令仍可使用，不需確認的週次直接匯入。
  - SHA-256 只證明「確認的是同一個輸入檔、比對的是同一個基準與同一組歷史語料」，不證明資料正確，資料正確仍需第一層、第二層驗證與人工審查。歷史快照本身沒有另外保存的指紋，它們的真實性仍依賴 Git 追蹤與審查；`--history-sha256` 只保證從 `--check` 到匯入之間沒有改變。
- **D-016 不變。**
  - 相同內容重跑完全不寫入，帶確認參數時也拒絕，因為沒有需要確認的事項。
  - 中斷恢復仍只在 R-6 的狀態下進行。恢復時與中斷那次比對同一個基準，所以要再給同樣的確認與雜湊，不會因為加了確認而改變恢復條件，也不會重寫快照。
- **每週流程。**
  1. 把新檔放在專案外，執行 `--check`。
  2. 結果是 `created`：直接執行原本的指令。結果是 `requires-acceptance`：逐項審查 `requiredAcceptances`，確認是來源的真實變化後，以列出的確認加上三個雜湊執行。結果是 `rejected` 或 `unstable`：不得匯入，回報原因。
  3. 完成後跑測試。
- **測試解耦。**
  - 內容斷言綁定不可變的 `2026-10-18` 快照（`PINNED_SNAPSHOT`）。
  - 現行主資料的測試只驗證規格、一致性與 D-016 綁定，並以 `--check` 結果為 `unchanged` 為準。
  - R3 測試的最新快照由歷史目錄推導，日期都相對於它計算。
  - M6-1～M6-10 涵蓋：多週自然變化、第一層各類錯誤（每一種都加上全部確認參數再試一次）、合法格式不誤判與精度邊界、身分保護、身分重新出現、nameCatalog、確認參數與雜湊綁定、`--check` 唯讀與基準不穩定、確認後中斷恢復，以及七份快照依序回放。
- **歷史限制（回放實測）。**
  - 從 08-29 起依序回放，09-06～09-27 不需確認。
  - 10-14 需要四項確認（筆數、總數、零件消失、口徑），但因 Samurai Sabre 的已確認中文名稱由「武士魂斬」（model_verified_alias）改為「武士星劍」（exact），被身分保護拒絕。當時那次更正是人工決定的；若日後再有同類更正，需另行授權更正流程。
  - 以 10-14 為基準匯入 10-18 不需確認，結果與正式主資料的 hash 完全一致。
  - 輔助戰刃 317 與 318 的差異原因仍未查明，維持不強制。
- **M-6B-R1 補充（2026-12-07，未 commit）。**
  - 主審確認：10-14 因 Samurai Sabre 已確認中文名稱變更而被拒，是身分保護的預期行為，不新增豁免或更正參數。
  - 以完整七份歷史加上現行主資料為基準測試（M6-11），結果如下：
    - 合法的新一期不受武士魂斬／武士星劍的歷史差異影響，因為比對的是每筆紀錄最後一次出現的狀態，也就是 10-18 的武士星劍。
    - 改回舊名或改成其他名稱都會被拒絕。
    - 其他身分的 exactMatches 增加，不能抵銷個別身分的退步。
    - 10-14 消失的 Leon Claw（雄獅獵爪）與 Dot（exact D），重新出現時仍受保護。
  - 中斷恢復：`--check` 會以綁定的主資料作為比較基準，待恢復的快照不會加入身分比對，所以原本需要的確認不會因此消失。即使待恢復的快照本身就是退步內容，恢復時仍會被已驗證的歷史拒絕（M6-12、M6-13）。
  - 瀏覽器驗證工具 `scripts/verify-statistics-browser.mjs` 的預期值，改為由頁面自己載入、且有 D-016 綁定的主資料推導，不再寫死某一期的數值（M6-14）。
- **M-6B-FINAL 補正（2026-12-07，未 commit）。**
  - `--check` 會重新讀取本次讀過的每份歷史快照並比對內容指紋；確認參數另外綁定 `--history-sha256`（M6-15）。
  - Beywatch 頁面從有統計變成無資料，需要 `--accept-coverage-change`（M6-16）。
  - 唯讀預檢 `Downloads/beyblade_x_competition_statistics_2026-12-06.json`（SHA-256 `46431d3f…`）的結果是 `rejected`（2348 項錯誤）。這份檔案在相同 schemaVersion 下改了資料結構：
    - 新增 `weeklySnapshots`、`quarantinedRows`、`catalogMasterData` 等欄位，內含大量 `rank`。
    - 出現新的身分狀態 `exact_master_reference`，輔助戰刃的 category 改為 `assist`。
    - 名次不連續，排名頁沒有名次，無資料頁仍有數值。
    - `sourceSeparation` 多了欄位，`sourceTotals` 的欄位改變，三類總數不相等。
  - 依停止條件，這份檔案不匯入。要調整規格或資料產生方式，需要另行授權。
- **主審最終驗收與 M-6C／M-6D（2026-12-07）。**
  - ChatGPT 主審判定 M-6B、M-6B-R1、M-6B-FINAL 皆 PASS。D-016 寫入保護、三重雜湊確認、Beywatch 覆蓋下降驗證皆接受。匯入器改善已完成，不再修改驗證規則。
  - M-6C 是正式提交及發布核對。只提交匯入器、測試、瀏覽器驗證工具與文件，網站版本維持 v1.18.1。
  - M-6D 是上游統計產出格式同步，以及首次真實資料匯入驗收，尚未開始。
  - 2026-12-06 JSON 的預檢結果 `rejected` 是正常的 fail-closed 行為，該期匯入狀態為 HOLD。正式競賽統計尚未更新，最新正式統計快照仍為 2026-10-18。
  - 決策：上游資料出現不支援的變化時，從上游產出流程修正，**不得**放寬匯入器的來源、身分或一致性驗證，不得允許未知 schemaVersion 或狀態值，不得新增強制匯入參數，也不得為特定一期資料加入例外。
  - 原瀏覽器驗證工具沒有依原始執行方式（瀏覽器技能提供的 tab 物件）驗證。主審已接受替代證據，即以本機伺服器搭配內建瀏覽器的檢查，以及 Node 測試（M6-14）。
  - M-6 整體維護事項尚未結案，要等 M-6D 首次真實資料匯入驗收完成。
- **M-6D 首次真實資料更新與 M-6 結案（2026-12-07，主審驗收 PASS）。**
  - 各階段：
    - M-6A：架構盤點完成。
    - M-6B（含 R1、FINAL）：動態匯入器、三重雜湊確認及安全驗收完成。
    - M-6C：已於 `437659f` 正式發布。
    - M-6D：上游排程依匯入規格同步完成。
  - 2026-12-06 的不相容檔案只作為研究用途保留，不做個別補匯入。
  - 2026-12-07 是第一份符合新版規格的真實更新，以 `--accept-name-catalog-change` 匯入，outcome 為 `created`，統計版本雜湊為 `176dd1b7…`。
    - nameCatalog 的合法變更已由主審接受：型錄筆數 231→234，與 repository 型錄一致；matchCounts 與 unresolved 改為依實際資料列重新計算。
    - 匯入後的狀態：最新正式統計是 2026-12-07，歷史快照共八份。
  - M-6D-R1：補正五處測試斷言，使它們不再寫死當期資料。
    - 跨期驗證：以 10-18、12-07 及隔離環境中合成的下一期分別執行，三者都是 81/81。
    - 完整 Node 回歸 516/516。
  - 原則（維持）：
    - 匯入器與測試不得依賴每期固定的統計筆數或雜湊。
    - 累積研究資料與正式匯入檔分開存放。
    - D-016 原有的資料安全要求與三重雜湊確認不變。
  - 原瀏覽器驗證工具無法依原方式執行，主審已接受替代驗證（9/9）。
  - Metal Taper (MT) 是未確認的軸心縮寫，顯示時依原本設計改用來源文字，console 只出現 warn，不阻擋發布。
  - P3 後續建議（本次不實作）：部分合成測試假設最新快照中有特定零件與狀態，例如 Glary Valkyrie、Shark Scale、Samurai Sabre、Antler、Captain America、Wizard Rod，並假設 Leon Claw 與 Dot 不在最新快照中。日後可改用固定的歷史 fixture 或獨立的合成 fixture。
  - 主審驗收通過，待本次發布核對完成後，M-6 正式結案。

## D-017：賽事並行寫入使用 Transaction 與單場賽事衝突檢查

> 狀態：**已部署**。Phase 4B／4B-1 實作於 commit `4c6d090`（2026-10-30），已在 `origin/main`。2026-11-23 唯讀確認正式網站載入 `tournament.js?v=20261029-phase4b1`。Emulator 驗證紀錄見下方「驗證紀錄」。

### 已確認的決策（使用者核准）

1. 離線時不允許儲存賽事資料，也不建立離線寫入佇列或背景補送。
2. 網路中斷、交易失敗或衝突時，必須明確告知「沒有儲存」。
3. 尚未提交成功的表單內容必須保留，避免重新輸入。
4. 同一場賽事即使修改不同對局，也視為衝突。
5. 不自動合併同一場賽事的並行變更。
6. 不允許最後寫入者無聲覆蓋其他分頁或裝置的資料。
7. 不修改 Firestore Rules。
8. 不修改 Firestore Schema；`tournamentRecords` 仍是 `users/{uid}/appData/main` 內的陣列。
9. 不拆分 `tournamentRecords` 到其他文件或集合。
10. 不影響 Phase 1～3 的 Session 安全保護。

### 目前程式實作

- `tournament-sync.js`（純函式，無 Firebase／DOM）：`createTournamentOperation()` 建立凍結的操作描述，新增用的 ID 與 `updatedAt` 在交易外產生一次；`applyTournamentOperation(latestRecords, operation)` 只修改目標賽事，其他賽事保留原物件，不修改傳入陣列。
- 衝突規則：修改／對局／回合操作比對目標賽事與操作開始時的基準指紋，不同即拒絕（同場不同對局也算）；目標已不存在回報「已刪除」；刪除時若已有新變更則拒絕刪除；同一 ID 重複出現或 `tournamentRecords` 不是陣列時拒絕寫入。
- `tournament.js` 十個寫入操作全部改為：建立操作 → 交易內讀取最新文件 → 套用 → 只以 `transaction.update` 寫入 `tournamentRecords` 與 `updatedAt`。文件不存在時，只有看見「不存在」的那次嘗試才以 `transaction.set` 建立。已移除 `setDoc` 與 `saveTournamentData()`。
- 記憶體與畫面只在交易成功後以交易讀到的最新文件更新；失敗時不修改正式記憶體。
- Session：每次操作固定使用開始時的 UID、文件參照與 generation；每次嘗試前、callback 讀取前後、完成後都檢查。已送出的 commit 無法取消，但文件參照固定為原帳號且 Rules 只允許本人寫入，不可能跨帳號寫入。

### 4B-1：交易重試、冪等與提交結果（Phase 4C 審查後補強）

- Firebase Web SDK 11.2.0 的 `runTransaction` 預設會自行重試，且重試前看不到 commit 失敗的原因，無法分辨「版本衝突被拒」與「已寫入但回應遺失」。因此 `tournament.js` 以 `runTransaction(..., { maxAttempts: 1 })` 每次只做一次嘗試，由 `startTournamentTransaction()` 自行重試（最多 5 次，間隔 0.3／0.6／1.2／2.4 秒），並依 SDK 相同規則判斷可重試錯誤。
- 每次重試都重新讀取並套用，不會重複套用同一操作：
  - 新增比賽、對局、直接晉級、回合：以操作自己的固定 ID 辨識；最新資料已有該 ID，就是這次操作已寫入（「已確認已提交」），不再寫入。新增比賽即使之後被其他裝置修改，也依 ID 視為已存在，不建立第二場。
  - 修改、完成、刪除等沒有自身 ID 的操作：最新資料若剛好等於「基準套用這次操作後的結果」，不再寫入，但只顯示「雲端資料已是這次要儲存的內容」，不宣稱由這次操作寫入。
  - 其餘差異一律仍為同場衝突，衝突保護未放寬。
- 提交結果三分類：
  - 已確認已提交：交易成功，或以操作 ID 證明已存在。
  - 已確認未提交：沒有任何一次嘗試送出含寫入的 commit；或 commit 被版本衝突、權限等明確拒絕；或逾時時尚未送出任何 commit（之後的嘗試會被停止）。
  - 提交結果不明：曾有含寫入的 commit 因 `unavailable`、`deadline-exceeded`、`internal`、`unknown`、`cancelled` 失敗，或逾時時 commit 仍在送出中。此時一律不說「沒有儲存」，先重新讀取確認；有操作 ID 證據才顯示已確認，內容相符只顯示「雲端資料已包含這次的變更內容（無法確認是否由這次操作寫入）」。
- 草稿：
  - 修改對局草稿保存基準值與使用者輸入；重新開啟時未修改欄位用雲端最新值，雙方都改過的欄位列出並要求選擇，重新提交前需確認。
  - 修改比賽 dialog 衝突時，未修改欄位更新為最新值，雙方都改過的欄位逐一列出。
  - 延遲完成的交易只清除它自己送出的草稿，使用者等待期間的新輸入不會被清除。
- 完成狀態：修改比賽只有在「對已完成的比賽開啟修改」時才重新開啟（`isFinished: false`）；一般修改基本資料不改完成狀態，其他裝置完成後重新儲存也維持已完成。
- 新增比賽結果不明後，同內容重送沿用同一 ID；內容不同時，必須使用者明確確認才建立另一場新比賽。
- 賽事頁顯示「賽事儲存版本：4B-1（交易保護）」，由新版 `tournament.js` 寫入；舊版程式不會顯示此行。
- 測試：`tests/tournament-sync.test.mjs`、`tests/tournament-page-sync.test.mjs`、`tests/tournament-sync-regression.test.mjs`。`tests/helpers/mock-firestore.mjs` 依 SDK 4.7.6 `TransactionRunner` 的重試規則模擬（可重試代碼、同步例外不重試、版本前提、回應遺失、斷線恢復、`maxAttempts`），但不能取代真實 SDK／Emulator 驗證。

### 部署前必須遵守（H2：舊版分頁）

舊版 `tournament.js`（f9c9ea8 以前）以 `setDoc` 整份覆寫 `tournamentRecords`。新版交易無法阻止其他用戶端的寫入；在不修改 Rules 或 Schema 的前提下，沒有可靠的方法阻擋舊版寫入。部署程序：

1. 部署前以 Phase 2.5 備份工具做一份完整快照。
2. 選擇沒有比賽正在進行的時段作為部署窗口；窗口期間不編輯賽事。
3. 部署前，在所有裝置與瀏覽器（含手機背景分頁、主畫面捷徑／PWA）關閉所有賽事頁。
4. push 後等待 GitHub Pages 完成部署；每台裝置重新開啟賽事頁並確認看到「賽事儲存版本：4B-1（交易保護）」，看不到就重新整理，仍看不到則不在該裝置編輯。
5. 所有裝置確認後才恢復編輯；之後若在任何裝置看到沒有版本列的賽事頁，關閉它，不在上面操作。
6. 部署後抽查賽事筆數與備份快照一致。

等待時間無法保證所有舊分頁失效：沒有 Service Worker，但已開啟的分頁會一直執行舊程式，直到被關閉或重新載入。

### 尚未處理與殘留風險

- 舊版分頁（H2）：被遺忘的舊分頁仍可能整份覆寫賽事資料，只能靠上述程序與備份降低風險。
- 主頁（`script.js`）與賽事頁共用同一文件，主頁寫入會讓賽事交易重試；5 次仍失敗會提示沒有儲存。
- 沒有即時監聽：其他裝置的變更要在下一次儲存或重新載入時才會顯示。
- 修改、完成、刪除類操作在「提交結果不明」且其他裝置又改了同一場時，只能顯示結果不明，無法證明是否由這次操作寫入（沒有 Schema 層級的操作識別）。
- 驗證紀錄（歷史結果，非本次重新執行）：2026-10-29 於使用者本機以 Firestore／Auth Emulator（`demo-beyblade-h2-test`，firebase 11.2.0、firebase-tools 13.35.1）執行 E01–E16，PASS 16／FAIL 0；E16 確認舊版分頁仍會覆寫（殘餘風險）。結果檔在被 Git 忽略的 `exports/firebase-emulator-h2/`。

## D-018：主頁收藏資料以資料表為單位的 Transaction 與衝突檢查

> 狀態：**已部署**。Phase 5B-2A／2C-1 實作於 commit `9985f1a`（2026-11-02），已在 `origin/main`；GitHub Pages 最近一次建置為 `5617f4e`（2026-11-17，只多一行文件修改）。2026-11-23 唯讀確認正式網站載入 `script.js?v=20261030-phase5b`。依交接紀錄，部署後已完成正式 Firestore 唯讀驗收。F-04（其他分頁登出時保留未儲存資料）實作於 commit `2558b7b`，已隨 Phase 6D-2 於 2026-11-23 部署（release `2c8e4a8`、Pages deployment `7986025514`；2026-12-06 狀態更正）。

### 規則

1. 主頁（`script.js`）只寫入與載入時不同的資料表（`beybladeTable`、`partTable`、`configTable`、`historyTable`），外加 `ownerUid`、`ownerEmail`、`updatedAt`。不寫入、不讀改 `tournamentRecords` 或其他欄位。
2. 每次儲存在 transaction 內讀取最新文件，逐表比較：
   - 雲端仍是本頁建立畫面時的版本（基準）→ 寫入。
   - 雲端已等於這次要寫入的內容，**而且本頁有證據是自己寫入的** → 視為已完成，不重複寫入。證據只有三種：本頁送出、結果不明的提交（記錄該表與確切內容）；同一次儲存流程中結果不明的嘗試；自動型錄升級產生的確切內容（兩個分頁同時升級）。沒有證據時，相同內容也可能是其他裝置自己的操作（例如兩台裝置各新增一筆相同零件），一律視為衝突，不無聲判定成功（F-01）。
   - 其他情況 → 衝突。只要有一個表衝突，這次儲存**完全不寫入**（例如刪除配置會同時新增歷史，兩表必須一起成功）。
3. 衝突以資料表為單位：同一個表即使改的是不同筆，也視為衝突（不自動合併同表的並行變更）；不同表的並行變更會自動保留雙方。
4. `updatedAt` 只作顯示與排序，不作為衝突判斷依據。
5. 離線不排隊：transaction 需要伺服器，離線時直接失敗並保留畫面上的變更；恢復連線（伺服器 snapshot 再次到達）後自動重試，重試同樣經過第 2 點的檢查。
6. 衝突、離線、結果不明時，畫面上的變更與已開啟的編輯器都不會被清除；期間收到的雲端更新先暫存，不重建畫面。
7. 衝突時寫入操作停用，使用者在「雲端同步」區選擇：
   - 「載入雲端最新資料」：衝突的表改為雲端版本（捨棄這些表的未儲存變更），其他表的未儲存變更保留並重新儲存。需確認。
   - 「以我的版本覆蓋」：以畫面上的衝突表覆蓋雲端版本。需確認，屬使用者明確選擇的覆蓋。
8. 不修改 Firestore Rules、Schema；不新增操作識別欄位。

### 實作

- `collection-sync.js`（純函式，無 Firebase／DOM）：逐表指紋、變更表判定、`planCollectionCommit()`（write／already／conflict／removed）、`startCollectionTransaction()`（`maxAttempts: 1` 單次嘗試，自行重試 5 次，間隔 0.3／0.6／1.2／2.4 秒，與 D-017 相同的可重試與結果不明代碼）、`classifyCollectionSaveFailure()`、`createCollectionSyncTracker()`（記錄雲端基準、畫面基準、可接受的基準指紋、自己剛取代的舊版本）。
- 兩種基準：雲端基準是上次套用或寫入的雲端原始資料；畫面基準是套用後從畫面收集的資料，用來避免顯示正規化（例如型號格式）被誤判為修改。D-015 型錄升級以「強制變更」標記，經同一 transaction 寫入。
- 狀態流程（`document.body.dataset.collectionSync`）：`clean` → `saving` → `clean`／`pending-network`（確認沒有寫入：離線、權限、逾時前尚未送出）／`pending-unknown`（commit 已送出但結果不明）／`conflict`。`#collectionSyncNotice` 顯示說明與「立即重試」「載入雲端最新資料」「以我的版本覆蓋」。同一次失敗只跳出一次 alert，自動重試只更新提示。
- 結果不明：送出過的內容會加入可接受基準；之後重試若雲端等於該內容即視為已完成，使用者在等待期間再新增的內容會接續寫入，不誤判為衝突。15 秒逾時；逾時後若 commit 仍在途中，之後完成時會自動重試確認。
- Session：每次儲存固定開始時的 UID、文件參照與 generation；transaction 讀取前後檢查。帳號切換或登出會重設追蹤狀態；同一帳號「重新載入」會保留未儲存的變更與追蹤狀態。若 Session 在儲存途中失效（斷線、重新載入），同帳號保留變更並在伺服器恢復後重試。
- 舊畫面保護（F-02）：本頁剛寫入後，若收到內容等於寫入前版本的 snapshot，先保留畫面，再以 `getDocFromServer` 讀取伺服器確認：伺服器仍是本頁寫入的內容，代表那是延遲的舊快照，忽略；否則是其他裝置真正的更新（包括改回原內容），立即顯示。不使用 `updatedAt` 或裝置時間判斷先後（`updatedAt` 是各裝置 `Date.now()` 與「最新值＋1」的混合，舊版用戶端與其他工具不保證遞增）。伺服器讀取失敗會在 2 秒、4 秒後重試，仍失敗就直接顯示最新收到的雲端資料，不會永久壓制遠端更新；這個退路不寫入任何資料。直接讀取不會解除對監聽延遲舊快照的保護，要等監聽本身收到本頁寫入的內容才解除。
- 管理員切換瀏覽對象（F-03）：本頁還有未確認儲存的變更（含儲存中）時先確認；取消則畫面、Session 與進行中的儲存都不變。確認切換後，進行中的儲存不會顯示「已儲存」。
- 有未儲存變更時，登出需確認，關閉或重新整理頁面會出現瀏覽器離開提示。
- 其他分頁登出或切換帳號（F-04，Phase 6A，2026-11-23）：`handleAuthStateChange()` 在清除畫面前，把尚未儲存的收藏資料表保留為「未儲存資料」，只存在這個分頁的記憶體（不寫 localStorage、不寫入任何帳號、Session 恢復或重新登入後都不會自動提交）。`#collectionDraftNotice` 與 alert 一定會告知使用者（不會無聲消失）。草稿綁定擁有者 UID（Phase 6C）：只有同一帳號在這個分頁重新登入（Firebase Auth 驗證）後，才會顯示內容、表名與完整 email，並可按「下載未儲存資料」存成 JSON（不含 UID）或確認後捨棄；未登入時只顯示遮罩後的 email 與份數，其他帳號登入時只知道「有另一個帳號的未儲存資料」，無法查看、下載或捨棄；捨棄只清除目前帳號自己的草稿。多次發生時保留每一份。在本頁確認登出則不保留（使用者已同意捨棄）。開啟中的編輯視窗內容只能告知無法保留。關閉頁面前若仍有未下載的資料會出現離開提示。
- 主頁顯示「收藏儲存版本：5B（交易保護）」。Phase 5B 發布時為 `script.js?v=20261030-phase5b`、`collection-sync.js?v=20261030-phase5b`；目前（v1.18.1）為 `script.js?v=20261125-v1181`、`collection-sync.js?v=20261125-v1181`，儲存版本仍為 5B。
- 測試：`tests/collection-sync.test.mjs`（純函式、S0–S5、邊界情況）、`tests/helpers/manager-page-harness.mjs`（以 VM 執行真實 `script.js` 儲存與 snapshot 程式，搭配 mock Firestore 模擬多裝置）。

### 已知限制

- 同一表不同筆的並行修改會成為衝突，需要使用者選擇（刻意保守）。兩台裝置做出完全相同的結果（例如都刪除同一筆）也會顯示衝突，因為無法證明是哪一台寫入的。
- 回應遺失後，若其他裝置又在同一表上接續修改，本頁只能顯示衝突並註明「先前一次中斷的儲存可能已完成」，無法證明是否由本頁寫入（沒有操作識別欄位）。雲端資料不會被覆蓋。
- 舊版主頁分頁（沒有版本列）仍會以 `setDoc` 整欄覆寫；部署程序比照 D-017：所有裝置關閉主頁、部署後確認版本列。
- 驗證紀錄（歷史結果，非本次重新執行）：2026-10-30 於使用者本機以 Firestore／Auth Emulator 執行 M01–M15（以 `4c6d090` 加上當時未 commit 的 5B 修改），PASS 15／FAIL 0；M10 確認舊版主頁仍會整欄覆寫（殘餘風險）。結果檔在被 Git 忽略的 `exports/firebase-emulator-5b/`。Phase 6A 的重新執行結果見 `docs/AI_HANDOFF.md`。

## D-019：組裝規則依官方資料，以上蓋與軸心判斷

> 狀態：**已部署**（Phase 7-R，`f1df0bc`，2026-11-23，使用者核准規格 `design/phase7/07-rules-fix-spec.md`）。

- 規則依 TAKARA TOMY 官方說明頁、說明書與大賽規則（來源與證據等級見 `design/phase7/01-beyblade-x-assembly-rules.md`）。只有官方明確規定的規則會阻擋儲存；官方未說明的情況不阻擋。
- 規則集中在純函式模組 `assembly-rules.js`（無 DOM、無 Firebase），依**上蓋名稱**與**軸心代號**判斷，不以內部配置型號判斷（UX-21 三顆一組，只有惡魔冥界是固鎖一體型）。UX-19、UX-20、UX-16 的舊型號判斷保留作相容。
- 目前啟用：
  - 固鎖一體型上蓋（彈丸獅鷲、榮耀戰神、惡魔冥界）沒有固鎖欄位，也不能使用 Tr／Op。
  - Tr、Op 是固鎖一體型軸心，不能另裝固鎖；可裝在 BX／UX 上蓋下。
  - 時鐘幻象只能使用官方列出的簡易固鎖（3-85、4-55、M-85、9-65、7-55、M-65），也不能使用 Tr／Op。不再以「高度尾數 5」判斷。
  - CX 四件戰刃必須有金屬戰刃（既有檢查）。
- 暫不啟用：輔助戰刃 G × 主戰刃エクリプス（型錄中的 G 是否為官方グラビティ未確認）；Tr／Op 裝在 CX 四件戰刃下（官方未說明）。
- 套用範圍：新建配置與收藏手動輸入阻擋違規；修改既有配置時只有「新產生」的違規會阻擋，原本就有的違規以 confirm 警告後可儲存；歷史測試還原不檢查。既有資料不會被自動修改或刪除。
- 新增規則或官方名單必須附官方來源並更新 `tests/assembly-rules.test.mjs`；測試會核對型錄中所有官方產品都符合規則。
- **接線缺口與補正（Phase 7-3a，2026-11-24，`fca352e`，隨 v1.14.1 部署：release `f4d2546`、deployment `8024719101`）**：`f1df0bc` 把 `checkConfigAssemblyRules` 接到已無入口的舊行內編輯 `saveConfigEditRow`；實際使用的 `window.addConfig`（建立配置與「⋯ → 修改」）仍呼叫 `validateRatchetRules(model, axisSel, fixSel)`，沒有傳入上蓋名稱，正式網站自 D-019 部署起（至 v1.14.0）因此只有型號備援生效：惡魔冥界＋固鎖、惡魔冥界＋Tr／Op、非 UX-16 型號的時鐘幻象＋非簡易固鎖可以儲存，修改原本違規的配置會直接被擋、沒有確認。7-3a 改為 `getNoRatchetFixValue(model, axisSel, fixSel, layerSel)` 與 `checkConfigAssemblyRules(model, layerSel, fixSel, axisSel)`；新舊違規以身分比較（規則＋上蓋／軸心，時鐘幻象另含原因），只換固鎖數值仍視為原有違規；比較基準是配置自己的原始資料列，儲存前確認該列仍在配置表且儲存值未變。`assembly-rules.js` 不變。測試：`tests/config-assembly-wiring.test.mjs`（真實 `addConfig` 路徑）。規格：`design/phase7/11-phase7-3-assembler-spec.md` §3。

## D-020：全站導覽改為「收藏／配置／＋新增／賽事／更多」

> 狀態：**已部署**（Phase 7-1，`5c32213`，2026-11-24，使用者核准規格 `design/phase7/09-phase7-1-navigation-spec.md`）。

- 手機底部導覽固定五項：收藏（連結，收藏與零件區段皆 active）、配置（連結，配置與歷史測試區段 active）、＋新增（按鈕，開啟快速新增選單）、賽事（連結）、更多（按鈕，開啟側欄；其他頁面時為 active）。競賽統計、說明頁、主題設定與管理入口移到「更多」。
- 「＋新增」選單五項：新增收藏（`index.html#add-collection`，聚焦商品型號）、新增零件（`index.html#add-part`，聚焦零件名稱）、建立配置（Quick Editor）、新增比賽（`tournament.html#add-tournament`，聚焦日期）、記錄回合（開啟賽事頁）。只導向既有頁面與欄位，不寫入任何資料。電腦版在側欄上方有同一個「新增」按鈕。
- 側欄分組：主要功能（收藏、其下「零件」、配置紀錄、賽事）、參考（競賽統計）、工具（建立配置）、說明、管理（僅管理員）。所有既有目的地都保留。
- 鍵盤：選單支援方向鍵、Home／End，Escape 與點擊外部關閉並把焦點還給觸發按鈕。
- 導覽資料與 active 判斷集中在 `site-menu.js` 的純函式區塊，由 `tests/site-navigation.test.mjs` 驗證。之後再改變底部導覽或側欄結構仍需使用者核准。
- 本階段不改變收藏／庫存的頁面結構（「零件」分頁化屬後續 Phase），不改資料格式、儲存流程或 Firebase。

## D-021：收藏與零件分頁、原始表格＋獨立顯示層（Phase 7-2）

> 狀態：**設計已定案（T1、P2、R2、V3、G2、Q1、S1、U2、D1、N2）；7-2a 已隨 v1.11.0 部署**（2026-11-24，release `c18a33f`；2026-12-06 狀態更正，原註記「7-2a 已在本機實作、未 commit、未部署」為當時狀態）。7-2b～7-2d 部署狀態見本節最後一點。規格：`design/phase7/10-phase7-2-collection-parts-review.md`（第三部分為技術補強）。

- 收藏頁分為「原裝陀螺」「零件」兩個真正的分頁（T1）；`#collectionSection`、`#inventorySection` 仍是兩個分頁區段，id 不變。
- `#beybladeTable`、`#partTable` 原始表格仍是唯一儲存來源（R2）。`getTableData()`、`collectCurrentData()`、D-018 儲存協定、D-015 型錄升級、`deleteRow`／`editRow`／`saveEditRow` 都不修改。原始表格放在分頁區段之外的 `#collectionSourceTables`，只能以 clip 方式隱藏（`.is-source-hidden`＋`inert`＋`aria-hidden`）；`display:none`、`hidden`、`visibility:hidden` 會改變 `innerText` 讀到的資料，禁止使用（K-1 驗證）。
- 顯示層（`script.js` 的 `Phase 7-2a collection view (R2)` 區塊與 `collection-view.js`）只讀原始列並在表格外畫清單；刪除、修改以原始列自己的按鈕呼叫既有函式，呼叫前確認原始列仍存在且內容未變。修改額外零件時直接顯示原始表格讓使用者在原列編輯（不做代理輸入）。初始化或渲染失敗時自動回到原始表格介面。
- 新增表單維持原位置，改為可收合（Q1）；清單為空時自動展開。登出、切換帳號或首次登入時清空新增表單（F-04 草稿擷取之後），同一帳號重複事件與雲端快照不清除。
- 快速新增（D-020）：`#add-collection`／`#add-part` 切到對應分頁、展開表單並聚焦 `#model`／`#partName`；`site-menu.js` 未修改。
- 階段調整（2026-11-24，使用者核准）：7-2b＝P2＋S1＋U2＋D1；V3、篩選、排序延至 7-2c；詳細面板維持 7-2d（規格 10 第四部分）。
- 7-2b 已隨 v1.12.0 部署；7-2c（V3、原裝陀螺系列／來源篩選與排序、零件狀態篩選與排序）已隨 v1.13.0 部署；7-2d（詳細面板、手機 sheet；清單項目只選取，操作只在面板／sheet；sheet 開啟時限制焦點並以遮罩阻擋背景）已隨 v1.14.0 部署（`17ac204`，規格 10 第四部分；整合回歸見 `design/phase7/verification/phase7-2-regression/`）。Phase 7-2a～7-2d 全部部署，Phase 7-2 結案。

## 現況與舊描述的差異

以下差異已依目前程式碼確認，不應自行「修回」舊描述：

1. **本機資料**：收藏、庫存、配置、歷史測試與賽事目前沒有 localStorage 正式副本；localStorage 只保存主題、側欄等 UI 偏好。正式業務資料由 Firestore 保存。
2. **舊 RTDB Rules**：安全封鎖是 Firebase Console 的 deployed 狀態，repository 內沒有 `database.rules.json` 可代表該舊 project。
3. **歷史分析資料**：參考 JSON 仍可能包含 meta／分析 metadata，但正式分析 UI 已退役，競賽統計仍以客觀資料為界線。
4. **Firebase 初始化**：目前多個頁面各自初始化相同 project。這是既有實作，不代表可未經任務重構。

## D-022：Phase 7-3 組裝器與配置管理

> 狀態：**規格已定**（2026-11-24，使用者／ChatGPT）；7-3a 已隨 v1.14.1 部署（2026-11-24）；7-3b 已隨 v1.15.0 部署（2026-11-25，`cef1218`、release `aa1493a`、deployment `8036157930`）：原始表格 clip 隱藏、顯示層只讀、面板操作經既有入口與新鮮度檢查、純函式在 `config-view.js`；7-3c 經 ChatGPT 有條件 PASS、補測後 commit（`afb7472`，隨 v1.16.0 部署：release `2cb2f2e`、deployment `8037272446`）：Quick Editor 保留元素 id 與 `addConfig`，加上三種結構、零件槽、一體式固鎖顯示與只讀即時檢查（不取代 `addConfig`／`checkStock`／D-019），三項附帶修正（模式按鈕只限組裝器、修改中重新整理選單扣除自身、焦點回復與安全替代焦點）核准保留；7-3d 經 ChatGPT 有條件 PASS、補測後 commit（`7580719`），隨 v1.17.0 部署（release `049b0e6`、deployment `8038191756`），Phase 7-3 結案：配置面板「複製配置」與收藏面板「建立配置」只預填新增模式的組裝器，經既有新鮮度檢查，值在按下時從目前的列讀取，不猜測缺少或不明確的零件。既有確認視窗與 `collection-sync.js` 衝突提示中的「歷史測試紀錄」字樣列為待修（不修改受保護函式）。（2026-12-06 狀態補註：此待修項已由 D-025 的 P3-2 解決並隨 v1.18.1 部署：確認、衝突提示、管理員檢視、說明頁統一為「拆解紀錄」，`historyTable` 資料欄位不變；`deleteRow` 確認文字與 `collection-sync.js` 顯示表名屬 D-025 核准的受保護有限例外。2026-12-06 核對 `script.js`、`collection-sync.js`、`user-view.html` 已無此字樣，只剩 `changelog.html` 的歷史版本說明。）規格：`design/phase7/11-phase7-3-assembler-spec.md`。

- 沿用已核准的 A 零件槽設計與 `design/phase7/prototypes/integrated-ac/` 原型；不採用疊層組裝器。
- 分四步：7-3a D-019 接線與配置排序；7-3b 配置顯示層（clip 隱藏原始表格、搜尋篩選排序、詳細面板與手機 sheet）；7-3c 組裝器介面；7-3d 複製配置、從收藏陀螺建立配置。
- 7-3d 的快速建立只預填組裝器，不直接儲存；所有寫入仍經 `addConfig`。複製視為新建（不繼承原配置的違規確認），不保留編輯目標。
- 組裝器即時檢查只做提示；最終阻擋仍是 `addConfig`、`checkStock` 與 D-019。開啟期間的遠端更新沿用既有機制關閉組裝器。
- Tr／Op 搭配 CX 四件戰刃只顯示非阻擋提示，不新增違規規則。
- 「歷史測試紀錄」改名「拆解紀錄」只改顯示文字，`historyTable` 不變。
- D-018 連續空白問題、配置排序問題（儲存前同步排序無法解決未排序資料載入，7-3a 已撤回該部分）皆獨立待修。
- 2026-11-24：上述兩項由 D-023（Phase 7-DC）處理。

## D-023：資料一致性（Phase 7-DC）

> 狀態：**已隨 v1.14.2 部署**（2026-11-25；`776efa0`、`0e43f0a`，release `4b791da`，deployment `8033980752`）。規格：`design/phase7/12-data-consistency-spec.md`；驗收：`design/phase7/verification/phase7-dc/README.md`。

- 原始表格仍是儲存來源；修正的是「顯示用的處理不得改變權威資料或 D-018 基準」。D-018 的判定（逐表指紋、順序差異即變更、交易內衝突）不變，不忽略差異、不重設基準、不放寬衝突。
- 排序（A／B）：配置表比照收藏表，在 `applyDataToTables`（D-018 取基準前）與 `collectCurrentData` 內同步排序；移除載入後 80 ms 的延遲重排（`installConfigSort`）。排序規則 `compareSortText` 不依賴語系（不分大小寫、連續數字以數值比較、其餘依碼位），相等時保持原順序；以 2026-11-24 備份驗證與舊規則排出的順序相同。賽事頁配置選單沿用儲存順序，不變。
- 型號（C）：`normalizeModel` 保留多段型號的所有數字組（`UX-21-01 CUSTOM`）；載入時不再把正規化結果寫入儲存格。**不做隱性資料修復**：已損壞的 `UX-21 -01 CUSTOM` 在載入、顯示、查詢、不相關儲存與修改該配置時都維持原值；正式資料中的 1 筆列為待修復，修復需另行授權。
- 讀值（D）：`getTableData`／`getHistoryData` 以 `readStoredCellText`（文字節點原文＋`<br>` 轉回換行，不 trim）讀儲存值，與儲存格可見、clip、`display:none`、卡片或清單無關；不全域取代 `innerText`（庫存計算、顯示層、確認文字仍用原讀法），編輯中的列仍用 `originalCells`。
- 追加修正（2026-11-24，ChatGPT 核准）：
  - 編輯流程：`editRow` 以 `readStoredCellText` 取原值、另存編輯器控制項初始值；`saveEditRow` 對未修改欄位保留原值，只有改過的欄位套用既有輸入規則；取消完整恢復原值。
  - **零件身分＝類別＋原始名稱精確比對**：`getPersistedRowCells`、`getStockNameFromCell` 改用 `readStoredCellText`，`getTotalParts`／`getUsedParts`／7-2b 零件模型／D1 提示（本體未改）在任何顯示狀態下使用同一個鍵；只差空白的名稱是不同零件，獨立計算。庫存公式與 CX、抽包、一體式、空值規則不變。
  - 選單值為原始名稱、顯示文字以 ␣⇥⍽↵ 標出空白；配置存入選取的原始名稱；拆解／還原的組合鍵保留原值。舊配置不自動修復，無完全相符零件時顯示無對應引用。
  - CRLF／LF 為已知限制：同一資料表因其他列變更而重新儲存時，CRLF 會轉為 LF。
- A-09 有四段因此變更：`getTableData` 段 `383aeb872526af0b → 02f67bb21e597b3e`、`applyDataToTables` 段 `0d4c7a0a11b52e65 → 08c1de72b2266fec`、`editRow`→`rebuildRow` 段 `8be3b0baca010150 → 3ec54b27ec414e19`、`getStockNameFromCell`→`escapeHtml` 段 `bf558aecdc0ad038 → c1230e4d43e39ba2`。其餘受保護段落、`addConfig` 儲存格寫入、`checkStock`、`collection-sync.js`、`data-session-guard.js`、F-04、D-015、D-019、Rules、Schema 不變。

## D-024：Phase 7-4 賽事記錄面板

> 狀態：**已隨 v1.18.0 部署**（2026-11-25；規格 `design/phase7/13-phase7-4-tournament-panel-spec.md`，ChatGPT 前置審查 Q1～Q8 定案、複審 PASS；7-4a `3267d10`、7-4b `696269d`、7-4c `3e00ac2`、release `f86490c`、deployment `8039918758`）。Phase 7-4 結案。

- 沿用核准的 C 大按鈕面板與 integrated-ac 原型，只用於回合記錄；比分板與記錄回合面板固定在比賽詳細最上方，對局清單在下方。不採用整頁儀表板、手機全螢幕比分板、首頁近期賽事工作台（Q6 延後）與即時同步。
- 顯示層只操作既有入口：記錄回合填入既有 `data-round-*` 欄位並呼叫 `addRound`；新增對局用既有欄位屬性呼叫 `addMatch`／`addDirectAdvance`；修改對局由 `editMatch` 呼叫 `openMatchEditPanel` 取得輸入。所有寫入仍經 `submitTournamentOperation`（D-017），不新增交易入口或 `onSnapshot`；`tournament-sync.js` 逐位元組不變。
- 計分、比賽完成判定、名次、資料欄位不變；比分與勝負只呼叫既有 `calculateMatchScore`／`getMatchOutcome`。
- Q1 面板可切換到較早未完成的對局；切換只改顯示，回合草稿依比賽＋對局保留。Q2 達 4 分停用面板快速記錄，比分低於 4 分恢復，`addRound` 不加限制。Q3 只有一個有效陀螺時預選，勝負與方式不預選、不沿用。
- Q4 T16 `editMatch` 有限例外：四次 `prompt()` 改為單一面板；只有輸入取得段落改變（前段草稿合併與衝突選擇、後段確認與 EDIT_MATCH 操作雜湊不變），未改欄位保留原值。T16 `73137bfdbaaf7c12 → 0b152288040815c0`。
- Q7 3on3 重複零件只提示：類別＋原始名稱、CX／抽包／一體式結構、紋章鎖只限戰神與帝王；自填、未選、多義顯示「未檢查」，不顯示通過；不回寫賽事紀錄。
- 賽事端受保護基準：`tests/tournament-protection.test.mjs`（S1～S6、T1～T17、寫入計數 `runTransaction(` 1、`submitTournamentOperation(` 11、`createTournamentOperation(` 10、`setDoc`／`updateDoc`／`deleteDoc`／`onSnapshot` 0、「4B-1」文字）。
- 發布時 `tournament.js?v=` 已改（`20261126-phase74c`），需依 D-017 H2 程序要求關閉所有舊分頁與 PWA。

## D-025：Phase 7-FINAL 最後修正（v1.18.1）

> 狀態：**已隨 v1.18.1 正式部署**（2026-11-25；`97ced93`，Pages deployment `8040915692` success；ChatGPT 核准範圍；驗收 `design/phase7/verification/phase7-final/README.md`）。Phase 7 技術結案，進入日常維護（`docs/MAINTENANCE_BACKLOG.md`）；使用者實機驗收已於 2026-11-25 完成 9/9 PASS（`design/phase7/14-final-acceptance-report.md` §10），Phase 7 完整結案。v1.18.1 發布前備份由使用者明確略過（單次例外）。

- 只修顯示、導覽與確認文字：P2-1 只差空白的名稱以 ␣⇥⍽↵ 標示（零件清單卡、詳細、無對應引用、刪除確認、D1 提示）；P2-2 跨頁快捷入口在資料與寫入 Session 就緒後經既有入口執行一次（不用計時器，登出／換帳號／載入失敗／雜湊改變時丟棄）；P3-1「N 顆陀螺套組」；P3-2 使用者可見名稱統一為「拆解紀錄」；P3-3 回退時原始表格回到所屬區塊；P3-4 手機工具列標籤不換行；P3-5 sheet 與視窗開啟時導覽 inert、刪除原因視窗 Tab 限制；P3-7 3on3 提示註明 B4 第 12 版與比對範圍。
- 受保護區段有限例外：`deleteRow` 確認文字（A-09 `0bc3c60c31499a7c → 5260d10ffd5ebdf3`）；`collection-sync.js` 顯示用表名（整檔 `d427877d1f126014 → 0cda868c6585949c`）。刪除目標、D1 計算、交易、衝突、Session 不變。其餘核准雜湊、賽事端 S1～S6／T1～T17、`tournament-sync.js` 不變。
- 不處理：Rules 內容驗證、賽事文件 owner 欄位、CRLF、損壞型號、F-06、匯入器、F-05／F-08、修改對局未改動仍寫入、管理員 UID 重複（列入維護清單）。
