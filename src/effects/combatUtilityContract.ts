/** Pure parameter checks for reusable combat/resource sequences. */

export interface AuraConfig {
  id: string; name: string; turns: number; elements: string[];
  convertRatio: number; damageIncrease: number; ppPerSkill: number; protectMaxHp: boolean;
  description?: string;
}

const isId = (id: unknown) => typeof id === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(id);
const finite = (n: unknown, lo: number, hi: number): n is number =>
  typeof n === 'number' && Number.isFinite(n) && n >= lo && n <= hi;
const int = (n: unknown, lo: number, hi: number) => finite(n, lo, hi) && Number.isInteger(n);

export const tokens = (element: string) => element.split(/[.．·、／/|\s]+/).filter(Boolean);

export const TEAM_ELEMENTAL_AURA_FIELDS = {
  team_elemental_aura: ['id','name','turns','elements','convertRatio','damageIncrease','ppPerSkill','protectMaxHp','description'],
};
export const TEAM_ELEMENTAL_AURA_CONDITION_FIELDS = {
  team_aura_active: ['id','side','neg'],
  team_aura_changes: ['id','side','min','max'],
};
export function teamElementalAuraIssue(p: Record<string,any>): string | undefined {
  if (!isId(p.id) || typeof p.name !== 'string' || !p.name.trim() || p.name.length > 100 ||
      !int(p.turns, 1, 100) || !Array.isArray(p.elements) || !p.elements.length ||
      p.elements.length > 12 || !p.elements.every(e => typeof e === 'string' && tokens(e).length === 1 && tokens(e)[0] === e) ||
      !finite(p.convertRatio, 0, 50) || !finite(p.damageIncrease, 0, 50) ||
      !int(p.ppPerSkill, 0, 100) || typeof p.protectMaxHp !== 'boolean' ||
      (p.description !== undefined && typeof p.description !== 'string'))
    return '陣營元素效果需指定有效 ID、名稱、回合數、單項屬性與有限數值';
}
export function teamElementalAuraConditionIssue(c: Record<string,any>): string | undefined {
  if (c.c !== 'team_aura_active' && c.c !== 'team_aura_changes') return;
  const p = c.p || {};
  if (!isId(p.id) || (p.side !== undefined && !['self','opp'].includes(p.side)))
    return '陣營元素效果條件需有效 ID 與陣營';
  if (c.c === 'team_aura_active' && p.neg !== undefined && typeof p.neg !== 'boolean')
    return '陣營元素反向判定需布林值';
  if (c.c === 'team_aura_changes' && (!int(p.min,0,1e6) || (p.max !== undefined && !int(p.max,p.min,1e6))))
    return '陣營元素次數條件需指定有效範圍';
}

export const attackKinds = ['物理', '特殊'] as const;
export type AttackKind = (typeof attackKinds)[number];

export const COMBAT_STAT_ACTION_FIELDS: Record<string, readonly string[]> = {
  dual_attack_snapshot: [],
  dual_attack_formula: ['mult'],
  shield_per_positive_stage: ['flat'],
};
export const COMBAT_STAT_CONDITION_FIELDS: Record<string, readonly string[]> = {
  phase_attack_used: ['kind'],
};

export function combatStatActionIssue(op: string, p: Record<string, unknown>, trig: string): string | null {
  if (op === 'dual_attack_snapshot' && trig !== 'battle_start') return '雙攻起始值快照須在戰鬥開始';
  if (op === 'dual_attack_formula' && (trig !== 'self_attack' || typeof p.mult !== 'number' || !Number.isFinite(p.mult) || p.mult < 1 || p.mult > 100)) return '雙攻公式需正式使用攻擊技能與有限正倍率';
  if (op === 'shield_per_positive_stage' && (typeof p.flat !== 'number' || !Number.isSafeInteger(p.flat) || p.flat < 1 || p.flat > 1e7)) return '每項能力提升護盾需正整數';
  return null;
}
export function combatStatConditionIssue(c: {c:string;p?:Record<string,unknown>}, trig?:string): string | undefined {
  if (c.c === 'phase_attack_used' && ((trig !== undefined && !['phase_end','team_phase_end'].includes(trig)) || !attackKinds.includes(c.p?.kind as AttackKind))) return '階段技能查詢需在戰鬥階段結束指定物理或特殊';
  return undefined;
}

const category = ['skill','attack','percent','fixed','true'];
const compare = ['低於','不高於','高於','不低於'];

export const CAPPED_SKILL_FIELDS:Record<string,readonly string[]> = {
  outgoing_skill_cap_retaliation:['turns','cap','ratio'],
  drain_action_kind:['kind','ratio','type'],
};
export const CAPPED_SKILL_COND_FIELDS:Record<string,readonly string[]> = {
  action_damage_kind_cmp:['kind','op','amount'],
};

export function cappedSkillIssue(op:string,p:any,trig:string):string|null {
  if(op==='outgoing_skill_cap_retaliation'&&(!['use','after_hit','self_skill'].includes(trig)||
    !Number.isSafeInteger(p.turns)||p.turns<1||p.turns>99||!Number.isSafeInteger(p.cap)||p.cap<0||p.cap>1e6||
    !Number.isFinite(p.ratio)||p.ratio<=0||p.ratio>10))return '技能輸出上限與反擊需正式使用事件、有限回合、原始傷害比例及非負上限';
  if(op==='drain_action_kind'&&(!['self_after_use','self_after_attack','self_after_skill','after_hit'].includes(trig)||
    !category.includes(p.kind)||!['fixed','percent','true'].includes(p.type)||!Number.isFinite(p.ratio)||p.ratio<=0||p.ratio>10))
    return '按本次傷害汲取需技能結算後、明確傷害分類及正比例';
  return null;
}
export function cappedSkillConditionIssue(c:any):string|null {
  if(c.c==='action_damage_kind_cmp'&&(!category.includes(c.p?.kind)||!compare.includes(c.p?.op)||
    !Number.isFinite(c.p?.amount)||c.p.amount<0))return '本次傷害結算量比較需明確類型、運算及非負點數';
  return null;
}

export const RECEIPT_UTILITY_ACTION_FIELDS: Record<string, readonly string[]> = {
  round_damage_guard_enable: ['key'],
  round_damage_guard_apply: ['key','ratio','base','max','aura'],
  heal_with_receipt: ['ratio','shield','barrier','damageType','doubleBelow'],
  drain_flat_hp_threshold: ['amount','doubleBelow'],
  turn_attachment_lock_now: [],
  turn_ignore_opp_boost_now: [],
  bench_hp_damage_per_receipt: ['side','ratio','type'],
  pp_zero_highest_capacity: [],
  entry_fatal_rebirth: ['key','hpRatio','restorePp'],
  battle_damage_accumulate: ['key','ratio'],
  battle_damage_apply: ['key','types'],
};
export const RECEIPT_UTILITY_CONDITION_FIELDS: Record<string, readonly string[]> = {
  round_attack_receipt: ['who','op','amount'],
  received_action_skill_damage: ['op','amount'],
};
const keyOk = (x: unknown) => typeof x === 'string' && x.length > 0 && x.length <= 160;
const pos = (x: unknown) => typeof x === 'number' && Number.isFinite(x) && x > 0;
const cmpOps = ['高於','不小於','等於','不高於','低於'];

export function receiptUtilityActionIssue(op:string,p:any,trig:string):string|null {
  if(op.startsWith('round_damage_guard_') && !keyOk(p.key)) return '當回合受傷次數須有識別碼';
  if(op==='round_damage_guard_enable'&&!['opp_used_skill','opp_after_skill'].includes(trig))return '受傷次數須以實際使用與行動後配對';
  if(op==='round_damage_guard_apply'&&(trig!=='incoming_nontrue'||!pos(p.ratio)||p.ratio>=1||!Number.isSafeInteger(p.base)||p.base<1||!Number.isSafeInteger(p.max)||p.max<p.base||p.max>100||p.aura!==undefined&&!keyOk(p.aura)))return '每筆非真實傷害減免須百分比、正整數次數及可選資源鍵';
  if(op==='heal_with_receipt'&&(!pos(p.ratio)||p.ratio>10||p.shield!==undefined&&typeof p.shield!=='boolean'||p.barrier!==undefined&&typeof p.barrier!=='boolean'||p.damageType!==undefined&&!['固定','百分比','真實'].includes(p.damageType)||!p.shield&&!p.barrier&&!p.damageType))return '實際恢復量轉換需正比例及明確用途';
  if((op==='heal_with_receipt'||op==='drain_flat_hp_threshold')&&p.doubleBelow!==undefined&&(!pos(p.doubleBelow)||p.doubleBelow>1))return '翻倍血線需0至100%比例';
  if(op==='drain_flat_hp_threshold'&&(!Number.isSafeInteger(p.amount)||p.amount<1||!pos(p.doubleBelow)))return '固定體力吸取須正點數及翻倍血線';
  if(['turn_attachment_lock_now','turn_ignore_opp_boost_now'].includes(op)&&trig!=='stat_boost_cleared')return '當回合能力視圖或附加失效需正式消強結算';
  if(op==='bench_hp_damage_per_receipt'&&(!['self','opp','both'].includes(p.side)||!pos(p.ratio)||p.ratio>1||!['固定','百分比','真實'].includes(p.type)))return '場下逐隻體力比例傷害需明確範圍、比例及分類';
  if(op==='entry_fatal_rebirth'&&(!['entrance','fatal'].includes(trig)||!keyOk(p.key)||!pos(p.hpRatio)||p.hpRatio>1||p.restorePp!==undefined&&typeof p.restorePp!=='boolean'))return '登場後重生需正式登場／致死事件及有效復生比例';
  if(op==='battle_damage_accumulate'&&(!keyOk(p.key)||!pos(p.ratio)||p.ratio>20))return '累計增傷需識別碼及正增幅';
  if(op==='battle_damage_apply'&&(trig!=='outgoing'||!keyOk(p.key)||!Array.isArray(p.types)||!p.types.length||new Set(p.types).size!==p.types.length||p.types.some((x:string)=>!['skill_attack','skill_attribute','skill_extra_action','fixed','percent'].includes(x))))return '累計增傷需造成傷害時點與明確分類';
  return null;
}
export function receiptUtilityConditionIssue(c:Record<string,any>,trig:string):string|undefined {
  if(!Object.hasOwn(RECEIPT_UTILITY_CONDITION_FIELDS,c.c))return;
  const p=c.p||{};
  if(!cmpOps.includes(p.op)||!Number.isFinite(p.amount)||p.amount<0)return '傷害收據門檻需有限數字與明確比較';
  if(c.c==='round_attack_receipt'&&(trig!=='round_end'||!['self','opp','either'].includes(p.who)))return '本回合受到攻擊傷害須回合末與指定方';
  if(c.c==='received_action_skill_damage'&&trig!=='opp_after_skill')return '當次受技能傷害須於對手行動結果讀取';
}
