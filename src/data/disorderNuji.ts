import type {Elf} from '../types';
import {authoredEntry as e,authoredSkill as skill,operation as a,actions as act,condition as c} from './authoredKitTools';
import {property} from './reviewedSequenceSkillKits';
/**
 * 無序·怒殛（5057；2026-11-30 使用者提供）：古爾扎迪進化，使用相同立繪與動作（925）。
 * 效果全以使用者文本為準；只用通用積木（blocks/ops/stageShieldRules），引擎不含本精靈名稱。
 */
export const NUJI_SOUL_TEXT=[
 '專屬特性-',
 '回合開始時:',
 '>隨機令自身3種屬性+3',
 '>隨機令對手3種屬性-3',
 '>>若觸發前敵我雙方護盾、護罩任一項存在時額外解除自身狂暴外的異常狀態且改為自身全屬性+3/對手全屬性-3且造成攻擊傷害不小於雙方護盾、護罩的總和且無視對手護盾承受傷害效果',
 '',
 '常駐效果:',
 '>自身每次能力狀態發生變化時',
 '>>恢復自身最大體力⅓並附加雙方等量護罩(重複疊加時改為刷新護罩至等同於自身最大體力⅓)',
 '>對手每次能力狀態發生變化時',
 '>>附加對手最大體力⅓百分比傷害並附加雙方等量護盾(重複疊加時改為刷新護盾至等同於對手最大體力⅓)',
 '>每次前述效果觸發時吸取對手所有技能1點PP值並恢復自身技能相同位置',
 '>>若對手吸取後技能PP值不大於1則2回合內該技能與其相同類型的技能附加效果失效且無法附加雙方任一方異常狀態',
].join('\n');
const MADNESS_TEXT='自身存在背包內時敵我雙方處於狂暴異常時異常回合數不會減少，且己方受到非衍化類、附屬類異常時將其視為衍化類異常並於當回合結束時衍化為狂暴';
const GUARDIAN_TEXT=[
 '>戰鬥中被視為異能精靈',
 '>登場時令己方所有能力值總和低於自身且每項能力值均不大於自身的額外精靈消逝(每次最多消逝3個)，每消逝一隻額外精靈自身雙防值提升20%',
 '>自身存活在背包內時，對手每次選擇技能時該技能每有2點PP值',
 '>>當回合己方在場精靈每次受到固定傷害、百分比傷害額外減半1次',
 '>自身存活在背包內時，己方其他在場精靈若存在護盾或護罩且當回合存在降低體力恢復效果時',
 '>>消除己方在場精靈回合類效果並為該精靈增加護盾與護罩總和100%的體力值',
].join('\n');
const APOSTLE_TEXT='>對異能精靈造成傷害翻倍且擊敗後令其消逝';

const soul=(text:string,trig:string,body:any[],order:number,cond:any[]=[])=>e(text,trig,body,order,'soulmark',true,cond);
const line=(text:string,trig:string,body:any[],order:number)=>e(text,trig,body,order,'skill',false);
const flag=(key:string,value=true)=>a('flag_set',{key,value,thisRound:true});
const isFlag=(key:string,neg=false)=>c('player_state',{key,equals:true,thisRound:true,...(neg?{neg:true}:{})});
const SHIELDED='njShieldedRound',FLOOR='njProtectionFloor';
const steal=()=>a('pp_steal_all_slots',{amount:1,lowThreshold:1,lowSealTurns:2});

const SOUL_KIT=[
 soul('回合開始時隨機令自身3種屬性+3、隨機令對手3種屬性-3；若觸發前敵我雙方護盾、護罩任一項存在時額外解除自身狂暴外的異常狀態，且改為自身全屬性+3／對手全屬性-3','round_start',[
  act(flag(SHIELDED,false)),
  {cond:[c('shield',{side:'self'})],acts:[flag(SHIELDED)]},
  {cond:[c('shield',{side:'opp'})],acts:[flag(SHIELDED)]},
  {live:true,cond:[isFlag(SHIELDED)],acts:[a('snapshot_protections',{key:FLOOR}),a('cure_status_except',{side:'self',exclude:['狂暴']}),a('stat',{side:'self',stats:['全屬性'],v:3}),a('stat',{side:'opp',stats:['全屬性'],v:-3})]},
  {live:true,cond:[isFlag(SHIELDED,true)],acts:[a('stat_random',{side:'self',count:3,v:3}),a('stat_random',{side:'opp',count:3,v:-3})]},
 ],0),
 soul('護盾、護罩存在時觸發的回合：造成攻擊傷害不小於雙方護盾、護罩的總和且無視對手護盾承受傷害效果','outgoing_attack',[
  {cond:[isFlag(SHIELDED)],acts:[a('damage_floor_from_state',{key:FLOOR})]},
 ],1),
 soul('護盾、護罩存在時觸發的回合：無視對手護盾承受傷害效果','self_attack',[{cond:[isFlag(SHIELDED)],acts:[a('ignore',{what:'護盾'})]}],4),
 soul('自身每次能力狀態發生變化時恢復自身最大體力⅓並附加雙方等量護罩(重複疊加時改為刷新護罩至等同於自身最大體力⅓)；吸取對手所有技能1點PP值並恢復自身技能相同位置，吸取後PP值不大於1的技能類型2回合內附加效果失效','team_stat_changed',[
  act(a('heal',{side:'self',ratio:1/3})),
  act(a('protection_add_or_refresh',{sides:'both',kind:'barrier',refreshRatio:1/3,refreshOf:'self'})),
  act(steal()),
 ],2,[c('owner_on_field'),c('stat_event_side',{side:'self'})]),
 soul('對手每次能力狀態發生變化時附加對手最大體力⅓百分比傷害並附加雙方等量護盾(重複疊加時改為刷新護盾至等同於對手最大體力⅓)；吸取對手所有技能1點PP值並恢復自身技能相同位置，吸取後PP值不大於1的技能類型2回合內附加效果失效','team_stat_changed',[
  act(a('dmg',{type:'百分比',base:'最大體力',of:'opp',ratio:1/3})),
  act(a('protection_add_or_refresh',{sides:'both',kind:'shield',refreshRatio:1/3,refreshOf:'opp'})),
  act(steal()),
 ],3,[c('owner_on_field'),c('stat_event_side',{side:'opp'})]),
];
const trait=(name:string,description:string,kit:any[])=>({name,description,effectMode:'kit' as const,kit});
const MADNESS=trait('瘋狂',MADNESS_TEXT,[
 soul('自身存在背包內時敵我雙方處於狂暴異常時異常回合數不會減少','team_battle_start',[act(a('status_tick_freeze_while_alive',{statuses:['狂暴']}))],0),
 soul('己方受到非衍化類、附屬類異常時將其視為衍化類異常並於當回合結束時衍化為狂暴','team_status_received',[act(a('evolve_received_status',{to:'狂暴',turns:3}))],1),
]);
const GUARDIAN=trait('黑暗守護者',GUARDIAN_TEXT,[
 soul('戰鬥中被視為異能精靈','team_battle_start',[act(a('elf_trait',{flag:'isAlienElf',value:true}))],0),
 soul('登場時令己方所有能力值總和低於自身且每項能力值均不大於自身的額外精靈消逝(每次最多消逝3個)，每消逝一隻額外精靈自身雙防值提升20%','entrance',[act(a('vanish_weaker_extras',{max:3,ratio:.2}))],1),
 soul('自身存活在背包內時，對手每次選擇技能時該技能每有2點PP值，當回合己方在場精靈每次受到固定傷害、百分比傷害額外減半1次','team_opponent_skill_selected',[act(a('selected_pp_halving_round',{perPp:2}))],2),
 soul('自身存活在背包內時，己方其他在場精靈若存在護盾或護罩且當回合存在降低體力恢復效果時，消除己方在場精靈回合類效果並為該精靈增加護盾與護罩總和100%的體力值','team_round_end',[act(a('guardian_protection_heal',{ratio:1}))],3),
]);
const APOSTLE=trait('無序星魂使徒',APOSTLE_TEXT,[
 soul('對異能精靈造成傷害翻倍','outgoing_attack',[{cond:[c('alien',{side:'opp'})],acts:[a('dmg_mod',{dir:'out',kind:'攻擊',boost:1})]}],0),
 soul('擊敗異能精靈後令其消逝','kill',[{cond:[c('defeated_alien')],acts:[a('vanish_defeated',{})]}],1),
]);

const sure=(order:number)=>property('必中','sure_hit',true,order);
const SKILLS=[
 skill('狂野重擊','地面','物理',30,20,3,[
  property('先制+3','base_priority',3,0),sure(1),
  line('消除對手能力提升狀態，消除成功則自身全屬性+1','use',[act(a('stat_clear',{side:'opp',kind:'up'})),{chain:'success',acts:[a('stat',{side:'self',stats:['全屬性'],v:1})]}],2),
  line('將自身能力下降狀態反饋給對手，附加成功則對手全屬性-1，反饋失敗則解除自身能力下降狀態','use',[
   act(a('stat_transfer_down',{requireOpponentApplied:true})),
   {chain:'success',acts:[flag('njFeedback'),a('stat',{side:'opp',stats:['全屬性'],v:-1})]},
   {chain:'fail',acts:[a('stat_clear',{side:'self',kind:'down'})]},
  ],3),
  line('自身攻擊連擊次數+3，自身每處於一種強化狀態則技能連擊數+1，對手每處於一種弱化狀態則技能連擊數+1，每次連擊額外獨立吸取對手1次15點固定體力','use',[act(a('combo_add_by_stages',{base:3,drainPerHit:15}))],4),
 ]),
 skill('地脈之鎧','無屬性','屬性',0,5,0,[
  sure(0),
  line('5回合內自身免疫並反彈所有異常狀態','use',[act(a('immune_status_turns',{turns:5,reflect:true,cls:''}))],1),
  line('命中後100%令對手害怕，未觸發則2回合內自身使用技能反轉對手能力提升狀態','use',[
   act(a('status',{side:'opp',status:'害怕',chance:100})),
   {chain:'fail',acts:[a('timed',{turns:2,from:'now',trig:'self_skill',label:'地脈之鎧·反轉',body:[act(a('stat_reverse',{side:'opp',kind:'up'}))]})]},
  ],2),
  line('4回合內自身使用技能吸取對手300點固定體力，吸取體力後對手體力未減少則附加對手300點真實傷害','use',[act(a('timed',{turns:4,from:'now',trig:'self_skill',label:'地脈之鎧·吸取',body:[
   act(a('drain',{flat:300})),{cond:[c('last_no_dmg')],acts:[a('dmg',{flat:300,type:'真實'})]},
  ]}))],3),
  line('己方精靈下次主動切換或死亡切換登場時進入石化狀態3回合並抵擋下次受到的攻擊傷害','use',[act(a('on_next_switch_in',{side:'self',after:'now',resource:'none',ratio:1,label:'地脈之鎧·登場',body:[
   act(a('status',{side:'self',status:'石化',turns:3,chance:100})),act(a('block_attack',{count:1})),
  ]}))],4),
 ]),
 skill('巨石之怒','無屬性','屬性',0,5,0,[
  sure(0),
  line('3回合內自身使用技能自身特攻、雙防+2、速度-1、命中+2','use',[act(a('timed',{turns:3,from:'now',trig:'self_skill',label:'巨石之怒·能力',body:[
   act(a('stat',{side:'self',stats:['特攻','雙防'],v:2,stats2:['速度'],side2:'self',v2:-1}),a('stat',{side:'self',stats:['命中'],v:2})),
  ]}))],1),
  line('恢復自身全部體力並造成對手等量百分比傷害','use',[act(a('heal',{side:'self',ratio:1}),a('dmg_equal',{type:'百分比'}))],2),
  line('下2次攻擊自身必定打出致命一擊且無視對手免疫、抵擋、轉化技能傷害效果','use',[act(
   a('crit_uses',{uses:2}),
   a('timed_uses',{uses:2,trig:'self_attack',kind:'攻擊',label:'巨石之怒·無視',body:[act(a('ignore',{what:'免疫'}),a('ignore',{what:'抵擋傷害'}),a('ignore',{what:'轉化傷害'}))]}),
  )],3),
  line('3回合內自身使用技能令對手速度、命中-3，未觸發則2回合內對手攻擊技能PP值不會高於1','use',[act(a('timed',{turns:3,from:'now',trig:'self_skill',label:'巨石之怒·削弱',body:[
   act(a('stat',{side:'opp',stats:['速度','命中'],v:-3,requireAll:true})),
   {chain:'fail',acts:[a('pp_cap_turns',{side:'opp',kind:'攻擊',cap:1,turns:2})]},
  ]}))],4),
 ]),
 skill('萬物歸元','地面','特殊',0,1,0,[
  sure(0),
  // 執行順序：先套用「含出手當回合不消耗PP」，本技能PP維持，再令雙方PP等同本技能目前PP。
  line('3回合內(含出手當回合)自身使用技能不消耗PP值','use',[act(a('pp_free_turns',{turns:3}))],1),
  line('令雙方所有技能PP值等同於此技能當前PP值','use',[act(a('pp_match_current_skill',{}))],2),
  line('出手時消除雙方回合類效果、護盾、護罩並附加對手等同於消除量的百分比傷害','use',[act(a('clear_turn',{side:'both'}),a('clear_protections_damage',{}))],3),
  line('平均雙方能力等級','use',[act(a('stage_average',{}))],4),
 ]),
 skill('殛.天崩地裂','地面','物理',160,5,0,[
  sure(0),
  line('消除對手回合類效果，消除成功則100%令對手石化','use',[act(a('clear_turn',{side:'opp'})),{chain:'success',acts:[a('status',{side:'opp',status:'石化',chance:100})]}],1),
  line('命中後100%令對手眩暈，未觸發則吸取對手最大體力⅓','use',[act(a('status',{side:'opp',status:'眩暈',chance:100})),{chain:'fail',acts:[a('drain',{ratio:1/3})]}],2),
  line('在場雙方每擁有1個技能PP值為滿，則額外吸取1次對手100點體力(每次吸取獨立計算)','use',[act(a('drain_repeat_by_counter',{flat:100,per:'sides_full_pp_skills'}))],3),
  line('在場雙方每擁有1個技能PP值不為滿，則造成攻擊傷害提升40%','use',[act(a('boost',{mult:1,perInc:.4,per:'sides_nonfull_pp_skills',kind:'攻擊'}))],4),
 ],{fifth:true}),
];
/** 技能描述：使用者文本原句（威力／先制／PP／命中率屬於技能外框，不寫進描述）；■ 固有效果、🎯 附加效果。 */
const SKILL_TEXT:Record<string,string>={
 '狂野重擊':'■ 先制+3\n■ 必中\n🎯 消除對手能力提升狀態，消除成功則自身全屬性+1\n🎯 將自身能力下降狀態反饋給對手，附加成功則對手全屬性-1，反饋失敗則解除自身能力下降狀態\n🎯 自身攻擊連擊次數+3，自身每處於一種強化狀態則技能連擊數+1，對手每處於一種弱化狀態則技能連擊數+1，每次連擊額外獨立吸取對手1次15點固定體力',
 '地脈之鎧':'■ 必中\n🎯 5回合內自身免疫並反彈所有異常狀態\n🎯 命中後100%令對手害怕，未觸發則2回合內自身使用技能反轉對手能力提升狀態\n🎯 4回合內自身使用技能吸取對手300點固定體力，吸取體力後對手體力未減少則附加對手300點真實傷害\n🎯 己方精靈下次主動切換或死亡切換登場時進入石化狀態3回合並抵擋下次受到的攻擊傷害',
 '巨石之怒':'■ 必中\n🎯 3回合內自身使用技能自身特攻、雙防+2、速度-1、命中+2\n🎯 恢復自身全部體力並造成對手等量百分比傷害\n🎯 下2次攻擊自身必定打出致命一擊且無視對手免疫、抵擋、轉化技能傷害效果\n🎯 3回合內自身使用技能令對手速度、命中-3，未觸發則2回合內對手攻擊技能PP值不會高於1',
 '萬物歸元':'■ 必中\n🎯 令雙方所有技能PP值等同於此技能當前PP值\n🎯 3回合內(含出手當回合)自身使用技能不消耗PP值\n🎯 出手時消除雙方回合類效果、護盾、護罩並附加對手等同於消除量的百分比傷害\n🎯 平均雙方能力等級',
 '殛.天崩地裂':'■ 必中\n🎯 消除對手回合類效果，消除成功則100%令對手石化\n🎯 命中後100%令對手眩暈，未觸發則吸取對手最大體力⅓\n🎯 在場雙方每擁有1個技能PP值為滿，則額外吸取1次對手100點體力(每次吸取獨立計算)\n🎯 在場雙方每擁有1個技能PP值不為滿，則造成攻擊傷害提升40%',
};
for(const s of SKILLS){s.description=SKILL_TEXT[s.name];s.isSureHit=true;}

export const DISORDER_NUJI_SEED={id:'5057',seerId:925,name:'無序·怒殛',type:'地面',level:100,weight:2000,
 // 古爾扎迪進化，使用相同立繪與動作（925）。
 path:'/seer/body/925.png',
 baseStats:{hp:180,atk:144,def:130,spatk:70,spdef:130,speed:96},
 skills:SKILLS.slice(0,5),skillPool:SKILLS.map(s=>structuredClone(s)),
 soulMark:{name:'無序',badgeChar:'序',effectMode:'kit',effectType:'none',effectValue:0,description:NUJI_SOUL_TEXT,kit:SOUL_KIT},
 alienTraits:{gen2Trait:MADNESS,exclusiveTraits:[GUARDIAN,APOSTLE]},
} as Omit<Elf,'calculatedStats'|'currentHp'|'maxHp'>;
