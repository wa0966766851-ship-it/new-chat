import type { DamageComputation } from '../effects/types';
import { bypassesAttackDefense } from './attackDefense';
/** 抵擋／轉化在完整增減傷、上限／保底之後，護盾與致死之前。 */
export function resolveDamageBlocking(comp:DamageComputation,amount:number):number {
  if(comp.reductionPolicy?.skillDefenseDisabled)return amount;
  const blocks=!comp.ignoreDamageBlocking&&!bypassesAttackDefense(comp,'block')?[...(comp.damageBlocks?.values()||[])]:[];
  const conversions=!bypassesAttackDefense(comp,'conversion')?[...(comp.damageConversions?.values()||[])]:[];
  if(blocks.length)comp.damageBlocks!.clear();
  if(conversions.length)comp.damageConversions!.clear();
  if(amount<=0)return amount;
  if(blocks.length) {
    for(const record of blocks)record(amount);
    return 0;
  }
  if(conversions.length) {
    // 一份傷害只能轉化一次；不存在的受傷量不產生額外恢復。
    comp.incomingDamageCancellation='conversion';conversions[0](amount);return 0;
  }
  // 依最終傷害量的免疫（BOSS 特性「免傷」「免疫反彈致命」）：真實傷害不適用。
  if(comp.conditionalImmunities?.length&&!comp.pure&&comp.damageCategory!=='true') {
    const rules=comp.conditionalImmunities;comp.conditionalImmunities=[];
    for(const immune of rules)if(immune(amount)){comp.incomingDamageImmunity=true;return 0;}
  }
  if(!bypassesAttackDefense(comp,'conversion')&&comp.partialDamageConversions?.size){
    const partial=[...comp.partialDamageConversions.values()];comp.partialDamageConversions.clear();
    for(const conversion of partial){
      const converted=Math.floor(amount*Math.min(1,Math.max(0,conversion.ratio)));
      if(converted>0){amount-=converted;conversion.apply(converted);}
    }
    if(amount===0){comp.incomingDamageCancellation='conversion';return 0;}
  }
  return amount;
}
