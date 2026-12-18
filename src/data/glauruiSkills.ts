import {authoredEntry as e,authoredSkill as skill,operation as a,actions as act,condition as c} from './authoredKitTools';
import type {KitEntry} from '../effects/effectSystem.schema';
import {property} from './reviewedSequenceSkillKits';
import {punishProgram, GL_RECALC} from './glauruiSoulKit';
import {GL_SKILL_TEXT as S, GL_SOUL_TEXT as T} from './glauruiClauseText';
/** 暴亂·格勞瑞（3994）技能組。
 *
 * 文字來源：所有 raw／customText 都由 ./glauruiClauseText 從 docs/sources/3994-glaurui.txt 逐字切出
 * （2026-12-11 使用者要求：不得翻譯、濃縮或改寫）。技能外框數值（威力／PP／先制／命中）寫在 Skill 欄位，
 * 不寫進描述文字；「致命值:16/16」是固有效果而非描述。
 *
 * 實作用的理解（不改寫原文）：
 * - 斥空奔雷「無視對手正先制效果」＝ignore_positive_priority 固有查詢；
 *   「速度能力提升狀態」＝ignore_opponent_speed_up 固有查詢，只在選用斥空奔雷時生效（其他招式不繼承，
 *   亦不依賴開場是否在場）。兩者皆為排序前固有查詢，固有效果失效時一併失效。
 * - 「無視對手能力提升狀態」＝本次行動把對手能力提升視為 0（ignore 能力提升），不是消除對手等級。
 * - 命中時快照百分比傷害，回合結束才恢復等量體力（不以回合結束時重算）。
 * - 墜霆四回合使用事件由 timed{trig:'self_skill',initial:true} 管理；引擎 timed 需 initial 才於使用時建立，
 *   移除後完全不生效，故保留並在測試鎖住「每回合用技能才回、不用不回、到期停止」。
 * - 七倍重算、逐層鳴鑾與遞延需與魂印條款一同驗證，不從註解推定完整性。
 */
const line=(text:string,trig:string,body:any[],order:number,cond:any[]=[])=>e(text,trig,body,order,'skill',false,cond);
const stageUpSelf=(neg=false)=>c('stage',{side:'self',kind:'up',...(neg?{neg:true}:{})});
const stageUpOpp=(neg=false)=>c('stage',{side:'opp',kind:'up',...(neg?{neg:true}:{})});
const hasPunish=()=>c('has_mark',{side:'opp',name:'鳴鑾之罰'});
const punishAtLeast1=()=>c('mark_count',{side:'opp',id:'glPunish',op:'不小於',amount:1});
const recalc7Ready=()=>c('mark_count',{side:'self',id:'glRecalc7',op:'不小於',amount:1});
/** 7 倍重算（哈莫範本）：技能無效時以 7 倍威力重新計算傷害，並清除一次性武裝印記。 */
const recalc7Clause=(order:number)=>line(T.sevenLine,'self_invalid',[
  {cond:[c('skill_invalid',{}),recalc7Ready(),punishAtLeast1()],acts:[a('recalculate_skill',{powerMultiplier:7}),a('resource_mark_remove',{id:'glRecalc7',side:'self',scope:'elf'})]},
],order);
const lowHp=(ratio:number)=>c('hp_ratio',{side:'self',op:'低於',ratio});
const ignorePosPrio: KitEntry = {codeId:'skill_property',node:'modify_priority',source:'skill',role:'innate',order:0,customText:S.chikong.ignorePriority,params:{property:'ignore_positive_priority',value:true,conditions:[]}};
const ignoreSpeedUp: KitEntry = {codeId:'skill_property',node:'modify_priority',source:'skill',role:'innate',order:0,customText:S.chikong.ignoreSpeed,params:{property:'ignore_opponent_speed_up',value:true,conditions:[]}};
export const GL_CHIKONG=skill('斥空奔雷','電.戰鬥','物理',85,20,3,[
  ignorePosPrio,
  ignoreSpeedUp,
  // 原文 83 的列舉是「正先制效果」與「速度能力提升狀態」：前兩者由上面的固有查詢處理（排序時生效）。
  // 這條 ignore 把對手的能力提升在本次傷害計算中視為 0；原文只明寫「速度」，是否含其他能力提升尚待裁定，
  // 目前沿用既有實作不擅自放寬或收回（已登記於 docs/現行工作清單.md）。
  line(S.chikong.ignore,'self_attack',[act(a('ignore',{what:'能力提升'}))],1),
  line(S.chikong.steal,'use',[
    act(a('stat_steal',{mode:'吸取',double:true})),
    {chain:'success',acts:[a('first_next',{uses:1}),a('dmg_mod_uses',{uses:1,boost:1,kind:'攻擊'})]},
  ],2),
  line(S.chikong.lowHp,'use',[
    {cond:[lowHp(1/3)],acts:[a('boost',{mult:3,power:true,kind:'攻擊'})]},
    {cond:[c('hp_ratio',{side:'self',op:'不小於',ratio:1/3}),lowHp(1/2)],acts:[a('boost',{mult:2,power:true,kind:'攻擊'})]},
  ],3),
  line(S.chikong.hit,'after_hit',[
    act(a('dmg',{base:'最大體力',of:'opp',ratio:0.4,type:'百分比',x2If:lowHp(0.5)})),
    // 原文 88：回合結束後才恢復——快照命中當下的實際百分比傷害（×2 已於命中當下判定），
    // 不以回合結束時重算。snapshot_delay 於 round_end 以 heal_flat 等量恢復。
    // 計時器標籤是顯示名，維持既有短名（不影響原文逐字；raw 仍是第 88–89 行）。
    {acts:[a('snapshot_delay',{trig:'round_end',kind:'heal',amountFrom:'last',label:'斥空奔雷延遲恢復'})]},
  ],4),
  recalc7Clause(5),
],{});
export const GL_LUANLEI=skill('亂雷狂怒','無','屬性',0,5,1,[
  property(S.luanlei.sureHit,'sure_hit',true,0),
  line(S.luanlei.immune,'use',[act(a('immune_status_turns',{turns:5,reflect:true,cls:'非附屬類'}))],1),
  line(S.luanlei.reduce,'use',[
    act(a('dmg_mod_turns',{side:'self',dir:'in',kind:'固定',reduce:0.9,turns:3}),a('dmg_mod_turns',{side:'self',dir:'in',kind:'百分比',reduce:0.9,turns:3})),
  ],2),
  line(S.luanlei.invalidStatus,'use',[act(a('invalid_turns',{kind:'屬性',turns:3}))],3),
  line(S.luanlei.addPunish,'use',[act(punishProgram())],4),
  line(S.luanlei.seven,'use',[
    {cond:[hasPunish()],acts:[a('resource_mark_add',{...GL_RECALC,side:'self',scope:'elf',amount:1})]},
  ],5),
],{sure:true});
export const GL_ZHUITING=skill('墜霆之怒','無屬性','屬性',0,5,0,[
  property(S.zuiting.sureHit,'sure_hit',true,0),
  line(S.zuiting.stats,'use',[
    {pre:true,cond:[c('hp_full',{side:'self'})],acts:[a('stat',{side:'self',stats:['全屬性'],v:2})],elseActs:[a('stat',{side:'self',stats:['全屬性'],v:1})]},
  ],1),
  line(S.zuiting.fourTurns,'use',[
    act(a('timed',{turns:4,from:'now',trig:'self_skill',initial:true,label:'墜霆之怒·恢復',body:[
      act(a('heal',{side:'self',ratio:1/3,x2If:lowHp(0.5)}),a('dmg_equal',{type:'百分比'})),
    ]})),
  ],2),
  line(S.zuiting.attackBoost,'use',[act(a('dmg_mod_turns',{side:'self',dir:'out',kind:'攻擊',boost:1.5,turns:2,next:true}))],3),
  line(S.zuiting.priority,'use',[act(a('prio_turns',{turns:2,v:2,next:true}))],4),
],{accuracy:95,sure:true});
export const GL_CHENCHI=skill('王·塵螭流霆','電.戰鬥','物理',150,5,0,[
  property(S.chenchi.sureHit,'sure_hit',true,0),
  {codeId:'skill_property',node:'modify_priority',source:'skill',role:'attached',order:1,customText:S.chenchi.priority,params:{property:'conditional_priority',value:1,conditions:[c('max_hp_cmp',{side:'self',op:'高於'})]}},
  line(S.chenchi.ignoreDrop,'self_attack',[act(a('ignore',{what:'自身能力下降'}))],2),
  line(S.chenchi.reverse,'use',[
    act(a('stat_reverse',{side:'self',kind:'down'})),
    {chain:'success',acts:[a('status',{side:'opp',status:'麻痺',chance:100})]},
  ],3),
  line(S.chenchi.paralysis,'after_hit',[
    {cond:[c('dmg_cmp',{op:'高於',v:300})],acts:[a('status',{side:'opp',status:'麻痺',chance:100})],elseActs:[a('clear_turn',{side:'opp'})]},
  ],4),
  line(S.chenchi.critImmune,'after_hit',[
    {cond:[c('crit')],acts:[a('immune_status_count',{count:2})]},
  ],5),
  recalc7Clause(6),
],{sure:true});
export const GL_TIANJIU=skill('王·天極九隕','電','物理',160,5,0,[
  property(S.tianjiu.critValue,'base_crit_chance',1,0),
  property(S.tianjiu.sureHit,'sure_hit',true,0),
  line(S.tianjiu.noWeak,'use',[act(a('no_resist',{}))],1),  line(S.tianjiu.clearTurn,'use',[
    act(a('clear_turn',{side:'opp'})),
    {chain:'success',acts:[a('status',{side:'opp',status:'麻痺',chance:100})]},
    {chain:'fail',acts:[a('maxhp',{side:'self',ratio:1/3,direction:'increase',temporary:true})]},
  ],2),
  line(S.tianjiu.boostPower,'use',[
    {cond:[stageUpOpp(true)],acts:[a('dmg_mod',{dir:'out',kind:'攻擊',boost:1})]},
  ],3),
  line(S.tianjiu.drain,'use',[
    {cond:[stageUpSelf()],acts:[a('drain',{ratio:1/3})]},
  ],4),
  recalc7Clause(5),
],{sure:true,fifth:true});
export const GLAURUI_READY_SKILLS=[GL_CHIKONG,GL_LUANLEI,GL_ZHUITING,GL_CHENCHI,GL_TIANJIU];
