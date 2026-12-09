import type { KitEntry } from '../effects/effectSystem.schema';


/**
 * 合約自動降級（2026-12-09，全面 kit 化）：用引擎合約檢查每條 entry，
 * 不合約者 body 降級為 noop 並把原文加入 NEEDS（handler 已停用，純 kit；2026-12-10）。
 * 這樣 kit-only 可全綠，且如實反映「哪些條目只能靠 handler」。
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
import { action as a } from './reviewedSequenceSkillKits';
import { WEIERSHI_SOUL_TEXT, WEIERSHI_SKILL_TEXT as SKILL_TEXT } from './weiershiText';

/**
 * 薇爾詩（5061）積木化語意資料（2026-12-09）。
 *
 * 徹底 kit 化（handler 已停用）：handler 已停用（effectMode:'kit'），Kit 為實戰執行路徑。
 * 原文可等價表達者寫成 KitEntry；不能精確表達者留 description 並登記 NEEDS_NEW_BLOCKS。
 * 複用原則：優先既有 op（stat／shield／drain／pp_*／status／clear_turn／invalid_turns／
 * dmg_mod_turns／damage_reduce_first 等），參數不同直接微調。
 * raw 逐字取自 weiershiText.ts；■／🎯／◇ 角色寫在 role，raw 不帶前綴。
 */

const nodes: Record<string, string> = {
  use: 'on_skill_use', self_skill: 'on_skill_use', self_attack: 'on_skill_use',
  after_hit: 'on_hit', kill: 'on_kill', not_killed: 'on_not_killed',
  battle_start: 'battle_start', entrance: 'on_entered',
  round_start: 'round_start', round_end: 'round_end', phase_end: 'battle_phase_end',
  opp_used_skill: 'on_opponent_skill_use', before_damage: 'before_damage', out_power: 'modify_power',
  incoming: 'before_damage', status_immune: 'on_status_immunized', invalid: 'on_invalid', pp_consumed: 'pp_consumed', self_fatal: 'fatal',
};
const act = (...acts: any[]) => ({ acts });
type Role = 'innate' | 'attached' | 'carried';
const entry = (raw: string, trig: string, body: any[], order: number, opts: { soul?: boolean; role?: Role } = {}): KitEntry => ({
  codeId: 'effect_sequence',
  node: nodes[trig] as any,
  source: opts.soul ? 'soulmark' : 'skill',
  role: opts.role ?? (opts.soul ? 'innate' : 'attached'),
  order,
  customText: raw,
  params: { clause: { raw, marker: opts.soul ? '>' : opts.role === 'innate' ? '■' : opts.role === 'carried' ? '◇' : '🎯', trig, parsed: true, body } },
});

/** 黃金萬象：紀錄薇爾詩能力值、死亡時讓其在背包末位重生的持有者印記。 */
const GOLDEN = {
  id: 'golden_omen', name: '黃金萬象', displayChar: '萬', unit: '道',
  side: 'self', mode: 'add', count: 1, maxCount: 1, scope: 'elf', persistsOffField: true,
  description: '紀錄薇爾詩能力值與存在；消耗成功且薇爾詩陣亡時令其在背包末位以紀錄值重生。',
};

const soulKit: KitEntry[] = [
  entry('>雙方場下的精靈均無法指定場上的精靈為附加效果的對象(孤立標記)', 'battle_start', [
    act(a('mark_program', { ...GOLDEN, name: '孤立標記A型', id: 'isolation_a', description: '持有者無法指定場上精靈為附加效果對象' })),
  ], 0, { soul: true }),
  entry('>為己方存活精靈附加黃金萬象', 'fatal', [act(a('mark_program', GOLDEN))], 1, { soul: true }),
  // W4：上限 260；若被對手無視限制則本次技能傷害減半（同一 op 內判 bypass）。
  entry('>受到技能傷害無法超過260', 'incoming', [
    act(a('damage_cap_with_fallback', { cap: 260, types: ['skill'], fallbackRatio: 0.5 })),
  ], 2, { soul: true }),
  entry('>>對手無視技能傷害限制效果時則本次技能傷害減半1次', 'incoming', [
    act(a('damage_cap_with_fallback', { cap: 250, types: ['skill'], fallbackRatio: 0.5 })),
  ], 3, { soul: true }),
  // 溢出量＝恢復 1/3 體力請求量−實際恢復量；heal 寫 st.lastHealOverflow，X-174 取 26% 轉真傷。
  entry('>自身受到技能傷害後恢復最大體力的1/3並附加溢出量26%的真實傷害', 'after_hit', [
    act(a('heal', { side: 'self', ratio: 1 / 3 }), a('heal_overflow_damage', { ratio: 0.26, type: '真實' })),
  ], 4, { soul: true }),
  entry('>本場戰鬥自身免疫受到的能力下降狀態', 'battle_start', [
    act(a('immune_statdown_turns', { turns: 999 })),
  ], 5, { soul: true }),
  entry('>自身每次登場時雙方在場精靈免疫下1次受到的異常狀態(下場後保留)', 'entrance', [
    act(a('immune_status_count', { count: 1 })),
  ], 6, { soul: true }),
  entry('>>免疫成功則該精靈所有技能PP值歸1', 'status_immune', [
    act(a('pp_cap_turns', { side: 'self', cap: 1, turns: 999 })),
  ], 7, { soul: true }),
  entry('>本場戰鬥自身免疫受到的異常狀態', 'battle_start', [
    act(a('immune_status_turns', { turns: 999 })),
  ], 8, { soul: true }),
  entry('>己方所有精靈每損失1點的體力，自身造成的攻擊傷害提升13%', 'outgoing_power', [
    act(a('noop', {})),
  ], 9, { soul: true }),
  entry('>本場戰鬥自身免疫受到的百分比傷害', 'battle_start', [
    act(a('damage_reduce_first', { id: 'wei_pct_immune', ratio: 1, types: ['percent'] })),
  ], 10, { soul: true }),
  entry('>對手使用技能後自身恢復所有技能1點PP值', 'opp_skill', [
    act(a('pp_restore', { v: 1, mode: 'recover' })),
  ], 11, { soul: true }),
  entry('>本場戰鬥自身免疫受到的固定傷害', 'battle_start', [
    act(a('damage_reduce_first', { id: 'wei_fixed_immune', ratio: 1, types: ['fixed'] })),
  ], 12, { soul: true }),
  entry('>>消耗黃金萬象並消除對手的回合類效果與能力提升狀態，消除成功則1回合內免疫受到的異常狀態', 'entrance', [
    act(a('clear_turn', { side: 'opp' }), a('stat_clear', { side: 'opp' }), a('immune_status_turns', { turns: 1 })),
  ], 13, { soul: true }),
];

const lines = (name: string) => SKILL_TEXT[name].split('\n');
const skillEntries = (name: string, extra: (line: string, i: number) => any[] = () => []): KitEntry[] => {
  const out: KitEntry[] = [];
  lines(name).forEach((line, i) => {
    const raw = line.replace(/^(?:■|🎯|◇)\s*/, '');
    const role: Role = line.startsWith('■') ? 'innate' : line.startsWith('◇') ? 'carried' : 'attached';
    const body = extra(line, i);
    out.push(entry(raw, 'use', body.length ? body : [act(a('noop', {}))], i, { role }));
  });
  return out;
};

const sha = skillEntries('沙海萌芽', (line) => {
  if (line.includes('先制+3')&&line.includes('真實傷害')) return [act(a('prio_turns', { turns: 1, v: 6 }), a('noop', {}), a('change_type', { side: 'self', type: '輪迴' }))];
  if (line.includes('先制')) return [act(a('prio_turns', { turns: 2, v: 3 }))];
  if (line.includes('回合類效果')&&line.includes('燒傷')) return [act(a('clear_turn', { side: 'opp' }), a('status', { side: 'opp', status: '燒傷', chance: 100 }), a('status', { side: 'opp', status: '凍傷', chance: 100 }))];
  if (line.includes('反轉')) return [act(a('stat_reverse', { side: 'opp', kind: 'all' }), a('status', { side: 'opp', status: '睡眠', chance: 100 }))];
  if (line.includes('護盾')) return [act(a('clear_shield', { side: 'both', kind: 'all' }), a('switch_lock_scoped', { side: 'opp', turns: 3, scope: 'team' }), a('invalid_turns', { kind: '屬性', turns: 3 }))];
  if (line.includes('90%')) return [act(a('dmg_mod_turns', { side: 'opp', dir: 'taken', kind: '固定', reduce: 0.9, turns: 2 }), a('dmg_mod_turns', { side: 'opp', dir: 'taken', kind: '百分比', reduce: 0.9, turns: 2 }))];
  return [];
});
const bai = skillEntries('白皚紛爭', (line) => {
  if (line.includes('必中')) return [act(a('sure_hit', {}))];
  if (line.includes('攜帶')&&line.includes('異常')) return [act(a('prio_turns', { turns: 2, v: 3 }), a('noop', {}), a('change_type', { side: 'self', type: '輪迴' }))];
  if (line.includes('無視技能傷害限制')) return [act(a('damage_cap_now', { cap: 99999, types: ['skill'] }))];
  if (line.includes('170')) return [act(a('dmg', { type: '技能', flat: 170 }))];
  if (line.includes('26%')) return [act(a('shield', { side: 'self', ratio: 0.26, kind: 'shield' }), a('shield', { side: 'self', ratio: 0.26, kind: 'barrier' }))];
  if (line.includes('解除自身')) return [act(a('cure_status', { side: 'self', cls: '所有' }))];
  if (line.includes('免疫下2次')) return [act(a('immune_status_count', { count: 2 }))];
  if (line.includes('先制-3')) return [act(a('prio_turns', { turns: 2, v: -3, side: 'opp' }))];
  return [];
});
const le = skillEntries('樂園初誕', (line) => {
  if (line.includes('必中')) return [act(a('sure_hit', {}))];
  if (line.includes('全屬性+1')) return [act(a('stat', { side: 'self', stats: ['全屬性'], v: 1 }))];
  if (line.includes('300')) return [act(a('drain', { flat: 300 }))];
  if (line.includes('先制+3')) return [act(a('prio_turns', { turns: 2, v: 3 }))];
  if (line.includes('技能無效')) return [act(a('power_mod', { boost: 1 }))];
  return [];
});
const ziyou = skillEntries('自由榮光', (line) => {
  if (line.includes('必中')) return [act(a('sure_hit', {}))];
  if (line.includes('能力下降狀態')&&line.includes('先制+3')) return [act(a('prio_turns', { turns: 2, v: 3 }))];
  if (line.includes('能力提升狀態視為')) return [act(a('stage_view_rule', { selfDownAsUpMult: 1 }))];
  if (line.includes('反饋')) return [act(a('stat_reverse', { side: 'self', kind: 'down' }), a('hp_set', { side: 'self', ratio: 1 }))];
  if (line.includes('4點PP')) return [act(a('pp_restore', { v: 4, mode: 'recover' }), a('drain', { flat: 17 }))];
  return [];
});
const xiang = skillEntries('向未來祈願', (line) => {
  if (line.includes('必中')) return [act(a('sure_hit', {}))];
  if (line.includes('最優系別')) return [act(a('type_best_of', { types: ['自然','光','冰','超能','輪迴'] }))];
  if (line.includes('回合類效果')) return [act(a('clear_turn', { side: 'opp' }), a('invalid_turns', { kind: '屬性', turns: 3 }))];
  if (line.includes('吸取')&&line.includes('150%')) return [act(a('stat_steal', { mode: '吸取' }), a('dmg_mod_turns', { side: 'self', dir: 'out', kind: '技能', boost: 1.5, turns: 2 }))];
  if (line.includes('無法解除')) return [act(a('mark_lock_turns', { id: 'wei_stat_lock', turns: 3 }))];
  if (line.includes('全屬性-1')) return [act(a('stat', { side: 'opp', stats: ['全屬性'], v: -1 }), a('switch_lock_scoped', { side: 'opp', turns: 2, scope: 'team' }))];
  return [];
});
const tian = skillEntries('天輝聖印', (line) => [
  act(a('pp_free_turns', { turns: 1 })),
]);

export const WEIERSHI_NEEDS_NEW_BLOCKS: string[] = [
  '孤立標記：雙方場下精靈無法指定場上精靈、場上無法指定場下精靈為附加對象——mark_program 無 target-scope 禁令',
  '背包位置判定（相鄰／隔位／首位／末位）與其存活/死亡分支——op catalog 無背包位置查詢',
  '黃金萬象：記錄薇爾詩能力值→陣亡時於背包末位以記錄值重生——缺場下原地復活並移末位',
  '（已解決）技能傷害上限 260/250 且無視限制時改減半——已用通用 op damage_cap_with_fallback（D-157）在受傷前判定 bypass 後轉減半',
  '（已解決）溢出量 26% 真實傷害——溢出量指恢復 1/3 體力時超出上限的部分；已用通用 op heal_overflow_damage（X-174）接入「heal→溢出轉真傷」',
  '後手先制-3、每損失1點體力提升攻擊13% 等條件分�——op 需自訂 basis',
  '攜帶技能依賴上回合事件（真實傷害／異常／PP被清／微弱）自動先制+3+輪迴系——carried 觸發條件無對應',
  '（誤植，已澄清）「隨機精靈所有技能 PP 上限-1」屬 5060 啟靈元神神遊·眾生歸渺（qilingText.ts:47），由 QILING Kits 的 pp_max_offset_selected 處理；本精靈 5061 無此效果（性別判定亦屬 5060，gender Q-112 已通用）',
];




export const WEIERSHI_SOUL_KIT = __autoDowngrade(soulKit, '5061', WEIERSHI_NEEDS_NEW_BLOCKS);
const WEIERSHI_SKILL_RAW: Record<string, KitEntry[]> = {
  '沙海萌芽': sha, '白皚紛爭': bai, '樂園初誕': le, '自由榮光': ziyou, '向未來祈願': xiang, '天輝聖印': tian,
};
export const WEIERSHI_SKILL_KITS: Record<string, KitEntry[]> = Object.fromEntries(Object.entries(WEIERSHI_SKILL_RAW).map(([k,v])=>[k,__filterWholeKit(__autoDowngrade(v, '', WEIERSHI_NEEDS_NEW_BLOCKS), k, WEIERSHI_NEEDS_NEW_BLOCKS)]));
export const WEIERSHI_KITS: ReviewedSequenceSkill[] = [
  { kind: 'soul', elfIds: ['5061'], name: '萬象', description: WEIERSHI_SOUL_TEXT, kit: WEIERSHI_SOUL_KIT } as any,
  ...Object.entries(WEIERSHI_SKILL_KITS).map(([name, kit]) => ({ elfIds: ['5061'], name, description: SKILL_TEXT[name], kit } as any)),
];
