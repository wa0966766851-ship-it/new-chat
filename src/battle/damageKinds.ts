/**
 * 傷害範圍（kind）的統一選項（2026-12-01）。增減傷、固定減傷、傷害上限等以「範圍」篩選的積木共用。
 * - 全部：任何傷害。
 * - 攻擊：攻擊技能的主傷害（skill_attack，不含附加的 X 系技能傷害）。
 * - 物理／特殊：攻擊傷害，再依本次技能分類（damageComp.skillCategory，主攻擊結算時由引擎寫入）篩選。
 * - 技能：攻擊傷害＋X 系技能傷害（屬性技能傷害、附加技能傷害）。
 * - 非真實：真實傷害以外的全部。
 * - 固定／百分比／真實：對應粉字、百分比、真實傷害。
 */
export const DAMAGE_KINDS = ['全部', '攻擊', '物理', '特殊', '技能', '非真實', '固定', '百分比', '真實'] as const;
export type DamageKind = typeof DAMAGE_KINDS[number];
/** 原文用語 → 範圍：「物理攻擊」→物理、「所有」→全部，其餘照字面。 */
export function damageKindOf(word?: string): DamageKind | undefined {
  if (!word) return undefined;
  const w = word.replace(/(?:攻擊)?傷害$/, '').replace(/攻擊$/, '') || '攻擊';
  const map: Record<string, DamageKind> = { 所有: '全部', 全部: '全部', 物理: '物理', 特殊: '特殊', 技能: '技能', 非真實: '非真實', 固定: '固定', 百分比: '百分比', 真實: '真實', 攻擊: '攻擊' };
  return map[w] ?? (word.startsWith('攻擊') ? '攻擊' : undefined);
}
export const isDamageKind = (k: unknown): k is DamageKind => typeof k === 'string' && (DAMAGE_KINDS as readonly string[]).includes(k);
