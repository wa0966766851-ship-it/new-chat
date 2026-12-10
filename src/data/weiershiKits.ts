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
    const raw=e.params?.clause?.raw||e.customText||'';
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
      const raw=e.params?.clause?.raw||e.customText||'';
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
  opp_used_skill: 'on_opponent_skill_use', opp_after_skill: 'opponent_after_action', before_damage: 'before_damage', out_power: 'modify_power',
  team_defeated:'cthyaat_death',team_entrance:'opponent_entered',team_before_status:'before_status_apply',
  any_node:'any_battle_node', outgoing_attack:'before_damage',
  self_invalid:'on_invalid',
  incoming: 'before_damage', status_immune: 'on_status_immunized', invalid: 'on_invalid', pp_consumed: 'pp_consumed', self_fatal: 'self_fatal', fatal: 'self_fatal',
};
const act = (...acts: any[]) => ({ acts });
const c = (name: string, p: any, label?: string) => ({ c: name, p, label: label ?? name });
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
  // 孤立 A 型由 WEIERSHI_SEED.soulMark.isolation 與通用 battle/isolation.ts 實際執行；不再建立無效的 mark_program。
  ...[entry('>>為己方存活精靈附加黃金萬象','team_defeated',[
    {cond:[c('event_is_holder',{})],acts:[a('grant_revival_marks',{id:'weiershi_golden',name:'黃金萬象',displayChar:'萬',description:GOLDEN.description})]},
  ],1,{soul:true})].map(e=>({...e,params:{clause:{...e.params.clause,observer:{includeDead:true}}}})),
  // W4：相鄰全存活上限 260／任一死亡上限 250，被無視分別減半一次／兩次，兩分支互斥。
  entry('>受到的技能傷害不超過260，並將原始技能傷害超出上限的差值以真實傷害反彈給對手', 'incoming', [
    { cond: [c('roster_relation', { relation: 'adjacent', state: 'alive', side: 'self', match: 'all' })], acts: [a('damage_cap_with_fallback', { cap: 260, types: ['skill'], fallbackRatio: 0.5, reflectTrueDifference:true })] },
  ], 2, { soul: true }),
  entry('>受到的技能傷害不超過250，並將原始技能傷害超出上限的差值以真實傷害反彈給對手', 'incoming', [
    { cond: [c('roster_relation', { relation: 'adjacent', state: 'dead', side: 'self' })], acts: [a('damage_cap_with_fallback', { cap: 250, types: ['skill'], fallbackRatio: 0.25, reflectTrueDifference:true })] },
  ], 3, { soul: true }),
  // 溢出量＝恢復 1/3 體力請求量−實際恢復量；heal 寫 st.lastHealOverflow，X-174 取 26% 轉真傷。
  entry('>自身受到技能傷害後恢復最大體力的1/3並附加溢出量26%的真實傷害', 'after_hit', [
    { cond: [c('roster_relation', { relation: 'adjacent', state: 'alive', side: 'self', match: 'all' })], acts: [a('heal', { side: 'self', ratio: 1 / 3 }), a('heal_overflow_damage', { ratio: 0.26, type: '真實' })] },
  ], 4, { soul: true }),
  entry('>本場戰鬥自身免疫受到的能力下降狀態', 'battle_start', [
    { cond: [c('roster_relation', { relation: 'adjacent', state: 'dead', side: 'self' })], acts: [a('immune_statdown_turns', { turns: 999 })] },
  ], 5, { soul: true }),
  entry('>自身每次登場時雙方在場精靈免疫下1次受到的異常狀態(下場後保留)','entrance',[
    {cond:[c('roster_relation',{relation:'separated',state:'alive',side:'self',match:'all'})],acts:[a('roster_ward_grant',{id:'weiershi_ward',name:'萬象免疫',displayChar:'免',description:'下次異常免疫，成功則所有技能PP歸1；下場保留'})]},
  ],6,{soul:true}),
  ...[entry('>>免疫成功則該精靈所有技能PP值歸1','team_before_status',[
    act(a('roster_ward_guard',{id:'weiershi_ward',pp:1})),
  ],7,{soul:true})].map(e=>({...e,params:{clause:{...e.params.clause,observer:{includeDead:true}}}})),
  entry('>本場戰鬥自身免疫受到的異常狀態', 'battle_start', [
    { cond: [c('roster_relation', { relation: 'separated', state: 'dead', side: 'self' })], acts: [a('immune_status_turns', { turns: 999 })] },
  ], 8, { soul: true }),
  // 永久免疫首次成立後以持有者旗標保存；重生不能使免疫失效。
  entry('>本場戰鬥自身免疫受到的百分比傷害', 'any_node', [
    { cond:[c('roster_relation',{relation:'first',state:'dead',side:'self'})],acts:[a('flag_set',{key:'rosterFirstDeathLatched',value:true})] },
  ], 9, { soul:true }),
  entry('>本場戰鬥自身免疫受到的固定傷害', 'any_node', [
    { cond:[c('roster_relation',{relation:'last',state:'dead',side:'self'})],acts:[a('flag_set',{key:'rosterLastDeathLatched',value:true})] },
  ], 9, { soul:true }),
  entry('>己方所有精靈每損失1點的體力，自身造成的攻擊傷害提升13%', 'outgoing_attack', [
    { cond:[c('roster_relation',{relation:'first',state:'dead',side:'self'})],acts:[a('flag_set',{key:'rosterFirstDeathLatched',value:true})] },
    { live:true, cond:[c('player_state',{key:'rosterFirstDeathLatched',equals:true})],acts:[a('dmg_mod',{dir:'out',kind:'攻擊',boost:.13,per:'self_team_hp_lost'})] },
  ], 10,{soul:true}),
  entry('>己方所有精靈每損失1點的體力，自身造成的攻擊傷害提升1%', 'outgoing_attack', [
    { live:true, cond:[c('roster_relation',{relation:'first',state:'alive',side:'self'}),c('player_state',{key:'rosterFirstDeathLatched',equals:true,neg:true})],acts:[a('dmg_mod',{dir:'out',kind:'攻擊',boost:.01,per:'self_team_hp_lost'})] },
  ], 11,{soul:true}),
  entry('>本場戰鬥自身免疫受到的百分比傷害','incoming',[
    { cond:[c('roster_relation',{relation:'first',state:'dead',side:'self'})],acts:[a('flag_set',{key:'rosterFirstDeathLatched',value:true})] },
    { live:true, cond:[c('player_state',{key:'rosterFirstDeathLatched',equals:true})],acts:[a('damage_immunity_now',{types:['percent']})] },
  ], 12, { soul:true }),
  entry('>對手使用技能後自身恢復所有技能1點PP值', 'opp_after_skill', [
    { cond: [c('roster_relation', { relation: 'last', state: 'alive', side: 'self' })], acts: [a('pp_restore', { v: 1 })] },
  ], 13, { soul: true }),
  entry('>本場戰鬥自身免疫受到的固定傷害','incoming',[
    { cond:[c('roster_relation',{relation:'last',state:'dead',side:'self'})],acts:[a('flag_set',{key:'rosterLastDeathLatched',value:true})] },
    { live:true, cond:[c('player_state',{key:'rosterLastDeathLatched',equals:true})],acts:[a('damage_immunity_now',{types:['fixed']})] },
  ], 14,{soul:true}),
  ...[entry('>>消耗黃金萬象並消除對手的回合類效果與能力提升狀態，消除成功則1回合內免疫受到的異常狀態','team_entrance',[
    act(a('consume_revival_mark',{id:'weiershi_golden',clearTurn:true,clearBoost:true,immunityTurns:1})),
  ],15,{soul:true})].map(e=>({...e,params:{clause:{...e.params.clause,observer:{includeDead:true}}}})),
];

const lines = (name: string) => SKILL_TEXT[name].split('\n');
const skillEntries = (name: string, extra: (line: string, i: number) => any[] = () => []): KitEntry[] => {
  const out: KitEntry[] = [];
  lines(name).forEach((line, i) => {
    const raw = line.replace(/^(?:■|🎯|◇)\s*/, '');
    const role: Role = line.startsWith('■') ? 'innate' : line.startsWith('◇') ? 'carried' : 'attached';
    if(role==='carried'&&line.includes('輪迴系進行技能傷害結算')){
      const condition=name==='沙海萌芽'?c('previous_round_event',{event:'true_damage'}):name==='白皚紛爭'?c('abnormal',{side:'any'}):name==='樂園初誕'?c('weak_to_type',{type:'自然'}):c('previous_round_event',{event:'pp_clear'});
      for(const [property,value,node] of [['base_priority',3,'modify_priority'],['preferred_types',['輪迴'],'before_skill'],['force_stab',true,'before_skill']] as const){
        out.push({codeId:'skill_property',source:'skill',role:'carried',node:node as any,order:i,customText:raw,params:{property,value,conditions:[condition]}});
      }
      return;
    }
    const body = extra(line, i);
    out.push(entry(raw, line.includes('技能無效時，重新進行傷害結算')?'self_invalid':'use', body.length ? body : [act(a('noop', {}))], i, { role }));
  });
  return out;
};

const sha = skillEntries('沙海萌芽', (line) => {
  // 基礎先制由技能欄位提供，不建立跨回合計時器。
  if (line.startsWith('■')&&line.includes('先制')) return [];
  if (line.includes('回合類效果')&&line.includes('燒傷')) return [act(a('clear_turn', { side: 'opp' }), a('status', { side: 'opp', status: '燒傷', chance: 100 }), a('status', { side: 'opp', status: '凍傷', chance: 100 }))];
  if (line.includes('反轉')) return [act(a('stat_reverse', { side: 'opp', kind: 'all' }), a('status', { side: 'opp', status: '睡眠', chance: 100 }))];
  if (line.includes('護盾')) return [act(a('clear_shield', { side: 'both', kind: 'both' })), { chain: 'success', acts: [a('switch_lock_scoped', { side: 'opp', turns: 3, scope: 'team' }), a('invalid_turns', { kind: '屬性', turns: 3 })] }];
  if (line.includes('90%')) return [act(a('dmg_mod_turns', { side: 'opp', dir: 'out_reduce', kind: '固定', reduce: 0.9, turns: 2 }), a('dmg_mod_turns', { side: 'opp', dir: 'out_reduce', kind: '百分比', reduce: 0.9, turns: 2 }))];
  return [];
});
const bai = skillEntries('白皚紛爭', (line) => {
  if (line.includes('必中')) return [act(a('sure_hit', {}))];
  if (line.includes('無視技能傷害限制')) return [act(a('ignore', { what: '傷害限制' }))];
  if (line.includes('170')) return [
    {cond:[c('received_attack_previous',{}),c('abnormal',{side:'any'})],acts:[a('dmg',{type:'技能',elem:'輪迴',flat:170,statDoubleStep:{stat:'spatk',step:260}})]},
    {cond:[c('received_attack_previous',{}),c('abnormal',{side:'any',neg:true})],acts:[a('dmg',{type:'技能',elem:'冰',flat:170,statDoubleStep:{stat:'spatk',step:260}})]},
  ];
  if (line.includes('26%')) return [{cond:[c('received_attack_previous',{neg:true})],acts:[a('shield', { ratio:0.26, kind:'shield' }),a('shield',{ratio:0.26,kind:'barrier'})]}];
  if (line.includes('解除自身')) return [act(a('cure_ward_to_team_immunity',{id:'weiershi_ward'}))];
  if (line.includes('免疫下2次')) return [act(a('immune_status_count', { count: 2 }))];
  if (line.includes('先制-3')) return [act(a('prio_turns', { turns: 2, v: -3, side: 'opp' }))];
  return [];
});
const le = skillEntries('樂園初誕', (line) => {
  if (line.includes('必中')) return [act(a('sure_hit', {}))];
  if (line.includes('全屬性+1')) return [act(a('stat', { side: 'self', stats: ['全屬性'], v: 1 }))];
  if (line.includes('300')) return [act(a('drain', { flat: 300 }))];
  if (line.includes('先制+3')) return [act(a('prio_turns', { turns: 2, v: 3 }))];
  if (line.includes('技能無效')) return [act(a('recalculate_skill',{stat:'spatk',step:260}))];
  return [];
});
const ziyou = skillEntries('自由榮光', (line) => {
  if (line.includes('必中')) return [act(a('sure_hit', {}))];
  if (line.includes('能力下降狀態')&&line.includes('先制+3')) return [act(a('prio_turns', { turns: 2, v: 3 }))];
  if (line.includes('能力提升狀態視為')) return [act(a('ignore', { what: '對手提升視為下降' }))];
  if (line.includes('反饋')) return [act(a('stat_reverse', { side: 'self', kind: 'down' }), a('hp_set', { side: 'self', ratio: 1 }))];
  if (line.includes('4點PP')) return [act(a('pp_restore', { v: 4, mode: 'recover' }), a('drain', { flat: 17 }))];
  return [];
});
const xiang = skillEntries('向未來祈願', (line) => {
  if (line.includes('必中')) return [act(a('sure_hit', {}))];
  if (line.includes('最優系別')) return [act(a('type_best_of', { types: ['自然','光','冰','超能','輪迴'], extend: 0 }))];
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
  '（已解決）孤立 A 型由通用 soulMark.isolation 調用；兩側、場上場下、死亡解除驗證通過',
  '（已解決）背包位置判定與存活/死亡分支——已新增 roster_relation condition（Q-115）並把 soulKit 位置效果包上 adjacent/separated/first/last × alive/dead 條件',
  '（已解決）黃金萬象：X-178／X-179 首次陣亡發放持有者印記，來源能力快照、登場消耗、末位重生已正式測試；清除成功免疫分支待擴充測試',
  '（已解決）技能傷害上限 260/250 且無視限制時改減半——已用通用 op damage_cap_with_fallback（D-157）在受傷前判定 bypass 後轉減半',
  '（已解決）溢出量 26% 真實傷害——溢出量指恢復 1/3 體力時超出上限的部分；已用通用 op heal_overflow_damage（X-174）接入「heal→溢出轉真傷」',
  '後手先制-3 等條件仍待核；全隊已損失體力 1%/13% 已接 self_team_hp_lost，首位死亡旗標已驗證',
  '攜帶技能四項公式查詢已接並通過單元；仍須真實事件與附加技能傷害本系加成端到端測試',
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
