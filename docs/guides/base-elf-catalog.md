# 底層邏輯精靈（原始內建基底）

> 2026-12-04：圖鑑「精靈圖鑑」分頁底部新增「原始內建基底」區塊，預設收合、唯讀。

## 它是什麼

「底層邏輯精靈」指的是 `src/data/defaultElfSeedsSource.ts` 的 `SEED_ELVES` — 內建精靈的**原始基底資料**，在下列處理之前：

1. 玩家覆寫（自訂精靈、技能／魂印修正）
2. 刪除與隱藏清單（`elfCatalog.ts` 的 hidden set）
3. 封裝／玩家存檔校正（`defaultElfSeeds.packed.json` → `DEFAULT_ELVES`）

它不是畫面名冊。玩家看到的名冊是 `DEFAULT_ELVES`（基底經封裝、覆寫與校正後的可出戰精靈）。

## 為什麼存在

- **預設值來源**：新精靈與重設時的基礎資料。
- **舊存檔校正**：舊存檔缺欄位時，用基底補回技能／魂印／種族值。
- **新精靈種子**：`NEW_ELF_SEEDS` 之外的內建精靈都從這裡產生。

## 如何查看

圖鑑 → 精靈圖鑑 → 展開「原始內建基底（N）・唯讀，非可出戰名冊」。每筆顯示 id、名稱、系別、技能名稱、魂印有無與種族值總和。

`baseElfCatalog()` 只回傳展示投影：

- `key` 用 `base:` 前綴，避免與 `allElves` 的 id 衝突。
- `source: 'builtin'` 標記來源。
- 不回寫基底、不進戰鬥、不進存檔、不套用 hidden 清單。

## 與其他資料的區別

| 名稱 | 來源 | 用途 |
|---|---|---|
| 底層邏輯精靈（基底） | `SEED_ELVES` | 原始內建資料、預設值與校正來源 |
| 可出戰名冊 | `DEFAULT_ELVES` | 玩家實際看到的精靈清單 |
| 新精靈 | `NEW_ELF_SEEDS` | 額外註冊的新精靈（海瑟薇、赫爾墨斯等） |
| 玩家自訂 | localStorage | 玩家建立／修改的精靈 |

## 驗證

`tests/baseElfCatalog.semantic.test.ts`：唯讀投影、`base:` 前綴隔離、不回寫、圖鑑唯讀入口。已串成 `npm run test:base-elf`。
