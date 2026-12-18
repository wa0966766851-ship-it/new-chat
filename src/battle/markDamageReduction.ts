/** 印記自帶的減傷查詢；基礎值與逐層增量分開，期限／持有者由印記容器管理。 */
export interface MarkDamageReduction {
  kind:'攻擊'|'技能'|'非真實'|'固定'|'百分比';
  ratio:number;
  perStack:boolean;
  baseRatio?:number;
  cap?:number;
  /** 逐層增量再乘上「層數階乘」m!（原文：每有1層效果則觸發的數值倍率逐層乘以當前層數，結算倍率 n=m!）。
   *  只影響 ratio×層數 的部分，baseRatio 不放大；cap 仍在最後套用（預設 100%）。 */
  scaleByFactorial?:boolean;
}
/** 層數階乘 m!；上限 12 避免溢位（自然祝福最多 5 層，120 已足夠）。 */
export function factorial(n:number):number{
  let result=1;
  for(let i=2;i<=Math.min(12,Math.max(1,Math.floor(n)));i++)result*=i;
  return result;
}
export function markDamageReductionIssue(value:unknown):string|null{
  if(!value||typeof value!=='object'||Array.isArray(value))return '印記減傷需參數物件';
  const p=value as Record<string,unknown>;
  if(Object.keys(p).some(k=>!['kind','ratio','perStack','baseRatio','cap','scaleByFactorial'].includes(k)))return '印記減傷包含未接通欄位';
  if(!['攻擊','技能','非真實','固定','百分比'].includes(p.kind as string)||typeof p.perStack!=='boolean')return '印記減傷需明確傷害類型與逐層規則';
  for(const key of ['ratio','baseRatio','cap']){
    const n=p[key];if(key!=='ratio'&&n===undefined)continue;
    if(typeof n!=='number'||!Number.isFinite(n)||n<0||n>1)return '印記減傷比例需0至100%';
  }
  if(p.baseRatio!==undefined&&!p.perStack)return '基礎加逐層減傷需開啟逐層規則';
  return null;
}
export function markDamageReductionRate(rule:MarkDamageReduction,count:number):number{
  if(markDamageReductionIssue(rule)||!Number.isFinite(count)||count<=0)return 0;
  const stackFactor=rule.scaleByFactorial?factorial(Math.max(1,Math.floor(count))):(rule.perStack?count:1);
  return Math.min(rule.cap??1,(rule.baseRatio??0)+rule.ratio*stackFactor);
}
export function markDamageReductionText(rule:MarkDamageReduction):string{
  const pct=(n:number)=>`${Math.round(n*10000)/100}%`;
  return `受到${rule.kind}傷害減少${rule.baseRatio!==undefined?`${pct(rule.baseRatio)}，每層額外${pct(rule.ratio)}`:`${rule.perStack?'每層':''}${pct(rule.ratio)}`}${rule.cap!==undefined?`，最高${pct(rule.cap)}`:''}`;
}
