import type { Skill } from '../types';

/** 技能分類優先於舊資料的系別。只投影顯示，不改戰鬥公式或轉化來源。 */
export function skillDisplayType(skill:Pick<Skill,'type'|'category'>):string {
  if(skill.category==='屬性')return '無屬性';
  const type=String(skill.type || '').trim();
  return !type || ['--','無','屬性','无属性','無屬性'].includes(type)?'無屬性':type;
}
export function skillDisplayTypeLabel(skill:Pick<Skill,'type'|'category'>):string {
  const type=skillDisplayType(skill);
  return type==='無屬性'?type:type.replace(/系$/,'')+'系';
}

/** 外框暴擊率（固有屬性 base_crit_chance；無條件者）：回傳「n/16」，沒有則 undefined。 */
export function skillFrameCrit(skill:Pick<Skill,'kit'>):string|undefined {
  const entry=(skill.kit||[]).find((k:any)=>k.codeId==='skill_property'&&k.params?.property==='base_crit_chance'&&!(k.params?.conditions||[]).length);
  if(!entry)return undefined;
  const value=Number((entry.params as any).value);
  return Number.isFinite(value)?`${Math.round(value*16)}/16`:undefined;
}

/**
 * 外框基礎命中率：無條件固有屬性 base_accuracy 優先，其次技能欄位 accuracy。
 * 命中率與必中是兩種資料（必中＝不做命中判定、不被閃避；命中率＝命中判定的基礎值），外框分開顯示。
 */
export function skillFrameAccuracy(skill:Pick<Skill,'kit'|'accuracy'>):number {
  const entry=(skill.kit||[]).find((k:any)=>k.codeId==='skill_property'&&k.params?.property==='base_accuracy'&&!(k.params?.conditions||[]).length);
  const value=Number(entry ? (entry.params as any).value : skill.accuracy);
  return Number.isFinite(value)?value:100;
}
