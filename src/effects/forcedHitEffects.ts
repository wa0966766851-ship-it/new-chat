import type {BattleEventContext} from './types';
import type {Skill} from '../types';
import {runConnectedKit} from './connectedEffects';
import {requestSkillRecalculation} from '../battle/skillRecalculation';
import {teamForcedHitPower} from '../battle/forcedHitRules';
import {evalCond} from '../blocks/runtime';
import {kitEntryIssue} from './effectConnection';

export {hasForcedHitEffects} from '../battle/forcedHitRules';
/** 只查本技能自己已接通的威力公式條款；不借用魂印／特性／外部狀態的變威力。 */
export function skillHasPowerChange(skill:Skill,ctx:BattleEventContext):boolean{
  const data={powerComp:{power:Number(skill.power)||0,finalMultiplier:1},skill};
  const local=Object.assign(Object.create(ctx),{skill,effectEventData:data,forcedHitEffects:true});
  const st={last:null,lastAmount:0,event:{trig:'outgoing_power' as const,data}};
  const matches=(conds:any[]|undefined)=>(conds||[]).every(c=>['chance','mark_chance'].includes(c.c)||evalCond(local,c,st)===true);
  return (skill.kit||[]).some(e=>{
    if(e.source!=='skill'||e.role==='carried'||kitEntryIssue(e))return false;
    if(e.codeId==='skill_property'&&e.params.property==='stage_power')return matches(e.params.conditions);
    if(e.node!=='modify_power'||e.codeId!=='effect_sequence')return false;
    const clause=e.params.clause;
    if(!matches(clause.cond))return false;
    return clause.body.some((stmt:any)=>(stmt.cond&&!matches(stmt.cond)?stmt.elseActs:stmt.acts)?.some((a:any)=>['power_mod','mark_step_power','power_multiplier','power_from_last','power_add_stat','power_per_full_pp'].includes(a.op)||a.op==='boost'&&a.p?.power));
  });
}
/** 強制執行本技能固有效果與命中效果，不重放已正常執行的固有使用條款、攜帶或無效／擊敗入口。 */
export function runForcedHitEffects(ctx:BattleEventContext,skill:Skill,kind:'invalid'|'miss'|'evade'|'immune'):void {
  const forcedCtx=Object.assign(Object.create(ctx),{skill,forcedHitEffects:true,additionalEffectsEnabled:true,mainSkillHpReduced:0,damageDealt:0,killed:false});
  const definition={...skill,kit:(skill.kit||[]).filter(e=>e.source==='skill'&&e.role!=='carried'&&['on_skill_use','on_hit'].includes(e.node)&&!(kind!=='invalid'&&e.node==='on_skill_use'&&e.role==='innate'))};
  runConnectedKit('on_skill_use',definition,forcedCtx);
  runConnectedKit('on_hit',definition,forcedCtx);
  ctx.setPlayerState('forceHitReplayDoneThisAction',true);
  // 只允許技能來源的變威力／連擊啟動主傷害重算；技能規則附加給指定後續技能的威力仍屬技能效果。
  if(ctx.getPlayerState('skillPowerChangedThisAction')||skillHasPowerChange(skill,forcedCtx)||teamForcedHitPower(forcedCtx)>0)requestSkillRecalculation(ctx,{powerMultiplier:1,forced:true});
}
