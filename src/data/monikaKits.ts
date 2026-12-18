import type { KitEntry } from '../effects/effectSystem.schema';
import type { ReviewedSequenceSkill } from './reviewedSequenceSkillKits';
import { action as a, property } from './reviewedSequenceSkillKits';
import { MONIKA_SOUL_TEXT, MONIKA_SKILL_TEXT, MONIKA_BLESSING_TEXT, MONIKA_WARD_TEXT } from './monikaText';

/**
 * 聖光·莫妮卡（5062）積木化實裝。
 *
 * 原文：`elf_source_files/elf_files/聖光·莫妮卡.txt`；文字一律由 `monikaText.ts` 提供（單一來源，
 * 顯示原文與 clause.raw 不會各存一份而漂移）。每一條 KitEntry 的 customText／clause.raw 都是
 * 原文逐字的一行（魂印保留 `>` 階層前綴；技能原文沒有 ■／🎯／◇ 前綴，因此 raw 也不加，
 * 角色只寫在 role 欄位）。
 *
 * 找不到對應 op 的行**不做近似**：效果留在 description、不加 KitEntry，並登記在
 * MONIKA_NEEDS_NEW_BLOCKS（本檔純資料，不參與戰鬥結算）。
 *
 * 成敗鏈（`chain`）只讀「同一子句內上一句」的結果，因此母句把要判定的動作放在**最後一句**，
 * 下階句子才能讀到正確的成敗；同一句多個動作是 OR，不能拿來當成敗依據。
 *
 * 兩個印記：
 * - 自然祝福（官方 sign 7）：`mark_program`，每層 +1 先制、受到攻擊技能傷害減少 4%、
 *   回合結束恢復持有者最大體力 4%×層數階乘；`下場後若不為5層則消失`＝persistsOffField:false。
 * - 瓊華之庇（官方 sign 156）：`mark_program`，最多 3 層、下場保留、受到攻擊傷害減少 4%／層。
 * 兩者的 name 必須逐字等於官方 sign 名稱，圖示才接得到（battle/effectIcons.ts 的 SIGN_ICON_IDS）。
 */

const nodes: Record<string, string> = {
  use: 'on_skill_use', self_skill: 'on_skill_use', self_attack: 'on_skill_use',
  outgoing_power: 'modify_power',
  after_hit: 'on_hit', kill: 'on_kill',
  battle_start: 'battle_start', entrance: 'on_entered',
  round_start: 'round_start', round_end: 'round_end', phase_end: 'battle_phase_end',
  opp_used_attack: 'on_opponent_skill_use',
};
const c = (name: string, p: any, label?: string) => ({ c: name, p, label: label ?? name });
const act = (...acts: any[]) => ({ acts });
type Role = 'innate' | 'attached' | 'carried';
const entry = (raw: string, trig: string, body: any[], order: number, opts: { soul?: boolean; role?: Role } = {}): KitEntry => ({
  codeId: 'effect_sequence',
  node: nodes[trig] as any,
  source: opts.soul ? 'soulmark' : 'skill',
  role: opts.role ?? (opts.soul ? 'innate' : 'attached'),
  order,
  customText: raw,
  params: { clause: { raw, marker: opts.soul ? '>' : opts.role === 'innate' ? '■' : '🎯', trig, parsed: true, body } },
});

const BLESSING_ID = 'monika_blessing';
const WARD_ID = 'monika_ward';

/**
 * 「每有1層效果則觸發上述效果時觸發的數值倍率逐層乘以當前層數並保留結果（結算倍率n=m!）」：
 * m=2→2、3→6、4→24、5→120，用四條整數倍率相乘得到同一個階乘結果，
 * 不靠四捨五入或分段近似（actionMarkScale 的 factor 必須是 1–16 整數）。
 */
const FACTORIAL_SCALE = [
  { when: [{ side: 'self' as const, id: BLESSING_ID, min: 2 }], factor: 2 },
  { when: [{ side: 'self' as const, id: BLESSING_ID, min: 3 }], factor: 3 },
  { when: [{ side: 'self' as const, id: BLESSING_ID, min: 4 }], factor: 4 },
  { when: [{ side: 'self' as const, id: BLESSING_ID, min: 5 }], factor: 5 },
];

/** 自然祝福：持有者自帶完整程式（免疫、減傷、先制、回合末恢復）；不回頭查施放者。 */
const BLESSING = {
  id: BLESSING_ID, name: '自然祝福', displayChar: '祝', unit: '層',
  side: 'self', mode: 'add', count: 1, maxCount: 5, scope: 'elf', persistsOffField: false,
  lockAtMax: true, teamScopeAtMax: true, persistsAtMax: true, bestTypeAtMax: true,
  description: MONIKA_BLESSING_TEXT,
  // 原文階乘倍率同樣套用在先制（每層 +1 × m!）。
  priorityBonus: 1, priorityPerStack: true, priorityFactorial: true,
  // 原文「每有1層效果則觸發的數值倍率逐層乘以當前層數（n=m!）」套用到減傷；cap 由引擎維持在 100%。
  incomingDamageReduction: { kind: '攻擊', ratio: 0.04, perStack: true, scaleByFactorial: true },
  rules: [
    { raw: '>持有者免疫並反彈每次受到的異常狀態', trig: 'before_status', parsed: true,
      body: [act(a('status_guard', { cls: '' }))] },
    { raw: '>持有者回合結束時恢復持有者最大體力4%', trig: 'round_end', parsed: true,
      body: [act(a('heal', { side: 'self', ratio: 0.04, scaleByMarks: FACTORIAL_SCALE }))] },
  ],
};

/**
 * 瓊華之庇：綁持有者、最多 3 層、下場保留；減傷逐層生效。
 * 原文只允許附加給「己方上隻在場精靈」（場下隊友），現行 `mark_program`／`resource_mark_add`
 * 一律落在 liveElf(side) 的在場者，因此**本輪沒有把它接進任何 KitEntry**（見
 * MONIKA_NEEDS_NEW_BLOCKS 的 mark_add_to_previous_ally）；定義已按原文備妥，
 * 接上「指定場下持有者」的附加入口後可直接使用。
 */
export const MONIKA_WARD_MARK = {
  id: WARD_ID, name: '瓊華之庇', displayChar: '庇', unit: '道',
  side: 'self', mode: 'add', count: 1, maxCount: 3, scope: 'elf', persistsOffField: true,
  description: MONIKA_WARD_TEXT,
  ppClearFloor: 1,
  ppClearFollowup: true,
  incomingDamageReduction: { kind: '攻擊', ratio: 0.04, perStack: true },
  rules: [
    {
      raw: '>>造成的攻擊傷害額外提升8%',
      trig: 'outgoing_attack',
      parsed: true,
      body: [act(a('dmg_mod', { dir: 'out', kind: '攻擊', boost: 0.08, per: 'self_nonfull_pp_skills' }))],
    },
  ],
};

/** 「附加 3 層」＝一次寫入 3 層（mode:'set'），不是連續觸發三次 1 層。 */
const blessing3 = { ...BLESSING, mode: 'set' as const, count: 4 };
const blessing1 = { ...BLESSING, mode: 'add' as const, count: 1 };
const blessingBelow = (amount: number) => c('mark_count', { side: 'self', id: BLESSING_ID, op: '低於', amount });

const soulKit: KitEntry[] = [
  entry('>自身獲得4層自然祝福', 'entrance', [act(a('mark_program', blessing3))], 0, { soul: true }),
  // 自然祝福「免疫並反彈異常」：用 immune_status_turns(reflect) 裝 reflectionTimer，
  // 這是柯爾霍德等既有精靈的組合做法；常駐以 999 回合（引擎 unlimited 哨兵）表示。
  // 這是「自然祝福」印記定義內的常駐效果，必須持有自然祝福才生效；
  // 每次登場先結算取得 3 層（上一條），因此此處以 mark_count 條件守住「有祝福」才安裝。
  entry('>持有者免疫並反彈每次受到的異常狀態', 'entrance', [{
    cond: [c('mark_count', { side: 'self', id: BLESSING_ID, op: '不小於', amount: 1 })],
    acts: [a('immune_status_turns', { turns: 999, reflect: true, cls: '' })],
  }], 0, { soul: true }),
  // 「持有者令對手每次使用的所有非同系攻擊技能無效」：常駐（tickAt:'never'，非回合類效果，不可被消除）。
  // 「同系」＝技能屬性與持有者屬性完整相等（順序無關，battleTypeKey 已正規化），不是部分交集。
  entry('>持有者令對手每次使用的所有非同系攻擊技能無效', 'entrance', [{
    cond: [c('mark_count', { side: 'self', id: BLESSING_ID, op: '不小於', amount: 1 })],
    acts: [a('typed_skill_invalid_passive', { kind: '攻擊' })],
  }], 0, { soul: true }),
  // 出戰 PP 消耗與「上隻在場精靈」的回復／瓊華之庇：
  // - 自身消耗對應位置技能的 PP（這裡按全部槽歸零）
  // - 恢復上隻在場精靈所有 PP 不為滿的技能至滿（pp_restore_previous_ally，指定場下持有者）
  // - 觸發成功（確實找到上隻在場精靈且有 PP 被恢復）則對該精靈附加 1 道瓊華之庇
  entry('>自身消耗對應位置技能的全部PP值', 'entrance', [
    act(a('pp_op', { side: 'self', mode: 'zero' }), a('pp_restore_previous_ally', {}),
      a('mark_add_to_previous_ally', {
        id: WARD_ID, name: '瓊華之庇', displayChar: '庇', count: 1, maxCount: 3, unit: '道',
        ppClearFloor: 1, ppClearFollowup: true, rules: MONIKA_WARD_MARK.rules,
      })),
  ], 1, { soul: true }),
  // 「自身擁有自然祝福時／選擇使用技能不受PP值限制」改由 monika.ts 種子層 resourceQueryRules
  // （id:monika_blessing, min:1, ignorePpLimit）條件式生效：沒有自然祝福就不豁免，符合原文母句條件。
  // 「觸發成功」＝選招時確實持有自然祝福（豁免已於登場安裝），故每次使用技能記一次，
  // 於當回合結束時扣 1 層；「若自然祝福為5層則取消需消耗自然祝福的觸發條件」→ 低於 5 才扣。
  entry('>>>選擇使用技能不受PP值限制且觸發成功後當回合結束時消耗1層自然祝福', 'self_skill', [{
    cond: [blessingBelow(5)],
    acts: [a('timed', { turns: 1, from: 'now', trig: 'round_end',
      body: [act(a('resource_mark_subtract', { id: BLESSING_ID, side: 'self', scope: 'elf', amount: 1 }))] })],
  }], 3, { soul: true }),
  // 5 層時「取消需消耗自然祝福的觸發條件」→ 只有消耗那一句加 mark_count<5；沉默本身照樣觸發。
  entry('>>>回合結束時若對手當回合未選擇技能則消耗1層自然祝福並令對手沉默3回合', 'round_end', [
    { cond: [c('mark_count', { side: 'self', id: BLESSING_ID, op: '不小於', amount: 1 }), c('opp_used_skill', { neg: true })],
      acts: [a('status', { side: 'opp', status: '沉默', turns: 3, extraTurnsIfMark: { side: 'self', id: BLESSING_ID, min: 5, bonus: 5 }, chance: 100 })],
      elseActs: [a('noop', {})] },
    { cond: [c('mark_count', { side: 'self', id: BLESSING_ID, op: '不小於', amount: 1 }), c('opp_used_skill', { neg: true }), blessingBelow(5)],
      chain: 'success',
      acts: [a('resource_mark_subtract', { id: BLESSING_ID, side: 'self', scope: 'elf', amount: 1 })] },
  ], 4, { soul: true }),
  entry('>>>>若未觸發上述沉默效果則2回合內自身將對手及對方上隻在場精靈中對自身最有利的一種最優系別作為對手系別計算克制係數', 'round_end', [{
    cond: [c('mark_count', { side: 'self', id: BLESSING_ID, op: '不小於', amount: 1 })],
    chain: 'fail',
    acts: [a('target_best_opp_prev_turns', { turns: 2, extraTurnsIfMark: { side: 'self', id: BLESSING_ID, min: 5, bonus: 5 } })],
  }], 5, { soul: true }),
  entry('>>回合結束時若自身當回合未使用技能且雙方在場精靈PP值均為滿則附加自身1層自然祝福', 'round_end', [{
    cond: [c('unacted', {}), c('skill_pp_all', { side: 'self' }), c('skill_pp_all', { side: 'opp' })],
    acts: [a('mark_program', blessing1)],
  }], 6, { soul: true }),
  entry('>>則依序令對手100%空定、睡眠並消除對手能力提升狀態', 'round_start', [
    { cond: [c('stage', { side: 'opp', kind: 'up' })], acts: [a('status_seq', { side: 'opp', list: ['空定', '睡眠'], chance: 100, turns: 3 })] },
    { cond: [c('stage', { side: 'opp', kind: 'up' })], acts: [a('stat_clear', { side: 'opp', kind: 'up' })] },
  ], 7, { soul: true }),
  entry('>>>消除成功則3回合內令對手使用的屬性技能無效', 'round_start', [{
    cond: [c('stage', { side: 'opp', kind: 'up' })],
    chain: 'success', acts: [a('invalid_turns', { kind: '屬性', turns: 3, next: true })],
  }], 8, { soul: true }),
  entry('>>令雙方在場精靈5項技能PP值歸零', 'round_start', [{
    cond: [c('has_turn_effect', { side: 'opp' })],
    acts: [a('pp_op', { side: 'self', mode: 'zero' })],
  }, {
    cond: [c('has_turn_effect', { side: 'opp' })],
    acts: [a('pp_op', { side: 'opp', mode: 'zero' })],
  }], 9, { soul: true }),
  entry('>減少雙方在場精靈所有技能2點PP值', 'opp_used_attack', [
    act(a('pp_op', { side: 'self', mode: 'reduce', amount: 2 })),
    act(a('pp_op', { side: 'opp', mode: 'reduce', amount: 2 })),
  ], 10, { soul: true }),
  entry('>>令對手隨機2項技能的PP值歸零', 'phase_end', [{
    cond: [c('no_skill_dmg', { kind: '攻擊' })], acts: [a('pp_zero_random', { count: 2 })],
  }], 11, { soul: true }),
  entry('>>恢復己方所有不在場精靈250點體力與1點PP值', 'phase_end', [
    { cond: [c('player_state', { key: 'fieldPpChanged', equals: true })],
      acts: [a('heal_collection', { side: 'self', scope: 'bench', amount: 250 }), a('pp_restore_collection', { side: 'self', scope: 'bench', amount: 1 })] },
    { cond: [c('player_state', { key: 'fieldPpChanged', equals: true, neg: true }), c('opp_pp_changed', {})],
      acts: [a('heal_collection', { side: 'self', scope: 'bench', amount: 250 }), a('pp_restore_collection', { side: 'self', scope: 'bench', amount: 1 })] },
  ], 12, { soul: true }),
  entry('>>恢復己方所有額外精靈500點體力', 'phase_end', [
    { cond: [c('player_state', { key: 'fieldPpChanged', equals: true })],
      acts: [a('heal_collection', { side: 'self', scope: 'extra', amount: 500 })] },
    { cond: [c('player_state', { key: 'fieldPpChanged', equals: true, neg: true }), c('opp_pp_changed', {})],
      acts: [a('heal_collection', { side: 'self', scope: 'extra', amount: 500 })] },
  ], 13, { soul: true }),
];

const fifth: KitEntry[] = [
  property('必中', 'sure_hit', true, 0),
  entry('攻擊時造成的傷害不會出現微弱，若微弱的克制關係轉為普通', 'use', [
    act(a('turn_key_set', { key: 'minimumTypeMultiplierThisAction', turns: 1, side: 'self', reason: '微弱轉普通', label: '微弱轉普通' })),
  ], 1, { role: 'innate' }),
  entry('在場雙方每有1個技能PP值不為滿或為0則效果則技能威力額外提升160點', 'outgoing_power', [
    act(a('power_mod', { flat: 160, per: 'sides_nonfull_pp_skills' })),
  ], 2),
  // 本句兩個效果互不影響（吸取最大體力與消除回合類效果），吸取先結算，
  // 讓「消除」成為本子句最後一句，下階失敗分支讀到的就是消除本身的成敗。
  entry('消除對手回合類效果並吸取對手最大體力½', 'use', [
    act(a('drain', { ratio: 0.5 })),
    act(a('clear_turn', { side: 'opp' })),
  ], 3),
  entry('>消除失敗或對手不處於回合類效果則額外汲取對手160點體力', 'use', [
    { chain: 'fail', acts: [a('drain', { flat: 160 })] },
  ], 4),
  entry('>己方下一隻出戰精靈隨機恢復1點PP值', 'after_hit', [
    act(a('next_ally_pp_per_hit', { amount: 1 })),
  ], 5),
  entry('>令對手空定狀態', 'after_hit', [{
    cond: [c('last_no_dmg', {})], acts: [a('status', { side: 'opp', status: '空定', chance: 100 })],
  }], 6),
  // 原文「擊敗對手時若自然祝福不為5層消耗自身一半的自然祝福」：低於5層才消耗一半。
  entry('擊敗對手時若自然祝福不為5層消耗自身一半的自然祝福', 'kill', [{
    cond: [blessingBelow(5)],
    acts: [a('resource_mark_subtract', { id: BLESSING_ID, side: 'self', scope: 'elf', ratio: 0.5 })],
  }], 7),
  entry('>>出戰時對方當前在場精靈額外有1回合內無法造成雙方非真實、第三方傷害及附加雙方異常狀態', 'kill', [
    act(a('kill_schedule_next_enemy_guard', { markId: BLESSING_ID })),
  ], 8),
];

const luanGe: KitEntry[] = [
  property('必中', 'sure_hit', true, 0),
  entry('反轉對手能力提升狀態', 'use', [act(a('stat_reverse', { side: 'opp', kind: 'up' }))], 1),
  entry('>>若反轉失敗則消除回合類效果及對手能力提升狀態', 'use', [{
    chain: 'fail', acts: [a('clear_turn', { side: 'opp' }), a('stat_clear', { side: 'opp', kind: 'up' })],
  }], 2),
  entry('>反轉自身能力下降狀態', 'use', [act(a('stat_reverse', { side: 'self', kind: 'down' }))], 3),
  // 原文「>消耗自身一半的自然祝福」：用 ratio:0.5 依目前層數 floor 消耗。
  entry('>消耗自身一半的自然祝福', 'use', [act(a('resource_mark_subtract', { id: BLESSING_ID, side: 'self', scope: 'elf', ratio: 0.5 }))], 5),
  entry('>>反轉成功則令對手空定', 'use', [{
    chain: 'success', acts: [a('status', { side: 'opp', status: '空定', chance: 100 })],
  }], 4),
  entry('>>令對手1回合內屬性技能附加效果失效', 'use', [
    act(a('add_invalid_turns', { kind: '屬性', turns: 1, next: false, perMark: { side: 'self', id: BLESSING_ID } })),
  ], 6),
  entry('>>>並將對方的屬性技能無效效果整合至該回合類效果變為回合數+1', 'use', [
    act(a('merge_invalid_turn_effect', { invalidKind: '屬性' })),
  ], 7),
  entry('>令自身體力恢復至最大體力的100%', 'use', [act(a('heal', { side: 'self', ratio: 1 }))], 8),
  entry('>若自身當前體力高於最大體力的50%', 'use', [{
    cond: [c('hp_ratio', { side: 'self', op: '高於', ratio: 0.5 })],
    acts: [a('timed', { turns: 1, from: 'now', trig: 'round_end', body: [act(a('heal', { side: 'self', ratio: 1 }))] })],
  }], 9),
];

const fanXiao: KitEntry[] = [
  property('必中', 'sure_hit', true, 0),
  entry('自身全屬性+1', 'use', [act(a('stat', { side: 'self', stats: ['全屬性'], v: 1 }))], 1),
  // 「強化效果翻倍」＝在 +1 之外再加 1 級（合計 +2），用同一組能力再加一次，不必改寫母句數值。
  entry('>若先出手則強化效果翻倍', 'use', [{
    cond: [c('first', {})], acts: [a('stat', { side: 'self', stats: ['全屬性'], v: 1 })],
  }], 2),
  // 「>若自身體力低於最大體力的1/2則吸取效果翻倍」是持續吸取動作的 x2If，只能寫在同一動作上。
  entry('5回合內每回合使用技能吸取對手最大體力的1/3', 'use', [
    act(a('timed', { turns: 5, from: 'now', trig: 'self_skill', initial: true, body: [
      act(a('drain', { ratio: 1 / 3, x2If: c('hp_ratio', { side: 'self', op: '低於', ratio: 0.5 }) })),
    ] })),
  ], 3),
  entry('自身所持有的自然祝福低於己方所有精靈持有瓊華之庇總和時獲得等量的自然祝福', 'use', [
    act(a('mark_gain_if_below_team_total', { sumId: WARD_ID, mode: 'total', mark: BLESSING })),
  ], 4),
  entry('下3次若打出致命一擊則造成的攻擊傷害提升150%', 'use', [
    act(a('dmg_mod_uses', { uses: 3, boost: 1.5, kind: '攻擊', critOnly: true })),
  ], 5),
  entry('自身下3次致命一擊視為命中並強制執行技能附加效果中的命中後/使用成功後效果', 'use', [
    act(a('crit_as_hit_uses', { uses: 3 })),
  ], 6),
];

const wanLai: KitEntry[] = [
  property('先制+3', 'base_priority', 3, 0),
  property('必中', 'sure_hit', true, 1),
  entry('消除對手回合類效果', 'use', [act(a('clear_turn', { side: 'opp' }))], 2),
  entry('>消除成功則恢復自身全部體力', 'use', [{
    chain: 'success', acts: [a('heal', { side: 'self', ratio: 1 })],
  }], 3),
  entry('隨機令雙方2項能力等級變化為+3、-3並將該屬性增加附加給自身', 'use', [
    act(a('stat_random', { side: 'self', count: 2, v: 3, mirror: 'opp' })),
  ], 4),
  entry('命中後100%令對手睡眠', 'after_hit', [act(a('status', { side: 'opp', status: '睡眠', chance: 100 }))], 5),
  // 2026-12-07 使用者調整：睡眠未觸發改為「附加對手最大體力1/3的百分比傷害」（原為恢復自身全部體力）。
  entry('>若睡眠效果未觸發則附加對手最大體力1/3的百分比傷害且令對手100%空定', 'after_hit', [{
    chain: 'fail', acts: [a('dmg', { base: '最大體力', of: 'opp', ratio: 1 / 3, type: '百分比' }), a('status', { side: 'opp', status: '空定', chance: 100 })],
  }], 6),
  entry('>若對手處於沉默狀態則額外將其沉默轉化為3+自然祝福層數2倍回合的空定', 'after_hit', [
    act(a('convert_status', { side: 'opp', from: '沉默', status: '空定', turns: 3, perMark: { side: 'self', id: BLESSING_ID, mult: 2 } })),
  ], 7),
  entry('先出手則100%閃避對手當回合的攻擊技能', 'use', [{
    cond: [c('first', {})], acts: [a('evade_turns', { turns: 1, chance: 100, kind: '攻擊' })],
  }], 8),
];

const wanLing: KitEntry[] = [
  property('必中', 'sure_hit', true, 0),
  // 「消除任意一方成功」＝能力狀態消除與回合類效果消除任一成功；兩個動作放在同一句，
  // runStmts 以 OR 計為本句結果，下階 chain:'success' 才會在「任一個成功」時觸發。
  entry('消除雙方能力提升、下降狀態與回合類效果', 'use', [
    act(a('stat_clear', { side: 'both', kind: 'all' }), a('clear_turn', { side: 'both' })),
  ], 1),
  entry('>消除任意一方成功則令對手下1次施放的技能無效（包括必中技能）', 'use', [{
    chain: 'success', acts: [a('invalid_next', { kind: 'all', uses: 1 })],
  }], 2),
  entry('5回合內免疫並反彈所有受到的異常狀態', 'use', [
    act(a('immune_status_turns', { turns: 5, reflect: true })),
  ], 3),
  entry('下2回合自身造成的攻擊傷害額外提升150%', 'use', [
    act(a('dmg_mod_turns', { turns: 2, next: true, dir: 'out', kind: '攻擊', boost: 1.5 })),
  ], 4),
  entry('下2次自身攻擊技能必定打出致命一擊', 'use', [act(a('crit_uses', { uses: 2 }))], 5),
  entry('下2回合自身所有技能先制+2', 'use', [act(a('prio_turns', { turns: 2, v: 2, next: true }))], 6),
];

/** 需要新積木：現有 op 沒有等價語意，因此**不加** KitEntry，效果只留在 description。 */
export interface MonikaMissingBlock { op: string; semantics: string; sourceLine: string }
export const MONIKA_NEEDS_NEW_BLOCKS: MonikaMissingBlock[] = [];

export const MONIKA_KITS: ReviewedSequenceSkill[] = [
  { kind: 'soul' as any, elfIds: ['5062'], name: '妮', description: MONIKA_SOUL_TEXT, kit: soulKit } as any,
  { elfIds: ['5062'], name: '王·夢中桃花鄉', description: MONIKA_SKILL_TEXT['王·夢中桃花鄉'], kit: fifth },
  { elfIds: ['5062'], name: '王·鸞歌餘音', description: MONIKA_SKILL_TEXT['王·鸞歌餘音'], kit: luanGe },
  { elfIds: ['5062'], name: '繁囂此寂', description: MONIKA_SKILL_TEXT['繁囂此寂'], kit: fanXiao },
  { elfIds: ['5062'], name: '萬籟俱寂', description: MONIKA_SKILL_TEXT['萬籟俱寂'], kit: wanLai },
  { elfIds: ['5062'], name: '萬靈恩澤', description: MONIKA_SKILL_TEXT['萬靈恩澤'], kit: wanLing },
];

export const MONIKA_SOUL_KIT = soulKit;
export const MONIKA_SKILL_KITS: Record<string, KitEntry[]> = {
  '王·夢中桃花鄉': fifth,
  '王·鸞歌餘音': luanGe,
  '繁囂此寂': fanXiao,
  '萬籟俱寂': wanLai,
  '萬靈恩澤': wanLing,
};
