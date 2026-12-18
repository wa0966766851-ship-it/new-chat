import type { Act, Cond, Stmt, Trigger } from '../../blocks/model';
import type { KitEntry } from '../../effects/effectSystem.schema';
import { action as a, property } from '../reviewedSequenceSkillKits';

const AURA_ID = 'shendai_taboo_elements';
type Node = KitEntry['node'];
const nodes: Partial<Record<Trigger, Node>> = {
  battle_start:'battle_start', entrance:'on_entered', self_attack:'on_skill_use',
  self_skill:'on_skill_use', phase_end:'battle_phase_end', fatal:'self_fatal',
  use:'on_skill_use', modify_priority:'modify_priority', outgoing_skill:'before_damage',
  outgoing_attack:'before_damage', after_hit:'on_hit',
};

const c = (name:string,p:Record<string,unknown> = {}): Cond => ({ c:name,p,label:name });
const act = (...acts:Act[]): Stmt => ({ acts });
const on = (cond:Cond[],...acts:Act[]): Stmt => ({ cond,acts });
const chain = (result:'success'|'fail',...acts:Act[]): Stmt => ({chain:result,acts});
const s = (status:string,turns?:number): Act => a('status',{side:'opp',status,chance:100,...(turns===undefined?{}:{turns})});
const stat = (side:'self'|'opp',v:number,stats=['全屬性']): Act => a('stat',{side,v,stats});
const clearTurn = () => a('clear_turn',{side:'opp'});
const clearUp = () => a('stat_clear',{side:'opp',kind:'up'});
const recover = (ratio:number) => a('heal',{side:'self',ratio});
const out = (kind:'技能'|'攻擊',boost:number,turns:number) => a('dmg_mod_turns',{dir:'out',kind,boost,turns,next:true});
const block = (kind:'屬性'|'攻擊',turns:number,next=false) => a('invalid_turns',{kind,turns,...(next?{next:true}:{})});
const burn = () => a('status_seq',{list:['易燃','燒傷','焚燼'],side:'opp',chance:100});
const hp = (op:'高於'|'低於',ratio:number) => c('hp_ratio',{side:'self',op,ratio});
const opponentAbnormal = c('abnormal',{side:'opp'});
const opponentDown = c('stage',{side:'opp',kind:'down'});
const opponentBurn = c('has_status',{side:'opp',status:'燒傷'});
const opponentFlame = c('has_status',{side:'opp',status:'焚燼'});
const opponentNotBurn = c('has_status',{side:'opp',status:'燒傷',neg:true});
const opponentNotFlame = c('has_status',{side:'opp',status:'焚燼',neg:true});
const attackKind = c('skill_kind',{kind:'攻擊'});
const auraPresent = c('team_aura_active',{side:'self',id:AURA_ID});
const timer = (turns:number,trig:Trigger,body:Stmt[],initial=false) => a('timed',{turns,trig,from:'now',body,...(initial?{initial:true}:{})});
const nextAttackDamage = () => a('dmg_mod_uses',{uses:1,boost:1,kind:'攻擊',attackOnly:true});
const fifthCritKey = 'criticalMainKnockoutThisUse';
const clearedBoostsKey = 'opponentBoostsClearedThisUse';
const clearedTurnsKey = 'opponentTurnEffectsClearedThisUse';
const flagged = (key:string, neg=false) => c('player_state',{key,equals:true,fallback:false,thisRound:true,neg});
const stamp = (key:string, value:boolean) => a('flag_set',{key,value,thisRound:true});
const firstDeathNode = c('death_node',{node:1});
const watch = (trig:'kill'|'not_killed',body:Stmt[]) => a('watch',{
  key:`on_${trig}_fire_skill`,trig,actionOnly:true,body,
});
const line = (raw:string,trig:Trigger,body:Stmt[],order:number,soul=false): KitEntry => ({
  codeId:'effect_sequence',source:soul?'soulmark':'skill',role:soul?'innate':'attached',node:nodes[trig]!,
  order,customText:raw,params:{clause:{raw,trig,marker:soul?'>':'🎯',parsed:true,body}},
});
const lookup = (text:string,start:string) => {
  const found=text.split(/\r?\n/).find(v=>v.trimStart().startsWith(start));
  if (found === undefined) throw new Error(`神代·魔焰猩猩原文中找不到：${start}`);
  return found;
};
const makeSkill = (text:string) => ({
  line:(start:string,trig:Trigger,body:Stmt[],order:number) => line(lookup(text,start),trig,body,order),
  sure:(order=0) => property(lookup(text,'必中'),'sure_hit',true,order),
  priority:(n:number,order=0) => property(lookup(text,'先制'),'base_priority',n,order),
});
const onePerRound = (key:string,...acts:Act[]): Stmt => on(
  [c('player_state',{key,equals:true,fallback:false,thisRound:true,neg:true})],
  a('flag_set',{key,value:true,thisRound:true}),...acts,
);

/** 4976：原文只作展示與逐句對照；新裁定只改執行語義。 */
export function buildFireKit(soulText:string, skills:Record<string,string>): {soul:KitEntry[];skills:Record<string,KitEntry[]>;needs:string[]} {
  const soul = (start:string,trig:Trigger,body:Stmt[],order:number) => line(lookup(soulText,start),trig,body,order,true);
  const refreshed = [on([auraPresent],clearTurn(),s('焚燼',3))];
  const fireSoul: KitEntry[] = [
    soul('>>己方已存在時刷新','entrance',refreshed,1),
    soul('>自身的攻擊、特攻','battle_start',[act(a('dual_attack_snapshot',{}))],2),
    soul('>>本場戰鬥神代禁忌元素','self_attack',
      [1,2,3,4,5].map(mult=>on(
        [c('team_aura_changes',{side:'self',id:AURA_ID,min:mult-1,...(mult===5?{}:{max:mult-1})})],
        a('dual_attack_formula',{mult}),
      )),3),
    // 高一階的機率只擲一次，不拆成兩個 15% 機率。
    soul('>自身每次使用技能時15%','self_skill',[
      on([attackKind,opponentBurn],a('instant_kill',{chance:30})),
      on([attackKind,opponentNotBurn,opponentFlame],a('instant_kill',{chance:30})),
      on([c('skill_kind',{kind:'屬性'})],a('instant_kill',{chance:15})),
      on([attackKind,opponentNotBurn,opponentNotFlame],a('instant_kill',{chance:15})),
    ],4),
    soul('>>無視對手技能傷害減免','self_attack',[
      on([opponentBurn],a('ignore',{what:'百分比減傷'})),
      on([opponentNotBurn,opponentFlame],a('ignore',{what:'百分比減傷'})),
    ],5),
    soul('>>無視對手技能傷害抵擋','self_attack',
      [opponentBurn,opponentFlame].map(status=>on([status],a('ignore',{what:'抵擋傷害'}),a('ignore',{what:'轉化傷害'}))),6),
    soul('>令對手100%燒傷','phase_end',[
      on([c('phase_attack_used',{kind:'物理'})],s('燒傷')),
      {chain:'fail',cond:[c('phase_attack_used',{kind:'物理'})],acts:[s('焚燼'),a('dmg',{base:'stat:攻擊',of:'self',ratio:.3,type:'真實'})]},
      on([c('phase_attack_used',{kind:'物理'})],recover(1/3)),
    ],10),
    soul('>令對手100%焚燼','phase_end',[
      on([c('phase_attack_used',{kind:'特殊'})],s('焚燼')),
      {chain:'fail',cond:[c('phase_attack_used',{kind:'特殊'})],acts:[s('疲憊'),out('技能',1,1)]},
      on([c('phase_attack_used',{kind:'特殊'})],a('shield',{ratio:1/3})),
    ],11),
    soul('>>消除對手回合類效果並令','phase_end',refreshed,12),
    soul('>>自身強制存活','fatal',[
      on([c('player_state',{key:'fatalSurvivalOnce',equals:true,fallback:false,neg:true})],
        a('survive',{}),a('flag_set',{key:'fatalSurvivalOnce',value:true}),a('cure_status',{side:'self'}),s('焚燼')),
    ],20),
  ];

  const fifth = makeSkill(skills['神代·魔焰裂空閃']);
  const verdict = makeSkill(skills['神代·絕命火焰']);
  const punch = makeSkill(skills['神代·音速火拳']);
  const meditate = makeSkill(skills['神代·冥想']);
  const awaken = makeSkill(skills['神代·覺醒']);
  const isolate = makeSkill(skills['神代·隔絕']);

  return {soul:fireSoul,skills:{
    '神代·魔焰裂空閃':[
      fifth.sure(),
      fifth.line('消除對手能力提升','use',[
        act(stamp(clearedBoostsKey,false)),act(clearUp()),chain('success',stamp(clearedBoostsKey,true)),
      ],1),
      fifth.line('>消除成功則依序','use',[
        {live:true,cond:[flagged(clearedBoostsKey)],acts:[burn()]},
        {live:true,chain:'fail',cond:[flagged(clearedBoostsKey)],acts:[a('pp_zero_random',{count:3})]},
      ],2),
      fifth.line('3回合內每回合結束','use',[act(timer(3,'round_end',[act(a('pp_op',{side:'self',mode:'add',amount:2}))]))],3),
      fifth.line('給對手造成技能傷害時','use',[act(a('vampire',{kind:'技能',ratio:1}))],4),
      fifth.line('擊敗對手則下2回合','use',[
        act(a('flag_set',{key:fifthCritKey,value:false,thisRound:true})),
        act(watch('kill',[
          {cond:[firstDeathNode,c('player_state',{key:fifthCritKey,equals:true,fallback:false,thisRound:true})],acts:[out('攻擊',2,2)]},
          {cond:[firstDeathNode,c('player_state',{key:fifthCritKey,equals:true,fallback:false,thisRound:true,neg:true})],acts:[out('攻擊',1,2)]},
        ])),
      ],5),
      fifth.line('擊敗對手則下2回合','after_hit',[
        on([c('kill'),c('crit'),c('dmg_cmp',{op:'高於',v:0})],a('flag_set',{key:fifthCritKey,value:true,thisRound:true})),
      ],6),
      fifth.line('>若對手處於異常狀態','after_hit',[
        on([opponentAbnormal],a('vampire',{kind:'技能',ratio:1})),
        chain('success',a('dmg_from_last',{ratio:1.5,type:'真實'})),
      ],7),
      fifth.line('未擊敗對手則','use',[act(watch('not_killed',[on([firstDeathNode],clearTurn(),block('攻擊',2,true))]))],8),
    ],
    '神代·絕命火焰':[
      verdict.sure(),
      verdict.line('若自身處於能力下降','modify_priority',[on([c('stage',{side:'self',kind:'down'})],a('prio_bonus',{v:3}))],1),
      verdict.line('反轉自身能力下降','use',[act(a('stat_reverse',{side:'self',kind:'down'})),chain('success',block('屬性',3))],2),
      verdict.line('對手處於燒傷或焚燼','use',[
        on([opponentBurn],a('instant_kill',{chance:45})),
        {chain:'fail',cond:[opponentBurn],acts:[a('dmg',{base:'最大體力',of:'self',ratio:1/3,type:'百分比'})]},
        on([opponentNotBurn,opponentFlame],a('instant_kill',{chance:45})),
        {chain:'fail',cond:[opponentNotBurn,opponentFlame],acts:[a('dmg',{base:'最大體力',of:'self',ratio:1/3,type:'百分比'})]},
      ],3),
      verdict.line('未擊敗對手時','use',[act(watch('not_killed',[
        on([firstDeathNode],stat('opp',-1)),
        {chain:'fail',cond:[firstDeathNode],acts:[a('switch_lock_scoped',{side:'opp',turns:2,next:true,scope:'team'})]},
      ]))],4),
    ],
    '神代·音速火拳':[
      punch.priority(3),
      punch.line('消除對手回合類','use',[
        act(stamp(clearedTurnsKey,false)),act(clearTurn()),chain('success',stamp(clearedTurnsKey,true)),
      ],1),
      punch.line('>消除成功則依序','use',[
        {live:true,cond:[flagged(clearedTurnsKey)],acts:[burn()]},
      ],2),
      punch.line('>未觸發則吸取','use',[
        {live:true,cond:[flagged(clearedTurnsKey,true)],acts:[a('drain',{ratio:1/3})]},
      ],3),
      punch.line('對手處於能力下降','outgoing_skill',[on([opponentDown],a('dmg_mod',{dir:'out',kind:'技能',boost:1.5}))],4),
      punch.line('>若對手處於異常','outgoing_attack',[on([opponentDown,opponentAbnormal],a('dmg_mod',{dir:'out',kind:'攻擊',boost:1.5}))],5),
      punch.line('吸取對手最大體力¼','use',[act(a('drain',{ratio:.25,x2If:hp('高於',.5)}))],6),
    ],
    '神代·冥想':[
      meditate.priority(1),meditate.sure(1),
      meditate.line('5回合內免疫','use',[act(a('immune_status_turns',{turns:5,reflect:true}))],2),
      meditate.line('5回合內使用技能時','use',[act(timer(5,'self_skill',[
        act(s('焚燼')),chain('fail',a('dmg',{flat:300,type:'真實'})),
      ],true))],3),
      meditate.line('下2回合自身攻擊技能','use',[act(a('crit_turns',{turns:2,next:true}),a('sure_hit_turns',{turns:2,next:true}))],4),
      meditate.line('免疫下次受到的攻擊','use',[act(a('immune_attack_count',{count:1}))],5),
    ],
    '神代·覺醒':[
      awaken.sure(),
      awaken.line('全屬性+1','use',[act(a('stat',{side:'self',stats:['全屬性'],v:1,x2If:c('hp_cmp',{side:'self',op:'低於'})}))],1),
      awaken.line('5回合內每回合使用技能','use',[act(timer(5,'self_skill',[
        onePerRound('activeSkillRecoveryWithEqualDamageRound',a('heal',{side:'self',ratio:1/3,x2If:hp('低於',.5)}),a('dmg_equal',{type:'百分比'})),
      ],true))],2),
      awaken.line('3回合內每回合攻擊','use',[act(timer(3,'self_attack',[
        onePerRound('activeDualAttackDamageRound',a('dmg',{base:'stat:攻擊和特攻',of:'self',ratio:1.5,type:'百分比'})),
      ]))],3),
      awaken.line('下2回合內自身造成','use',[act(out('攻擊',1.5,2))],4),
      awaken.line('下2回合令自身所有技能','use',[act(a('prio_turns',{turns:2,v:2,next:true}))],5),
    ],
    '神代·隔絕':[
      isolate.sure(),
      isolate.line('4回合內每回合攻擊','use',[act(timer(4,'round_end',[
        act(stat('self',2,['攻擊','特攻'])),
        act(a('shield_per_positive_stage',{flat:100})),
      ]))],1),
      isolate.line('4回合內使用技能','use',[act(timer(4,'self_skill',[
        act(a('stat',{side:'opp',stats:['攻擊','特攻'],v:-1,stats2:['防禦','特防'],side2:'opp',v2:-2})),
        chain('fail',nextAttackDamage()),
      ],true))],2),
    ],
  },needs:[]};
}
