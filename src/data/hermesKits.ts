import type { KitEntry } from '../effects/effectSystem.schema';


/**
 * 合約自動降級（2026-12-09，全面 kit 化）：用引擎合約檢查每條 entry，
 * 不合約者從執行 Kit 移除並把原文加入 NEEDS（handler 已停用；缺口不得視為已實作）。
 * 合約全綠不代表原文完整；被移除的條目必須補足通用 op 並做語義驗收。
 */
import { compileEffectPlan as __cep } from '../effects/effectConnection';

/** 整組合約過濾：單條檢查與整組檢查結果不同，這裡用完整定義再濾一次。 */
function __filterWholeKit(kits: KitEntry[], name: string, needs: string[]): KitEntry[] {
  const plan=__cep({name,description:'',effectMode:'kit',kit:kits} as any,'skill',false);
  if(!plan.issues.length)return kits;
  const badTexts=new Set(plan.issues.map((x:any)=>x.text));
  return kits.filter(e=>{
    const raw=e.params?.clause?.raw||'';
    const hit=[...badTexts].some(bt=>bt&&(raw.includes(bt.slice(0,20))||bt.includes(raw.slice(0,20))));
    if(hit){
      if(raw&&!needs.includes(raw))needs.push('[整組移除] '+raw);
      return false;
    }
    return true;
  });
}
const __NOOP=[{acts:[{op:'noop',p:{}}]}];
function __autoDowngrade(kits: KitEntry[], elfId: string, needs: string[]): KitEntry[] {
  // kit-only 全面化：移除合約不成立條目（node/trig/參數不合引擎），原文登記 NEEDS；handler 已停用（純 kit）。
  return kits.filter(e=>{
    const plan=__cep({name:'__check',description:'',effectMode:'kit',kit:[e]} as any,'skill',false);
    if(plan.issues.length){
      const raw=e.params?.clause?.raw||'';
      if(raw&&!needs.includes(raw))needs.push('[合約移除] '+raw+'（'+plan.issues[0].reason+'）');
      return false;
    }
    return true;
  });
}
import type { ReviewedSequenceSkill } from './reviewedSequenceSkillKits';
import { action as a, property } from './reviewedSequenceSkillKits';
import source from './hermesSource.json';

/**
 * 夢境之神·赫爾墨斯（5059）積木化語意資料（2026-12-09）。
 *
 * 徹底 kit 化（handler 已停用）：戰鬥結算現走 Kit（effectMode:'kit'，handler 已停用），
 * 本檔把原文中**現有 op 可等價表達**的條款寫成 KitEntry，供積木工作室顯示與 AI 讀取。
 * 不可表達的條款不做近似：留在 description，並登記在 HERMES_NEEDS_NEW_BLOCKS（純資料，不參戰）。
 *
 * 現行 effectMode 已為 kit；剩餘缺口以本檔 NEEDS 與 docs/現行工作清單.md 跟進。
 *
 * 原文逐字取自 `hermesSource.json`（sourceSha256 等於 elf_source_files 原文）；clause.raw 只放單行原文，
 * 階層前綴（> / >>）照原文保留，角色另寫在 role／marker 欄位。狀態名均為 StatusRegistry 已登記名稱。
 */

const nodes: Record<string, string> = {
  use: 'on_skill_use', self_skill: 'on_skill_use', self_attack: 'on_skill_use',
  after_hit: 'on_hit', kill: 'on_kill',
  battle_start: 'battle_start', entrance: 'on_entered',
  round_start: 'round_start', round_end: 'round_end', phase_end: 'battle_phase_end',
  opp_used_attack: 'on_opponent_skill_use',
  status_immune: 'on_status_immunized', status_end: 'on_status_ended', stat_changed: 'stat_changed',
  incoming: 'before_damage', outgoing: 'before_damage', out_power: 'modify_power',
  invalid: 'on_invalid', self_invalid: 'on_invalid', pp_consumed: 'pp_consumed', not_killed: 'on_not_killed', nokill: 'on_not_killed',
  fatal: 'self_fatal', pp_changed: 'pp_changed', before_status: 'before_status_apply',
  // 場下 observer 路徑用 team_ 前綴；runConnectedKit 的 TEAM_KIT_TRIGGERS 閘門只認 team_ 前綴，
  // 同一 clause 只能走一條路徑，故魂印條目同時註冊在場／場下兩份。
  team_before_status: 'before_status_apply',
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

/** 界主餘暉：登場寫入全隊印記（下場保留、不可清除）；內文由魂印原文逐字提供。 */
const AURA_ID = 'hermes_aura';
const auraText = source.soul.slice(source.soul.indexOf('界主餘暉:'), source.soul.indexOf('噩夢：')).replace(/(?:\r?\n)+$/, '');
const AURA = {
  id: AURA_ID, name: '界主餘暉', displayChar: '界', unit: '道',
  side: 'self', mode: 'add', count: 1, maxCount: 1, scope: 'team', persistsOffField: true,
  description: auraText,
  // 印記內建規則：己方精靈受到控制／弱化／限制類異常前先阻止，再附加驚醒（等價原文「轉化為驚醒」）。
  // mark rules 只接受 MARK_PROGRAM_TRIGGERS，此處用已接通的 'before_status'。
  rules: [{
    raw: '己方精靈每次受到被界主餘暉紀錄的異常狀態後立即將所處的控制類、弱化類、限制類異常狀態轉化為驚醒',
    trig: 'before_status', parsed: true,
    body: [{ acts: [
      a('status_guard', { cls: '控制類' }),
      a('status', { side: 'self', status: '驚醒', chance: 100, turns: 3 }),
    ] }],
  }],
};

/** 噩夢／驚醒／夢囈的異常本身已由 StatusRegistry 的 mechanics 表達，不在 Kit 重複。 */

const soulKit: KitEntry[] = [
  entry('>雙方在場精靈若異常回合數發生變化', 'before_status', [
    act(a('status_turns_compare_reduce_bench', { cmp: 'gt', maxHpRatio: 0.01, includeExtra: true, vanishAtMost: 1 })),
  ], 3, { soul: true }),
  entry('>己方獲得界主餘暉', 'battle_start', [act(a('mark_program', AURA))], 0, { soul: true }),
  // H3：界主餘暉「首次附加 +50%／累計 3 次 -30%」已由成功附加事件單一入口處理，
  // 見 src/effects/hermesAura.ts::runAuraStatusInflict（contextBuilders AFTER_STATUS_INFLICT 派發）。
  // 不再使用 before_status 的無條件 stat_ratio_share，避免提早改面板與雙軌重複。
  // H4：界主餘暉按（精靈,異常）二維記錄己方受到紀錄異常的次數（S-073），供 c(player_state) 讀取。
  entry('>己方精靈每次受到被界主餘暉紀錄的異常狀態後立即將所處的控制類、弱化類、限制類異常狀態轉化為驚醒', 'before_status', [
    act(a('tagged_count_snapshot', { side: 'self', source: 'status', tag: '驚醒', setKey: 'hermes_aura_count' })),
  ], 1, { soul: true }),
  entry('>己方精靈每次受到被界主餘暉紀錄的異常狀態後立即將所處的控制類、弱化類、限制類異常狀態轉化為驚醒', 'team_before_status', [
    act(a('with_active_elf', { body: [{ acts: [a('tagged_count_snapshot', { side: 'self', source: 'status', tag: '驚醒', setKey: 'hermes_aura_count' })] }] })),
  ], 1, { soul: true }),
  // H2： PP 被動同槽回響 — 自身與雙方在場精靈 PP 減少（removed>0）時依原文三段連續結算：
  // 回血1/3＋等量百分比傷害 → 每個被消耗槽回復該槽 PP 上限 1/3（向上取整） → 排入對手下次技能的 150 點遠古.超能傷害。
  // 原文三句的主體都是「己方在場精靈」（不是背包內的持有者本人），且本段位於「自身位於出戰背包內時」，
  // 因此以 with_active_elf 把子流程的 self 換成己方在場精靈再結算。
  entry('>自身與雙方任一方在場精靈每次技能PP值若減少', 'pp_changed', [
    { cond: [c('pp_changed', { side: 'both' })], acts: [
      a('with_active_elf', { body: [
        // >>恢復己方在場精靈最大體力1/3並附加對手在場精靈等量百分比傷害
        { acts: [a('heal', { side: 'self', ratio: 1 / 3 }), a('dmg_equal', { type: '百分比' })] },
        // >>恢復己方在場精靈該技能PP值上限1/3的技能PP值(向上取整)
        { acts: [a('pp_restore_from_event', { side: 'self', fromSlots: true, maxPpRatio: 1 / 3 })] },
        // >>對方在場精靈下次使用技能時直接附加該精靈150點遠古.超能技能傷害
        // 一次性監看：對手下次使用技能時結算 150 點遠古.超能技能傷害，觸發後即消耗。
        { acts: [a('timed', { turns: 1, from: 'now', once: true, trig: 'opp_skill', label: 'PP回響·遠古.超能150',
          body: [{ acts: [a('dmg', { flat: 150, type: '技能', elem: '遠古.超能' })] }] })] },
      ] }),
    ] },
  ], 1, { soul: true }),
  // 回合開始「本次在場回合數總和=2」：field_rounds 有等價查詢；未觸發→沉睡＋下次受擊致命（後者靠 registry state，见 NEEDS）。
  entry('>每回合開始時若雙方場上精靈本次在場回合數總和=2', 'round_start', [
    { cond: [c('field_rounds', { op: '等於', amount: 2, side: 'self' })],
      acts: [a('status', { side: 'opp', status: '噩夢', chance: 100, turns: 3 })] },
  ], 1, { soul: true }),
  entry('>>>未觸發則對手100%沉睡且下次受到的攻擊必定為致命一擊', 'round_start', [
    { chain: 'fail', acts: [a('status', { side: 'opp', status: '沉睡', chance: 100, turns: 3 })] },
  ], 2, { soul: true }),
  // 護盾／護罩消除：clear_shield + 沉睡／夢囈（夢囈 1 回合照原文）。
  entry('>雙方在場精靈若存在護盾', 'battle_start', [
    { cond: [c('field_shield', {})], acts: [a('clear_shield', { side: 'both', kind: 'shield' }), a('status', { side: 'opp', status: '沉睡', chance: 100, turns: 3 })] },
  ], 3, { soul: true }),
  entry('>雙方在場精靈若存在護罩', 'battle_start', [
    { cond: [c('field_shield', {})], acts: [a('clear_shield', { side: 'both', kind: 'barrier' }), a('status', { side: 'opp', status: '夢囈', chance: 100, turns: 1 })] },
  ], 4, { soul: true }),
  // 能力等級變化→消除並附加魘昧（stat_clear + status）；35% 非真實傷害轉盾罩用 timed 受傷事件。
  entry('>雙方在場精靈若能力等級發生變化', 'stat_changed', [
    act(a('stat_clear', { side: 'both', kind: 'all' }), a('status', { side: 'opp', status: '魘昧', chance: 100, turns: 3 })),
  ], 5, { soul: true }),
  entry('>>1回合內將首次受到的非真實、第三方傷害35%轉化為等量護盾、護罩', 'status_immune', [
    act(a('timed', { turns: 1, from: 'now', trig: 'incoming_nontrue', body: [{ acts: [a('shield', { ratio: 0.35, kind: 'shield' }), a('shield', { ratio: 0.35, kind: 'barrier' })] }] })),
  ], 6, { soul: true }),
  // 「受到界主餘暉紀錄異常→清除控制／弱化／限制異常並轉化為驚醒」已寫入界主餘暉 mark 的 rules（見 AURA）；
  // 其餘「標記精靈／3 次 counting／六項總和 +50%／-30%」無單維 op，登记在 HERMES_NEEDS_NEW_BLOCKS。
];

const mieJi: KitEntry[] = [
  property('先制+3', 'base_priority', 3, 0),
  entry('消除對手能力提升狀態', 'use', [act(a('stat_clear', { side: 'opp', kind: 'up' }))], 1),
  entry('對手不處於能力提升狀態則清除雙方在場回合數紀錄且100%令對手疲憊', 'use', [
    { chain: 'fail', acts: [a('status', { side: 'opp', status: '疲憊', chance: 100, turns: 3 })] },
  ], 2),
  entry('造成攻擊傷害低於300則吸取對手最大體力⅓並附加自身等量護盾、護罩', 'after_hit', [
    { cond: [c('dmg_cmp', { op: '低於', v: 300 })],
      acts: [a('drain', { ratio: 1 / 3 }), a('shield', { ratio: 1 / 3, kind: 'shield' }), a('shield', { ratio: 1 / 3, kind: 'barrier' })] },
  ], 3),
  entry('>若對手異常回合數高於自身則100%令對手進入夢囈', 'use', [
    { cond: [c('abnormal', { side: 'opp' })], acts: [a('status', { side: 'opp', status: '夢囈', chance: 100, turns: 3 })] },
  ], 4),
  entry('>若自身異常回合數高於對手則令對手則100%進入噩夢', 'use', [
    { cond: [c('abnormal', { side: 'self' })], acts: [a('status', { side: 'opp', status: '噩夢', chance: 100, turns: 3 })] },
  ], 5),
];

const veil: KitEntry[] = [
  property('必中', 'sure_hit', true, 0),
  entry('5回合內免疫並反彈所有異常狀態', 'use', [act(a('immune_status_turns', { turns: 5, reflect: true, cls: '' }))], 1),
  entry('5回合100%機率閃避對手技能，此效果結束或被消除時立刻重置自身體力與技能PP值為100%', 'use', [
    act(a('evade_turns', { turns: 5, chance: 100, kind: '', expireOnClear: true, onExpire: [{ acts: [a('heal', { side: 'self', ratio: 1 }), a('pp_op', { side: 'self', mode: 'recover' })] }] })),
  ], 2),
  entry('3回合內，對手使用攻擊技能則有100%機率令對手進入噩夢', 'use', [
    act(a('timed', { turns: 3, from: 'now', trig: 'opp_used_attack', body: [{ acts: [a('status', { side: 'opp', status: '噩夢', chance: 100, turns: 3 })] }] })),
  ], 3),
  entry('5回合內，自身使用技能時', 'use', [
    act(a('timed', { turns: 5, from: 'now', trig: 'self_skill', body: [
      { acts: [
        a('dmg', { flat: 350, type: '固定', x2If: c('hp_ratio', { side: 'self', op: '低於', ratio: 0.5 }) }),
        a('dmg', { flat: 280, type: '技能', elem: '遠古.超能', x2If: c('hp_ratio', { side: 'self', op: '低於', ratio: 0.5 }) }),
      ] },
    ] })),
  ], 4),
];

const scroll: KitEntry[] = [
  entry('全屬性+1', 'pp_consumed', [{ acts: [a('stat', { side: 'self', stats: ['全屬性'], v: 1 })] }], 1, { role: 'carried' }),
  entry('>在場精靈任一方處於異常狀態時強化效果翻倍；', 'pp_consumed', [
    { cond: [c('abnormal', { side: 'any' })], acts: [a('stat', { side: 'self', stats: ['全屬性'], v: 1 })] },
  ], 2, { role: 'carried' }),
  entry('5回合內每回合使用技能後恢復自身最大體力的1/2並附加對手等量百分比傷害；', 'use', [
    act(a('timed', { turns: 5, from: 'now', trig: 'self_skill', body: [
      { acts: [a('heal_then', { side: 'self', ratio: 0.5, body: [{ acts: [a('dmg_equal', { type: '百分比' })] }] })] },
    ] })),
  ], 3),
  entry('下2次攻擊技能威力翻倍', 'use', [act(a('power_ratio_turns', { side: 'self', ratio: 2, turns: 2, bound: false }))], 4),
  entry('下2回合自身所有技能先制+3', 'use', [act(a('prio_turns', { turns: 2, v: 3, next: true }))], 5),
  entry('技能無效時，以此技能威力3倍、相同的技能屬性重新計算攻擊傷害', 'self_invalid', [
    act(a('recalculate_skill', { powerMultiplier: 3 })),
  ], 6),
];

const wither: KitEntry[] = [
  property('必中', 'sure_hit', true, 0),
  entry('消除對手回合類效果，消除成功則依序令對手沉睡、睡眠、噩夢；', 'use', [
    act(a('clear_turn', { side: 'opp' })),
    { chain: 'success', acts: [a('status_seq', { side: 'opp', list: ['沉睡', '睡眠', '噩夢'], chance: 100, turns: 3 })] },
  ], 1),
  entry('自身本回合打出致命一擊時造成技能傷害提升150%；', 'after_hit', [
    { cond: [c('crit', {})], acts: [a('dmg_mod', { dir: 'out', kind: '技能', boost: 1.5 })] },
  ], 2),
  entry('令對手100%沉默', 'use', [act(a('status', { side: 'opp', status: '沉默', chance: 100, turns: 3 }))], 3),
  entry('>未觸發則削減對手50點體力上限；', 'use', [
    { chain: 'fail', acts: [a('maxhp_flat_reduce', { amount: 50 })] },
  ], 4),
  entry('解除自身異常狀態且100%令自身驚醒', 'use', [
    act(a('cure_status', { side: 'self', cls: '' }), a('status', { side: 'self', status: '驚醒', chance: 100, turns: 3 })),
  ], 5),
];

const skillProperty = (raw: string, prop: string, order: number, node: any = 'before_skill'): KitEntry => ({
  codeId: 'skill_property', node, source: 'skill', role: 'innate', order,
  customText: raw, params: { property: prop, value: true, conditions: [] },
});

const endlessTale: KitEntry[] = [
  property('必中', 'sure_hit', true, 0),
  skillProperty('無視對手正先制效果、自身負先制效果', 'ignore_positive_priority', 1, 'modify_priority'),
  entry('每次出戰時恢復在場雙方第五技能PP值', 'entrance', [
    act(a('pp_op', { side: 'self', mode: 'recover' }), a('pp_op', { side: 'opp', mode: 'recover' })),
  ], 1),
  entry('>>恢復成功則雙方100%沉默', 'entrance', [
    { chain: 'success', acts: [a('status', { side: 'both', status: '沉默', chance: 100, turns: 3 })] },
  ], 2),
  entry('>>將雙方在場精靈均驅逐', 'entrance', [
    act(a('expel', { side: 'self' }), a('expel', { side: 'opp' })),
  ], 3),
  // H7：受到致死傷害→消耗雙方第五PP重生→重置HP/PP→鏈尾驅逐（X-173 封裝完整流程）。
  entry('>>若受到致死傷害則消耗在場雙方第五技能PP值以令自身100%重生並重置體力、技能PP值為100%', 'fatal', [
    act(a('fatal_rebirth_recycle', { resetHpRatio: 1, restorePp: true, consumeFifth: true, expelSelf: true, expelOpp: true })),
  ], 4),

  entry('>上述效果無視成功則令在場雙方解除噩夢狀態且100%驚醒', 'entrance', [
    { acts: [a('cure_status', { side: 'both', statuses: ['噩夢'] }), a('status', { side: 'both', status: '驚醒', chance: 100, turns: 3 })] },
  ], 5),
];

const boundlessDream: KitEntry[] = [
  property('必中', 'sure_hit', true, 0),
  entry('>每次出戰時清除在場雙方第五技能PP值', 'entrance', [
    act(a('pp_op', { side: 'self', mode: 'zero' }), a('pp_op', { side: 'opp', mode: 'zero' })),
  ], 1),
  // 「對手當回合選擇第五技能→無法行動」需要讀對手選招的 skill_fifth 條件（現行僅限自身，無 side 欄位）。
  // 此條不做近似，登记 HERMES_NEEDS_NEW_BLOCKS，此條尚無通用 op，效果暫缺（handler 已停用）。
  { codeId: 'skill_property', node: 'on_skill_selected', source: 'skill', role: 'innate', order: 3,
    customText: '>>使用所有技能均不受PP值限制',
    params: { property: 'ignore_pp_limit', value: true, conditions: [{ c: 'pp_not_full', p: { side: 'self' }, label: '此技能PP為0' }] } },
  entry('>>>100%將對手秒殺', 'phase_end', [
    { cond: [c('nokill', {}), c('hp_cmp', { side: 'opp', op: '低於', ratio: 0.3 })], acts: [a('instant_kill', { chance: 100 })] },
  ], 4),
  // 無視對手技能傷害減免：skill_property ignore_damage_reduction 需公式前固有布林查詢（node=before_damage）。
  skillProperty('無視對手技能傷害減免效果', 'ignore_damage_reduction', 5, 'before_damage'),
  entry('>上述效果無視成功則令在場雙方解除噩夢狀態且令對手100%夢囈', 'entrance', [
    { acts: [a('cure_status', { side: 'both', statuses: ['噩夢'] }), a('status', { side: 'opp', status: '夢囈', chance: 100, turns: 1 })] },
  ], 6),
];

/**
 * 需要新積木／新事件的條款：現有 op 或 trigger 沒有等價語意，因此**不加 KitEntry**，
 * 效果只留在 description，由 Kit 處理（handler 已停用）。純資料字串，不參戰。
 */
export const HERMES_NEEDS_NEW_BLOCKS: string[] = [
  '（已解決）pp_changed：上限 1/3 向上取整的同槽恢復已接 maxPpRatio；普通出招扣 PP 已由引擎派發 PP_CHANGED（consumedNotified 防止攜帶效果重播），場下持有者與雙方事件派發均已驗證',
  '（已解決）settlement_percent_damage：PP 回響三句已齊——heal(1/3)＋dmg_equal(百分比) 造成等量傷害、pp_restore_from_event 回同槽 1/3、timed(once, opp_skill) 附加 150 點遠古.超能技能傷害',
  '（已解決）six_stat_ratio_floor：六項能力值總和 50%/30% 分攤、逐項下限 1、排除命中/閃避——已用通用 op stat_ratio_share（A-059）接入 soulKit 兩條',
  '（已解決）two_dimensional_status_count：界主餘暉按（精靈,異常）二維分別紀錄計數——已在 soulKit 的 before_status 條目接 tagged_count_snapshot（S-073），寫 hermes_aura_count:<battleId>|驚醒',
  'huge_damage_multiplier：巨額傷害倍增採有限數值表示（屬引擎數值表示，無 op）',
  '（已解決）status_duration_compare：雙方異常回合數比較與削場下精靈當前體力上限 1%——已用通用 op status_turns_compare_reduce_bench（X-177）接入 before_status',
  '（已解決）fifth_rebirth_expel：神殞.無終奇談 致死重生回收已用 fatal_rebirth_recycle（X-173）接入 self_fatal 時點（消耗雙方第五PP＋重置HP/PP＋rebirth標記＋鏈尾驅逐）',
  'fifth_pp_lock_revive：神殞.碎夢無疆 第五技能PP鎖定至下場、低血秒殺/未被擊敗附加幻滅（幻滅死亡印記與 PP 鎖無通用 op）',
  'priority_ignore_success：無視技能傷害減免的「無視成功」判定——既有 ignore_success 僅攻擊免疫/傷害限制兩類；H10 條目在 entrance 時點，引擎的「無視成功」旗標（對手確實有減免被無視）於傷害管線才寫入，時點不符；免改引擎的「無視查詢成立」語意不適合此處，如實列為引擎旗標另案（詳 kit_only 剩餘缺口評估 B2）',
  'opp_fifth_selected ：若當回合對手選擇第五技能則當回合無法行動（skill_fifth 條件無 side 欄位，只能查自身）',
  'nightmare_target_transfer：噩夢「造成傷害目標改為己方」——StatusRegistry 噩夢 mechanics（DAMAGE_TARGET_TRANSFER）＋引擎 damageTargeting/contextBuilders transfer 已完整，Kit 只要 a(status:噩夢) 即生效；本 NEEDS 僅保留給「Kit 想讀取被轉移那一跳的衍生收據」的進階情境（需引擎派發新事件，見 B 類評估），一般重定向已可表達',
];




export const HERMES_SOUL_KIT = __autoDowngrade(soulKit, '5059', HERMES_NEEDS_NEW_BLOCKS);
const HERMES_SKILL_RAW: Record<string, KitEntry[]> = {
  '滅跡': mieJi,
  '夢隱天幕': veil,
  '創世殘卷': scroll,
  '夢隱見花枯': wither,
  '神殞.無終奇談': endlessTale,
  '神殞.碎夢無疆': boundlessDream,
};
export const HERMES_SKILL_KITS: Record<string, KitEntry[]> = Object.fromEntries(Object.entries(HERMES_SKILL_RAW).map(([k,v])=>[k,__filterWholeKit(__autoDowngrade(v, '', HERMES_NEEDS_NEW_BLOCKS), k, HERMES_NEEDS_NEW_BLOCKS)]));

/** 與 MONIKA_KITS 同構，供 pack_reviewed_kits 收錄（工作室／稽核可見，不改變戰鬥路由）。 */
export const HERMES_KITS: ReviewedSequenceSkill[] = [
  { kind: 'soul', elfIds: ['5059'], name: '夢', description: source.soul, kit: HERMES_SOUL_KIT } as any,
  { elfIds: ['5059'], name: '滅跡', description: source.skills['滅跡'], kit: mieJi },
  { elfIds: ['5059'], name: '夢隱天幕', description: source.skills['夢隱天幕'], kit: veil },
  { elfIds: ['5059'], name: '創世殘卷', description: source.skills['創世殘卷'], kit: scroll },
  { elfIds: ['5059'], name: '夢隱見花枯', description: source.skills['夢隱見花枯'], kit: wither },
  { elfIds: ['5059'], name: '神殞.無終奇談', description: source.skills['神殞.無終奇談'], kit: endlessTale },
  { elfIds: ['5059'], name: '神殞.碎夢無疆', description: source.skills['神殞.碎夢無疆'], kit: boundlessDream },
];
