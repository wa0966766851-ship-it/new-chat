import type { KitEntry } from '../../effects/effectSystem.schema';
import type { Stmt, Trigger } from '../../blocks/model';
import { SEQUENCE_TRIGGERS } from '../../effects/sequenceTriggers';
import { action, property } from '../reviewedSequenceSkillKits';

const a = action;
const c = (name:string,p:Record<string,any>)=>({c:name,p,label:name});
const act=(...acts:ReturnType<typeof a>[]):Stmt=>({acts});
const when=(cond:ReturnType<typeof c>,...acts:ReturnType<typeof a>[]):Stmt=>({cond:[cond],acts});
const success=(...acts:ReturnType<typeof a>[]):Stmt=>({chain:'success',acts});
const fail=(...acts:ReturnType<typeof a>[]):Stmt=>({chain:'fail',acts});
const teamAura='shendai_taboo_elements';
const guard='nontrue_after_foe_skill';
const bonus='round_low_attack_damage';
const up=(v:number)=>a('stat',{side:'self',stats:['全屬性'],v});
const absorb=(ratio:number)=>a('drain',{type:'百分比',base:'最大體力',of:'opp',ratio});
const status=(name:string,turns?:number)=>a('status',{side:'opp',status:name,chance:100,...(turns?{turns}:{})});
const fullHp=()=>a('heal',{side:'self',ratio:1});
const invalid=(turns:number)=>a('invalid_turns',{kind:'屬性',turns});

/** Effects reference the approved source text, not a separately copied/rephrased version. */
export function buildGrassKit(soulText:string,skills:Record<string,string>):{soul:KitEntry[];skills:Record<string,KitEntry[]>;needs:string[]} {
  const soul:KitEntry[]=[];
  const skillKits:Record<string,KitEntry[]>={};
  let target=soul,source:'skill'|'soulmark'='soulmark', lines=soulText.split(/\r?\n/), order=0;
  const raw=(clause:string)=>{
    const found=lines.find(line=>line.trim().replace(/^>+\s*/,'')===clause);
    if(found===undefined)throw new Error('缺少神代·麗莎布布原文：'+clause);
    return found;
  };
  const entry=(clause:string,trig:Trigger,body:Stmt[])=>{
    const text=raw(clause);
    target.push({ codeId:'effect_sequence',node:SEQUENCE_TRIGGERS[trig] as KitEntry['node'],source,
      role:source==='soulmark'?'innate':'attached',order:order++,customText:text,
      params:{clause:{raw:text,marker:source==='soulmark'?'>':'🎯',trig,parsed:true,body}},
    });
  };
  const skill=(name:string,prio?:number)=>{
    if(!skills[name])throw new Error('缺少神代·麗莎布布技能原文：'+name);
    target=skillKits[name]=[];source='skill';lines=skills[name].split(/\r?\n/);order=0;
    if(lines.some(line=>line.trim()==='必中'))target.push(property(raw('必中'),'sure_hit',true,order++));
    if(prio)target.push(property(raw('先制:+'+prio),'base_priority',prio,order++));
  };
  const spell=(clause:string,...acts:ReturnType<typeof a>[])=>entry(clause,'use',[act(...acts)]);
  const timer=(turns:number,trig:Trigger,body:Stmt[],label:string,next=false,initial=false)=>
    a('timed',{turns,trig,body,label,from:next?'next':'now',...(initial?{initial:true}:{})});
  const refreshOnly=()=>[when(c('team_aura_active',{id:teamAura,side:'self'}),a('clear_turn',{side:'opp'}),status('感染',3))];
  entry('消除對手回合類效果並令對手感染3回合','entrance',refreshOnly());
  entry('令自身當回合每次受到的非真實傷害減半1次','opp_used_skill',[act(a('round_damage_guard_enable',{key:guard}))]);
  entry('令自身當回合每次受到的非真實傷害減半1次','opp_after_skill',[act(a('round_damage_guard_enable',{key:guard}))]);
  entry('本場戰鬥神代禁忌元素每變化1次回合數則減半次數+1(最多減半5次)','incoming_nontrue',
    [act(a('round_damage_guard_apply',{key:guard,ratio:.5,base:1,max:5,aura:teamAura}))]);
  const hurt=c('received_action_skill_damage',{op:'高於',amount:300});
  entry('恢復自身最大體力的1/2並獲得等同於恢復量的護盾與護罩','opp_after_skill',[when(hurt,a('heal_with_receipt',{ratio:.5,shield:true,barrier:true}))]);
  entry('消除對手能力提升狀態','opp_after_skill',[when(hurt,a('stat_clear',{side:'opp',kind:'up'}))]);

  const low=c('round_attack_receipt',{who:'either',op:'不高於',amount:300});
  entry('本場戰鬥自身每次造成的攻擊傷害、固定傷害、百分比傷害提升50%','round_end',[when(low,a('battle_damage_accumulate',{key:bonus,ratio:.5}))]);
  entry('本場戰鬥自身每次造成的攻擊傷害、固定傷害、百分比傷害提升50%','outgoing',[act(a('battle_damage_apply',{key:bonus,types:['skill_attack','fixed','percent']}))]);
  entry('令對手100%寄生並吸取對手最大體力1/3','round_end',[when(low,status('寄生'),absorb(1/3))]);

  entry('自身全屬性+1並恢復所有技能5點PP值','phase_end',[act(up(1),a('pp_op',{side:'self',mode:'recover',amount:5}))]);
  entry('當回合無視對手能力提升狀態並令對手所有技能附加效果失效','phase_end',[
    act(timer(2,'stat_boost_cleared',[
      act(a('turn_ignore_opp_boost_now',{}),a('turn_attachment_lock_now',{})),
    ],'能力提升消除監看',true)),
  ]);
  entry('消除對手回合類效果並令對手感染3回合','phase_end',refreshOnly());
  const birth={key:'shendai-grass-rebirth',hpRatio:1,restorePp:false};
  entry('本場登場後限1次','entrance',[act(a('entry_fatal_rebirth',birth))]);
  entry('自身強制存活重生，解除自身所處異常狀態並令對手100%感染','fatal',[
    act(a('entry_fatal_rebirth',birth)),
    success(a('cure_status',{side:'self'}),status('感染')),
  ]);

  skill('神代·金光綠葉');
  entry('消除對手回合類效果','use',[act(a('clear_turn',{side:'opp'})),success(up(1))]);
  entry('反轉自身能力下降狀態','use',[act(a('stat_reverse',{side:'self',kind:'down'})),success(absorb(1/3))]);
  entry('依序100%令對手寄生、中毒、感染','use',[
    act(a('status_seq',{list:['寄生','中毒','感染'],side:'opp',chance:100,countFailures:true,exactFailures:true})),
    when(c('last_amount',{op:'高於',amount:0}),a('bench_hp_damage_per_receipt',{side:'both',ratio:.2,type:'真實'})),
  ]);
  spell('令對手下2回合無法主動切換精靈',a('switch_lock_scoped',{side:'opp',scope:'team',next:true,turns:2}));

  skill('神代·飛葉風暴');
  spell('3回合內自身抵擋受到的致命一擊',a('crit_block_turns',{turns:3}));
  spell('3回合內令對手使用的屬性技能無效',invalid(3));
  spell('3回合內免疫能力下降狀態與控制類異常狀態',a('immune_statdown_turns',{turns:3}),a('immune_status_turns',{turns:3,reflect:false,cls:'控制類'}));
  spell('恢復自身所有技能全部PP值',a('pp_restore_slots',{side:'self'}));
  spell('恢復自身最大體力1/1',fullHp());

  skill('神代·強力吸取',3);
  entry('吸取對手能力提升狀態','use',[act(a('stat_steal',{mode:'吸取'})),success(invalid(3))]);
  spell('吸取對手300點固定體力',a('drain_flat_hp_threshold',{amount:300,doubleBelow:.5}));
  spell('2回合內自身受到的固定傷害和百分比傷害減少95%',
    ...['固定','百分比'].map(kind=>a('dmg_mod_turns',{side:'self',dir:'in',kind,reduce:.95,turns:2})));
  entry('命中後100%令對手寄生','after_hit',[act(status('寄生')),fail(a('pp_zero_highest_capacity',{}))]);

  skill('神代·花草護體');
  spell('5回合內免疫並反彈所有受到的異常狀態',a('immune_status_turns',{turns:5,reflect:true,cls:''}));
  spell('3回合內受到的技能傷害轉化為自身體力',a('damage_to_heal_turns',{kind:'技能',turns:3}));
  entry('將自身能力下降狀態反饋給對手','use',[act(a('stat_transfer_down',{requireOpponentApplied:true})),success(a('status_seq',{list:['中毒','感染'],side:'opp',chance:100}))]);

  skill('神代·寄生種子');
  entry('命中後100%令對手寄生','after_hit',[act(status('寄生'))]);
  spell('4回合內每回合使用技能吸取對手能力提升狀態',timer(4,'self_skill',[act(a('stat_steal',{mode:'吸取'}))],'寄生種子能力吸取',false,true));
  spell('4回合內每回合使用技能吸取對手最大體力的1/3',
    timer(4,'self_skill',[act(a('drain_checked_then',{type:'百分比',ratio:1/3,measure:'lost',threshold:1,
      belowBody:[act(a('dmg',{type:'真實',base:'最大體力',of:'opp',ratio:1/3}))]}))],'寄生種子體力吸取',false,true));

  skill('神代·光合作用');
  spell('5回合內免疫並反彈所有受到的異常狀態',a('immune_status_turns',{turns:5,reflect:true,cls:''}));
  spell('5回合內將每次受到的技能傷害轉化為自身體力',a('damage_to_heal_turns',{kind:'技能',turns:5}));
  spell('5回合內每回合使用技能附加300點真實傷害',timer(5,'self_skill',[
    when(c('stage',{side:'self',kind:'up',neg:false}),a('dmg',{flat:300,type:'真實'})),
    when(c('stage',{side:'self',kind:'up',neg:true}),a('dmg',{flat:600,type:'真實'})),
  ],'光合作用附傷',false,true));
  spell('4回合內若對手使用屬性技能',timer(4,'opp_status',[act(a('damage_cap_turns',{side:'self',dir:'in',kind:'技能',cap:350,turns:2,next:true}))],'光合作用承傷監控'));

  skill('神代·花草能量');
  entry('全屬性+1，對手處於中毒狀態時強化效果翻倍','use',[
    when(c('has_status',{side:'opp',status:'中毒'}),up(2)),
    when(c('has_status',{side:'opp',status:'中毒',neg:true}),up(1)),
  ]);
  spell('5回合內每回合使用技能恢復自身最大體力的1/3並造成等量百分比傷害',
    timer(5,'self_skill',[act(a('heal_with_receipt',{ratio:1/3,doubleBelow:.5,damageType:'百分比'}))],'花草能量恢復與附傷',false,true));
  spell('5回合內使用技能附加對手等同於自身雙防值150%的百分比傷害',
    timer(5,'self_skill',[act(a('dmg',{base:'stat:防禦和特防',of:'self',ratio:1.5,type:'百分比'}))],'花草能量雙防附傷',false,true));
  spell('下2回合自身造成的攻擊傷害翻倍',a('damage_multiplier_turns',{side:'self',dir:'out',kind:'攻擊',mult:2,turns:2,next:true}));
  spell('下2回合令自身所有技能先制+2',a('prio_turns',{v:2,turns:2,next:true}));

  return {soul,skills:skillKits,needs:[]};
}
