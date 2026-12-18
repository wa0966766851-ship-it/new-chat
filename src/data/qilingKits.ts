import type { KitEntry } from '../effects/effectSystem.schema';


/**
 * 合約自動降級（2026-12-09，全面 kit 化）：用引擎合約檢查每條 entry，
 * 不合約者移出執行 Kit 並把原文加入 NEEDS；全綠不代表所有原文已實裝。
 * 檢查動態 NEEDS；尚未遷移的全局機制另行追蹤，不可宣稱完整。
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
import { QILING_SOUL_TEXT, QILING_SKILL_TEXT as SKILL_TEXT } from './qilingText';

/**
 * 啟靈元神（5060）積木化語意資料（2026-12-09）。
 *
 * 徹底 kit 化（handler 已停用）：戰鬥結算現走 Kit（effectMode:'kit'，handler 已停用），
 * 本檔把原文中**現有 op 可等價表達**的條款寫成 KitEntry，供積木工作室顯示與 AI 讀取。
 * 不能精確表達的不做近似：留在 description，登記在 QILING_NEEDS_NEW_BLOCKS（純資料，不參戰）。
 *
 * effectMode 已改 kit（handler 停用）；以下說明哪些條款尚無通用 op：
 * 神印個數／神印汲取（以元神最大體力為基數、場下持有者）、神秘結界個體放逐、
 * 神遊的（600-傷害）×1.2 公式、第五技能 PP 鎖等皆無通用 op，改 kit 會流失。
 *
 * 複用原則：優先使用既有 op（stat／shield／barrier／immune_status_count／drain／
 * pp_*／status／clear_turn／sure_hit／boost 等），只有參數不同的效果直接微調 op 參數。
 * raw 逐字取自 qilingText.ts；階層前綴（> / >>）照原文保留。
 */

const nodes: Record<string, string> = {
  use: 'on_skill_use', self_skill: 'on_skill_use', self_attack: 'on_skill_use',
  after_hit: 'on_hit', kill: 'on_kill',
  battle_start: 'battle_start', entrance: 'on_entered',
  round_start: 'round_start', team_round_start: 'round_start', round_end: 'round_end', team_before_skill: 'before_skill', team_round_end: 'round_end', team_entrance: 'opponent_entered', phase_end: 'battle_phase_end',
  opp_used_attack: 'on_opponent_skill_use', out_power: 'modify_power', outgoing_power: 'modify_power',
  any_node:'any_battle_node', damaged_nontrue:'on_damaged',
  incoming: 'before_damage', incoming_nontrue: 'before_damage', status_immune: 'on_status_immunized', status_end: 'on_status_ended', 
  invalid: 'on_invalid', not_killed: 'on_not_killed',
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

/** 神印：最多 4 層、下場保留的持有者印記。
 *  rules 為合約要求（markProgramIssue：空陣列需已接通持有者限制），語意對齊原文
 *  「在場期間回合結束時汲取持有者體力與技能PP，恢復至啟靈元神」。 */
const SEAL = {
  id: 'qiling_divine_seal', name: '神印', displayChar: '印', unit: '層',
  side: 'opp', mode: 'add', count: 1, maxCount: 4, scope: 'elf', persistsOffField: true,
  description: '神印最多4層；在場期間回合結束時汲取持有者體力與技能PP，恢復至啟靈元神。',
  rules: [{
    raw: '在場期間回合結束時汲取持有者體力與技能PP，恢復至啟靈元神',
    trig: 'round_end', parsed: true,
    body: [{ acts: [a('drain', { flat: 120 }), a('pp_op', { side: 'opp', mode: 'drain', amount: 1 })] }],
  }],
};

const soulKit: KitEntry[] = [
  entry('>每回合開始時創造出一個神秘結界','team_round_start',[
    act(a('roster_banish_mark',{id:SEAL.id,name:SEAL.name,displayChar:SEAL.displayChar,description:SEAL.description,maxCount:4,label:'神秘結界',largeThreshold:5,largeMax:3,smallMax:2,min:1})),
  ],0,{soul:true}),
  entry('>>附加該精靈1層神印','team_round_start',[
    {cond:[c('field_rounds',{op:'不高於',amount:2,side:'opp'})],acts:[a('source_mark_active',{id:SEAL.id,name:SEAL.name,displayChar:SEAL.displayChar,description:SEAL.description,maxCount:4})]},
  ],1,{soul:true}),
  entry('神印：在場期間回合結束時汲取持有者體力與技能PP','team_round_end',[
    act(a('source_mark_round_drain',{id:SEAL.id,ratios:[1/8,1/6,1/4,1/3],ppPerStack:1})),
  ],2,{soul:true}),
  ...[entry('神秘結界：本回合無法主動切換上場','team_round_end',[act(a('clear_roster_banish',{label:'神秘結界'}))],2,{soul:true})].map(e=>({...e,params:{clause:{...e.params.clause,observer:{includeDead:true}}}})),
  entry('>>重置該精靈當前體力至最大體力60%', 'team_round_start', [
    act(a('hp_set', { side: 'self', scope: 'bench', ifHpAtMost: 0.5, ratio: 0.6, roundUp: true })),
  ], 3, { soul: true }),
  entry('>>重置該精靈當前體力至最大體力60%', 'team_round_end', [
    act(a('hp_set', { side: 'self', scope: 'bench', ifHpAtMost: 0.5, ratio: 0.6, roundUp: true })),
  ], 3, { soul: true }),
  entry('>每回合結束時恢復己方在場精靈等同於雙方出手時雙方所擁有護盾、護罩總和2倍的體力', 'team_before_skill', [
    act(a('snapshot_value', { side: 'both', key: 'actionDefenseResources', fields: ['shield','barrier'], accumulate: true })),
  ], 4, { soul: true }),
  entry('>每回合結束時恢復己方在場精靈等同於雙方出手時雙方所擁有護盾、護罩總和2倍的體力', 'team_round_end', [
    act(a('heal_snapshot', { key: 'actionDefenseResources', ratio: 2, consume: true, target: 'active' })),
  ], 4, { soul: true }),
  entry('>>獲得一個等同於啟靈元神最大體力值60%的護盾、護罩', 'team_entrance', [
    { cond: [c('event_on_opp', { neg: true })], acts: [a('shield', { fromOwner: true, ratio: 0.6, kind: 'shield' }),
        a('shield', { fromOwner: true, ratio: 0.6, kind: 'barrier' })] },
  ], 5, { soul: true }),
  entry('自身免疫所有異常狀態和能力下降狀態', 'entrance', [
    act(a('immune_status_turns', { turns: 999 }),
        a('immune_statdown_turns', { turns: 999 })),
  ], 6, { soul: true }),
  // Q5：受到非真實傷害 ×½^(1+n)（n=在場神印數）——X-175 指數減傷（raw 逐字取原文同一行）。
  entry('自身免疫所有異常狀態和能力下降狀態且受到非真實、第三方傷害減半1+n次', 'incoming_nontrue', [
    act(a('mark_count_reduce_exponential', { ratio: 0.5, markId: 'qiling_divine_seal', side: 'opp' })),
  ], 6, { soul: true }),
  entry('>若自身任意結點結算時體力低於最大體力的1/2則為自身附加一個等同於自身最大體力值60%的護盾', 'any_node', [
    { cond: [c('owner_on_field', {}), c('alive',{side:'self'}), c('hp_ratio', { side: 'self', op: '小於', ratio: 0.5 }), c('shield',{side:'self',kind:'shield',neg:true})],
      acts: [a('shield', { ratio: 0.6, kind: 'shield' })] },
  ], 7, { soul: true }),
  entry('>>附加自身一個等同於自身最大體力值60%的護罩', 'damaged_nontrue', [
    { cond: [c('damage_above_hp_per_mark', {side:'opp', id:'qiling_divine_seal'})],
      acts: [a('shield', { ratio: 0.6, kind: 'barrier' })] },
  ], 8, { soul: true }),
];

// ── 技能（原文逐字取 SKILL_TEXT，按 ■/🎯 行拆分）──
const lines = (name: string) => SKILL_TEXT[name].split('\n');
const skillEntries = (name: string, extra: (line: string, i: number) => any[] = () => []): KitEntry[] => {
  const out: KitEntry[] = [];
  lines(name).forEach((line, i) => {
    const raw = line.replace(/^■\s*/, '').replace(/^🎯\s*/, '').replace(/^◇\s*/, '');
    const role: Role = line.startsWith('■') ? 'innate' : line.startsWith('◇') ? 'carried' : 'attached';
    const body = extra(line, i);
    const trig = name === '神遊·眾生歸渺' && raw.startsWith('50%概率技能威力') ? 'outgoing_power' : 'use';
    out.push(entry(raw, trig, body.length ? body : [act(a('noop', {}))], i, { role }));
  });
  return out;
};

// 滌罪：先制+4 / 連擊 / 消回合PP歸零 / 消能力提升汲取 / 技能無效護盾重算 / PP20倍
const di = skillEntries('滌罪', (line) => {
  if (line.includes('先制')) return [act(a('prio_turns', { turns: 1, v: 4 }))];
  if (line.includes('連擊')) return [act(a('multi_hit', { min: 3, max: 5 }))];
  if (line.includes('回合類效果')&&line.includes('PP值歸零')) return [act(a('clear_turn', { side: 'opp' }), a('pp_zero_random', { count: 2 }))];
  if (line.includes('能力提升')&&line.includes('汲取')) return [act(a('stat_clear', { side: 'opp', kind: 'up' }), a('drain', { flat: 300 }))];
  if (line.includes('技能無效')) return [act(a('shield', { side: 'self', ratio: 0.03, kind: 'shield' }), a('status', { side: 'opp', status: '神悔', chance: 100, turns: 3 }))];
  if (line.includes('20倍')) return [act(a('pp_cost_mult', { turns: 3, mult: 20 }))];
  return [];
});
// 神之束縛：必中 / 免疫反彈異常+汲取 / 命中疲憊 / 汲取20% / 技能傷害+150% / 先制+2
const shu = skillEntries('神之束縛', (line) => {
  if (line.includes('必中')) return [act(a('sure_hit', {}))];
  if (line.includes('免疫並反彈')) return [act(a('immune_status_count', { count: 2, reflect: true }), a('drain', { flat: 150 }))];
  if (line.includes('疲憊')) return [act(a('status', { side: 'opp', status: '疲憊', chance: 100, turns: 3 }))];
  if (line.includes('20%')) return [act(a('drain', { ratio: 0.2 }))];
  if (line.includes('技能傷害提升')) return [act(a('dmg_mod_turns', { side: 'self', dir: 'out', kind: '技能', boost: 1.5, turns: 2 }))];
  if (line.includes('先制')) return [act(a('prio_turns', { turns: 2, v: 2 }))];
  return [];
});
// 神話歸來：必中 / 全屬性+1 / 吸取1/3 / 減傷50% / 抵擋2次+閃避+護盾護罩 / 回合效果不被消除
const guilai = skillEntries('神話歸來', (line) => {
  if (line.includes('必中')) return [act(a('sure_hit', {}))];
  if (line.includes('全屬性+1')) return [act(a('stat', { side: 'self', stats: ['全屬性'], v: 1 }))];
  if (line.includes('1/3')) return [act(a('drain', { ratio: 1 / 3 }))];
  if (line.includes('減少50%')) return [act(a('dmg_mod_turns', { side: 'self', dir: 'in', kind: '固定', reduce: 0.5, turns: 3 }), a('dmg_mod_turns', { side: 'self', dir: 'in', kind: '百分比', reduce: 0.5, turns: 3 }))];
  if (line.includes('抵擋')) return [act(a('block_attack', { count: 2 }), a('evade_turns', { turns: 2, chance: 100 }), a('shield', { flat: 300, kind: 'shield' }), a('shield', { flat: 300, kind: 'barrier' }))];
  if (line.includes('無法被消除')) return [act(a('turn_effect_guard_turns', { side: 'self', turns: 2, from: 'any' }))];
  return [];
});
// 真神信仰：先制+1 / 必中 / 先手攻擊無效 / 雄性增傷或疲憊 / 全屬性-1或放逐 / 無神印致命 / 未擊敗先制+2
const zhen = skillEntries('真神信仰', (line) => {
  if (line.includes('先制')) return [act(a('prio_turns', { turns: 1, v: 1 }))];
  if (line.includes('必中')) return [act(a('sure_hit', {}))];
  if (line.includes('先出手')) return [act(a('invalid_turns', { kind: '攻擊', turns: 1 }))];
  // 雄性增傷，否則疲憊：用通用 gender 條件精確分支（handler 亦查 opp.gender）。
  if (line.includes('雄性')) return [
    { cond: [c('gender', { side: 'opp', gender: '雄性' })], acts: [a('boost', { mult: 2, kind: '技能' })] },
    { cond: [c('gender', { side: 'opp', gender: '雄性', neg: true })], acts: [a('status', { side: 'opp', status: '疲憊', chance: 100, turns: 3 })] },
  ];
  if (line.includes('全屬性-1')) return [act(a('stat', { side: 'opp', stats: ['全屬性'], v: -1 }), a('banish_turns', { turns: 3 }))];
  if (line.includes('致命一擊')) return [act(a('crit_now', {}))];
  return [];
});
// 神遊眾生歸渺：必中 / 消回合疲憊或汲取 / 吸取反轉能力 / (600-傷害)*1.2 / PP上限-1 / 神印歸零PP / 威力2倍
const you = skillEntries('神遊·眾生歸渺', (line) => {
  if (line.includes('必中')) return [act(a('sure_hit', {}))];
  if (line.includes('回合類效果')) return [act(a('clear_turn', { side: 'opp' }), a('status', { side: 'opp', status: '疲憊', chance: 100, turns: 3 }), a('drain', { flat: 300 }))];
  if (line.includes('反轉')) return [act(a('stat_reverse', { side: 'opp', kind: 'all' }), a('invalid_turns', { kind: '攻擊', turns: 1 }))];
  // 汲取對手大量體力（真傷=(600−本次汲取量)×1.2）：drain 把汲取量寫入 st.lastAmount，再由 X-172 反推。
  if (line.includes('600')) return [act(a('drain', { flat: 300 }), a('damage_complement_from_last', { cap: 600, ratio: 1.2, type: 'true' }))];
  if (line.includes('上限-1')) return [act(a('astral_select', { side: 'opp', scope: 'team', state: 'alive', filter: 'banished', pick: 'random_one', fallback: 'active', body: [act(a('pp_max_offset_selected', { delta: -1, ppDelta: -1 }))] }))];
  if (line.includes('歸零')) return [act(a('pp_zero_random', { count: 1 }))];
  if (line.includes('2倍')) return [
    { cond: [c('stage', { side: 'self', kind: 'up' })], acts: [a('power_mod', { boost: 1 })] },
    { cond: [c('stage', { side: 'self', kind: 'up', neg: true }), c('chance', { pct: 50 })], acts: [a('power_mod', { boost: 1 })] },
  ];
  return [];
});

/** 無通用 op 可精確表達者（不硬做近似，原文留在 description，handler 已停用，僅 registry 保留 Historic）。 */
export const QILING_NEEDS_NEW_BLOCKS: string[] = [
  '（已解決）神秘結界：X-183／X-186 隨機放逐存活場下精靈並附印記，回合末解除；雙側正式引擎測試通過',
  '（已解決）神印汲取：X-184／X-185 來源綁定、最大體力分層、同槽PP與在場才回復；雙側正式引擎測試通過',
  '（已解決）神印層數直接由正式持有者印記記錄；舊全局神印與結界停用',
  '（已解決）神照：己方登場事件由 team_entrance + shield.fromOwner 讀來源最大體力；舊全局對 Kit 路由禁用',
  '（已解決）神啟：受到非真實、第三方傷害 ×½^(1+n)（n=在場神印數）——已用通用 op mark_count_reduce_exponential（X-175）接入 incoming_nontrue 時點',
  '第五技能重生／驅逐時點——通用 op fatal_rebirth_recycle（X-173）已封裝消耗雙方第五 PP＋重置 HP/PP＋rebirth 標記＋鏈尾驅逐；PP 鎖／秒殺／幻滅死亡印記仍待核，不得恢復專屬 handler',
];




export const QILING_SOUL_KIT = __autoDowngrade(soulKit, '5060', QILING_NEEDS_NEW_BLOCKS);
const QILING_SKILL_RAW: Record<string, KitEntry[]> = {
  '滌罪': di, '神之束縛': shu, '神話歸來': guilai, '真神信仰': zhen, '神遊·眾生歸渺': you,
};
export const QILING_SKILL_KITS: Record<string, KitEntry[]> = Object.fromEntries(Object.entries(QILING_SKILL_RAW).map(([k,v])=>[k,__filterWholeKit(__autoDowngrade(v, '', QILING_NEEDS_NEW_BLOCKS), k, QILING_NEEDS_NEW_BLOCKS)]));
export const QILING_KITS: ReviewedSequenceSkill[] = [
  { kind: 'soul', elfIds: ['5060'], name: '神', description: QILING_SOUL_TEXT, kit: QILING_SOUL_KIT } as any,
  ...Object.entries(QILING_SKILL_KITS).map(([name, kit]) => ({ elfIds: ['5060'], name, description: SKILL_TEXT[name], kit } as any)),
];
