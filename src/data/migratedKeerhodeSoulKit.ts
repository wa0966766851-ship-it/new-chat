// 5013 柯爾霍德 魂印「凕」Kit（DSH 20261017 第八批 legacyWrapped 拆解）。
// 舊 handler：keerhode/registry.ts handleKeerhodeSoulMark 整份移除（規則3.3）。
// 重要修正：舊 handler 混入 5012「冰」段落（寂殺計層/肅霜/反噬——歷史複製遺留）；Kit 僅表達凕原文
// 七子句，不帶 5012 行為（遷移＝行為對齊原文）。
// ⚠️ 2026-11-02 待補（缺專用 op，暫不實作）：
//   霜寒幽光 ②「持有者在場時吸取己方隨機1個不在場精靈所有技能1點PP值，柯爾霍德在場時恢復至柯爾霍德相同位置」
//   霜寒幽光 ④「下場後將霜寒幽光減半附加給下隻出戰精靈」
//   霜寒幽光 ⑤「同時令該精靈在場前n回合無法主動切換精靈（n=霜寒幽光值/50）」
//   ⑥ 上限 200 已補（maxCount:200）。
//   ① 減半 m 次已補（keldSoul.damage_reduce_by_resource）。
// 通用件：incoming_reduction_branch{thresholdBase}（動態閾值：當前體力⅓）／
//   damage_reduce_by_resource（霜寒幽光閾值減半）／resource_mark_add{ratio}／drain{event_damage}。
import type { KitEntry } from '../effects/effectSystem.schema';
import { action as a } from './reviewedSequenceSkillKits';

const c = (id: string, p: any, label?: string) => ({ c: id, p, label: label || id });
const entry = (node: KitEntry['node'], trig: string, raw: string, body: any[], order: number): KitEntry => ({
  codeId: 'effect_sequence', source: 'soulmark', role: 'innate', node, order, customText: raw,
  params: { clause: { raw, trig, parsed: true, body } },
});

const raw = '自身每次受到不小於自身當前體力⅓的非真實、第三方傷害時：\n> 本次受到傷害減少60%\n> 附加對手等同於減少傷害值的霜寒幽光\n自身每次受到小於自身當前體力⅓的非真實、第三方傷害時：\n> 汲取對手傷害值60%的體力\n在場敵我雙方任一方受到真實傷害時：\n> 為自身附加1道未暝之夜\n> 令自身當回合受到致死傷害（含致死真實傷害）時強制存活並保留1點體力，直到當回合結束每次受到致死傷害皆保留1點體力\n> 若回合開始時自身當前體力不高於最大體力½或對手無法主動切換精靈時則取消需受到真實傷害觸發條件\n回合結束時若自身當前體力不低於最大體力⅓：\n> 解除自身所有異常狀態\n> 下2回合自身免疫並反彈所有異常\n> 反彈成功時將當回合對手所處的異常狀態轉化為冰封\n> 解除異常狀態成功則對手下2回合所有技能附加效果失效\n未暝之夜：\n> 持有者無視對手能力上升狀態且所有技能先制+1\n> 造成攻擊傷害提升150%且造成攻擊傷害時吸取對手等同於傷害值100%的體力\n> 若道數大於1道時則上述無視對手能力上升狀態效果改為每有1道將對手視為至少處於1級全屬性能力下降狀態並在自身技能效果判定時將對手視為處於全屬性能力下降狀態\n> 最高6道，下場後保留\n霜寒幽光：\n> 固傷、百分比傷害若超過霜寒幽光值10%時減半\n> 持有者在場吸取隨機不在場精靈技能PP\n> 下場附加給下隻出戰精靈並限制切換';

export const MIGRATED_KEERHODE_SOUL_KIT = {
  kind: 'soul' as const,
  elfIds: ['5013'],
  name: '凕',
  description: raw,
  kit: [
    // 未暝之夜大於1道：每道將對手視為至少處於1級全屬性能力下降，並於自身效果判定時視對手處於全屬性能力下降（最高6道）
    entry('battle_start', 'battle_start', '未暝之夜：若道數大於1道時則每有1道將對手視為至少處於1級全屬性能力下降狀態並在自身技能效果判定時將對手視為處於全屬性能力下降狀態', [
      { acts: [a('resource_query_rule', { id: 'dark_night', min: 2, ignorePpLimit: false, selfDownAsUp: false, oppUpAsDown: false, oppDownFloorPerStack: 1 })] },
      // 2026-11-21：未暝之夜（1道起）持有者無視對手能力上升——雙方互算傷害與出手順序都把對手提升視為0（不只自身出手當次）。
      { acts: [a('resource_query_rule', { id: 'dark_night', min: 1, ignorePpLimit: false, selfDownAsUp: false, oppUpAsDown: false, ignoreOppUp: true })] },
    ], 0),
    // A. 受非真實傷害分流：≥當前體力⅓→減60%＋對手+等同減少量霜寒幽光；<⅓→汲取事件傷害值60%
    entry('before_damage', 'incoming', '受到不小於當前體力⅓的非真實、第三方傷害：減60%＋附加等同減少量的霜寒幽光；小於⅓：汲取對手傷害值60%', [
      { acts: [a('incoming_reduction_branch', {
        ratio: 0.6, thresholdBase: 'currentHpThird', compareBase: 'raw_damage',
        bodyHigh: [
          { acts: [a('resource_mark_add', { id: 'frost_glow', name: '霜寒幽光', displayChar: '霜', unit: '點', side: 'opp', scope: 'elf', persistsOffField: true, ratio: 1, maxCount: 200, description: '霜寒幽光：\n>持有者造成對方固定／百分比傷害超過霜寒幽光點數10%時則減半m次(m=本次造成固定傷害、百分比傷害/霜寒幽光值10%)\n>持有者在場時吸取己方隨機1個不在場精靈所有技能1點PP值\n>>柯爾霍德在場時恢復至柯爾霍德相同位置\n>下場後將霜寒幽光減半附加給下隻出戰精靈\n>>同時令該精靈在場前n回合無法主動切換精靈(n=霜寒幽光值/50)\n>霜寒幽光上限200點' })] },
        ],
        bodyLow: [
          { acts: [a('drain', { basis: 'event_damage', ratio: 0.6, true: false })] },
        ],
      })] },
    ], 0),
    // B. 霜寒幽光讀取端：固/百分傷超過資源10%→減半 m 次（m=本次傷害/資源10%，實作見 keldSoul.damage_reduce_by_resource）
    entry('before_damage', 'incoming', '霜寒幽光：受到固定／百分比傷害超過資源值10%時則減半m次', [
      { acts: [a('damage_reduce_by_resource', { id: 'frost_glow', thresholdRatio: 0.1, multiplier: 0.5 })] },
    ], 1),
    // B2. 霜寒幽光 ②③：持有者在場時吸取己方隨機1個不在場精靈所有技能1點PP值；柯爾霍德在場時恢復至相同位置
    entry('round_start', 'round_start', '霜寒幽光：持有者在場時吸取己方隨機1個不在場精靈所有技能1點PP值，柯爾霍德在場時恢復至柯爾霍德相同位置', [
      { cond: [c('mark_count', { side: 'opp', id: 'frost_glow', op: '不小於', amount: 1 }, '對手持有霜寒幽光')], acts: [
        a('bench_pp_drain_random', { side: 'opp', restoreToHolder: true }),
      ] },
    ], 2),
    // C. 在場任一方受真傷→+1未暝之夜（資源印記；最高6道，下場後保留）
    // 2026-11-13：原本只聽自身受真傷，對手受真傷不會觸發；且「當回合首次死亡存活」被誤做成只要持有未暝之夜就每回合有效。
    entry('on_damaged', 'damaged_true', '在場敵我雙方任一方受到真實傷害：為自身附加1道未暝之夜，令自身當回合受到致死傷害（含致死真實傷害）時強制存活並保留1點體力，直到當回合結束每次受到致死傷害皆保留1點體力', [
      { acts: [a('resource_mark_add', { id: 'dark_night', name: '未暝之夜', displayChar: '夜', unit: '道', side: 'self', scope: 'elf', persistsOffField: true, maxCount: 6, amount: 1, description: '持有者無視對手能力上升狀態且所有技能先制+1，造成攻擊傷害提升150%且造成攻擊傷害時吸取對手等同於傷害值100%的體力；若道數大於1道時則上述無視對手能力上升狀態效果改為每有1道將對手視為至少處於1級全屬性能力下降狀態並在自身技能效果判定時將對手視為處於全屬性能力下降狀態，最高6道，下場後保留' }), a('flag_set', { key: 'keerhodeNightGuard', value: true, thisRound: true })] },
    ], 2),
    entry('on_opponent_damaged', 'opp_damaged_true', '在場敵我雙方任一方受到真實傷害：為自身附加1道未暝之夜，令自身當回合受到致死傷害（含致死真實傷害）時強制存活並保留1點體力，直到當回合結束每次受到致死傷害皆保留1點體力', [
      { acts: [a('resource_mark_add', { id: 'dark_night', name: '未暝之夜', displayChar: '夜', unit: '道', side: 'self', scope: 'elf', persistsOffField: true, maxCount: 6, amount: 1, description: '持有者無視對手能力上升狀態且所有技能先制+1，造成攻擊傷害提升150%且造成攻擊傷害時吸取對手等同於傷害值100%的體力；若道數大於1道時則上述無視對手能力上升狀態效果改為每有1道將對手視為至少處於1級全屬性能力下降狀態並在自身技能效果判定時將對手視為處於全屬性能力下降狀態，最高6道，下場後保留' }), a('flag_set', { key: 'keerhodeNightGuard', value: true, thisRound: true })] },
    ], 2),
    // D. 當回合受到致死傷害→強制存活1點；受到致死真實傷害本身也算觸發（2026-11-21 使用者統一規則）。
    //    觸發後直到當回合結束每次致死都保留1點，由引擎共用「致死保留窗口」處理（battle/fatalHold.ts）。
    entry('self_fatal', 'fatal', '未暝之夜：當回合受到致死傷害（含致死真實傷害）時強制存活並保留1點體力，直到當回合結束每次受到致死傷害皆保留1點體力', [
      { cond: [c('player_state', { key: 'keerhodeNightGuard', equals: true, thisRound: true }, '本回合已觸發真實傷害條件')], acts: [
        a('once_per_round', { key: 'keerhode_ming_first_death', body: [{ acts: [a('survive', {})] }] }),
      ] },
      { cond: [c('event_damage_type', { type: '真實' }, '本次為致死真實傷害')], acts: [
        a('once_per_round', { key: 'keerhode_ming_first_death', body: [{ acts: [a('survive', {})] }] }),
      ] },
    ], 3),
    // E. 回合開始：血≤½→直接+1未暝之夜（取消「需受真傷」限制；對手鎖切換分支由 cond 組合表達）
    entry('round_start', 'round_start', '回合開始時體力不高於½或對手無法主動切換精靈：取消需受真實傷害的觸發條件', [
      { cond: [c('hp_ratio', { side: 'self', op: '不高於', ratio: 0.5 }, '體力不高於½')], acts: [
        a('resource_mark_add', { id: 'dark_night', name: '未暝之夜', displayChar: '夜', unit: '道', side: 'self', scope: 'elf', persistsOffField: true, maxCount: 6, amount: 1, description: '持有者無視對手能力上升狀態且所有技能先制+1，造成攻擊傷害提升150%且造成攻擊傷害時吸取對手等同於傷害值100%的體力；若道數大於1道時則上述無視對手能力上升狀態效果改為每有1道將對手視為至少處於1級全屬性能力下降狀態並在自身技能效果判定時將對手視為處於全屬性能力下降狀態，最高6道，下場後保留' }),
        a('flag_set', { key: 'keerhodeNightGuard', value: true, thisRound: true }),
      ] },
      { cond: [c('hp_ratio', { side: 'self', op: '高於', ratio: 0.5 }, '體力高於½'), c('switch_blocked', { side: 'opp' }, '對手無法主動切換精靈')], acts: [
        a('resource_mark_add', { id: 'dark_night', name: '未暝之夜', displayChar: '夜', unit: '道', side: 'self', scope: 'elf', persistsOffField: true, maxCount: 6, amount: 1, description: '持有者無視對手能力上升狀態且所有技能先制+1，造成攻擊傷害提升150%且造成攻擊傷害時吸取對手等同於傷害值100%的體力；若道數大於1道時則上述無視對手能力上升狀態效果改為每有1道將對手視為至少處於1級全屬性能力下降狀態並在自身技能效果判定時將對手視為處於全屬性能力下降狀態，最高6道，下場後保留' }),
        a('flag_set', { key: 'keerhodeNightGuard', value: true, thisRound: true }),
      ] },
    ], 4),
    // F. 未暝之夜屬性：無視提升＋吸血100%（使用時寫行動鍵＝常駐等效）
    entry('on_skill_use', 'use', '未暝之夜：無視對手能力上升狀態（1道時）；造成攻擊傷害時吸取等同於傷害值100%的體力', [
      { cond: [c('mark_count', { side: 'self', id: 'dark_night', op: '不小於', amount: 1 }, '擁有未暝之夜')], acts: [
        a('vampire', { ratio: 1, kind: '攻擊' }),
      ] },
      // 大於1道時「無視對手能力上升」改為視對手處於全屬性下降（該分支尚無讀取端，見完成紀錄）
      { cond: [c('mark_count', { side: 'self', id: 'dark_night', op: '不大於', amount: 1 }, '未暝之夜不大於1道'), c('mark_count', { side: 'self', id: 'dark_night', op: '不小於', amount: 1 }, '擁有未暝之夜')], acts: [
        a('ignore', { what: '能力提升' }),
      ] },
    ], 5),
    // F2. 未暝之夜：技能先制+1——prio_bonus 事中查詢（prio_next 事中寫入不生效；子代理A 發現，DSH 20261018 修正）。
    entry('modify_priority', 'modify_priority', '未暝之夜：技能先制+1', [
      { cond: [c('mark_count', { side: 'self', id: 'dark_night', op: '不小於', amount: 1 }, '擁有未暝之夜')], acts: [
        a('prio_bonus', { v: 1 }),
      ] },
    ], 5),
    // G. 造成傷害+150%（modify_power）
    // 2026-11-21：原本掛在威力節點（outgoing_power），dmg_mod 讀不到傷害計算，增傷從未生效；改到造成攻擊傷害前。
    entry('before_damage', 'outgoing_attack', '未暝之夜：造成攻擊傷害提升150%', [
      { cond: [c('mark_count', { side: 'self', id: 'dark_night', op: '不小於', amount: 1 }, '擁有未暝之夜')], acts: [
        a('dmg_mod', { dir: 'out', kind: '攻擊', boost: 1.5 }),
      ] },
    ], 6),
    // H. 霜寒幽光 ④⑤：持有者下場時減半附加給下隻出戰精靈，並令該精靈前 n 回合無法主動切換（n=值/50）
    // 註：OPPONENT_SWITCH 在換人流程最後派發，此時對手新精靈已登場，
    //     所以「讀舊值 → 減半 → 寫回新持有者 → 鎖切換」可以在同一節點完成。
    entry('opponent_switch_out', 'opponent_switch_out', '霜寒幽光：持有者下場後將霜寒幽光減半附加給下隻出戰精靈，同時令該精靈在場前n回合無法主動切換精靈(n=霜寒幽光值/50)', [
      { cond: [c('mark_count', { side: 'opp', id: 'frost_glow', op: '不小於', amount: 1 }, '對手持有霜寒幽光')], acts: [
        a('transfer_and_reapply_resource', { id: 'frost_glow', ratio: 0.5, divisor: 50, side: 'opp' }),
      ] },
    ], 7),
    // I. 回合結束血≥⅓：解除自身所有異常；成功→下2回合免疫反彈＋對手附加失效2回合
    entry('round_end', 'round_end', '回合結束體力不低於⅓：解除自身所有異常；成功→下2回合免疫並反彈＋對手附加效果失效2回合', [
      { cond: [c('hp_ratio', { side: 'self', op: '不低於', ratio: 1 / 3 }, '體力不低於⅓')], acts: [
        a('cure_status', { side: 'self', cls: '' }),
      ] },
      { chain: 'success', acts: [
        a('immune_status_turns', { turns: 2, reflect: true, cls: '' }),
        a('add_invalid_turns', { kind: 'all', turns: 2, next: true }),
      ] },
    ], 8),
  ],
};
