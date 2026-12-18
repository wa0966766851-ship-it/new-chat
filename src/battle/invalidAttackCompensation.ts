import type { BattleEventContext } from '../effects/types';
import type { KitEntry } from '../effects/effectSystem.schema';
import type { Skill } from '../types';
import { runConnectedKit } from '../effects/connectedEffects';
import { soulDefinition } from '../effects/soulDefinitionSource';
import { activeAlienTrait } from '../data/elfGroups';
import { createDamageComp } from './damagePipeline';
import { takeAttachedAttackDamage } from './attachedAttackDamage';

/**
 * 技能無效（含未命中／閃避／失明／攻擊免疫）時的獨立技能傷害（2026-12-01 使用者規則）：
 * 「無法造成攻擊傷害」只讓攻擊傷害歸 0；以下兩種本來就是另外一筆技能傷害，照樣結算：
 *  1. 保底傷害：本次攻擊傷害公式前設定的保底（damage_floor_flat／damage_floor_from_state 等寫入 damageComp.floor，
 *     或 minimumAttackDamageThisAction）。無效時沒有攻擊傷害公式，改以「保底值」重新結算一筆該技能屬性的技能傷害。
 *  2. 合併同一擊的附加 X 系技能傷害（dmg appendToAttack）：原本等攻擊傷害落地時合併，無效時單獨落地。
 * 技能自己已寫「技能無效時…保底」的（淨世洗禮頌）由該條款自行補償，這裡不重複。
 */
const FLOOR_OPS = new Set(['damage_floor_flat', 'damage_floor_from_state']);
const OUTGOING = new Set(['outgoing', 'outgoing_skill', 'outgoing_attack']);
const INVALID_TRIGS = new Set(['self_invalid', 'on_invalid']);

function floorOnly(body: any[]): any[] {
  return (body || []).map(s => ({ ...s, acts: (s.acts || []).filter((a: any) => FLOOR_OPS.has(a.op)), elseActs: s.elseActs && s.elseActs.filter((a: any) => FLOOR_OPS.has(a.op)) }))
    .filter(s => s.acts.length || s.elseActs?.length);
}
function hasFloor(body: any[]): boolean { return floorOnly(body).length > 0; }
const isAppend = (a: any) => a.op === 'dmg' && a.p?.appendToAttack === true;
const standalone = (a: any) => { const { appendToAttack, ...p } = a.p; return { ...a, p }; };
/** 固有使用條款裡「合併同一擊」的附加技能傷害；無效時改為單獨一筆（不跑同條款的其他動作）。 */
function appendEntries(kit: KitEntry[] | undefined): KitEntry[] {
  return (kit || []).filter(e => e.codeId === 'effect_sequence' && e.role === 'innate' && ['use', 'self_skill', 'self_attack'].includes(String(e.params?.clause?.trig)))
    .map(e => ({ ...e, params: { ...e.params, clause: { ...e.params.clause, body: (e.params.clause.body || []).map((s: any) => ({ ...s, acts: (s.acts || []).filter(isAppend).map(standalone), elseActs: s.elseActs?.filter(isAppend).map(standalone) })).filter((s: any) => s.acts.length || s.elseActs?.length) } } }))
    .filter(e => e.params.clause.body.length);
}

/** 只取「傷害公式前」條款中的保底動作，其餘（增減傷、計數、消耗）一律不跑。 */
function floorEntries(kit: KitEntry[] | undefined, innateOnly: boolean): KitEntry[] {
  return (kit || []).filter(e => e.codeId === 'effect_sequence' && OUTGOING.has(String(e.params?.clause?.trig)) && (!innateOnly || e.role === 'innate') && hasFloor(e.params.clause.body))
    .map(e => ({ ...e, params: { ...e.params, clause: { ...e.params.clause, body: floorOnly(e.params.clause.body) } } }));
}

export function explicitInvalidFloor(skill: Skill | undefined): boolean {
  return !!skill?.kit?.some(e => e.codeId === 'effect_sequence' && INVALID_TRIGS.has(String(e.params?.clause?.trig)) && hasFloor(e.params.clause.body));
}

/** 收集本次攻擊的保底值（不造成傷害）。 */
export function collectAttackFloor(ctx: BattleEventContext, skill: Skill): number {
  const elf: any = ctx.self;
  const comp: any = createDamageComp({ base: 0, increasePercent: 0, decreasePercent: 0, multiplier: 1, damageCategory: 'skill_attack', isIncoming: false } as any);
  const probe = Object.assign(Object.create(ctx), { damageComp: comp, skill, invalidFloorProbe: true });
  const definitions = [soulDefinition(elf), elf.trait, elf.alienTraits?.gen2Trait, elf.alienTraits?.exclusiveTrait, ...(elf.alienTraits?.exclusiveTraits || []), activeAlienTrait(elf), elf.alienTraits?.generalTrait];
  for (const def of definitions) {
    if (!def || def.effectMode !== 'kit') continue;
    const kit = floorEntries(def.kit, false);
    if (kit.length) runConnectedKit('before_damage', { ...def, kit }, probe);
  }
  if (skill.effectMode === 'kit') {
    const kit = floorEntries(skill.kit, true);
    if (kit.length) runConnectedKit('before_damage', { ...skill, kit }, probe);
  }
  return Math.max(Number(comp.floor) || 0, Number(ctx.getPlayerState?.('minimumAttackDamageThisAction')) || 0);
}

/**
 * 結算無效補償；回傳實際造成的保底傷害與附加傷害。
 * pushAttached：引擎把已完成克制與增減傷的附加傷害直接落地（不再套主公式）。
 */
export function settleInvalidAttackCompensation(ctx: BattleEventContext, skill: Skill | undefined, pushAttached: (amount: number, callbacks: any[]) => void): { floor: number; attached: number } {
  const attached = takeAttachedAttackDamage(ctx);
  if (attached.amount > 0) pushAttached(attached.amount, attached.callbacks);
  // 技能無效時固有使用條款不執行；其中合併同一擊的附加技能傷害仍是另一筆技能傷害，單獨結算。
  else if (skill?.effectMode === 'kit' && !(ctx as any).innateSkillUseHandled) {
    const kit = appendEntries(skill.kit);
    if (kit.length) runConnectedKit('on_skill_use', { ...skill, kit } as any, ctx);
  }
  if (!skill || skill.category === '屬性' || explicitInvalidFloor(skill)) return { floor: 0, attached: attached.amount };
  const floor = collectAttackFloor(ctx, skill);
  if (!(floor > 0)) return { floor: 0, attached: attached.amount };
  ctx.addLog(`🧱 技能無效：保底傷害仍以技能傷害結算（${floor}）`, 'effect');
  const dealt = Number(ctx.applySkillTypeDamage(ctx.targetSide, floor, '保底傷害', { elem: skill.type, floor, node: 'attack_damage' } as any) || 0);
  return { floor: dealt, attached: attached.amount };
}
