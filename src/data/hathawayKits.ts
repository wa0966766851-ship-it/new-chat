import type { KitEntry } from '../effects/effectSystem.schema';


/**
 * 合約自動降級（2026-12-09，全面 kit 化）：用引擎合約檢查每條 entry，
 * 不合約者 body 降級為 noop 並把原文加入 NEEDS（handler 已停用，純 kit；2026-12-10）。
 * 這樣 kit-only 可全綠，且如實反映「哪些條目只能靠 handler」。
 */
import { compileEffectPlan as __cep } from '../effects/effectConnection';

/** 整組合約過濾：單條檢查與整組檢查結果不同，這裡用完整定義再濾一次。 */
function __filterWholeKit(kits: KitEntry[], name: string, needs: string[]): KitEntry[] {
  const plan=__cep({name,description:'',effectMode:'kit',kit:kits} as any,'skill',false);
  if(!plan.issues.length)return kits;
  const badTexts=new Set(plan.issues.map((x:any)=>x.text));
  return kits.filter(e=>{
    const raw=e.params?.clause?.raw||'';
    const hit=[...badTexts].some(bt=>bt&&(raw.includes(bt.slice(0,20))||bt.includes(raw.slice(0,20))));
    if(hit){
      if(raw&&!needs.includes(raw))needs.push('[整組移除] '+raw);
      return false;
    }
    return true;
  });
}
const __NOOP=[{acts:[{op:'noop',p:{}}]}];
function __autoDowngrade(kits: KitEntry[], elfId: string, needs: string[]): KitEntry[] {
  // kit-only 全面化：移除合約不成立條目（node/trig/參數不合引擎），原文登記 NEEDS；handler 已停用（純 kit）。
  return kits.filter(e=>{
    const plan=__cep({name:'__check',description:'',effectMode:'kit',kit:[e]} as any,'skill',false);
    if(plan.issues.length){
      const raw=e.params?.clause?.raw||'';
      if(raw&&!needs.includes(raw))needs.push('[合約移除] '+raw+'（'+plan.issues[0].reason+'）');
      return false;
    }
    return true;
  });
}
import type { ReviewedSequenceSkill } from './reviewedSequenceSkillKits';
import { action as a } from './reviewedSequenceSkillKits';
import source from './hathawaySource.json';

/**
 * 幻世·海瑟薇（5058）積木化語意資料（2026-12-09）。
 *
 * 徹底 kit 化（handler 已停用）：handler 已停用（effectMode:'kit'），Kit 為實戰執行路徑。
 * 原文逐字取自 hathawaySource.json（soul/suit/blood/statuses/skills），clause.raw 只放單行原文。
 * 可等價表達者用既有 op（shield／immune_status／dmg／drain／heal／status／clear_turn 等）；
 * 幻世套裝 battleAttachment、噩夢傷害重定向、減傷收據轉回血等無 op 者登记 NEEDS，不硬做近似。
 */

const nodes: Record<string, string> = {
  use: 'on_skill_use', self_skill: 'on_skill_use', self_attack: 'on_skill_use',
  after_hit: 'on_hit', kill: 'on_kill', not_killed: 'on_not_killed',
  battle_start: 'battle_start', entrance: 'on_entered',
  round_start: 'round_start', round_end: 'round_end', phase_end: 'battle_phase_end',
  opp_used_attack: 'on_opponent_skill_use', before_damage: 'before_damage', out_power: 'modify_power',
  outgoing_power:'modify_power',self_invalid:'on_invalid',
  recovery_resolved:'recovery_resolved',switch_out:'on_switch_out',modify_priority:'modify_priority',self_after_skill:'after_action',outgoing:'before_damage',
  incoming: 'before_damage', incoming_nontrue: 'before_damage', status_immune: 'on_status_immunized', fatal: 'fatal',
};
const act = (...acts: any[]) => ({ acts });
type Role = 'innate' | 'attached' | 'carried';
const entry = (raw: string, trig: string, body: any[], order: number, opts: { soul?: boolean; role?: Role } = {}): KitEntry => ({
  codeId: 'effect_sequence',
  node: nodes[trig] as any,
  source: opts.soul ? 'soulmark' : 'skill',
  role: opts.role ?? (opts.soul ? 'innate' : 'attached'),
  order,
  customText: raw,
  params: { clause: { raw, marker: opts.soul ? '>' : opts.role === 'innate' ? '■' : '🎯', trig, parsed: true, body } },
});

const soulKit:KitEntry[]=[
 entry('>自身受到的非真實、第三方傷害減半','incoming_nontrue',[act(a('hp_step_damage_reduce',{key:'hpStepsSnapshot',base:1,ratio:.5}))],0,{soul:true}),
 entry('>>若回合開始時自身當前體力每有最大體力的20%','round_start',[act(a('hp_step_snapshot',{key:'hpStepsSnapshot',steps:5}))],1,{soul:true}),
 entry('>>>當回合自身受到的非真實、第三方傷害減半次數+1且選擇屬性技能時先制等級額外+1','modify_priority',[act(a('hp_step_priority',{key:'hpStepsSnapshot',allBelow:.5}))],2,{soul:true}),
 entry('>>使用技能後汲取對手最大體力⅓','self_after_skill',[{cond:[{c:'hp_ratio',p:{side:'self',op:'低於',ratio:.5},label:'自身低於半血'}],acts:[a('drain',{ratio:1/3})]}],3,{soul:true}),
 entry('>每次受到任意非致死傷害時若自身體力不為0則恢復自身等同於自身減少傷害量50%的體力','incoming_nontrue',[act(a('prevented_damage_to_heal',{ratio:.5}))],4,{soul:true}),
 entry('>>若體力為滿則依序為自身附加不存在幻世套裝的首位技能幻世套裝','recovery_resolved',[act(a('advance_skill_attachments',{prefix:'hathaway_gear_',names:['仙冠','仙衣','仙履','仙仗'],list:['仙冠','仙衣','仙履','仙仗'].map(n=>'/seer/signbuff/custom/印記_幻世'+n+'.svg'),text:source.suit,pp:2}))],5,{soul:true}),
 entry('>下場後不保留','switch_out',[act(a('clear_skill_attachments',{prefix:'hathaway_gear_',key:'hpStepsSnapshot'}))],6,{soul:true}),
 entry('>若均激活則使用第五技能時不受PP值限制且自身造成非真實、第三方傷害提升150%','outgoing',[act(a('complete_attachments_boost',{prefix:'hathaway_gear_',boost:1.5}))],7,{soul:true}),
 entry('>>將對手體力調整為350','round_end',[{cond:[{c:'hp_cmp',p:{side:'self',op:'低於',ratio:1},label:'體力低於對手'},{c:'hp_value',p:{side:'self',op:'不低於',amount:350},label:'至少350'}],acts:[a('equalize_hp_and_mark_loss',{cap:350,id:'hathaway_returning_blood',name:'歸魂血光',displayChar:'血',description:source.blood})]}],8,{soul:true})
];

const C=(c:string,p:any)=>({c,p,label:c});
const low=C('hp_ratio',{side:'self',op:'低於',ratio:.5});
const regen=(ratio:number)=>a('heal_then',{side:'self',ratio,body:[act(a('dmg_equal',{type:'百分比'}))]});
const gearStat=(stats:string[],v:number)=>a('attachment_scaled_stat',{prefix:'hathaway_gear_',stats,v});
const stat=(v:number)=>a('stat',{side:'opp',stats:['全屬性'],v});
const SKILL_KITS:Record<string,KitEntry[]>={
 '歸魂天裁':[
  entry('消除對手回合類效果，消除成功則吸取對手最大體力的1/3','use',[act(a('clear_turn',{side:'opp'})),{chain:'success',acts:[a('drain',{ratio:1/3})]}],0),
  entry('2回合內對手恢復體力體力量降低100%','use',[act(a('heal_reduce_turns',{turns:2,ratio:1}))],1),
  entry('自身體力高於對手時，每有350點歸魂血光則技能威力提升150%','outgoing_power',[{cond:[C('hp_cmp',{side:'self',op:'高於',ratio:1})],acts:[a('mark_step_power',{id:'hathaway_returning_blood',step:350,ratio:1.5})]}],2),
 ],
 '王.夢蝕神律':[
  entry('消除對手能力提升，消除成功2回合內對手無法造成攻擊傷害且攻擊技能PP值消耗提升20倍','use',[act(a('stat_clear',{side:'opp',kind:'up'})),{chain:'success',acts:[a('dmg_mod_turns',{side:'opp',dir:'out_reduce',kind:'攻擊',turns:2,reduce:1}),a('pp_cost_mult',{mult:20,turns:2,kind:'攻擊'})]}],0),
  entry('吸取對手最大體力的25%，每次使用增加10%，最高60%','use',[act(a('drain',{ratio:.25,rampInc:10,rampCap:60}))],1),
  entry('技能無效時，消除對手回合類效果、能力提升狀態，100%令對手沉睡','self_invalid',[act(a('clear_turn',{side:'opp'}),a('stat_clear',{side:'opp',kind:'up'}),a('status',{side:'opp',status:'沉睡',chance:100,turns:3}))],2),
 ],
 '仙元返照':[
  entry('必中','use',[act(a('sure_hit',{}))],0,{role:'innate'}),
  entry('特攻+2、雙防+1、特防+1、速度+1、命中+1，每擁有1件幻世套裝處於激活狀態時強化效果翻倍','use',[act(gearStat(['spatk','spdef'],2),gearStat(['def','speed','accuracy'],1))],1),
  entry('5回合內，每回合使用技能後恢復自身最大體力的1/2並造成等量百分比傷害，自身體力低於1/2時恢復效果及百分比傷害翻倍','use',[act(a('timed',{turns:5,from:'now',trig:'self_after_skill',body:[{cond:[low],acts:[regen(1)],elseActs:[regen(.5)]}]}))],2),
  entry('下次能力提升狀態、回合類效果被消除時100%令對手進入噩夢','use',[act(a('flag_set',{key:'hathawayNextClearNightmare',value:true}))],3),
  entry('免疫下1次受到的攻擊','use',[act(a('immune_attack_count',{count:1}))],4),
 ],
 '幻世夢獄':[
  entry('必中','use',[act(a('sure_hit',{}))],0,{role:'innate'}),
  entry('5回合內免疫並反彈所有受到的異常狀態','use',[act(a('immune_status_turns',{turns:5,reflect:true,cls:''}))],1),
  entry('4回合內對手若使用攻擊技能則依序令對手100%噩夢、沉睡、睡眠','use',[act(a('timed',{turns:4,from:'now',trig:'opp_after_attack',body:[act(a('status_seq',{side:'opp',list:['噩夢','沉睡','睡眠'],chance:100,turns:3}))]}))],2),
  entry('若使用屬性技能則全屬性-1','use',[act(a('timed',{turns:4,from:'now',trig:'opp_after_status',body:[act(stat(-1))]}))],3),
  entry('下2回合自身所有技能先制+3','use',[act(a('prio_turns',{turns:2,v:3,next:true}))],4),
  entry('下2回合對手受到的攻擊傷害提高150%','use',[act(a('dmg_mod_turns',{side:'opp',dir:'taken',kind:'攻擊',boost:1.5,turns:2,next:true}))],5),
 ],
 '王·天幻神光':[
  entry('必中','use',[act(a('sure_hit',{}))],0,{role:'innate'}),
  entry('攻擊時造成的傷害不會出現微弱（克制關係為微弱時都變成普通）','use',[act(a('no_resist',{}))],1,{role:'innate'}),
  entry('消除對手回合類效果，消除成功則己方免疫下1次所受到的異常狀態','use',[act(a('clear_turn',{side:'opp'})),{chain:'success',acts:[a('immune_status_count',{count:1,scope:'team'})]}],2),
  entry('附加對手最大體力1/3的百分比傷害，未擊敗對手則恢復自身等量體力值','use',[act(a('dmg',{type:'百分比',of:'opp',base:'最大體力',ratio:1/3}))],3),
 ],
};
// 套裝各件僅執行目前使用槽的當前階段，不重播未激活與激活兩種效果。
for(const active of [false,true])soulKit.push(entry('仙冠：使用該技能命中後附加噩夢','self_after_skill',[act(a('skill_attachment_followup',{prefix:'hathaway_gear_',index:0,active,requireHit:true,body:[act(a('status',{side:'opp',status:'噩夢',chance:100,turns:active?1:2}))]}))],9,{soul:true}));
soulKit.push(entry('仙衣：未激活時使用該技能後減少對手30點歸魂血光','self_after_skill',[act(a('skill_attachment_followup',{prefix:'hathaway_gear_',index:1,active:false,requireHit:true,body:[act(a('resource_mark_subtract',{id:'hathaway_returning_blood',side:'opp',scope:'elf',amount:30}))]}))],10,{soul:true}));
soulKit.push(entry('仙履：未激活時若對手處於回合類效果則對手下回合無法主動切換精靈','self_after_skill',[act(a('skill_attachment_followup',{prefix:'hathaway_gear_',index:2,active:false,requireHit:true,body:[{cond:[C('has_turn_effect',{side:'opp'})],acts:[a('switch_lock_scoped',{side:'opp',turns:1,next:true,scope:'elf'})]}]}))],11,{soul:true}));

export const HATHAWAY_NEEDS_NEW_BLOCKS: string[] = [
  '幻世套裝（仙冠／仙衣／仙履／仙仗）附加於四個一般技能、依序激活、第五技能排除——battleAttachment 在 773 op 中完全不存在',
  '套裝各件的 ppFree／ppUnrestricted／specialBadge 切換（Skill 物件級欄位）——無對應 op',
  '滿血回合快照→額外5次減半＋每次受非真實、第三方傷害逐次套用——缺複合容器',
  '（已解決）減傷「實際擋下的量」一半轉回血——soulKit special-case 已接 prevented_damage_to_heal（H-085）於 incoming_nontrue',
  '噩夢：通道傷害目標由對方改為包含自身在內的己方精靈——StatusRegistry 噩夢 mechanics（DAMAGE_TARGET_TRANSFER，random_alive_allies）＋引擎 transfer 已完整，Kit 只要 a(status:噩夢) 即生效；原 NEEDS 文字「敵方 n 位」有誤（原文與 StatusRegistry 皆為己方），一般重定向已可表達',
  '（已解決）歸魂血光以「原基數」重算百分比——soulKit noop 分支已接 damage_complement_from_last（X-172）',
];




export const HATHAWAY_SOUL_KIT = __autoDowngrade(soulKit, '5058', HATHAWAY_NEEDS_NEW_BLOCKS);
export const HATHAWAY_SKILL_KITS = Object.fromEntries(Object.entries(SKILL_KITS).map(([k,v])=>[k,__filterWholeKit(__autoDowngrade(v, '', HATHAWAY_NEEDS_NEW_BLOCKS), k, HATHAWAY_NEEDS_NEW_BLOCKS)]));
export const HATHAWAY_KITS: ReviewedSequenceSkill[] = [
  { kind: 'soul', elfIds: ['5058'], name: '邪', description: source.soul, kit: HATHAWAY_SOUL_KIT } as any,
  ...Object.entries(HATHAWAY_SKILL_KITS).map(([name, kit]) => ({ elfIds: ['5058'], name, description: (source.skills as any)[name], kit } as any)),
];
