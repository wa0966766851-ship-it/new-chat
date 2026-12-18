# Kit NEEDS 即時清單（5058–5062）

> 自動產生：2026-12-13T10:37:37.248Z；執行 node --import tsx tools/gen_kit_needs.ts。
> 直接載入實際 Kit 模組，包含初始化時由合約過濾器動態追加的項目。
> 這是待核字串清單，不是一條字串等於一條機制。已解決標記不是驗收，空陣列也不代表完整。不得手改本檔。

| 對象 | 全部字串／項目 | 合約過濾 | 源碼標記已解決 | 其他／待分類 |
|---|---:|---:|---:|---:|
| 5058 幻世·海瑟薇 | 6 | 0 | 2 | 4 |
| 5059 夢境之神·赫爾墨斯 | 11 | 0 | 6 | 5 |
| 5060 啟靈元神 | 6 | 0 | 5 | 1 |
| 5061 薇爾詩 | 8 | 0 | 5 | 3 |
| 5062 聖光·莫妮卡 | 0 | 0 | 0 | 0 |

## 5058 幻世·海瑟薇

- **其他／待分類**：幻世套裝（仙冠／仙衣／仙履／仙仗）附加於四個一般技能、依序激活、第五技能排除——battleAttachment 在 773 op 中完全不存在
- **其他／待分類**：套裝各件的 ppFree／ppUnrestricted／specialBadge 切換（Skill 物件級欄位）——無對應 op
- **其他／待分類**：滿血回合快照→額外5次減半＋每次受非真實、第三方傷害逐次套用——缺複合容器
- **源碼標記已解決（尚需證據）**：（已解決）減傷「實際擋下的量」一半轉回血——soulKit special-case 已接 prevented_damage_to_heal（H-085）於 incoming_nontrue
- **其他／待分類**：噩夢：通道傷害目標由對方改為包含自身在內的己方精靈——StatusRegistry 噩夢 mechanics（DAMAGE_TARGET_TRANSFER，random_alive_allies）＋引擎 transfer 已完整，Kit 只要 a(status:噩夢) 即生效；原 NEEDS 文字「敵方 n 位」有誤（原文與 StatusRegistry 皆為己方），一般重定向已可表達
- **源碼標記已解決（尚需證據）**：（已解決）歸魂血光以「原基數」重算百分比——soulKit noop 分支已接 damage_complement_from_last（X-172）

## 5059 夢境之神·赫爾墨斯

- **源碼標記已解決（尚需證據）**：（已解決）pp_changed：上限 1/3 向上取整的同槽恢復已接 maxPpRatio；普通出招扣 PP 已由引擎派發 PP_CHANGED（consumedNotified 防止攜帶效果重播），場下持有者與雙方事件派發均已驗證
- **源碼標記已解決（尚需證據）**：（已解決）settlement_percent_damage：PP 回響三句已齊——heal(1/3)＋dmg_equal(百分比) 造成等量傷害、pp_restore_from_event 回同槽 1/3、timed(once, opp_skill) 附加 150 點遠古.超能技能傷害
- **源碼標記已解決（尚需證據）**：（已解決）six_stat_ratio_floor：六項能力值總和 50%/30% 分攤、逐項下限 1、排除命中/閃避——已用通用 op stat_ratio_share（A-059）接入 soulKit 兩條
- **源碼標記已解決（尚需證據）**：（已解決）two_dimensional_status_count：界主餘暉按（精靈,異常）二維分別紀錄計數——已在 soulKit 的 before_status 條目接 tagged_count_snapshot（S-073），寫 hermes_aura_count:<battleId>|驚醒
- **其他／待分類**：huge_damage_multiplier：巨額傷害倍增採有限數值表示（屬引擎數值表示，無 op）
- **源碼標記已解決（尚需證據）**：（已解決）status_duration_compare：雙方異常回合數比較與削場下精靈當前體力上限 1%——已用通用 op status_turns_compare_reduce_bench（X-177）接入 before_status
- **源碼標記已解決（尚需證據）**：（已解決）fifth_rebirth_expel：神殞.無終奇談 致死重生回收已用 fatal_rebirth_recycle（X-173）接入 self_fatal 時點（消耗雙方第五PP＋重置HP/PP＋rebirth標記＋鏈尾驅逐）
- **其他／待分類**：fifth_pp_lock_revive：神殞.碎夢無疆 第五技能PP鎖定至下場、低血秒殺/未被擊敗附加幻滅（幻滅死亡印記與 PP 鎖無通用 op）
- **其他／待分類**：priority_ignore_success：無視技能傷害減免的「無視成功」判定——既有 ignore_success 僅攻擊免疫/傷害限制兩類；H10 條目在 entrance 時點，引擎的「無視成功」旗標（對手確實有減免被無視）於傷害管線才寫入，時點不符；免改引擎的「無視查詢成立」語意不適合此處，如實列為引擎旗標另案（詳 kit_only 剩餘缺口評估 B2）
- **其他／待分類**：opp_fifth_selected ：若當回合對手選擇第五技能則當回合無法行動（skill_fifth 條件無 side 欄位，只能查自身）
- **其他／待分類**：nightmare_target_transfer：噩夢「造成傷害目標改為己方」——StatusRegistry 噩夢 mechanics（DAMAGE_TARGET_TRANSFER）＋引擎 damageTargeting/contextBuilders transfer 已完整，Kit 只要 a(status:噩夢) 即生效；本 NEEDS 僅保留給「Kit 想讀取被轉移那一跳的衍生收據」的進階情境（需引擎派發新事件，見 B 類評估），一般重定向已可表達

## 5060 啟靈元神

- **源碼標記已解決（尚需證據）**：（已解決）神秘結界：X-183／X-186 隨機放逐存活場下精靈並附印記，回合末解除；雙側正式引擎測試通過
- **源碼標記已解決（尚需證據）**：（已解決）神印汲取：X-184／X-185 來源綁定、最大體力分層、同槽PP與在場才回復；雙側正式引擎測試通過
- **源碼標記已解決（尚需證據）**：（已解決）神印層數直接由正式持有者印記記錄；舊全局神印與結界停用
- **源碼標記已解決（尚需證據）**：（已解決）神照：己方登場事件由 team_entrance + shield.fromOwner 讀來源最大體力；舊全局對 Kit 路由禁用
- **源碼標記已解決（尚需證據）**：（已解決）神啟：受到非真實、第三方傷害 ×½^(1+n)（n=在場神印數）——已用通用 op mark_count_reduce_exponential（X-175）接入 incoming_nontrue 時點
- **其他／待分類**：第五技能重生／驅逐時點——通用 op fatal_rebirth_recycle（X-173）已封裝消耗雙方第五 PP＋重置 HP/PP＋rebirth 標記＋鏈尾驅逐；PP 鎖／秒殺／幻滅死亡印記仍待核，不得恢復專屬 handler

## 5061 薇爾詩

- **源碼標記已解決（尚需證據）**：（已解決）孤立 A 型由通用 soulMark.isolation 調用；兩側、場上場下、死亡解除驗證通過
- **源碼標記已解決（尚需證據）**：（已解決）背包位置判定與存活/死亡分支——已新增 roster_relation condition（Q-115）並把 soulKit 位置效果包上 adjacent/separated/first/last × alive/dead 條件
- **源碼標記已解決（尚需證據）**：（已解決）黃金萬象：X-178／X-179 首次陣亡發放持有者印記，來源能力快照、登場消耗、末位重生已正式測試；清除成功免疫分支待擴充測試
- **源碼標記已解決（尚需證據）**：（已解決）技能傷害上限 260/250 且無視限制時改減半——已用通用 op damage_cap_with_fallback（D-157）在受傷前判定 bypass 後轉減半
- **源碼標記已解決（尚需證據）**：（已解決）溢出量 26% 真實傷害——溢出量指恢復 1/3 體力時超出上限的部分；已用通用 op heal_overflow_damage（X-174）接入「heal→溢出轉真傷」
- **其他／待分類**：後手先制-3 等條件仍待核；全隊已損失體力 1%/13% 已接 self_team_hp_lost，首位死亡旗標已驗證
- **其他／待分類**：攜帶技能四項公式查詢已接並通過單元；仍須真實事件與附加技能傷害本系加成端到端測試
- **其他／待分類**：（誤植，已澄清）「隨機精靈所有技能 PP 上限-1」屬 5060 啟靈元神神遊·眾生歸渺（qilingText.ts:47），由 QILING Kits 的 pp_max_offset_selected 處理；本精靈 5061 無此效果（性別判定亦屬 5060，gender Q-112 已通用）

## 5062 聖光·莫妮卡

無登記項目；仍需逐句驗收。
