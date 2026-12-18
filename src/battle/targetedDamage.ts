import {findBattleUnit} from './battleTargeting';
import type { SharedContextDeps } from './contextBuilders';
import { buildDamageAPIs } from './contextBuilders';
import type { BattleState } from '../components/BattleManager';
import type { BattleEventContext } from '../effects/types';
import { isTeamRegistryKey } from './stateScopes';
import {getAttackImmunity,ignoresAttackImmunity} from './attackImmunity';
import {hasDamageTargetTransfer,transferredDamageTargets} from './damageTargeting';
import {isolationBlocks,isolationNote} from './isolation';

/** 用同一傷害管線投影指定持有者，僅讀取投影、不改在場指標。 */
export function targetedDamageAPI(shared: SharedContextDeps): NonNullable<BattleEventContext['applyDamageToElf']> {
  return (side, id, amount, type, opts) => {
    const find = () => findBattleUnit<import('../types').Elf>(shared.syncStateRef.current[`${side}Team`],id);
    const target = find();
    if (!target) return 0;
    const current=shared.syncStateRef.current;
    const source=current[`${shared.side}Team`].find(e=>(e.battleId||e.id)===(shared.self.battleId||shared.self.id))||shared.self;
    // 孤立標記（battle/isolation）：場上／場下不能互相指定為附加效果的對象。
    if(isolationBlocks(current,shared.side,source,side,id,type==='true'?'true':'nontrue')){shared.pushEffect({type:'log',side:shared.side,data:{text:isolationNote(current,shared.side,source),type:'effect'}});return 0;}
    if(side!==shared.side&&hasDamageTargetTransfer(source)){
      const ctx=shared.getBattleEventContext(shared.side,true,shared.moveIndex,source);
      const targets=transferredDamageTargets(source,shared.side,side,current[`${shared.side}Team`],1,ctx.rng||Math.random);
      const recipient=targets?.[0];if(!recipient)return 0;
      const percentBasis=opts?.percentBasis||(type==='percent'&&target.maxHp>0?{base:target.maxHp,ratio:amount/target.maxHp}:undefined);
      return targetedDamageAPI(shared)(shared.side,recipient.battleId||recipient.id,amount,type,{...opts,percentBasis});
    }
    const projected = {
      get current(): BattleState {
        const c = shared.syncStateRef.current;
        const e = find() || target;
        if ((c[side].battleId || c[side].id) === id) return c;
        const bank = c[`${side}ElfState`]?.[id];
        const teamKeys = Object.fromEntries(Object.entries(c[`${side}RegistryState`] || {}).filter(([key]) => isTeamRegistryKey(key)));
        return { ...c, [side]: e, [`${side}ActiveIndex`]: c[`${side}Team`].indexOf(e),
          // 投影受方時保留真正場上來源的銀行；同隊目標不借用來源或其他隊員狀態。
          [`${side}ElfState`]:{...c[`${side}ElfState`],[(c[side].battleId||c[side].id)]:{registry:c[`${side}RegistryState`],timers:c[`${side}Timers`]}},
          [`${side}Timers`]: [...(c[`${side}Timers`] || []).filter(t => t.scope === 'team'), ...(bank?.timers || [])],
          [`${side}RegistryState`]: { ...teamKeys, ...(bank?.registry || {}) } };
      },
    };
    if(type==='skill_attack'){
      const reg=projected.current[`${side}RegistryState`],imm=getAttackImmunity(reg);
      if(imm&&!ignoresAttackImmunity(shared.self,shared.syncStateRef.current[`${shared.side}RegistryState`],shared.skill)){
        const ctx=shared.getBattleEventContext(side,true,shared.moveIndex,target);
        if(imm.kind==='count')ctx.setPlayerState(imm.key,imm.left-1);
        ctx.addLog(`${target.name}免疫了攻擊。`,'effect');return 0;
      }
    }
    const api = buildDamageAPIs({ ...shared, syncStateRef: projected,
      pushEffect: effect => shared.pushEffect(effect.type === 'damage' ? { ...effect,
        data: { ...effect.data, targetId: id, reaction: opts?.reaction,
          onSettled: receipt => { effect.data.onSettled?.(receipt); opts?.onSettled?.(receipt); } } } : effect),
      getBattleEventContext: (owner, hit, move, self, entrance) => {
        const ctx = shared.getBattleEventContext(owner, hit, move, self || (owner === side ? find() : undefined), entrance);
        if (owner !== side) Object.defineProperty(ctx, 'target', { configurable: true, enumerable: true, get: find });
        Object.defineProperty(ctx, `${side}Timers`, { configurable: true, enumerable: true, get: () => projected.current[`${side}Timers`] });
        // 同陣營轉移仍保留真正造成者；不能把投影受方當成攻方魂印。
        if(self&&(self.battleId||self.id)===(shared.self.battleId||shared.self.id))Object.defineProperty(ctx,'target',{configurable:true,enumerable:true,get:find});
        return ctx;
      },
    });
    if (type === 'true') return api.applyTrueDamage(side, amount, opts?.label);
    if (type === 'fixed' || type === 'percent') return api.applyPinkDamage(side, amount, opts?.label, undefined, undefined, type,{onCalculated:opts?.onCalculated,pure:opts?.pure,reaction:opts?.reaction,percentBasis:opts?.percentBasis} as any);
    return api.applySkillTypeDamage(side, amount, opts?.label, { elem: opts?.elem, applyTypeMatchup: opts?.applyTypeMatchup,formulaSkill:opts?.formulaSkill,isCrit:opts?.isCrit,
      category: type === 'skill_attack' || type === 'skill_extra_action' ? type : 'skill_attribute',
      ...(type === 'skill_attack' ? { node: 'attack_damage' as const } : {}) });
  };
}
