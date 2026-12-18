import type { KitEntry } from '../../effects/effectSystem.schema';
import { SEQUENCE_TRIGGERS } from '../../effects/sequenceTriggers';
import { action as a } from '../reviewedSequenceSkillKits';

const auraId = 'shendai_taboo_elements';
const growthKey = 'shendaiWaterFifthGrowth';
const c = (name: string, p: Record<string, unknown> = {}) => ({ c: name, p, label: name });
type Action = ReturnType<typeof a>;
type Body = Array<{ acts:Action[]; cond?:ReturnType<typeof c>[]; elseActs?:Action[]; chain?:'success'|'fail'; live?:boolean }>;
const act = (...acts:Action[]):Body[number] => ({acts});
const on = (cond:ReturnType<typeof c>[], ...acts:Action[]):Body[number] => ({cond,acts});
const chain = (outcome:'success'|'fail', ...acts:Action[]):Body[number] => ({chain:outcome,acts});
const status = (name:string, turns?:number) => a('status',{side:'opp',status:name,chance:100,...(turns === undefined ? {} : {turns})});
const stat = (stats:string[], v:number) => a('stat',{side:'self',stats,v});
const full = () => [a('heal',{side:'self',ratio:1}),a('pp_op',{side:'self',mode:'recover'})];
const invalidate = (kind:'攻擊'|'屬性', turns:number) => a('invalid_turns',{kind,turns});
const timer = (turns:number,trig:string,body:Body,initial=false) => a('timed',{turns,from:'now',trig,body,...(initial?{initial:true}:{})});
const healDamage = (ratio:number) => a('heal_then',{side:'self',ratio,body:[act(a('dmg_equal',{type:'百分比'}))]});

export function buildWaterKit(soulText:string, descriptions:Record<string,string>) {
  const soul:KitEntry[] = [];
  const skills:Record<string,KitEntry[]> = {};
  const needs:string[] = [];
  const line = (source:string, start:string) => {
    const hit = source.split(/\r?\n/).find(text => text.trimStart().startsWith(start));
    if (hit === undefined) throw new Error(`神代·魯斯王原文缺行：${start}`);
    return hit;
  };
  const use = (items:KitEntry[], source:'soulmark'|'skill', text:string) =>
    (start:string, trig:string, body:Body, role:KitEntry['role']=source==='soulmark'?'innate':'attached', order=items.length) => {
      const raw=line(text,start);
      items.push({codeId:'effect_sequence',source,role,node:SEQUENCE_TRIGGERS[trig] as KitEntry['node'],order,customText:raw,
        params:{clause:{raw,trig,parsed:true,body}}});
    };
  const s = use(soul,'soulmark',soulText);
  const refreshed = [on([c('team_aura_active',{id:auraId,side:'self'})],a('clear_turn',{side:'opp'}),status('漸凍',1))];
  s('>>己方已存在時刷新','entrance',refreshed);
  s('>>己方已存在時刷新','self_after_use',refreshed);
  // 連擊不另開行動、另耗 PP 或結算附加效果；套用到單一技能威力公式。
  s('>本場戰鬥神代禁忌元素每變化','outgoing_power',[1,2,3,4,5].map(n =>
    on([c('team_aura_changes',{id:auraId,side:'self',min:n,...(n<5 ? {max:n} : {})})],a('power_mod',{boost:n,final:true}))), 'innate',80);
  // 同一行動的技能傷害與百分比傷害要分開記錄。任一項低於 300 只附加一次冰封。
  s('>>若造成技能傷害','self_after_use',[{
    cond:[c('action_damage_kind_cmp',{kind:'skill',op:'低於',amount:300})], acts:[status('冰封')],
  },on([c('action_damage_kind_cmp',{kind:'skill',op:'不低於',amount:300}),c('action_damage_kind_cmp',{kind:'percent',op:'低於',amount:300})],status('冰封'))]);
  s('>自身汲取所造成技能傷害','self_after_use',[act(a('drain_action_kind',{kind:'skill',ratio:1.5,type:'percent'}))]);
  // 明確限定物理／特殊；公式前寫入，不能等同一招結算後才補致命旗標。
  s('>>當回合必定打出','self_attack',[act(a('crit_now',{}))]);
  s('>>無視對手技能傷害減免','self_attack',[act(a('ignore',{what:'百分比減傷'}))]);
  s('>>無視對手技能傷害抵擋','self_attack',[act(a('ignore',{what:'抵擋傷害'}),a('ignore',{what:'轉化傷害'}))]);
  s('>>自身重生並解除','fatal',[act(a('once',{key:'shendaiWaterFatal',body:[
    act(a('survive',{}),a('hp_set',{side:'self',ratio:1,fromNonPositive:true}),a('cure_status',{side:'self',cls:''}),status('冰封')),
  ]}))]);
  // Fifth growth is per holder; reset only on its own departure (not on changing skills).
  const fifth = descriptions['神代·湍流龍擊打'];
  soul.push({codeId:'effect_sequence',source:'soulmark',role:'innate',node:'on_switch_out',order:90,
    customText:line(fifth,'每次使用則此技能'),params:{clause:{raw:line(fifth,'每次使用則此技能'),trig:'switch_out',parsed:true,body:[act(a('flag_set',{key:`powerGrowth:${growthKey}`,value:false}))]}}});

  for(const [name, text] of Object.entries(descriptions)) {
    const kit:KitEntry[] = skills[name]=[];
    const k=use(kit,'skill',text);
    const property = (start:string, name:string, value:unknown, node:KitEntry['node'], conditions:ReturnType<typeof c>[]=[], role:KitEntry['role']='innate') =>
      kit.push({codeId:'skill_property',source:'skill',role,node,order:kit.length,customText:line(text,start),params:{property:name,value,conditions}});
    if(text.split(/\r?\n/).some(l=>l.trim()==='必中')) property('必中','sure_hit',true,'before_skill');
    switch(name){
      case '神代·湍流龍擊打':
        property('當回合處於能力等級下降','conditional_priority',3,'modify_priority',[c('stage',{side:'self',kind:'down'})],'attached');
        k('消除對手回合類效果','after_hit',[act(a('clear_turn',{side:'opp'})),chain('success',invalidate('攻擊',3))]);
        k('反轉自身能力下降','after_hit',[act(a('stat_reverse',{side:'self',kind:'down'})),chain('success',a('immune_status_count',{count:3,reflect:true,persistsOffField:false}))]);
        k('每次使用則此技能','before_skill',[act(a('power_growth_add',{key:growthKey,step:30,cap:160,absolute:true}))]);
        k('每次使用則此技能','outgoing_power',[act(a('power_growth_apply',{key:growthKey,baseBoost:0,absolute:true}))]);
        k('3回合內每回合使用技能時','after_hit',[act(timer(3,'self_skill',[act(stat(['攻擊','速度'],2),stat(['命中'],1))],true))]);
        k('下次擊敗對手','use',[act(a('watch',{key:'shendaiWaterNextKill',trig:'kill',body:[act(...full())],persistsOffField:true}))]);
        break;
      case '神代·排山倒海':
        k('無視攻擊免疫效果','before_skill',[act(a('ignore',{what:'攻擊免疫'}))],'innate');
        k('無視護盾承受攻擊傷害','use',[act(a('ignore',{what:'護盾'}))],'innate');
        k('無視對手能力提升','use',[act(a('ignore',{what:'能力提升'}))],'innate');
        k('100%令對手束縛','after_hit',[act(status('束縛')),chain('fail',a('dmg',{base:'當前體力',of:'self',ratio:1/3,type:'百分比'}))]);
        k('若打出致命一擊','after_hit',[on([c('crit')],status('冰封')),chain('fail',invalidate('屬性',3))]);
        break;
      case '神代·閃擊':
        property('先制:+3','base_priority',3,'modify_priority');
        k('攻擊時將對手的強化','use',[act(a('ignore',{what:'對手提升視為下降'}))],'innate');
        k('消除對手能力提升','after_hit',[act(a('stat_clear',{side:'opp',kind:'up'})),chain('success',a('switch_lock_scoped',{side:'opp',turns:3,next:true,scope:'team'}))]);
        k('3回合內令對手使用的屬性技能','after_hit',[act(invalidate('屬性',3),a('outgoing_skill_cap_retaliation',{turns:3,cap:1,ratio:1.5}))]);
        break;
      case '神代·克制':
        property('先制-6','base_priority',-6,'modify_priority');
        k('■無視對手抵擋','use',[act(a('ignore',{what:'抵擋傷害'}))],'innate');
        k('■無視對手技能傷害限制','use',[act(a('ignore',{what:'傷害限制'}))],'innate');
        k('將本次所受的技能傷害2倍','use',[act(a('reflect_received_skill',{ratio:2,floor:true,ignoreBlock:true,ignoreLimit:true}))]);
        break;
      case '神代·水天一色':
        k('5回合內免疫並反彈','use',[act(a('immune_status_turns',{turns:5,reflect:true,cls:''}))]);
        k('自身獲得500點護盾','use',[act(a('shield',{flat:500}))]);
        k('恢復自身最大體力的1/1','use',[act(healDamage(1))]);
        k('命中後依序100%','after_hit',[act(a('status_seq',{side:'opp',list:['漸凍','凍傷','冰封'],chance:100,countFailures:true,exactFailures:true})),
          on([c('last_amount',{op:'高於',amount:0})],a('prio_turns',{side:'opp',v:-2,turns:2,next:true}))]);
        k('2回合內對手所有技能附加效果','use',[act(a('add_invalid_turns',{turns:2,kind:'all'}))]);
        k('3回合內每回合使用技能後','use',[act(timer(3,'self_after_skill',[act(a('dmg',{base:'stat:防禦和特防',of:'opp',ratio:.35,type:'真實'}))]))]);
        break;
      case '神代·隨風逐浪':
        k('全屬性+1','use',[{cond:[c('hp_cmp',{side:'self',op:'低於',ratio:1})],acts:[stat(['全屬性'],2)],elseActs:[stat(['全屬性'],1)]}]);
        k('5回合內每回合使用技能恢復','use',[act(timer(5,'self_skill',[{live:true,cond:[c('hp_ratio',{side:'self',op:'低於',ratio:.5})],acts:[healDamage(2/3)],elseActs:[healDamage(1/3)]}],true))]);
        k('下2回合造成的攻擊傷害','use',[act(a('dmg_mod_turns',{side:'self',dir:'out',kind:'攻擊',boost:1.5,turns:2,next:true}))]);
        k('下2回合令自身所有技能','use',[act(a('prio_turns',{turns:2,v:2,next:true,attackOnly:false}))]);
        break;
      case '神代·虛張聲勢':
        k('5回合內免疫並反彈','use',[act(a('immune_status_turns',{turns:5,reflect:true,cls:''}))]);
        k('技能使用成功時','after_hit',[act(stat(['防禦','特防'],2))]);
        k('3回合內受攻擊時','use',[act(timer(3,'damaged_attack',[act(a('dmg',{flat:200,type:'固定'}))]))]);
        break;
      case '神代·劍舞':
        k('技能使用成功時','after_hit',[act(stat(['攻擊','速度'],2))]);
        k('3回合內自身所有攻擊造成','use',[act(timer(3,'self_attack',[act(a('vampire',{ratio:1,kind:'技能'}))]))]);
        break;
      default: throw new Error(`神代·魯斯王未知技能：${name}`);
    }
  }
  return {soul,skills,needs};
}
