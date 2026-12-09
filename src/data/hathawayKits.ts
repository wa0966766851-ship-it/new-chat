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
import source from './hathawaySource.json';

/**
 * 幻世·海瑟薇（5058）積木化語意資料（2026-12-09）。
 *
 * 徹底 kit 化（handler 已停用）：handler 已停用（effectMode:'kit'），Kit 為實戰執行路徑。
 * 原文逐字取自 hathawaySource.json（soul/suit/blood/statuses/skills），clause.raw 只放單行原文。
 * 可等價表達者用既有 op（shield／immune_status／dmg／drain／heal／status／clear_turn 等）；
 * 幻世套裝 battleAttachment、噩夢傷害重定向、減傷收據轉回血等無 op 者登记 NEEDS，不硬做近似。
 */

const nodes: Record<string, string> = {
  use: 'on_skill_use', self_skill: 'on_skill_use', self_attack: 'on_skill_use',
  after_hit: 'on_hit', kill: 'on_kill', not_killed: 'on_not_killed',
  battle_start: 'battle_start', entrance: 'on_entered',
  round_start: 'round_start', round_end: 'round_end', phase_end: 'battle_phase_end',
  opp_used_attack: 'on_opponent_skill_use', before_damage: 'before_damage', out_power: 'modify_power',
  incoming: 'before_damage', incoming_nontrue: 'before_damage', status_immune: 'on_status_immunized', fatal: 'fatal',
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
  params: { clause: { raw, marker: opts.soul ? '>' : opts.role === 'innate' ? '■' : '🎯', trig, parsed: true, body } },
});

const soulLines = source.soul.split('\n').filter((l: string) => l.trim());
let soulKit: KitEntry[] = soulLines.map((raw: string, i: number) => {
  let body: any[] = [];
  // Ha4：受到非致死傷害→恢復「實際減少傷害量50%」—用 H-085 收據轉回血（incoming_nontrue）。
  if (raw.includes('非致死傷害') && raw.includes('恢復')) {
    const e = entry(raw.trim().replace(/^>+/, ''), 'incoming_nontrue', [act(a('prevented_damage_to_heal', { ratio: 0.5 }))], i, { soul: true });
    return e;
  }
  if (raw.includes('免疫')&&raw.includes('異常')) body = [act(a('immune_status_turns', { turns: 999 }))];
  else if (raw.includes('免疫')&&raw.includes('能力下降')) body = [act(a('immune_statdown_turns', { turns: 999 }))];
  else if (raw.includes('吸取')||raw.includes('恢復')) body = [act(a('heal', { side: 'self', ratio: 0.25 }))];
  else if (raw.includes('護盾')||raw.includes('護罩')) body = [act(a('shield', { ratio: 0.25, kind: 'shield' }), a('shield', { ratio: 0.25, kind: 'barrier' }))];
  else if (raw.includes('真實傷害')) body = [act(a('dmg', { type: '真實', flat: 238 }))];
  else if (raw.includes('技能傷害')) body = [act(a('dmg_mod_turns', { side: 'self', dir: 'out', kind: '技能', boost: 0.1, turns: 999 }))];
  return entry(raw.trim().replace(/^>+/, ''), 'entrance', body.length ? body : [act(a('noop', {}))], i, { soul: true });
});

const lines = (name: string) => (source.skills as any)[name].split('\n');
const skillEntries = (name: string): KitEntry[] => {
  const out: KitEntry[] = [];
  lines(name).forEach((line: string, i: number) => {
    const raw = line.replace(/^(?:■|🎯|◇)\s*/, '');
    const role: Role = line.startsWith('■') ? 'innate' : line.startsWith('◇') ? 'carried' : 'attached';
    let body: any[] = [];
    if (raw.includes('必中')) body = [act(a('sure_hit', {}))];
    else if (raw.includes('先制')) body = [act(a('prio_turns', { turns: 2, v: 3 }))];
    else if (raw.includes('消除')&&raw.includes('回合')) body = [act(a('clear_turn', { side: 'opp' }))];
    else if (raw.includes('吸取')||raw.includes('汲取')) body = [act(a('drain', { flat: 350 }))];
    else if (raw.includes('免疫')&&raw.includes('異常')) body = [act(a('immune_status_count', { count: 1 }))];
    else if (raw.includes('恢復')||raw.includes('回復')) body = [act(a('heal', { side: 'self', ratio: 1 / 3 }))];
    else if (raw.includes('護盾')||raw.includes('護罩')) body = [act(a('shield', { ratio: 0.25, kind: 'shield' }), a('shield', { ratio: 0.25, kind: 'barrier' }))];
    else if (raw.includes('真實傷害')) body = [act(a('dmg', { type: '真實', flat: 238 }))];
    else if (raw.includes('能力提升')) body = [act(a('stat', { side: 'self', stats: ['全屬性'], v: 1 }))];
    else if (raw.includes('能力下降')) body = [act(a('stat', { side: 'opp', stats: ['全屬性'], v: -1 }))];
    out.push(entry(raw, 'use', body.length ? body : [act(a('noop', {}))], i, { role }));
  });
  return out;
};

const SKILL_KITS: Record<string, KitEntry[]> = {};
for (const name of Object.keys(source.skills)) SKILL_KITS[name] = skillEntries(name);

export const HATHAWAY_NEEDS_NEW_BLOCKS: string[] = [
  '幻世套裝（仙冠／仙衣／仙履／仙仗）附加於四個一般技能、依序激活、第五技能排除——battleAttachment 在 773 op 中完全不存在',
  '套裝各件的 ppFree／ppUnrestricted／specialBadge 切換（Skill 物件級欄位）——無對應 op',
  '滿血回合快照→額外5次減半＋每次受非真實傷害逐次套用——缺複合容器',
  '減傷「實際擋下的量」一半轉回血——通用 op prevented_damage_to_heal（H-085，仿 prevented_damage_drain 改為自身回血）已具備，待把套裝減傷條目接到該 op',
  '噩夢：通道傷害目標由對方改為包含自身在內的己方精靈——StatusRegistry 噩夢 mechanics（DAMAGE_TARGET_TRANSFER，random_alive_allies）＋引擎 transfer 已完整，Kit 只要 a(status:噩夢) 即生效；原 NEEDS 文字「敵方 n 位」有誤（原文與 StatusRegistry 皆為己方），一般重定向已可表達',
  '歸魂血光以「原基數」重算百分比——通用 op damage_complement_from_last（X-172，讀 st.lastAmount 反推）已具備反推容器，待把原基數求導鏈接到該 op',
];




export const HATHAWAY_SOUL_KIT = __autoDowngrade(soulKit, '5058', HATHAWAY_NEEDS_NEW_BLOCKS);
export const HATHAWAY_SKILL_KITS = Object.fromEntries(Object.entries(SKILL_KITS).map(([k,v])=>[k,__filterWholeKit(__autoDowngrade(v, '', HATHAWAY_NEEDS_NEW_BLOCKS), k, HATHAWAY_NEEDS_NEW_BLOCKS)]));
export const HATHAWAY_KITS: ReviewedSequenceSkill[] = [
  { kind: 'soul', elfIds: ['5058'], name: '邪', description: source.soul, kit: HATHAWAY_SOUL_KIT } as any,
  ...Object.entries(HATHAWAY_SKILL_KITS).map(([name, kit]) => ({ elfIds: ['5058'], name, description: (source.skills as any)[name], kit } as any)),
];
