import type {KitEntry} from '../effects/effectSystem.schema';
import type {Stmt} from '../blocks/model';
import {SEQUENCE_TRIGGERS} from '../effects/sequenceTriggers';
import {action as a,property} from './reviewedSequenceSkillKits';
import source from './rebirthWingSource.json';

export const WING_ENERGY='rebirth_wing_radiance';
const mark={id:WING_ENERGY,name:'神耀能量',displayChar:'耀',unit:'層',side:'self',scope:'elf',persistsOffField:true,maxCount:6,description:source.soul.split('神耀能量(層數下場後保留):')[1].split('重生之羽:')[0].trim()};
const add=(amount:number)=>a('resource_mark_add',{...mark,amount});
const subtract=(amount:number)=>a('resource_mark_subtract',{id:WING_ENERGY,side:'self',scope:'elf',amount});
const acts=(...actions: ReturnType<typeof a>[]):Stmt=>({acts:actions});
const c=(key:string,p:Record<string,unknown>={})=>({c:key,p,label:key});
const min=(amount:number)=>c('mark_count',{side:'self',id:WING_ENERGY,op:'不小於',amount});
const when=(cond:ReturnType<typeof c>[],...actions:ReturnType<typeof a>[]):Stmt=>({live:true,cond,acts:actions});
const status=(status:string,chance=100)=>a('status',{side:'opp',status,chance});
const heal=(ratio:number)=>a('heal_then',{side:'self',ratio,body:[acts(a('dmg_from_last',{ratio:1,type:'百分比'}))]});
const damageRecall=(kind:'any'|'skill',type:'固定'|'百分比')=>a('opponent_last_settled_damage',{kind,type});
const reflectHalf=()=>a('timed',{turns:1,from:'next',trig:'damaged',body:[acts(a('reflect_event_damage',{ratio:1/2,type:'百分比'}))]});
const drain=(n:number)=>a('drain',{flat:n});
const prio=(v:number,turns:number,side='self')=>a('prio_turns',{...(side==='opp'?{side}:{}),v,turns,next:true});
const follow=(chain:'success'|'fail',...actions:ReturnType<typeof a>[]):Stmt=>({chain,acts:actions});
const watch=(turns:number,trig:string,body:Stmt[])=>a('timed',{turns,from:'now',trig,body});
function entry(raw:string,trig:string,body:Stmt[],order:number,source:KitEntry['source']='skill',role:KitEntry['role']='attached'):KitEntry{
  return {codeId:'effect_sequence',node:SEQUENCE_TRIGGERS[trig] as KitEntry['node'],source,role,order,customText:raw,params:{clause:{raw,trig,parsed:true,body}}};
}

const skill=(name:string)=>[...source.normal,...source.awakened].find(s=>s.name===name)!;
function build(name:string,make:(line:(i:number,trig:string,...body:Stmt[])=>void)=>void):KitEntry[]{
  const s=skill(name),lines=s.description.split('\n'),out:KitEntry[]=[];
  if(lines.includes('必中'))out.push(property('必中','sure_hit',true,0));
  if('crit' in s && typeof s.crit==='number')out.push(property('暴擊率:'+s.crit*16+'/16','base_crit_chance',s.crit,0));
  make((i,trig,...body)=>out.push(entry(lines[i],trig,body,out.length+1,'skill',trig==='outgoing_power'?'innate':'attached')));
  return out;
}
const clear=()=>a('clear_turn',{side:'opp'});
const clearUp=()=>a('stat_clear',{side:'opp',kind:'up'});
const crit=(turns:number)=>a('crit_turns',{turns,next:true});
const recover=(ratio:number)=>a('heal',{side:'self',ratio});
const reducePp=(amount:number)=>a('pp_op',{side:'opp',mode:'reduce',amount});
const noHeal=(turns:number)=>a('recovery_reduce_turns',{side:'opp',ratio:1,turns,includePotions:true,next:false});
const executeLow=()=>when([c('hp_value',{side:'opp',op:'低於',amount:260})],a('instant_kill',{chance:100}));
const stat=(side:string,stats:string[],v:number)=>a('stat',{side,stats,v});
const negatePriority=()=>a('no_pos_prio_turns',{turns:1,next:true});
const energyPower=(flat:number)=>Array.from({length:6},(_,i)=>{
  const next=i+2;
  const cond=[min(i+1),...(next<=6?[c('mark_count',{side:'self',id:WING_ENERGY,op:'低於',amount:next})]:[])];
  return when(cond,a('boost',{power:true,add:(i+1)*flat,mult:1}));
});
const spendEnergy=()=>when([min(1),c('mark_count',{side:'self',id:WING_ENERGY,op:'低於',amount:6})],subtract(6));

export const REBIRTH_WING_SKILL_KITS:Record<string,KitEntry[]>={
  '銀霧之翼':build('銀霧之翼',line=>{
    line(1,'after_hit',acts(clear()),follow('success',prio(-2,1,'opp')));
    line(2,'after_hit',acts(clearUp()),follow('success',prio(-2,1,'opp')));
    line(3,'after_hit',{cond:[c('crit')],acts:[add(2)],elseActs:[add(1)]});
  }),
  '黎羽幻生':build('黎羽幻生',line=>{
    line(1,'after_hit',acts(stat('self',['攻擊','防禦','特攻','特防','速度','命中'],1)));
    line(2,'after_hit',acts(recover(1)));
    line(3,'after_hit',acts(crit(2)));
    line(4,'after_hit',acts(add(2)));
  }),
  '純光結界':build('純光結界',line=>{
    line(2,'after_hit',acts(a('damage_to_heal_turns',{turns:1,kind:'全部',next:false})));
    line(3,'after_hit',executeLow());
    line(4,'after_hit',acts(status('失明',70)));
  }),
  '摯金命輪':build('摯金命輪',line=>{
    line(1,'after_hit',acts(stat('opp',['全屬性'],-1)));
    line(2,'after_hit',acts(watch(4,'opp_used_status',[acts(reducePp(2))])));
  }),
  '無上天命劍':build('無上天命劍',line=>{line(0,'use',acts(a('ignore',{what:'攻擊免疫'})));line(1,'after_hit',acts(damageRecall('any','固定')));line(2,'not_killed',acts(reflectHalf()));line(3,'kill',acts(add(2)));}),
  '正義天啟歌':build('正義天啟歌',line=>{
    line(1,'use',...energyPower(50),spendEnergy());
    line(2,'use',acts(a('ignore',{what:'傷害限制'})));
    line(3,'after_hit',when([c('first_move',{neg:true})],a('invalid_turns',{kind:'攻擊',turns:1,next:true})));
  }),
  '天語銀裁':build('天語銀裁',line=>{
    line(1,'after_hit',acts(clear()),follow('success',prio(-4,1,'opp')));
    line(2,'after_hit',acts(clearUp()),follow('success',status('臣服')),follow('fail',a('drain',{ratio:1/3,base:'最大體力',of:'opp'}),negatePriority()));
    line(3,'after_hit',when([c('crit')],add(2),noHeal(2)));
    line(4,'self_invalid',when([c('skill_invalid')],add(2),clear(),clearUp(),status('臣服')));
  }),
  '曦羽涅槃':build('曦羽涅槃',line=>{
    line(1,'after_hit',acts(stat('self',['攻擊','速度'],2),stat('self',['防禦','特防','命中'],1),stat('opp',['全屬性'],-1)));
    line(2,'after_hit',acts(recover(1),a('dmg_from_last',{ratio:1,type:'百分比'})));
    line(3,'after_hit',acts(crit(2)));
    line(4,'after_hit',acts(add(2)));
    line(5,'after_hit',acts(prio(3,2)));
  }),
  '無量光輪':build('無量光輪',line=>{
    line(2,'after_hit',acts(a('damage_to_heal_turns',{turns:2,kind:'技能',next:false})));
    line(3,'after_hit',executeLow());
    line(4,'after_hit',acts(watch(4,'opp_used_status',[acts(reducePp(4))])));
    line(5,'after_hit',acts(watch(4,'opp_used_attack',[acts(status('臣服'))])));
    line(6,'after_hit',acts(a('status_seq',{side:'opp',list:['失明','失神'],chance:100})));
    // 原文「任一項未觸發或均觸發」涵蓋 0、1、2 次成功，仍由正常異常免疫流程判定疲憊。
    line(7,'after_hit',acts(status('疲憊')));
  }),
  '天命斷罪劍':build('天命斷罪劍',line=>{
    line(1,'use',acts(a('ignore',{what:'攻擊免疫'})));
    line(2,'after_hit',when([c('ignore_success',{what:'攻擊免疫'})],a('ignore_next',{what:'攻擊免疫'})));
    line(3,'after_hit',acts(damageRecall('skill','百分比')));
    line(4,'not_killed',acts(reflectHalf()));
    line(5,'kill',acts(add(2)));
    line(6,'not_killed',when([min(1)],subtract(1)),follow('success',a('switch_lock',{side:'opp',turns:2,next:true})));
  }),
  '天啟封魔曲':build('天啟封魔曲',line=>{
    line(1,'use',acts(a('ignore',{what:'傷害限制'})));
    line(2,'after_hit',when([c('ignore_success',{what:'傷害限制'})],a('ignore_next',{what:'傷害限制'})));
    line(3,'use',acts(a('ignore',{what:'百分比減傷'})));
    line(4,'after_hit',when([c('ignore_success',{what:'百分比減傷'})],a('ignore_next',{what:'百分比減傷'})));
    line(5,'after_hit',acts(clear()),follow('success',status('臣服')));
    line(7,'after_hit',acts(a('stat_steal',{mode:'吸取',reverse:true})),follow('success',drain(300)));
    line(9,'use',acts(...Array.from({length:6},(_,i)=>a('flag_set',{key:'wingRadianceSpent'+(i+1),value:false}))),...energyPower(80),...Array.from({length:6},(_,i)=>{
      const n=i+1,below=n<6?[c('mark_count',{side:'self',id:WING_ENERGY,op:'低於',amount:n+1})]:[];
      return when([min(n),...below],a('flag_set',{key:'wingRadianceSpent'+n,value:true}),...(n<6?[subtract(n)]:[]));
    }));
    line(10,'after_hit',...Array.from({length:6},(_,i)=>when([c('player_state',{key:'wingRadianceSpent'+(i+1),equals:true})],drain(80*(i+1)))));
    line(12,'after_hit',acts(a('drain',{ratio:1/3,base:'最大體力',of:'opp'})),when([c('last_no_dmg')],status('神悔')));
    line(14,'after_hit',acts(a('timed',{turns:2,from:'next',trig:'opp_before_attack',body:[when([c('first_move',{neg:true})],a('invalid_next',{kind:'攻擊',uses:1}))]})));
  }),
};

const raw=(i:number)=>source.soul.split('\n').find(x=>x.startsWith(i+'層:'))!;
const soul=(i:number,trig:string,...body:Stmt[])=>entry(raw(i),trig,body,i,'soulmark','innate');
const soulLines=source.soul.split('\n');
const link=(line:string,trig:string,op:string)=>{
  const e=entry(line,trig,[acts(a(op,{key:'teamRebirthWingLink'}))],0,'soulmark','innate');
  e.params.clause.observer={includeDead:true};
  return e;
};
export const REBIRTH_WING_SOUL_KIT:KitEntry[]=[
  entry(soulLines.find(x=>x.startsWith('>己方道具欄位'))!,'battle_start',[acts(a('grant_item',{side:'self',itemId:'rebirth_wing_feather',count:1}))],0,'soulmark','innate'),
  entry(soulLines.find(x=>x.startsWith('重生之羽:'))!,'resource_changed',[acts(a('unlock_item_on_resource_spend',{itemId:'rebirth_wing_feather',resourceId:WING_ENERGY}))],0,'soulmark','innate'),
  link(soulLines.find(x=>x.startsWith('>有100%令'))!,'team_defeated','revive_bench_and_link'),
  link(soulLines.find(x=>x.startsWith('>>>重生之翼重生'))!,'team_entrance','revive_linked_owner'),
  entry(soulLines.find(x=>x.includes('克制倍數最低'))!,'before_skill',[when([c('skill_kind',{kind:'攻擊'})],a('minimum_matchup',{value:1}))],0,'soulmark','innate'),
  entry(soulLines.find(x=>x.startsWith('重生之羽:'))!,'before_skill',[when([c('player_state',{key:'teamRebirthWingLink:featherUsed',equals:true})],a('flag_set',{key:'forceHitOnInvalidThisAction',value:true}))],0,'soulmark','innate'),
  soul(2,'resource_changed',when([min(2)],a('cure_status',{side:'self'}))),
  soul(1,'incoming_nontrue',when([min(1)],a('incoming_halve_per_mark',{id:WING_ENERGY,excludeFixedAt:4}))),
  soul(4,'incoming',when([min(4)],a('immune_reflect_fixed',{}))),
  soul(2,'before_status',when([min(2)],a('status_guard',{cls:''}))),
  soul(2,'before_stat_change',when([min(2)],a('stat_drop_guard',{}))),
  soul(3,'self_after_use',when([min(3)],heal(1/2),a('pp_steal_all_slots',{amount:1,lowThreshold:0,lowSealTurns:1,sealOnLow:false}))),
  soul(3,'round_end',when([min(3)],heal(1/2),a('pp_steal_all_slots',{amount:1,lowThreshold:0,lowSealTurns:1,sealOnLow:false}))),
  soul(5,'modify_priority',when([min(5),c('skill_kind',{kind:'攻擊'})],a('prio_bonus',{v:1}))),
  soul(5,'after_hit',when([min(5),c('skill_kind',{kind:'攻擊'})],a('drain',{flat:80,perMark:{side:'self',id:WING_ENERGY}}))),
  soul(6,'outgoing_attack',when([min(6)],a('boost',{mult:17,kind:'攻擊'}))),
  soul(6,'kill',when([min(6)],a('prio_next',{uses:1,v:3}))),
];
