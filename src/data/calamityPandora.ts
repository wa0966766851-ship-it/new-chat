import type {Elf} from '../types';
import {authoredEntry as e,authoredSkill as skill,operation as a,actions as act,condition as c} from './authoredKitTools';
import {property} from './reviewedSequenceSkillKits';
/**
 * 起始災厄.潘朵拉（5056；2026-11-30 使用者提供）。屬性、種族值與效果全以使用者文本為準；
 * 立繪與動作預設用最新皮膚「夜宴餘杯·潘多拉」（1400893），可切換萌皮「災厄萌妃」（1400334）。不使用原本外觀。
 * 只用通用積木（blocks/ops/stageShieldRules、linkedTeam 能力視圖規則），引擎不含本精靈名稱。
 */
export const PANDORA_SOUL_TEXT=[
 '每次登場時:',
 '>體力上限提升200點',
 '',
 '常駐效果:',
 '>將自身所處的能力下降狀態視為2倍同等級能力提升狀態',
 '>自身處於能力下降狀態時免疫對手對自身與是否處於能力下降狀態時的相應觸發效果且選擇使用技能時不受PP值限制',
 '',
 '回合開始時:',
 '>令敵我雙方全屬性-1且至少降至全屬性-1',
 '>>然後若對手體力不高於自身',
 '>>>當回合自身先制+1且造成攻擊傷害提升100%',
 '>執行前述效果後任一方不處於全屬性弱化狀態',
 '>>則取消上述效果中對手體力不高於自身條件必定觸發且直到下回合回合結束時自身免疫所有控制類異常',
 '>>3回合內對手受到、造成的技能傷害克制倍數為優於己方的最優屬性',
 '',
 '戰鬥階段結束時:',
 '>恢復自身最大體力⅓並造成等量百分比傷害',
 '>>恢復前自身體力低於對手時則恢復體力後額外吸取對手最大體力⅓',
 '>>恢復後自身體力不低於對手則100%令對手遲鈍',
 '>>>未觸發則下2回合對手無法主動切換精靈且受到攻擊傷害計算克制倍數時取自身所選擇使用的技能中所擁有屬性的最優系別的克制倍數',
].join('\n');

const soul=(text:string,trig:string,body:any[],order:number)=>e(text,trig,body,order,'soulmark',true);
const line=(text:string,trig:string,body:any[],order:number)=>e(text,trig,body,order,'skill',false);
const flag=(key:string,value=true)=>a('flag_set',{key,value,thisRound:true});
const isFlag=(key:string,neg=false)=>c('player_state',{key,equals:true,thisRound:true,...(neg?{neg:true}:{})});
const selfDown=()=>c('stage',{side:'self',kind:'down'});
const hpLow=(side:string,ratio:number)=>c('hp_ratio',{side,op:'低於',ratio});
/** 「自身處於能力下降狀態時先制+1且必定命中」：條件固有效果。 */
const downProperty=(text:string,kind:'base_priority'|'sure_hit',value:number|boolean,order:number)=>{
 const entry=property(text,kind,value,order);entry.params.conditions=[{c:'stage',p:{side:'self',kind:'down'},label:'自身處於能力下降'}];return entry;
};
const DOWN_TEXT='自身處於能力下降狀態時先制+1且必定命中';

const BREAK='pdBreakRound',BOOST='pdBoostRound',LOW='pdLowBeforeHeal';
const SOUL_KIT=[
 soul('每次登場時體力上限提升200點','entrance',[act(a('maxhp_add',{side:'self',amount:200}))],0),
 soul('將自身所處的能力下降狀態視為2倍同等級能力提升狀態；自身處於能力下降狀態時免疫對手對自身與是否處於能力下降狀態時的相應觸發效果','entrance',[act(a('stage_view_rule',{selfDownAsUpMult:2,immuneDownChecks:true}))],1),
 soul('自身處於能力下降狀態時選擇使用技能時不受PP值限制','entrance',[act(a('skill_rules',{ppLimitWhenStatDown:true}))],2),
 soul('回合開始時令敵我雙方全屬性-1且至少降至全屬性-1；然後若對手體力不高於自身則當回合自身先制+1且造成攻擊傷害提升100%；執行前述效果後任一方不處於全屬性弱化狀態則取消對手體力條件必定觸發、直到下回合回合結束時自身免疫所有控制類異常，且3回合內對手受到、造成的技能傷害克制倍數為優於己方的最優屬性','round_start',[
  act(flag(BOOST,false),flag(BREAK,false)),
  act(a('stat',{side:'both',stats:['全屬性'],v:-1})),
  act(a('stage_ceiling',{side:'both',max:-1})),
  {cond:[c('hp_cmp',{side:'opp',op:'不高於'})],acts:[flag(BOOST)]},
  {cond:[c('stage_all',{side:'self',kind:'down',neg:true})],acts:[flag(BREAK),flag(BOOST)]},
  {cond:[c('stage_all',{side:'opp',kind:'down',neg:true})],acts:[flag(BREAK),flag(BOOST)]},
  {cond:[isFlag(BOOST)],acts:[a('prio_turns',{turns:1,v:1,current:true}),a('dmg_mod_turns',{side:'self',dir:'out',kind:'攻擊',boost:1,turns:1})]},
  {cond:[isFlag(BREAK)],acts:[a('immune_status_turns',{turns:2,cls:'控制類'}),a('matchup_favor_turns',{turns:3})]},
 ],3),
 soul('戰鬥階段結束時恢復自身最大體力⅓並造成等量百分比傷害；恢復前自身體力低於對手時則恢復體力後額外吸取對手最大體力⅓；恢復後自身體力不低於對手則100%令對手遲鈍，未觸發則下2回合對手無法主動切換精靈且受到攻擊傷害計算克制倍數時取自身所選擇使用的技能中所擁有屬性的最優系別','phase_end',[
  act(flag(LOW,false)),
  {cond:[c('hp_cmp',{side:'self',op:'低於'})],acts:[flag(LOW)]},
  act(a('heal',{side:'self',ratio:1/3}),a('dmg_equal',{type:'百分比'})),
  {cond:[isFlag(LOW)],acts:[a('drain',{ratio:1/3})]},
  // 恢復後體力低於對手＝未觸發；不低於但遲鈍未成功附加＝未觸發。
  {cond:[c('hp_cmp',{side:'self',op:'低於'})],acts:[a('no_switch',{turns:2,next:true}),a('incoming_best_part_turns',{turns:2,next:true})]},
  {cond:[c('hp_cmp',{side:'self',op:'不低於'})],acts:[a('status',{side:'opp',status:'遲鈍',chance:100})]},
  {chain:'fail',acts:[a('no_switch',{turns:2,next:true}),a('incoming_best_part_turns',{turns:2,next:true})]},
 ],4),
];

const SKILLS=[
 skill('斷魂逆影','邪靈.神秘','特殊',100,20,3,[
  property('先制+3','base_priority',3,0),
  downProperty(DOWN_TEXT,'base_priority',1,1),downProperty(DOWN_TEXT,'sure_hit',true,2),
  line('反轉對手能力提升狀態，反轉成功則對手遲鈍，未觸發則消除對手回合類效果與能力提升狀態','use',[
   act(a('stat_reverse',{side:'opp',kind:'up'})),
   {chain:'success',acts:[flag('pdReverseHit'),a('status',{side:'opp',status:'遲鈍',chance:100})]},
   {chain:'fail',acts:[a('clear_turn',{side:'opp'}),a('stat_clear',{side:'opp',kind:'up'})]},
  ],3),
  line('2回合內對手屬性技能附加效果失效且受到攻擊傷害翻倍','use',[act(a('add_invalid_turns',{kind:'屬性',turns:2}),a('dmg_mod_turns',{side:'opp',dir:'taken',kind:'攻擊',boost:1,turns:2}))],4),
  line('吸取對手最大體力¼，自身體力低於最大體力½時效果翻倍','use',[act(a('drain',{ratio:1/4,x2If:hpLow('self',.5)}))],5),
 ]),
 skill('魔盒反噬','邪靈.神秘','特殊',100,20,3,[
  property('先制+3','base_priority',3,0),
  downProperty(DOWN_TEXT,'base_priority',1,1),downProperty(DOWN_TEXT,'sure_hit',true,2),
  line('使敵我雙方全屬性-1，任一方未觸發則依序100%令對手遲鈍、詛咒','use',[
   act(a('stat',{side:'self',stats:['全屬性'],v:-1,requireAll:true})),
   act(a('stat',{side:'opp',stats:['全屬性'],v:-1,requireAll:true})),
   {chain:'any_fail',acts:[a('status_seq',{side:'opp',list:['遲鈍','詛咒'],chance:100})]},
  ],3),
  line('為自身500點護盾與護罩，護盾消失時附加500點固定傷害同時使自身下1次攻擊造成的攻擊傷害翻倍，護罩消失時恢復自身5點PP值使自身下次受到攻擊傷害減半','use',[act(
   a('shield',{flat:500}),a('shield',{flat:500,kind:'barrier'}),
   a('watch',{key:'pdBoxShield',trig:'held_resource_lost',resource:'shield',text:'魔盒反噬·護盾消失',body:[act(a('dmg',{flat:500,type:'固定'}),a('dmg_mod_uses',{uses:1,boost:1,kind:'攻擊',attackOnly:true}))]}),
   a('watch',{key:'pdBoxBarrier',trig:'held_resource_lost',resource:'barrier',text:'魔盒反噬·護罩消失',body:[act(a('pp_op',{side:'self',mode:'recover',amount:5}),a('damage_multiplier_uses',{side:'self',dir:'in',kind:'攻擊',mult:.5,uses:1}))]}),
  )],4),
 ]),
 skill('災臨長夜','無屬性','屬性',0,5,1,[
  property('先制+1','base_priority',1,0),property('必中','sure_hit',true,1),
  line('5回合內免疫並反彈所有異常狀態','use',[act(a('immune_status_turns',{turns:5,reflect:true,cls:''}))],2),
  line('命中後依序100%令對手遲鈍、害怕，未觸發或對手已處於害怕狀態則令敵我雙方全屬性-1','use',[
   act(flag('pdNightDown',false)),
   {cond:[c('has_status',{side:'opp',status:'害怕'})],acts:[flag('pdNightDown')]},
   act(a('status_seq',{side:'opp',list:['遲鈍','害怕'],chance:100})),
   {chain:'fail',acts:[flag('pdNightDown')]},
   {cond:[isFlag('pdNightDown')],acts:[a('stat',{side:'both',stats:['全屬性'],v:-1})]},
  ],3),
  line('2回合內無效對手攻擊技能，觸發時令對手下次屬性技能無效','use',[act(
   a('invalid_turns',{kind:'攻擊',turns:2}),
   a('timed',{turns:2,from:'now',trig:'opp_attack',label:'災臨長夜·觸發',body:[act(a('invalid_next',{kind:'屬性',uses:1}))]}),
  )],4),
  line('3回合內對手異常回合數無法自然下降且當回合結束時受到100點真實傷害','use',[act(
   a('status_tick_freeze_turns',{side:'opp',turns:3}),
   a('timed',{turns:3,from:'now',trig:'round_end',label:'災臨長夜·真實傷害',body:[act(a('dmg',{flat:100,type:'真實'}))]}),
  )],5),
 ]),
 skill('災厄沉淵','無屬性','屬性',0,5,0,[
  property('必中','sure_hit',true,0),
  line('使自身全屬性-1，自身體力高於1/2時弱化效果翻倍','use',[{cond:[c('hp_ratio',{side:'self',op:'高於',ratio:.5})],acts:[a('stat',{side:'self',stats:['全屬性'],v:-2})],elseActs:[a('stat',{side:'self',stats:['全屬性'],v:-1})]}],1),
  line('5回合內，每回合吸取對手最大體力的1/3，自身體力低於1/2時吸取效果翻倍','use',[act(a('timed',{turns:5,from:'now',trig:'round_end',label:'災厄沉淵·吸取',body:[act(a('drain',{ratio:1/3,x2If:hpLow('self',.5)}))]}))],2),
  line('自身下2次攻擊無視對手免疫效果','use',[act(a('timed_uses',{uses:2,trig:'self_attack',kind:'攻擊',label:'災厄沉淵·無視免疫',body:[act(a('ignore',{what:'免疫'}),a('ignore',{what:'抵擋傷害'}),a('ignore',{what:'轉化傷害'}))]}))],3),
  line('下2回合自身所有技能先制+2','use',[act(a('prio_turns',{turns:2,v:2,next:true}))],4),
  // 2026-11-30 使用者補充：「反饋給對手」不受影響（stageGuard 只擋解除與反轉）。
  line('3回合內在場雙方能力下降狀態無法被解除、反轉（不包括反饋給對手）','use',[act(a('stage_guard_turns',{kind:'down',turns:3,side:'self'}),a('stage_guard_turns',{kind:'down',turns:3,side:'opp'}))],5),
 ]),
 skill('災·終焉黎明','邪靈.神秘','特殊',160,10,0,[
  property('必中','sure_hit',true,0),
  line('消除對手回合類效果，消除成功則下1次攻擊吸取額外對手300點固定體力','use',[
   act(a('clear_turn',{side:'opp'})),
   {chain:'success',acts:[a('timed_uses',{uses:1,trig:'self_after_attack',kind:'攻擊',label:'終焉黎明·下次攻擊吸取',body:[act(a('drain',{flat:300}))]})]},
  ],1),
  line('在場雙方每處於一種能力下降狀態吸取80點固定體力','use',[act(a('drain_per_stage_kinds',{flat:80,kind:'down',sides:'both'}))],2),
  line('若自身處於能力下降狀態則造成的攻擊傷害提高150%','use',[{cond:[selfDown()],acts:[a('boost',{mult:2.5,kind:'攻擊'})]}],3),
  line('吸取對手最大體力的⅓，吸取後對手體力未減少則額外附加300點真實傷害，若自身每存在1個技能PP值不為滿則上述真實傷害附加比例其中10%取消附加條件','use',[
   act(a('drain',{ratio:1/3})),
   {cond:[c('last_no_dmg')],acts:[a('dmg_counter_fraction',{flat:300,type:'真實',per:'self_nonfull_pp_skills',unit:.1,complement:true})]},
   act(a('dmg_counter_fraction',{flat:300,type:'真實',per:'self_nonfull_pp_skills',unit:.1,complement:false})),
  ],4),
 ],{fifth:true}),
];
/** 技能描述：使用者文本原句；■ 固有效果（先制、必中）、🎯 附加效果。 */
const SKILL_TEXT:Record<string,string>={
 '斷魂逆影':'■ 先制+3\n■ 自身處於能力下降狀態時先制+1且必定命中\n🎯 反轉對手能力提升狀態，反轉成功則對手遲鈍，未觸發則消除對手回合類效果與能力提升狀態\n🎯 2回合內對手屬性技能附加效果失效且受到攻擊傷害翻倍\n🎯 吸取對手最大體力¼，自身體力低於最大體力½時效果翻倍',
 '魔盒反噬':'■ 先制+3\n■ 自身處於能力下降狀態時先制+1且必定命中\n🎯 使敵我雙方全屬性-1，任一方未觸發則依序100%令對手遲鈍、詛咒\n🎯 為自身500點護盾與護罩，護盾消失時附加500點固定傷害同時使自身下1次攻擊造成的攻擊傷害翻倍，護罩消失時恢復自身5點PP值使自身下次受到攻擊傷害減半',
 '災臨長夜':'■ 先制+1\n■ 必中\n🎯 5回合內免疫並反彈所有異常狀態\n🎯 命中後依序100%令對手遲鈍、害怕，未觸發或對手已處於害怕狀態則令敵我雙方全屬性-1\n🎯 2回合內無效對手攻擊技能，觸發時令對手下次屬性技能無效\n🎯 3回合內對手異常回合數無法自然下降且當回合結束時受到100點真實傷害',
 '災厄沉淵':'■ 必中\n🎯 使自身全屬性-1，自身體力高於1/2時弱化效果翻倍\n🎯 5回合內，每回合吸取對手最大體力的1/3，自身體力低於1/2時吸取效果翻倍\n🎯 自身下2次攻擊無視對手免疫效果\n🎯 下2回合自身所有技能先制+2\n🎯 3回合內在場雙方能力下降狀態無法被解除、反轉（不包括反饋給對手）',
 '災·終焉黎明':'■ 必中\n🎯 消除對手回合類效果，消除成功則下1次攻擊吸取額外對手300點固定體力\n🎯 在場雙方每處於一種能力下降狀態吸取80點固定體力\n🎯 若自身處於能力下降狀態則造成的攻擊傷害提高150%\n🎯 吸取對手最大體力的⅓，吸取後對手體力未減少則額外附加300點真實傷害，若自身每存在1個技能PP值不為滿則上述真實傷害附加比例其中10%取消附加條件',
};
for(const s of SKILLS){s.description=SKILL_TEXT[s.name];s.isSureHit=s.kit!.some(k=>k.params?.property==='sure_hit'&&!(k.params.conditions||[]).length);}

export const CALAMITY_PANDORA_SEED={id:'5056',seerId:1400893,name:'起始災厄.潘朵拉',type:'邪靈.神秘',level:100,gender:'雌性',
 // 預設外觀：最新皮膚「夜宴餘杯·潘多拉」（素材 1400893）；萌皮「災厄萌妃」可切換。原本外觀（3396）不使用。
 path:'/seer/body/1400893.png',skinId:'pandora-banquet',
 baseStats:{hp:182,atk:70,def:112,spatk:146,spdef:112,speed:138},
 skills:SKILLS.slice(0,5),skillPool:SKILLS.map(s=>structuredClone(s)),
 soulMark:{name:'災厄',badgeChar:'厄',effectMode:'kit',effectType:'none',effectValue:0,description:PANDORA_SOUL_TEXT,kit:SOUL_KIT},
} as Omit<Elf,'calculatedStats'|'currentHp'|'maxHp'>;
