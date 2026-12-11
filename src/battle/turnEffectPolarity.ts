import type {Timer} from './timers';
/**
 * 回合類效果分類（2026-12-01 使用者規則，見百科「回合類效果分類」）。依執行參數判斷，不讀顯示文字：
 * - positive 正面：只對持有者有利（免疫、先制提升、增傷、減傷、定時恢復／吸取、對敵附加異常…）。
 * - negative 負面：只對持有者不利（技能無效、附加效果失效、先制下降、受傷增加、減疗、無法切換…）。
 * - mixed 正負兼具：同一個效果同時含有利與不利部分（例：攻擊提升但受到傷害增加）。不拆半個計時器。
 * - neutral 中性：既非有利也非不利，或無法由參數判斷的程式（計數、紀錄、條件觸發的轉交）。
 * 計時器可用 polarity 欄位明確指定，指定值優先。
 */
export type TurnEffectPolarity='positive'|'negative'|'neutral'|'mixed';
/** 消除／判定的篩選：positive、negative 都包含正負兼具（整個消除）；neutral、mixed 只認自己；all＝全部。 */
export type TurnEffectFilter=TurnEffectPolarity|'all';
export const TURN_EFFECT_FILTERS:readonly TurnEffectFilter[]=['all','positive','negative','neutral','mixed'];

function flags(t:Timer){
 const q=(t.payload||{}) as any,p={...q,...q.block};
 const negative=!!(p.invalid||p.addInvalid||p.boostInvalid||p.prio<0||p.priorityBoostValue<0||p.ppMult>1||p.dmgIn>0||p.dmgOut<0||p.dmgOutReduce>0||p.dmgOutMult<1||p.recoveryReductionPercent||p.ppRecoveryReductionPercent||p.lockSwitch||p.preventAction||p.inherentInvalid||p.disablePriority||p.incomingAttackCritical||p.incomingPhysicalSkillMultiplier>1||p.priorityDelta<0||p.statusInflictGuard||p.dmgInMult>1);
 let positive=!!(p.immune||p.reflect||p.immuneStatus||p.immuneStatusTurns||p.reflectStatusTurns||p.immuneStatDownTurns||p.statusGuard||p.prio>0||p.priorityDelta>0||p.priorityBoostTurns||p.dmgOut>0||p.dmgOutMult>1||p.dmgIn<0||(p.dmgInMult!==undefined&&p.dmgInMult<1)||p.crit||p.first||p.rebirth||p.survive||p.stageGuard||p.incomingSkillDmgCapTurns||p.immuneAttackTurns);
 // 已知的定時回復／吸取／向敵方施加效果屬於持有者收益；向自身施加不利效果屬於負面。
 const acts=(p.body||[]).flatMap((s:any)=>[...(s.acts||[]),...(s.elseActs||[])]);
 const good=(a:any)=>['heal','heal_flat','cure_status','pp_op'].includes(a.op)&&a.p?.side!=='opp'||
  ['drain','drain_checked_then','dmg','pp_drain_slots'].includes(a.op)&&a.p?.side!=='self'||
  a.op==='status'&&a.p?.side==='opp'||a.op==='stat'&&(a.p?.side==='self'&&a.p?.v>0||a.p?.side==='opp'&&a.p?.v<0);
 const bad=(a:any)=>a.op==='status'&&a.p?.side==='self'||a.op==='stat'&&(a.p?.side==='self'&&a.p?.v<0||a.p?.side==='opp'&&a.p?.v>0)||
  ['dmg','drain'].includes(a.op)&&a.p?.side==='self'||['heal','heal_flat'].includes(a.op)&&a.p?.side==='opp';
 const actNeg=acts.some(bad);
 if(acts.length&&acts.every((a:any)=>good(a)||bad(a))&&acts.some(good))positive=true;
 return {positive,negative:negative||actNeg&&acts.every((a:any)=>good(a)||bad(a))};
}

export function turnEffectPolarity(t:Timer):TurnEffectPolarity{
 if(['positive','negative','neutral','mixed'].includes(String(t.polarity)))return t.polarity as TurnEffectPolarity;
 const f=flags(t);
 return f.positive&&f.negative?'mixed':f.negative?'negative':f.positive?'positive':'neutral';
}

/** 篩選是否命中：「消除正面／負面回合類效果」一併消除正負兼具。 */
export function matchesTurnEffectFilter(t:Timer,filter?:TurnEffectFilter):boolean{
 if(!filter||filter==='all')return true;
 const p=turnEffectPolarity(t);
 if(filter==='positive')return p==='positive'||p==='mixed';
 if(filter==='negative')return p==='negative'||p==='mixed';
 return p===filter;
}
