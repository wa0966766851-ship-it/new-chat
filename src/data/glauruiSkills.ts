import {authoredEntry as e,authoredSkill as skill,operation as a,actions as act,condition as c} from './authoredKitTools';
import type {KitEntry} from '../effects/effectSystem.schema';
import {property} from './reviewedSequenceSkillKits';
import {punishProgram, GL_RECALC} from './glauruiSoulKit';
/** 暴亂·格勞瑞（3994）技能組；只用通用積木。
 * 2026-12-11 依使用者提供原文逐字對照：描述已逐字替換（glauruiSource.ts），以下落差如實登記為 NEEDS，未偽裝完成：
 * - 斥空奔雷「無視對手速度能力提升狀態」：以魂印 battle_start 的 resource_query_rule 實作（A 批 #5）；
 *   已知偏差：規則掛在精靈身上，有雷時格勞瑞所有招式皆無視對手速度提升，不只斥空奔雷。
 *   「無視對手正先制效果」以固有查詢 ignore_positive_priority 實作。
 * - 斥空奔雷「回合結束後恢復自身等量體力」（2026-12-11 B 批 #6）：dmg 命中當下以
 *   snapshot_delay{trig:'round_end',kind:'heal',amountFrom:'last'} 快照實際百分比傷害
 *   （×2 條件於命中當下判定），回合結束時 heal_flat 等量恢復；對手下場不影響。
 * - 亂雷狂怒「下次攻擊技能未造成攻擊傷害時以7倍威力重新計算傷害」（A 批 #7）：對手有鳴鑾之罰時設一次性旗標
 *   glRecalc7；技能無效時由攻擊技能的 self_invalid 條款以 recalculate_skill{powerMultiplier:7} 重算（哈莫範本）；
 *   命中但被護盾吃到 0 時由魂印 self_after_use 條款以 skill_formula_damage{powerMultiplier:7} 事後補傷害。
 * - 墜霆之怒「4回合內每回合使用技能」：timed{turns:4,trig:self_skill,initial:true}；引擎 timed 需 initial 才於使用時建立並觸發，移除後完全不生效，故保留 initial（列 NEEDS）。
 * - 王·塵螭流霆「癱瘓」暫等同麻痺；「未觸發則消除對手回合類效果」解為傷害未高於300時消除。
 * - 王·天極九隕逐層觸發鳴鑾之罰（2026-12-11 B 批 #9(a)）：基礎罰規則於受擊當下觸發 1 次，
 *   魂印 self_after_attack 條款（order 22）再補 min(雷，罰)−1 次；對手體力為 0 時的遞延百分比傷害
 *   （#9(b)）由印記 damaged 規則以 snapshot_delay{trig:'round_start'} 快照遞延，下場保留。
 */
const line=(text:string,trig:string,body:any[],order:number,cond:any[]=[])=>e(text,trig,body,order,'skill',false,cond);
const stageUpSelf=(neg=false)=>c('stage',{side:'self',kind:'up',...(neg?{neg:true}:{})});
const stageUpOpp=(neg=false)=>c('stage',{side:'opp',kind:'up',...(neg?{neg:true}:{})});
const hasPunish=()=>c('has_mark',{side:'opp',name:'鳴鑾之罰'});
const punishAtLeast1=()=>c('mark_count',{side:'opp',id:'glPunish',op:'不小於',amount:1});
const recalc7Ready=()=>c('mark_count',{side:'self',id:'glRecalc7',op:'不小於',amount:1});
/** 7 倍重算（哈莫範本）：技能無效時以 7 倍威力重新計算傷害，並清除一次性武裝印記。 */
const recalc7Clause=(order:number)=>line('若亂雷狂怒已附加七倍標記且對手存在鳴鑾之罰，技能無效時以7倍威力重新計算傷害','self_invalid',[
  {cond:[c('skill_invalid',{}),recalc7Ready(),punishAtLeast1()],acts:[a('recalculate_skill',{powerMultiplier:7}),a('resource_mark_remove',{id:'glRecalc7',side:'self',scope:'elf'})]},
],order);
const lowHp=(ratio:number)=>c('hp_ratio',{side:'self',op:'低於',ratio});
const ignorePosPrio: KitEntry = {codeId:'skill_property',node:'modify_priority',source:'skill',role:'innate',order:0,customText:'無視對手正先制效果',params:{property:'ignore_positive_priority',value:true,conditions:[]}};
export const GL_CHIKONG=skill('斥空奔雷','電.戰鬥','物理',85,20,3,[
  ignorePosPrio,
  line('無視對手能力提升狀態','self_attack',[act(a('ignore',{what:'能力提升'}))],1),
  line('雙倍吸取對手能力提升狀態，吸取成功則使自身下次攻擊必定先手且造成攻擊傷害翻倍','use',[
    act(a('stat_steal',{mode:'吸取',double:true})),
    {chain:'success',acts:[a('first_next',{uses:1}),a('dmg_mod_uses',{uses:1,boost:1,kind:'攻擊'})]},
  ],2),
  line('自身體力低於1/2時造成的攻擊威力為2倍，低於1/3時為3倍','use',[
    {cond:[lowHp(1/3)],acts:[a('boost',{mult:3,power:true,kind:'攻擊'})]},
    {cond:[c('hp_ratio',{side:'self',op:'不小於',ratio:1/3}),lowHp(1/2)],acts:[a('boost',{mult:2,power:true,kind:'攻擊'})]},
  ],3),
  line('附加對手最大體力40%的百分比傷害並恢復自身等量體力，自身體力低於最大體力½時效果翻倍','after_hit',[
    act(a('dmg',{base:'最大體力',of:'opp',ratio:0.4,type:'百分比',x2If:lowHp(0.5)})),
    // B 批 #6：回合結束後才恢復——快照命中當下的實際百分比傷害（×2 已於命中當下判定），
    // 不以回合結束時重算。snapshot_delay 於 round_end 以 heal_flat 等量恢復。
    {acts:[a('snapshot_delay',{trig:'round_end',kind:'heal',amountFrom:'last',label:'斥空奔雷延遲恢復'})]},
  ],4),
  recalc7Clause(5),
],{});
export const GL_LUANLEI=skill('亂雷狂怒','無','屬性',0,5,1,[
  property('必中','sure_hit',true,0),
  line('5回合內免疫並反彈所有受到的非強化類異常狀態','use',[act(a('immune_status_turns',{turns:5,reflect:true,cls:'非附屬類'}))],1),
  line('3回合內對手每次造成的固定傷害、百分比傷害減少90%','use',[
    act(a('dmg_mod_turns',{side:'self',dir:'in',kind:'固定',reduce:0.9,turns:3}),a('dmg_mod_turns',{side:'self',dir:'in',kind:'百分比',reduce:0.9,turns:3})),
  ],2),
  line('3回合內對手屬性技能無效','use',[act(a('invalid_turns',{kind:'屬性',turns:3}))],3),
  line('為對手附加1層鳴鑾之罰','use',[act(punishProgram())],4),
  line('若對手已存在鳴鑾之罰則下次攻擊技能未造成攻擊傷害時以7倍威力重新計算傷害','use',[
    {cond:[hasPunish()],acts:[a('resource_mark_add',{...GL_RECALC,side:'self',scope:'elf',amount:1})]},
  ],5),
],{sure:true});
export const GL_ZHUITING=skill('墜霆之怒','無屬性','屬性',0,5,0,[
  property('必中','sure_hit',true,0),
  line('自身全屬性+1，自身體力處於滿體力時強化效果翻倍','use',[
    {pre:true,cond:[c('hp_full',{side:'self'})],acts:[a('stat',{side:'self',stats:['全屬性'],v:2})],elseActs:[a('stat',{side:'self',stats:['全屬性'],v:1})]},
  ],1),
  line('4回合內每回合使用技能恢復自身最大體力的⅓並造成對手等同於恢復量的百分比傷害，自身體力低於最大體力½時效果翻倍','use',[
    act(a('timed',{turns:4,from:'now',trig:'self_skill',initial:true,label:'墜霆之怒·恢復',body:[
      act(a('heal',{side:'self',ratio:1/3,x2If:lowHp(0.5)}),a('dmg_equal',{type:'百分比'})),
    ]})),
  ],2),
  line('下2回合造成的攻擊傷害額外提升150%','use',[act(a('dmg_mod_turns',{side:'self',dir:'out',kind:'攻擊',boost:1.5,turns:2,next:true}))],3),
  line('下2回合自身所有技能先制+2','use',[act(a('prio_turns',{turns:2,v:2,next:true}))],4),
],{accuracy:95,sure:true});
export const GL_CHENCHI=skill('王·塵螭流霆','電.戰鬥','物理',150,5,0,[
  property('必中','sure_hit',true,0),
  {codeId:'skill_property',node:'modify_priority',source:'skill',role:'attached',order:1,customText:'自身最大體力高於對手體力時先制+1',params:{property:'conditional_priority',value:1,conditions:[c('max_hp_cmp',{side:'self',op:'高於'})]}},
  line('無視自身能力下降狀態','self_attack',[act(a('ignore',{what:'自身能力下降'}))],2),
  line('反轉自身能力下降狀態，反轉成功令對手癱瘓','use',[
    act(a('stat_reverse',{side:'self',kind:'down'})),
    {chain:'success',acts:[a('status',{side:'opp',status:'麻痺',chance:100})]},
  ],3),
  line('造成的傷害高於300則100%令對手麻痺，未觸發則消除對手回合類效果','after_hit',[
    {cond:[c('dmg_cmp',{op:'高於',v:300})],acts:[a('status',{side:'opp',status:'麻痺',chance:100})],elseActs:[a('clear_turn',{side:'opp'})]},
  ],4),
  line('若打出致命一擊則自身免疫下2次受到的異常狀態','after_hit',[
    {cond:[c('crit')],acts:[a('immune_status_count',{count:2})]},
  ],5),
  recalc7Clause(6),
],{sure:true});
export const GL_TIANJIU=skill('王·天極九隕','電','物理',160,5,0,[
  property('致命值16/16','base_crit_chance',1,0),
  property('必中','sure_hit',true,0),
  line('攻擊時造成的傷害不會出現微弱','use',[act(a('no_resist',{}))],1),
  line('消除對手回合類效果，消除成功則對手麻痺，對手不存在回合類效果則自身獲得原始最大體力⅓的臨時體力上限','use',[
    act(a('clear_turn',{side:'opp'})),
    {chain:'success',acts:[a('status',{side:'opp',status:'麻痺',chance:100})]},
    {chain:'fail',acts:[a('maxhp',{side:'self',ratio:1/3,direction:'increase',temporary:true})]},
  ],2),
  line('對手不處於能力提升狀態時造成的攻擊傷害提高100%','use',[
    {cond:[stageUpOpp(true)],acts:[a('dmg_mod',{dir:'out',kind:'攻擊',boost:1})]},
  ],3),
  line('若自身處於能力提升狀態則吸取對手最大體力的1/3','use',[
    {cond:[stageUpSelf()],acts:[a('drain',{ratio:1/3})]},
  ],4),
  recalc7Clause(5),
],{sure:true,fifth:true});
export const GLAURUI_READY_SKILLS=[GL_CHIKONG,GL_LUANLEI,GL_ZHUITING,GL_CHENCHI,GL_TIANJIU];
