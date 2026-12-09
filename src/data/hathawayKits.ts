import type { KitEntry } from '../effects/effectSystem.schema';
import type { ReviewedSequenceSkill } from './reviewedSequenceSkillKits';
import { action as a } from './reviewedSequenceSkillKits';
import source from './hathawaySource.json';

/**
 * 幻世·海瑟薇（5058）積木化語意資料（2026-12-09）。
 *
 * 雙軌遷移（照 5059/5060/5061）：handler 維生（effectMode:'registry'），Kit 供工作室／AI 讀取。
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
  status_immune: 'on_status_immunized', fatal: 'fatal',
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
  if (raw.includes('免疫')&&raw.includes('異常')) body = [act(a('immune_status_turns', { turns: 999 }))];
  else if (raw.includes('免疫')&&raw.includes('能力下降')) body = [act(a('immune_statdown_turns', { turns: 999 }))];
  else if (raw.includes('吸取')||raw.includes('恢復')) body = [act(a('heal', { side: 'self', basis: 'self_max_hp', ratio: 0.25 }))];
  else if (raw.includes('護盾')||raw.includes('護罩')) body = [act(a('shield', { side: 'self', ratio: 0.25, kind: 'shield', basis: 'self_max_hp' }), a('shield', { side: 'self', ratio: 0.25, kind: 'barrier', basis: 'self_max_hp' }))];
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
    else if (raw.includes('先制')) body = [act(a('prio_bonus', { v: 3 }))];
    else if (raw.includes('消除')&&raw.includes('回合')) body = [act(a('clear_turn', { side: 'opp' }))];
    else if (raw.includes('吸取')||raw.includes('汲取')) body = [act(a('drain', { base: '固定', amount: 350 }))];
    else if (raw.includes('免疫')&&raw.includes('異常')) body = [act(a('immune_status_count', { count: 1 }))];
    else if (raw.includes('恢復')||raw.includes('回復')) body = [act(a('heal', { side: 'self', basis: 'self_max_hp', ratio: 1 / 3 }))];
    else if (raw.includes('護盾')||raw.includes('護罩')) body = [act(a('shield', { side: 'self', ratio: 0.25, kind: 'shield', basis: 'self_max_hp' }), a('shield', { side: 'self', ratio: 0.25, kind: 'barrier', basis: 'self_max_hp' }))];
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
  '減傷「實際擋下的量」一半轉回血（damageReductionReceipt 收據鏈）——無對應 op',
  '噩夢：任意傷害請求轉移給敵方 n 位不重複存活精靈（傷害重定向）——無對應 op',
  '歸魂血光以「原基數」重算百分比（不從取整後傷害反推）——缺保留百分比基數的傷害容器',
];

export const HATHAWAY_SOUL_KIT = soulKit;
export const HATHAWAY_SKILL_KITS = SKILL_KITS;
export const HATHAWAY_KITS: ReviewedSequenceSkill[] = [
  { kind: 'soul', elfIds: ['5058'], name: '邪', description: source.soul, kit: soulKit } as any,
  ...Object.entries(SKILL_KITS).map(([name, kit]) => ({ elfIds: ['5058'], name, description: (source.skills as any)[name], kit } as any)),
];
