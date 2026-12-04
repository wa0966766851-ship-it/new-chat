import { damageKindOf, type DamageKind } from '../../src/battle/damageKinds';

/** 稽核分類只記錄原文明示與有依據的推定；不把「技能類型」誤當成傷害類型。 */
export function classifyDamageText(text: string) {
  const evidence: { kind: DamageKind; text: string; inferred: boolean }[] = [];
  let rest = text.replace(/(全部|所有|非真實|物理|特殊|攻擊|技能|固定|百分比|真實)(?:的)?(?:攻擊)?(?:的)?(?:技能)?(?:的)?傷害/g, (match, word) => {
    const kind = damageKindOf(word);
    if (kind) evidence.push({ kind, text: match, inferred: false });
    return '';
  });
  // 2026-12-03 使用者確認：此最低值只放在攻擊公式，後續防護正常生效。
  rest = rest.replace(/(?:本次)?造成(?:的)?傷害(?:不少於|不低於)\d+(?:點)?/g, match => {
    evidence.push({kind:'攻擊',text:match,inferred:true});return '';
  });
  // 使用者確認的舊官方句型：只有增減／上限上下文中未指定類型的傷害才推定為技能傷害。
  rest = rest.replace(/(?:造成|受到|所受)(?:的)?傷害(?=提升|增加|減少|降低|減半|翻倍|加倍|不超過|上限|為|低於|高於|超過)/g, match => {
    evidence.push({ kind: '技能', text: match, inferred: true });
    return '';
  });
  return { damageKinds: [...new Set(evidence.map(e => e.kind))], damageEvidence: evidence,
    damageNeedsReview: /傷害/.test(rest), damageKindInferred: evidence.some(e => e.inferred) };
}
