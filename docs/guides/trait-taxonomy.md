# 特性與特質分類

> 一句話記法：**只有魂印（專屬特性）用單字；通用特性、通用特質、專屬特質、二代特質一律全名。看欄位不看字數：`generalTrait`＝通用特性，`alienTrait`＝通用特質。**

分類一律依「資料欄位」判定，不靠名稱長短、關鍵字或描述內容推定。唯一來源是 `src/battle/traitTaxonomy.ts`（`TRAIT_CATEGORIES` 的 `sourceField` 就是實際欄位路徑，UI 的「特性與特質怎麼分？」直接把欄位攤出來）。

| 分類 | 資料欄位 | 顯示 | 例子 |
|---|---|---|---|
| 專屬特性 | `soulMark` | 紫色、一字、無引號 | 海瑟薇：薇；趙雲：膽 |
| 通用特性 | `trait`、`alienTraits.generalTrait` | 藍色、全名 | 亂舞、會心、瞬殺 |
| 通用特質 | `alienTraits.alienTrait` | 青色、全名；異能身分條件照舊 | 重傷、絕命 |
| 專屬特質 | `alienTraits.exclusiveTrait`、`alienTraits.exclusiveTraits[]` | 琥珀色、全名 | 無序星魂使徒、神明 |
| 二代特質 | `alienTraits.gen2Trait` | 玫紅色、全名 | 無我／戰士、電氣纏繞 |

`generalTrait`是歷史欄位名，實際是通用特性；`alienTrait`才是異能通用特質。兩者不能因英文Trait字樣混用。

顯示與查詢統一使用`effectDefinitionEntries`回傳的`categoryId`，中文`kind`僅供顯示，幻化取得的前綴不影響類別。只在相同類別內去重；跨類同名同文仍分開保留。

專屬特性代表字集中於`exclusiveTraitPresentation.ts`。使用者指定22隻精靈的對照，涵蓋格勞恩斯「煷」、無為龍者拉丁字母「O」、海瑟薇「薇」。既有機制鍵值與原文描述不改，儲存資料只補正`badgeChar`。海瑟薇新定義的魂印名稱與徽章均為薇。

## 核對方式

- `tests/traitTaxonomy.semantic.test.ts`：五類來源、跨類同名、歷史欄位去重、代表字。
- `tests/traitTaxonomy.ui.test.tsx`：五類彩色標籤、實際篩選、單字徽章、完整名稱。
- `scripts/audit_exclusive_trait_labels.ts`：輸出專屬特性對照、完整特質清單、疑似錯放的通用特性名稱；`--check` 在多字徽章／通用特性誤放特質／顯示標籤與分類不符任一非零時回非零結束碼。
- 三者已串成 `npm run test:trait-taxonomy`。

## 文字層級的「通用特性被寫成特質」

稽核只認**明確指名**（`【名稱】`、`「名稱」`、`通用特性：名稱`、`特性：名稱`），避免把「忽略對手50%雙防值」這種動詞用法誤報。沒有引號但字面出現的名稱另列「人工複核」清單，不自動判為違規——描述裡引用通用特性名稱可能只是效果說明，改字前必須先看原文。
