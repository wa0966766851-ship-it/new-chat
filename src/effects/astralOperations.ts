import {multiplyDamageReduction} from '../battle/damageReduction';
import { repeatAgainst } from '../battle/repeatSettlement';
// 星核系（5032/5033/5034）專用積木操作：鄰位/隔位/首位/末位選取、PP 上限偏移、
// 鄰位 PP 竊取、選取者傷害/恢復、幻化接線、通用條件性額外行動容器。
// 獨立檔案：只透過 helpers 注入依賴，runtime/contract 僅 import 展開（協作分工 20261015）。
// 原則：op 只提供通用機制（集合、傷害、計數、額外行動容器）；一切數值/條件/範圍由 Kit 條目表達。
import { reviveBenchAndLink,reviveLinkedOwner } from '../battle/linkedRebirth';
import type { BattleEventContext } from './types';
import type { RunState } from '../blocks/runtime';
import type { Stmt } from '../blocks/model';
import { checkElfDead } from '../battle/elfAlive';
import { getMaxPp } from '../utils/battleHelpers';
import { changePp, purge, restorePp } from './newElfOperations';
import { startIllusion, endIllusion, correspondingInitialElf } from '../battle/illusion';
import { STAR_STATUSES } from './newElfOperations';
import { getTypeMatchup } from '../utils/statCalculator';
import { skillSlot } from '../battle/skillSlot';
import { combineSettlementCallbacks } from '../battle/settlementReceipt';
import { bypassesAttackDefense } from '../battle/attackDefense';
import { reportFatalResult } from '../battle/fatalHold';
import { pickByRelation } from './rosterRelation';
import { banishedTargetsFromRegistry } from '../battle/actionRestrictions';

type Side = 'p1' | 'p2';
const identity = (elf: any) => String(elf?.battleId || elf?.id || '');
const alive = (e: any) => !!e && !checkElfDead(e);

export function astralOperations(helpers: {
  liveElf: (ctx: BattleEventContext, side: Side) => any;
  run: (ctx: BattleEventContext, body: Stmt[], state: RunState) => void;
  evalCond?: (ctx: BattleEventContext, cond: any, st: RunState) => boolean | undefined;
}) {
  const selected = (ctx: BattleEventContext, st: RunState) =>
    st.selectedElf && ctx.getFullTeam(st.selectedElf.side).find(e => identity(e) === st.selectedElf!.id);

  const addSourceMark=(ctx:BattleEventContext,side:Side,holder:any,p:any)=>{
    const id=identity(holder),old=(ctx.getAllMarks?.(side)||ctx.getMarks(side)).find(m=>m.id===p.id&&m.ownerBattleId===id);
    const count=Math.min(p.maxCount,(old?.count||0)+1);
    if(count===(old?.count||0))return false;
    ctx.setMark({id:p.id,name:p.name,displayChar:p.displayChar,count,maxCount:p.maxCount,unit:'層',source:ctx.self.name,scope:'elf',ownerBattleId:id,persistsOffField:true,clearable:false,description:p.description,effects:{resourceSourceId:identity(ctx.self)}} as any,side);
    return true;
  };
  // pickByRelation 已抽出至 ./rosterRelation 共用。

  return {
    revive_bench_and_link:(ctx:BattleEventContext,p:any)=>reviveBenchAndLink(ctx,p.key),
    revive_linked_owner:(ctx:BattleEventContext,p:any)=>reviveLinkedOwner(ctx,p.key),
    // 首次陣亡發給其餘存活成員：每份印記內保存獨立來源快照。
    attachment_scaled_stat:(ctx:BattleEventContext,p:any)=>{
      const self=helpers.liveElf(ctx,ctx.actor),count=self.skills.filter(s=>!s.isFifthSkill&&s.battleAttachment?.id.startsWith(p.prefix)&&s.battleAttachment.active).length;
      const factor=2**count,stats=Object.fromEntries(p.stats.map(k=>[k,p.v*factor]));
      ctx.applyStatChange(ctx.actor,stats);return true;
    },
    mark_step_power:(ctx:BattleEventContext,p:any,st:RunState)=>{
      const comp=st.event?.data?.powerComp||(ctx as any).powerComp;
      if(!comp)return false;
      const mark=(ctx.getMarks(ctx.targetSide)||[]).find(m=>m.id===p.id&&m.ownerBattleId===identity(ctx.target));
      const n=Math.floor((mark?.count||0)/p.step);
      if(n<=0)return false;
      comp.power*=1+n*p.ratio;return true;
    },
    skill_attachment_followup:(ctx:BattleEventContext,p:any,st:RunState)=>{
      const data=(ctx as any).effectEventData||st.event?.data,self=helpers.liveElf(ctx,ctx.actor);
      if(p.requireHit&&data?.hit!==true)return false;
      const skill=data?.skill||ctx.skill;
      const slot=skill?.battleSlot??self.skills.findIndex(s=>s.name===skill?.name);
      const held=self.skills[slot]?.battleAttachment;
      if(!held||held.id!==p.prefix+p.index||held.active!==p.active||self.skills[slot]?.isFifthSkill)return false;
      helpers.run(ctx,p.body,{...st,last:null,lastAmount:0,conditionSnapshots:undefined});return true;
    },
    hp_step_snapshot:(ctx:BattleEventContext,p:any)=>{
      const self=helpers.liveElf(ctx,ctx.actor);
      ctx.setPlayerState(p.key,{round:ctx.roundNumber,count:Math.min(p.steps,Math.max(0,Math.floor(self.currentHp/self.maxHp*p.steps+1e-9)))});return true;
    },
    hp_step_damage_reduce:(ctx:BattleEventContext,p:any,st:RunState)=>{
      const comp=st.event?.data?.damageComp||(ctx as any).damageComp;
      if(!comp?.isIncoming||comp.damageCategory==='true')return false;
      const snap=ctx.getPlayerState(p.key),n=snap?.round===ctx.roundNumber?snap.count:0;
      for(let i=0;i<p.base+n;i++)multiplyDamageReduction(comp,p.ratio);
      return true;
    },
    hp_step_priority:(ctx:BattleEventContext,p:any,st:RunState)=>{
      const comp=st.event?.data?.priorityComp||(ctx as any).priorityComp,sk=st.event?.data?.skill||ctx.skill,self=helpers.liveElf(ctx,ctx.actor);
      const snap=ctx.getPlayerState(p.key);
      if(!comp||snap?.round!==ctx.roundNumber||!(sk?.category==='屬性'||self.currentHp<self.maxHp*p.allBelow))return false;
      comp.bonus+=snap.count;return true;
    },
    advance_skill_attachments:(ctx:BattleEventContext,p:any,st:RunState)=>{
      const data=(ctx as any).effectEventData||st.event?.data;
      if(!data?.active||!(data.hpAfter>=data.maxHp))return false;
      const self=helpers.liveElf(ctx,ctx.actor);
      changePp(ctx,ctx.actor,self,s=>Math.min(getMaxPp(s,self),s.pp+p.pp),true,'restore');
      const skills=helpers.liveElf(ctx,ctx.actor).skills;
      const slots=skills.map((s,i)=>({s,i})).filter(x=>!x.s.isFifthSkill).slice(0,p.names.length);
      let next=slots.find(x=>!x.s.battleAttachment?.id.startsWith(p.prefix)),active=false;
      if(!next){next=slots.find(x=>!x.s.battleAttachment?.active);active=true;}
      if(!next)return false;
      const ix=slots.indexOf(next),name=p.names[ix],id=p.prefix+ix;
      const old=next.s.battleAttachment;
      const gear={id,active,ppFree:ix===0&&!active,ppUnrestricted:ix===0&&active,previousBadge:old?.id.startsWith(p.prefix)?old.previousBadge:next.s.specialBadge};
      const desc=String(p.text).split(/\r?\n/).find(l=>l.startsWith(name+':'))?.slice(name.length+1)||'';
      const patched=skills.map((s,i)=>i===next!.i?{...s,battleAttachment:gear,specialBadge:{id,text:name.slice(-1),icon:p.list[ix],description:name+(active?'（已激活）':'（未激活）')+'\n'+desc,polarity:active?'positive':undefined}}:s);
      const complete=patched.filter(s=>!s.isFifthSkill&&s.battleAttachment?.id.startsWith(p.prefix)&&s.battleAttachment.active).length===p.names.length;
      ctx.updateElf(ctx.actor,{skills:patched.map(s=>s.isFifthSkill&&complete?{...s,battleAttachment:{id:p.prefix+'resonance',active:true,ppUnrestricted:true}}:s)} as any);
      return true;
    },
    clear_skill_attachments:(ctx:BattleEventContext,p:any)=>{
      const self=helpers.liveElf(ctx,ctx.actor);
      ctx.updateElf(ctx.actor,{skills:self.skills.map(s=>s.battleAttachment?.id.startsWith(p.prefix)?{...s,battleAttachment:undefined,specialBadge:s.specialBadge?.id?.startsWith(p.prefix)?s.battleAttachment.previousBadge:s.specialBadge}:s)} as any);
      ctx.setPlayerState(p.key,undefined);return true;
    },
    complete_attachments_boost:(ctx:BattleEventContext,p:any,st:RunState)=>{
      const comp=st.event?.data?.damageComp||(ctx as any).damageComp,self=helpers.liveElf(ctx,ctx.actor);
      if(!comp||comp.isIncoming||comp.damageCategory==='true'||!self.skills.some(s=>s.isFifthSkill&&s.battleAttachment?.id===p.prefix+'resonance'))return false;
      comp.increasePercent+=p.boost;return true;
    },
    equalize_hp_and_mark_loss:(ctx:BattleEventContext,p:any)=>{
      const target=helpers.liveElf(ctx,ctx.targetSide),loss=Math.max(0,target.maxHp-p.cap);
      ctx.updateElf(ctx.targetSide,{currentHp:Math.min(p.cap,target.currentHp),maxHp:Math.min(p.cap,target.maxHp)} as any);
      if(!(loss>0))return false;
      ctx.setMark({id:p.id,name:p.name,displayChar:p.displayChar,count:loss,unit:'點',description:p.description,scope:'elf',clearable:false,persistsOffField:true,ownerBattleId:identity(target),polarity:'negative',effects:{returningBlood:true,sourceSide:ctx.actor,sourceId:identity(ctx.self)}} as any,ctx.targetSide);
      return true;
    },
    roster_banish_mark:(ctx:BattleEventContext,p:any)=>{
      const side=ctx.targetSide,field=side==='p1'?ctx.activeP1:ctx.activeP2,own=ctx.actor==='p1'?ctx.activeP1:ctx.activeP2;
      const old=ctx.getOpponentState('banishedElves')||{},round=ctx.roundNumber??0;
      const forced=old.forced?.until>=round?old.forced:undefined;
      const pool=ctx.getFullTeam(side).filter(e=>!e.isExtra&&!e.isVanished&&alive(e)&&identity(e)!==identity(field));
      const active=identity(own)===identity(ctx.self)&&alive(ctx.self);
      const liveCount=pool.length+(alive(field)?1:0),roll=()=>ctx.rng?.()??Math.random();
      const max=liveCount>=p.largeThreshold?p.largeMax:p.smallMax;
      const n=active?Math.min(pool.length,Math.max(0,liveCount-1),p.min+Math.floor(roll()*(max-p.min+1))):0;
      const ids:string[]=[];
      for(let i=0;i<n;i++){const chosen=pool.splice(Math.min(pool.length-1,Math.floor(roll()*pool.length)),1)[0];ids.push(identity(chosen)); addSourceMark(ctx,side,chosen,p);}
      const all=[...new Set([...ids,...(forced?.ids||[])])];
      ctx.setOpponentState('banishedElves',all.length?{ids:all,source:p.label,...(forced?{forced}:{})}:undefined);
      return n>0;
    },
    source_mark_active:(ctx:BattleEventContext,p:any)=>{
      const field=ctx.targetSide==='p1'?ctx.activeP1:ctx.activeP2;
      return alive(field)&&addSourceMark(ctx,ctx.targetSide,field,p);
    },
    source_mark_round_drain:(ctx:BattleEventContext,p:any)=>{
      const side=ctx.targetSide,holder=side==='p1'?ctx.activeP1:ctx.activeP2,source=ctx.self;
      const own=ctx.actor==='p1'?ctx.activeP1:ctx.activeP2;
      if(!alive(holder)||!alive(source))return false;
      const mark=(ctx.getAllMarks?.(side)||ctx.getMarks(side)).find(m=>m.id===p.id&&m.ownerBattleId===identity(holder)&&(m.effects as any)?.resourceSourceId===identity(source));
      const count=Math.min(p.ratios.length,mark?.count||0);if(!count)return false;
      const onField=identity(own)===identity(source),amount=Math.floor(source.maxHp*p.ratios[count-1]);
      ctx.applyDamageToElf?.(side,identity(holder),amount,'true',{label:mark!.name,onSettled:r=>{if(onField&&r.settledAmount>0)ctx.applyHealToElf?.(ctx.actor,identity(source),r.settledAmount);}});
      const before=holder.skills.map(s=>s.pp);
      changePp(ctx,side,holder,s=>Math.max(0,s.pp-count*p.ppPerStack),false,'drain');
      const current=ctx.getFullTeam(side).find(e=>identity(e)===identity(holder));
      if(onField&&current)changePp(ctx,ctx.actor,source,(s,i)=>Math.min(getMaxPp(s,source),s.pp+Math.max(0,(before[i]||0)-(current.skills[i]?.pp||0))),true,'restore');
      return true;
    },
    clear_roster_banish:(ctx:BattleEventContext,p:any)=>{
      const old=ctx.getOpponentState('banishedElves');if(!old||old.source!==p.label)return false;
      const forced=old.forced?.until>=(ctx.roundNumber??0)+1?old.forced:undefined;
      ctx.setOpponentState('banishedElves',forced?{ids:forced.ids,source:p.label,forced}:undefined);return true;
    },
    roster_ward_grant:(ctx:BattleEventContext,p:any)=>{
      ctx.setPlayerState('wardStatus:'+p.id,[]);
      for(const side of ['p1','p2'] as const){
        const elf=side==='p1'?ctx.activeP1:ctx.activeP2;
        if(!alive(elf))continue;
        const id=identity(elf),sourceId=identity(ctx.self);
        const prev=(ctx.getAllMarks?.(side)||ctx.getMarks(side)).find(m=>m.id===p.id&&m.ownerBattleId===id);
        const count=(prev?.count||0)+1;
        ctx.setMark({id:p.id,name:p.name,displayChar:p.displayChar,count,maxCount:10000,unit:'次',source:ctx.self.name,scope:'elf',ownerBattleId:id,persistsOffField:true,clearable:false,description:p.description,effects:{wardSourceId:sourceId}} as any,side);
      }
      return true;
    },
    roster_ward_guard:(ctx:BattleEventContext,p:any)=>{
      const data=(ctx as any).effectEventData;
      if(!data||data.prevented||data.prevent||!data.status)return false;
      const side=(ctx as any).observedEventSide as Side,id=String((ctx as any).observedEventOwnerBattleId||'');
      if(side!=='p1'&&side!=='p2')return false;
      const banned=ctx.getPlayerState('wardTeamImmunity:'+p.id)||[];
      if(side===ctx.actor&&banned.includes(String(data.status))){data.prevented=true;data.prevent=true;data.immunized=true;return true;}
      const mark=(ctx.getAllMarks?.(side)||ctx.getMarks(side)).find(m=>m.id===p.id&&m.ownerBattleId===id&&m.count>0&&(m.effects as any)?.wardSourceId===identity(ctx.self));
      if(!mark)return false;
      const elf=ctx.getFullTeam(side).find(e=>identity(e)===id);if(!elf)return false;
      if(mark.count>1)ctx.setMark({...mark,count:mark.count-1},side);else ctx.clearMark(p.id,side,id);
      data.prevented=true;data.prevent=true;data.immunized=true;
      changePp(ctx,side,elf,s=>Math.min(getMaxPp(s,elf),p.pp),false,'cap_change');
      if(side===ctx.actor&&id===identity(ctx.self))ctx.setPlayerState('wardStatus:'+p.id,[...new Set([...(ctx.getPlayerState('wardStatus:'+p.id)||[]),String(data.status)])]);
      return true;
    },
    cure_ward_to_team_immunity:(ctx:BattleEventContext,p:any)=>{
      const self=helpers.liveElf(ctx,ctx.actor),before=Object.keys(ctx.getStatuses(self)||{});
      if(!before.length)return false;
      const remembered=ctx.getPlayerState('wardStatus:'+p.id)||[];
      purge(ctx,ctx.actor);
      const after=ctx.getStatuses(helpers.liveElf(ctx,ctx.actor))||{};
      const matched=before.filter(s=>!after[s]&&remembered.includes(s));
      if(matched.length)ctx.setPlayerState('wardTeamImmunity:'+p.id,[...new Set([...(ctx.getPlayerState('wardTeamImmunity:'+p.id)||[]),...matched])]);
      return before.some(s=>!after[s]);
    },
    grant_revival_marks:(ctx:BattleEventContext,p:any)=>{
      const owner=ctx.self,id=identity(owner),key='revivalMarksGranted:'+p.id;
      if(ctx.getPlayerState(key)||!checkElfDead(owner))return false;
      ctx.setPlayerState(key,true);
      for(const ally of ctx.getFullTeam(ctx.actor).filter(e=>!e.isExtra&&!e.isVanished&&alive(e)&&identity(e)!==id)){
        ctx.setMark({id:p.id,name:p.name,displayChar:p.displayChar,count:1,maxCount:1,unit:'層',source:owner.name,scope:'elf',ownerBattleId:identity(ally),persistsOffField:true,clearable:false,description:p.description,effects:{revivalSnapshot:{sourceId:id,maxHp:owner.maxHp,stats:structuredClone(owner.calculatedStats||{})}}} as any,ctx.actor);
      }
      return true;
    },
    consume_revival_mark:(ctx:BattleEventContext,p:any,st:RunState)=>{
      if((ctx as any).observedEventSide!==ctx.actor)return false;
      const field=ctx.actor==='p1'?ctx.activeP1:ctx.activeP2,holderId=identity(field);
      const mark=(ctx.getAllMarks?.(ctx.actor)||ctx.getMarks(ctx.actor)).find(m=>m.id===p.id&&m.ownerBattleId===holderId&&(m.effects as any)?.revivalSnapshot?.sourceId===identity(ctx.self));
      if(!mark||!ctx.contextForElf)return false;
      const rec=(mark.effects as any).revivalSnapshot;
      const holder=ctx.contextForElf(ctx.actor,field);
      ctx.clearMark(p.id,ctx.actor,holderId);
      let success=false;
      for(const action of [...(p.clearTurn?[{op:'clear_turn',p:{side:'opp'}}]:[]),...(p.clearBoost?[{op:'stat_clear',p:{side:'opp',kind:'up'}}]:[])]){
        const state={...st,last:null,lastAmount:0,conditionSnapshots:undefined};
        helpers.run(holder,[{acts:[action]}] as any,state);success ||= state.last===true;
      }
      if(success&&p.immunityTurns)helpers.run(holder,[{acts:[{op:'immune_status_turns',p:{turns:p.immunityTurns}}]}] as any,{...st,last:null,lastAmount:0,conditionSnapshots:undefined});
      const source=ctx.getFullTeam(ctx.actor).find(e=>identity(e)===rec.sourceId);
      if(source&&(checkElfDead(source)||source.isVanished)&&rec.maxHp>0){
        const skills=source.skills.map(s=>({...s,pp:getMaxPp(s,source),currentPp:getMaxPp(s,source)}));
        ctx.updateAnyElf(ctx.actor,rec.sourceId,{maxHp:rec.maxHp,currentHp:rec.maxHp,calculatedStats:{...source.calculatedStats,...rec.stats,hp:rec.maxHp},statStages:{atk:0,def:0,spatk:0,spdef:0,speed:0,accuracy:0},battleStatuses:{},skills,isVanished:false,deathImmunity:undefined,fatalHold:undefined} as any);
        ctx.moveElfToEnd?.(ctx.actor,rec.sourceId);
        ctx.addLog('✨ 【'+mark.name+'】：'+source.name+' 依紀錄能力值於背包末位重生。','effect');
      }
      return true;
    },
    /** 位置/條件選取（select_elf 泛化；relation 未填＝orderBy/direction 照舊）。
     *  命中多個時逐一執行 body（selectedElf 依序輪替）。 */
    astral_select: (ctx: BattleEventContext, p: any, st: RunState): boolean => {
      const side: Side = p.side === 'self' ? ctx.actor : ctx.targetSide;
      let candidates = p.relation
        ? pickByRelation(ctx, side, p).filter(e => p.state === 'dead' ? checkElfDead(e) : p.state === 'alive' ? alive(e) : true)
        : (() => {
            const active = side === 'p1' ? ctx.activeP1 : ctx.activeP2;
            const list = ctx.getFullTeam(side).filter((e: any) => !e.isVanished && !e.isExtra
              && (p.scope === 'team' || identity(e) !== identity(active))
              && (p.state === 'any' || (p.state === 'dead' ? checkElfDead(e) : alive(e))));
            if (p.orderBy === 'max_hp') list.sort((a: any, b: any) => (p.direction === 'asc' ? 1 : -1) * (a.maxHp - b.maxHp));
            else if (p.direction === 'desc') list.reverse();
            return list;
          })();
      if(p.filter==='banished'){
        const banished=banishedTargetsFromRegistry(side===ctx.actor?ctx.getPlayerState('banishedElves'):ctx.getOpponentState('banishedElves')).ids;
        candidates=candidates.filter(e=>banished.has(identity(e)));
      }
      if(p.pick==='random_one'&&candidates.length) candidates=[candidates[Math.floor(Math.min(.999999999,Math.max(0,ctx.rng?.()??Math.random()))*candidates.length)]];
      if(!candidates.length&&p.fallback==='active'){const active=side==='p1'?ctx.activeP1:ctx.activeP2;if(active&&alive(active)&&!active.isExtra&&!active.isVanished)candidates=[active];}
      if (!candidates.length) return false;
      let any = false;
      for (const elf of candidates) {
        helpers.run(ctx, p.body, { ...st, last: null, lastAmount: 0, conditionSnapshots: undefined,
          selectedElf: { side, id: identity(elf) } });
        any = true;
      }
      return any;
    },

    /** 對選中精靈做 globalPpMaxOffset ±delta；overflowDamage 時超上限 PP 每點轉傷害（flat 可調）。 */
    pp_max_offset_selected: (ctx: BattleEventContext, p: any, st: RunState): boolean => {
      const elf = selected(ctx, st);
      if (!elf || !Number.isInteger(p.delta)) return false;
      const changed = { ...elf, globalPpMaxOffset: (elf.globalPpMaxOffset || 0) + p.delta };
      ctx.updateAnyElf(st.selectedElf!.side, identity(elf), { globalPpMaxOffset: changed.globalPpMaxOffset });
      const overflow = (elf.skills || []).reduce((n: number, s: any) => n + Math.max(0, (s.pp || 0) - getMaxPp(s, changed)), 0);
      if (p.overflowDamage) {
        repeatAgainst(ctx, st.selectedElf!.side, overflow, () => ctx.applyDamageToElf?.(st.selectedElf!.side, identity(elf), p.overflowFlat || 50, p.overflowType || 'skill_extra_action', { elem: p.elem || '超能' }), identity(elf));
      } else if (overflow > 0 || p.ppDelta !== undefined) {
        changePp(ctx, st.selectedElf!.side, changed, (s: any) => Math.max(0, Math.min(s.pp+(p.ppDelta??0), getMaxPp(s, changed))), (p.ppDelta??0)>0, 'cap_change');
      }
      return true;
    },

    /** 鄰位/隔位 PP 竊取：逐槽吸 amount 歸自身同槽；歸零→依 zeroThen 對在場者鎖切換或清同槽。 */
    pp_slot_steal: (ctx: BattleEventContext, p: any): boolean => {
      if (!(p.amount > 0) || !['opp_adjacent', 'opp_separated'].includes(p.from)) return false;
      const relation = p.from === 'opp_adjacent' ? 'adjacent' : 'separated';
      const active = ctx.targetSide === 'p1' ? ctx.activeP1 : ctx.activeP2;
      const team = ctx.getFullTeam(ctx.targetSide).filter((e: any) => !e.isVanished && !e.isExtra);
      const idx = team.findIndex(e => identity(e) === identity(active));
      if (idx === -1) return false;
      const offsets = relation === 'adjacent' ? [idx - 1, idx + 1] : [idx - 2, idx + 2];
      const targets = offsets.filter(i => i >= 0 && i < team.length).map(i => team[i]);
      const self = helpers.liveElf(ctx, ctx.actor);
      let any = false;
      for (const e of targets) {
        const bySlot = (e.skills || []).map((s: any) => Math.min(p.amount, s.pp || 0));
        const result = changePp(ctx, ctx.targetSide, e, (s: any) => Math.max(0, (s.pp || 0) - p.amount), false, 'drain');
        changePp(ctx, ctx.actor, self, (s: any, i: number) => Math.min(getMaxPp(s, self), (s.pp || 0) + (bySlot[i] || 0)), true, 'restore');
        if (result.emptied?.length) {
          if (p.zeroThen === 'lock_switch') ctx.addTimerTo(ctx.targetSide, { id: 'astral_switch_lock', name: '無法切換', kind: 'turn_effect', source: 'skill', remaining: 1, tickAt: 'round_end', pendingActivation: true, payload: { lockSwitch: true } } as any, false);
          if (p.zeroThen === 'clear_active_slot') changePp(ctx, ctx.targetSide, active, (s: any, i: number) => result.emptied.includes(i) ? 0 : s.pp, false, 'clear');
        }
        any = true;
      }
      return any;
    },

    /** 對選中精靈造傷害；perNonFullPp 時參照 side 每非滿槽 +flat（數值全由 Kit 給）。 */
    damage_selected: (ctx: BattleEventContext, p: any, st: RunState): boolean => {
      const elf = selected(ctx, st);
      if (!elf) return false;
      let amount = p.flat ?? 0;
      if (p.perNonFullPp) {
        const ref = helpers.liveElf(ctx, p.perNonFullPp.side === 'self' ? ctx.actor : ctx.targetSide);
        const nonFull = (ref?.skills || []).filter((s: any) => (s.pp || 0) < getMaxPp(s, ref)).length;
        amount += (p.perNonFullPp.flat || 0) * nonFull;
      }
      if (!(amount > 0)) return false;
      st.lastAmount = ctx.applyDamageToElf?.(st.selectedElf!.side, identity(elf), amount, p.type || 'skill_extra_action', { elem: p.elem || '超能' }) ?? amount;
      return true;
    },

    /** 場下己方每隻恢復 選中精靈已損PP×perLostPp 體力（數值由 Kit 給）。 */
    heal_selected_pp: (ctx: BattleEventContext, p: any, st: RunState): boolean => {
      const elf = selected(ctx, st);
      if (!elf || !(p.perLostPp > 0)) return false;
      const lost = (elf.skills || []).reduce((n: number, s: any) => n + Math.max(0, getMaxPp(s, elf) - (s.pp || 0)), 0);
      let any = false;
      for (const e of ctx.getFullTeam(ctx.actor)) {
        if (identity(e) === identity(ctx.self) || checkElfDead(e)) continue;
        ctx.applyHealToElf?.(ctx.actor, identity(e), lost * p.perLostPp);
        any = true;
      }
      return any;
    },

    /** 幻化開始：pick='opp_active'（在場對手）或 'paired_initial'（初始背包配對）。正式 illusion 接口。 */
    illusion_start: (ctx: BattleEventContext, p: any): boolean => {
      const target = p.pick === 'paired_initial'
        ? correspondingInitialElf(ctx.getFullTeam(ctx.actor), ctx.self)
        : ctx.target;
      // 目標缺失時仍交給 startIllusion：幻化指令的覆寫對象可以補上缺失的原目標。
      const started = startIllusion(ctx, target, p.source || '幻化', p.ppBonus || 0);
      if (!started) ctx.addLog('【幻化】：目標缺失，未觸發。', 'effect');
      return started;
    },

    /** 幻化解除。 */
    illusion_end: (ctx: BattleEventContext): boolean => endIllusion(ctx),

    /** 通用條件性額外行動容器：把 body 排入獨立額外行動節點執行（變思遷憶等）。
     *  條件、傷害、數值、範圍全部由 Kit 條目在 body 內用正式動作組合；本 op 不含任何專屬邏輯。
     *  guards 條件（cond 通過）由外層 Kit 子句表達；onceKey 提供本體每場一次防護（可選）。 */
    queue_extra_action: (ctx: BattleEventContext, p: any, st: RunState): boolean => {
      if (!Array.isArray(p.body) || !p.body.length) return false;
      if (p.onceKey) {
        const key = `blockOnce:${(ctx as any).illusionEffectKey || ''}:${p.onceKey}`;
        if (ctx.getPlayerState(key)) return false;
        ctx.setPlayerState(key, true);
      }
      const ownerId = identity(ctx.self);
      const label = p.label || '額外行動';
      const skillId = typeof p.skillId === 'string' ? p.skillId : undefined;
      if (p.damageRatio !== undefined) {
        ctx.queueExtraAction(ctx.actor, { label, skillId, amount: Math.floor(ctx.target.maxHp * p.damageRatio), elem: p.elem,
          after: (c, dealt) => {
            if (identity(c.self) !== ownerId || !alive(c.self)) return;
            helpers.run(c, p.body, { last: null, lastAmount: dealt, sourceKind: st.sourceKind,
              event: { trig: 'extra_action_end', data: { dealt } } } as RunState);
          } });
        return true;
      }
      ctx.queueExtraAction(ctx.actor, { label, skillId, run: (c: BattleEventContext) => {
        if (identity(c.self) !== ownerId || !alive(c.self)) return 0;
        helpers.run(c, p.body, { last: null, lastAmount: 0, sourceKind: st.sourceKind, event: { trig: 'extra_action_start', data: c } } as RunState);
        return 0;
      } });
      return true;
    },

    /** 回合類效果攜帶引擎 payload 鍵（空間躍遷 blockSkillDamage、後手減半 halveNonTrue 等）。
     *  與 5017 invalid_turns 同模式：引擎結算端直讀 timer.payload 白名單鍵；期限由通用掃描遞減。 */
    effect_turns: (ctx: BattleEventContext, p: any, st: any): boolean => {
      if (!p.keys || typeof p.keys !== 'object' || Array.isArray(p.keys) || !Object.keys(p.keys).length) return false;
      if (!Number.isInteger(p.turns) || p.turns <= 0) return false;
      if (p.side !== undefined && p.side !== 'self' && p.side !== 'opp') return false;
      const side: Side = p.side === 'opp' ? ctx.targetSide : ctx.actor;
      // ownerBattleId 綁定受影響側的本體：opp 時為對手（效果掛在對手身上，隨對手下場失效）。
      const ownerElf = p.side === 'opp' ? (ctx.targetSide === 'p1' ? ctx.activeP1 : ctx.activeP2) : ctx.self;
      const payload: Record<string, any> = { ...p.keys, owner: side, src: ctx.skill?.name || ctx.self?.name };
      ctx.addTimerTo(side, { id: `effect_${p.label || '持續效果'}_${Object.keys(p.keys).join('_')}`,
        name: p.label || '持續效果', kind: (st && st.sourceKind === 'soul') ? 'round_counter' : 'turn_effect',
        source: (st && st.sourceKind === 'soul') ? 'soulmark' : 'skill', remaining: p.turns, tickAt: 'round_end',
        scope: 'elf', ownerBattleId: identity(ownerElf), payload } as any, false);
      return true;
    },

    /** 能力值拉平：逐項將自身能力提升至與對方相同（僅對方較高項）；差值總和寫 st.lastAmount。 */
    /** 六項能力總和比例分攤＋逐項下限（H3）：sum(選定項)×ratio 平均分攤，每項套用後不低於 floor。 */
    stat_ratio_share: (ctx: BattleEventContext, p: any, st: any): boolean => {
      const elf = helpers.liveElf(ctx, ctx.actor);
      if (!elf?.calculatedStats) return false;
      const keys: string[] = Array.isArray(p.stats) && p.stats.length ? p.stats : ['atk','def','spatk','spdef','speed'];
      const sum = keys.reduce((n, k) => n + (Number(elf.calculatedStats[k]) || 0), 0);
      const share = Math.floor((sum * p.ratio) / Math.max(1, keys.length));
      if (!(share > 0)) return false;
      const floor = Number.isFinite(p.floor) ? p.floor : 1;
      const dir = p.direction === 'sub' ? -1 : 1;
      const stats = { ...elf.calculatedStats };
      for (const k of keys) stats[k] = Math.max(floor, (Number(stats[k]) || 0) + dir * share);
      ctx.updateElf(ctx.actor, { calculatedStats: stats } as any);
      st.lastAmount = share * keys.length;
      ctx.addLog(`📐 能力總和分攤：${keys.length} 項各${dir > 0 ? '+' : '-'}${share}（下限 ${floor}）。`, 'effect');
      return true;
    },
    stat_match: (ctx: BattleEventContext, p: any, st: any): boolean => {
      if (!Array.isArray(p.stats) || !p.stats.length) return false;
      const self = helpers.liveElf(ctx, ctx.actor), opp = helpers.liveElf(ctx, ctx.targetSide);
      if (!self?.calculatedStats || !opp?.calculatedStats) return false;
      let diff = 0;
      const stats = { ...self.calculatedStats };
      for (const k of p.stats) if ((opp.calculatedStats[k] || 0) > (self.calculatedStats[k] || 0)) {
        diff += opp.calculatedStats[k] - self.calculatedStats[k];
        stats[k] = opp.calculatedStats[k];
      }
      if (!diff) return false;
      ctx.updateElf(ctx.actor, { calculatedStats: stats, maxHp: Math.max(self.maxHp, stats.hp) });
      st.lastAmount = diff;
      ctx.addLog(`⚖️ 能力值拉平：提升 ${diff} 點總和（每差1點附加1點固定傷害）。`, 'effect');
      return true;
    },

    /** 3回合內對方所受技能傷害¼以固定傷害反彈（上限：反射者 maxHp-1；引擎 reflectSkillQuarter 讀取端）。 */
    reflect_skill_quarter: (ctx: BattleEventContext, p: any): boolean => {
      if (!(p.turns > 0)) return false;
      ctx.addTimerTo(ctx.targetSide, { id: 'reflect_quarter', name: '技能傷害¼反彈',
        kind: 'turn_effect', source: 'skill', remaining: p.turns, tickAt: 'round_end', scope: 'elf',
        ownerBattleId: identity(helpers.liveElf(ctx, ctx.targetSide)),
        payload: { reflectSkillQuarter: true, reflectToSide: ctx.actor, reflectToId: identity(ctx.self) } } as any, false);
      ctx.addLog(`🛡️ ${p.turns} 回合內對方所受技能傷害¼反彈（上限自身體力-1）。`, 'effect');
      return true;
    },

    /** 雙方場下精靈已損 PP 總和×mult 寫 lastAmount（寰宇幻影閃「場下已損PP值總和×10」）。 */
    bench_pp_lost_sum: (ctx: BattleEventContext, p: any, st: any): boolean => {
      const mult = p.mult ?? 1;
      let lost = 0;
      for (const side of [ctx.actor, ctx.targetSide] as Side[]) {
        const active = side === 'p1' ? ctx.activeP1 : ctx.activeP2;
        for (const e of ctx.getFullTeam(side)) {
          if (identity(e) === identity(active) || e.isExtra) continue;
          lost += (e.skills || []).reduce((n: number, s: any) => n + Math.max(0, getMaxPp(s, e) - (s.pp || 0)), 0);
        }
      }
      st.lastAmount = lost * mult;
      return lost > 0;
    },

    /** 重複執行 body：count 為整數或 'star_statuses'（自身當前星附屬異常項數）。 */
    repeat: (ctx: BattleEventContext, p: any, st: any): boolean => {
      const count = p.count === 'star_statuses'
        ? STAR_STATUSES.filter((s: string) => (ctx.getStatuses?.(ctx.self) || {})[s]).length
        : Number(p.count);
      if (!Number.isInteger(count) || count <= 0 || count > 100) return false;
      if (!Array.isArray(p.body) || !p.body.length) return false;
      let any = false;
      for (let i = 0; i < count; i++) {
        helpers.run(ctx, p.body, { ...st, last: null, lastAmount: st.lastAmount, conditionSnapshots: undefined });
        any = true;
      }
      return any;
    },

    /** 本次攻擊連擊次數（N~M 隨機）：寫入引擎 attackHitCountThisAction（引擎合併為一次結算）。
     *  perMarkHits（5012 凝寒止喧「每50點肅霜之禁額外攻擊10次」）：每達 per 點印記加 extra 次連擊；
     *  doubleIf 條件成立時額外部分翻倍。基礎 min~max 不受印記影響。 */
    multi_hit: (ctx: BattleEventContext, p: any, st: any): boolean => {
      if (!(p.min >= 1) || !(p.max >= p.min)) return false;
      const count = p.min + Math.floor((ctx.rng?.() ?? Math.random()) * (p.max - p.min + 1));
      let extra = 0;
      if (p.perMarkHits) {
        const q = p.perMarkHits;
        const markSide: Side = q.side === 'self' ? ctx.actor : ctx.targetSide;
        const stacks = (ctx.getMarks(markSide) || []).find((m: any) => m.id === q.id)?.count || 0;
        extra = Math.floor(stacks / (q.per || 1)) * (q.extra || 0);
        if (extra > 0 && q.doubleIf && helpers.evalCond) {
          // doubleIf 支援單一條件或條件陣列：陣列為「任一滿足即翻倍」
          // （5012 凝寒止喧「自身處於能力提升/下降狀態時效果翻倍」——OR 語意）。
          const conds: any[] = Array.isArray(q.doubleIf) ? q.doubleIf : [q.doubleIf];
          if (conds.some(cd => helpers.evalCond!(ctx, cd, st) === true)) extra *= 2;
        }
        if (extra > 0) ctx.addLog(`⚔️ 印記加成連擊 +${extra} 次！`, 'effect');
      }
      const total = count + extra;
      ctx.setPlayerState('attackHitCountThisAction', Math.max(total, Number(ctx.getPlayerState('attackHitCountThisAction')) || 0) || total);
      ctx.addLog(`⚔️ 本次攻擊連擊 ${total} 次！`, 'effect');
      void st;
      return true;
    },

    /** 能力等級交換：自身低於對手的項互相交換（摧妖斬「交換自身低於對手的能力等級」）。 */
    /** 僅自身受到指定類型傷害（寰宇幻影閃變思遷憶「分別使自身受到1點四類傷害」；
     *  結算寫入 battleDamageCounts 供「均受到次數達到5次」計數句讀取）。 */
    self_damage: (ctx: BattleEventContext, p: any, st: any): boolean => {
      if (!Number.isFinite(p.flat) || p.flat < 0) return false;
      if (!['skill_extra_action', 'fixed', 'percent', 'true'].includes(p.type)) return false;
      if (!ctx.applyDamageToElf) return false;
      st.lastAmount = ctx.applyDamageToElf(ctx.actor, identity(ctx.self), Math.max(0, Math.floor(p.flat)),
        p.type === 'skill_extra_action' ? 'skill_attack' : p.type, { label: '自身受到', reaction: false });
      return true;
    },

    /** 清除自身本場戰鬥登場次數紀錄與在場紀錄，並令自身下次出戰節點結算時觸發出戰效果。 */
    entrance_fresh_start: (ctx: BattleEventContext): boolean => {
      const history = ctx.getPlayerState('teamEntranceHistory') || {};
      ctx.setPlayerState('teamEntranceHistory', { ...history, [identity(ctx.self)]: 0 });
      ctx.setPlayerState('fieldStatusCount', 0);
      ctx.setPlayerState('entranceEffectNextOut', true);
      ctx.addLog('🌀 清除登場次數與在場紀錄，下次出戰結算時觸發出戰效果！', 'effect');
      return true;
    },

    /** 對方接下來 N 次受到的攻擊必定致命（次數制；引擎 incomingAttackCritical 讀取端）。 */
    crit_received_uses: (ctx: BattleEventContext, p: any): boolean => {
      if (!Number.isInteger(p.uses) || p.uses < 1) return false;
      ctx.addTimerTo(ctx.targetSide, { id: 'crit_received_uses', name: `接下來 ${p.uses} 次受到的攻擊必定致命`,
        kind: 'uses', source: 'skill', remaining: p.uses, tickAt: 'round_end', scope: 'elf',
        ownerBattleId: identity(helpers.liveElf(ctx, ctx.targetSide)),
        payload: { incomingAttackCritical: true } } as any, false);
      ctx.addLog(`🎯 令對方接下來 ${p.uses} 次受到的攻擊必定為致命一擊！`, 'effect');
      return true;
    },

    stat_swap: (ctx: BattleEventContext): boolean => {
      const self = helpers.liveElf(ctx, ctx.actor), opp = helpers.liveElf(ctx, ctx.targetSide);
      if (!self?.statStages || !opp?.statStages) return false;
      const own = { ...self.statStages }, other = { ...opp.statStages };
      let changed = false;
      for (const k of ['atk', 'def', 'spatk', 'spdef', 'speed', 'accuracy']) if ((own[k] || 0) < (other[k] || 0)) {
        [own[k], other[k]] = [other[k] || 0, own[k] || 0]; changed = true;
      }
      if (!changed) return false;
      ctx.updateElf(ctx.actor, { statStages: own });
      ctx.updateElf(ctx.targetSide, { statStages: other });
      ctx.addLog('⚖️ 與對手交換低於對手的能力等級！', 'effect');
      return true;
    },

    /** 本次攻擊追加連擊次數（引擎 attackBonusHitCountThisAction 讀取後清零）。 */
    combo_add: (ctx: BattleEventContext, p: any): boolean => {
      if (!Number.isInteger(p.amount) || p.amount < 1) return false;
      ctx.setPlayerState('attackBonusHitCountThisAction', (Number(ctx.getPlayerState('attackBonusHitCountThisAction')) || 0) + p.amount);
      ctx.addLog(`⚔️ 本次攻擊追加 ${p.amount} 次連擊！`, 'effect');
      return true;
    },

    /** 幻化解除三條件聯合查詢（5033 思維固化）：fieldDamageCounts 五類各≥5＋fieldStatusCount≥5＋
     *  teamEntranceHistory[self]>5 全滿足寫 st.last=true；條件型動作，不滿足不消耗。 */
    aesfig_release_check: (ctx: BattleEventContext, _p: any, st: RunState): boolean => {
      const counts = ctx.getPlayerState('fieldDamageCounts') || {};
      const dmgOk = ['skill', 'fixed', 'percent', 'true'].every((k: string) => (counts[k] || 0) >= 5);
      const statusOk = (ctx.getPlayerState('fieldStatusCount') || 0) >= 5;
      const history = ctx.getPlayerState('teamEntranceHistory') || {};
      const entranceOk = ((history[identity(ctx.self)] || 0) > 5);
      const ok = dmgOk && statusOk && entranceOk;
      st.last = ok;
      return ok;
    },

    /** 自身受到的傷害類型計數查詢（battleDamageCounts 為受擊方 scoped registry，按持有者天然隔離）。
     *  條件型動作：命中寫 st.last 供 chain 分支；不命中不消耗。 */
    damage_count: (ctx: BattleEventContext, p: any, st: RunState): boolean => {
      if (!Array.isArray(p.types) || !p.types.length) return false;
      const counts = ctx.getPlayerState('battleDamageCounts') || {};
      const hit = p.types.every((t: string) => (counts[t] || 0) >= (p.atLeast || 1));
      st.last = hit;
      return hit;
    },

    // ───────── 魂珠狀態機（5034；通用容器，期別與數值全由 Kit 給） ─────────
    /** 抽取魂珠：無珠→建立（期別/次數由 Kit 給）；有珠→沿用。
     *  抽取結算：解除自身所有異常、恢復全部體力與 PP；額外附加平靜（回合數＝存活數＋邪靈識別數，由 Kit 給數值來源）。
     *  混沌判定：敵我任一方在場或技能識別含混沌系則轉混沌期。豐腴期旗標供回合末剝奪。 */
    orb_draw: (ctx: BattleEventContext, p: any, st: RunState): boolean => {
      const setState = (k: string, v: any) => ctx.setPlayerState(k, v);
      let value = ctx.getPlayerState('teamMogosOrb');
      const isNew = !value;
      if (!value) {
        value = { phase: p.initialPhase || '豐腴期', fatalUsed: false, remaining: p.remaining ?? 2 };
        setState('teamMogosOrb', value);
      }
      // 解除異常（自身在場者）＋恢復全部體力與 PP
      if (p.clearStatuses !== false) purge(ctx, ctx.actor);
      if (p.heal !== false) ctx.applyHeal(ctx.actor, ctx.self.maxHp);
      if (p.restorePp !== false) restorePp(ctx, ctx.actor, ctx.self);
      // 平靜：敵我雙方每存活1隻精靈或識別屬性帶邪靈系者額外1回合（數值由 Kit 給）
      if (p.calmStatus) {
        const all = [...ctx.getFullTeam(ctx.actor), ...ctx.getFullTeam(ctx.targetSide)];
        const comps = (t: string) => String(t || '').replace(/系/g, '').split(/[·.・]/);
        const duration = all.reduce((n: number, e: any) =>
          n + (alive(e) ? (p.calmPerAlive ?? 0) : 0) + (comps(e.type).includes(p.calmAlienElem || '邪靈') ? (p.calmPerAlien ?? 0) : 0), 0);
        if (duration > 0) ctx.applyStatusWithImmunityCheck(ctx.actor, p.calmStatus, duration);
      }
      // 混沌判定：在場精靈識別屬性及技能識別屬性存在混沌系
      if (p.chaosElem) {
        const comps = (t: string) => String(t || '').replace(/系/g, '').split(/[·.・]/);
        const chaos = [ctx.self, ctx.target].some((e: any) =>
          comps(e.type).includes(p.chaosElem) || (e.skills || []).some((s: any) => comps(s.type).includes(p.chaosElem)));
        if (chaos) { value = { ...value, phase: p.chaosPhase || '混沌期' }; setState('teamMogosOrb', value); }
      }
      if (value.phase === (p.abundancePhase || '豐腴期')) setState(p.abundanceFlag || 'orbAbundanceThisRound', true);
      ctx.addLog(`🔮 【${ctx.self?.name}】${isNew ? '獲得' : '吸取'}魂珠（${value.phase}）！`, 'effect');
      return true;
    },

    /** 魂珠期別查詢（條件型動作）：符合寫 st.last=true 供 chain 分支；不符合不消耗。
     *  neg=true 表示「非該期別」。 */
    orb_query: (ctx: BattleEventContext, p: any, st: RunState): boolean => {
      const value = ctx.getPlayerState('teamMogosOrb');
      const phases: string[] = Array.isArray(p.phase) ? p.phase : [p.phase];
      let has = !!value && phases.includes(value.phase);
      // fatalUsed:false 要求「本顆魂珠尚未觸發過保留體力」（混沌期不可進入竭擇的條件之一）。
      if (has && p.fatalUsed === false) has = value.fatalUsed !== true;
      const hit = p.neg ? !has : has;
      st.last = hit;
      return hit;
    },

    /** 設定魂珠期別（FATAL 轉竭擇）；exists=false 或 remove=true 時移除魂珠。 */
    orb_phase_set: (ctx: BattleEventContext, p: any, st: RunState): boolean => {
      const value = ctx.getPlayerState('teamMogosOrb');
      if (p.remove) { ctx.setPlayerState('teamMogosOrb', undefined); return true; }
      if (!value) return false;
      const next = { ...value, phase: p.targetPhase || value.phase };
      if (p.fatalUsed !== undefined) next.fatalUsed = p.fatalUsed;
      if (p.remaining !== undefined) next.remaining = p.remaining;
      if (p.decrementRemaining) next.remaining = Math.max(0, (next.remaining || 0) - p.decrementRemaining);
      if (p.targetPhase) ctx.addLog(`🔮 魂珠轉變為【${next.phase}】！`, 'effect');
      ctx.setPlayerState('teamMogosOrb', next);
      return true;
    },

    /** 附加魂珠印記（埒殘銜闕）1道（上限由 Kit 給）：寫入層數與非真實傷害倍率。
     *  「附加成功或道數已滿」時，依 consumePp 讓技能使用方該槽 PP 歸0，並以消耗量×healMult
     *  恢復己方場下體力最低者、記入下次出戰臨時體力上限；typeExchange 時做天敵判定→克制倍數交換。
     *  使用方由 consumer 指定：self＝持有者（自身使用技能）、opp＝對手（對手使用技能）。
     *  回傳 st.last＝「附加成功或已滿」供 chain 判定。 */
    orb_mark_add: (ctx: BattleEventContext, p: any, st: RunState): boolean => {
      const markedSide: Side = p.markedSide === 'self' ? ctx.actor : ctx.targetSide;
      const holder = helpers.liveElf(ctx, markedSide);
      if (!holder) { st.last = false; return false; }
      const findCount = (side: Side) => (ctx.getMarks(side) || []).find((m: any) => m.id === p.id)?.count || 0;
      const before = findCount(markedSide);
      const count = Math.min(p.max ?? 3, before + (p.count ?? 1));
      ctx.setMark({ id: p.id, name: p.name, displayChar: p.displayChar, count, maxCount: p.max ?? 3, unit: p.unit,
        source: ctx.self?.soulMark?.name || ctx.self?.name, scope: 'elf', ownerBattleId: identity(holder),
        persistsOffField: true, clearable: false, description: p.description, effects: p.effects } as any, markedSide);
      const actual = findCount(markedSide);
      const ok = actual > before || before >= (p.max ?? 3);
      st.last = ok;
      if (!ok) return false;
      // 使用方該技能全部 PP 值消耗
      const consumer = p.consumer === 'opp' ? ctx.target : ctx.self;
      const consumerSide: Side = p.consumer === 'opp' ? ctx.targetSide : ctx.actor;
      const usedSkill = p.consumer === 'opp' ? ((ctx as any).opponentSkill || ctx.skill) : ctx.skill;
      const slot = skillSlot(consumer, usedSkill);
      const consumed = slot >= 0 ? (consumer.skills[slot]?.pp || 0) : 0;
      if (consumed > 0) changePp(ctx, consumerSide, consumer, (s: any, i: number) => i === slot ? 0 : s.pp);
      // 己方（持有者隊伍）場下體力最低者恢復，並記入下次出戰臨時體力上限
      if (consumed > 0 && p.healMult) {
        const bench = ctx.getFullTeam(ctx.actor).filter((e: any) => identity(e) !== identity(ctx.self) && alive(e))
          .sort((a: any, b: any) => a.currentHp - b.currentHp)[0];
        if (bench) {
          const gain = consumed * p.healMult;
          ctx.applyHealToElf?.(ctx.actor, identity(bench), gain);
          ctx.setPlayerState('teamOrbHpBonuses', { ...(ctx.getPlayerState('teamOrbHpBonuses') || {}), [identity(bench)]: gain });
        }
      }
      // 對手攜帶技能中識別屬性存在為自身天敵→交換雙方克制倍數（對手較高時歸1），每道額外+1
      if (p.typeExchange) {
        const own = ctx.self, foe = ctx.target;
        if ((foe.skills || []).some((s: any) => getTypeMatchup(s.type, own.type) > 1)) {
          let a = getTypeMatchup(foe.type, own.type), b = getTypeMatchup(own.type, foe.type);
          if (b > a) { a = 1; b = 1; }
          ctx.setPlayerState('typeMultiplierUntilSwitch', a + actual);
          ctx.setOpponentState('typeMultiplierUntilSwitch', b);
        }
      }
      return true;
    },

    /** 能力值比例縮放（竭擇期提升所有能力值25%）：calculatedStats 逐項 ×ratio；
     *  includeMaxHp 時同步縮放 maxHp 與 hp 項。數值由 Kit 給。 */
    stat_scale: (ctx: BattleEventContext, p: any): boolean => {
      const elf = helpers.liveElf(ctx, ctx.actor);
      if (!elf?.calculatedStats || !(p.ratio > 0)) return false;
      const stats: Record<string, number> = {};
      for (const [k, n] of Object.entries(elf.calculatedStats)) stats[k] = Math.floor(Number(n) * p.ratio);
      const patch: any = { calculatedStats: stats };
      if (p.includeMaxHp) {
        const newMax = Math.floor(elf.maxHp * p.ratio);
        patch.maxHp = newMax;
        // 能力值提升不改變現有體力（「保留1點」由 survive 動作決定，不因上限提高被抬高）。
        patch.currentHp = Math.min(elf.currentHp, newMax);
        if (stats.hp !== undefined) stats.hp = newMax;
      }
      ctx.updateElf(ctx.actor, patch);
      ctx.addLog(`⚖️ 【${elf.name}】所有能力值變為 ${Math.round(p.ratio * 100)}%！`, 'effect');
      return true;
    },

    /** 驅逐在場精靈下場（隨機切換至場下存活的非額外精靈）。
     *  deferToDamageChain 時延後到「同一傷害及其印記等反應全部結束後」才執行，
     *  並在執行前重申保留 1 點體力——否則後續印記反應會把剛保留的 1 點再打掉。 */
    expel: (ctx: BattleEventContext, p: any): boolean => {
      const side: Side = p.side === 'opp' ? ctx.targetSide : ctx.actor;
      const ownerId = identity(ctx.self);
      const run = () => {
        const live = ctx.getFullTeam(side).find((e: any) => identity(e) === ownerId);
        if (!live || live.isVanished) return;
        if (p.keepHp !== undefined) ctx.updateAnyElf?.(side, ownerId, { currentHp: p.keepHp });
        const active = side === 'p1' ? ctx.activeP1 : ctx.activeP2;
        if (identity(active) !== ownerId) return;
        if (ctx.expel?.(side)) ctx.addLog(`🌀 【${ctx.self?.name}】被驅逐下場！`, 'effect');
      };
      if (p.deferToDamageChain && ctx.afterDamageChain) ctx.afterDamageChain(() => run());
      else run();
      return true;
    },

    /** 清除信仰對象（5019 ᚺᚢᚷᛁᚾ「消除對手信仰對象」：狂信的 CANT_ACT 失效——battleHelpers FAITH_TARGET 讀取）。 */
    clear_faith_target: (ctx: BattleEventContext, p: any): boolean => {
      if (!['self', 'opp'].includes(p.side)) return false;
      const e = p.side === 'self' ? ctx.self : ctx.target;
      if (!e || (e as any).faithTarget === undefined) return false;
      ctx.updateElf(p.side === 'self' ? ctx.actor : ctx.targetSide, { faithTarget: undefined } as any);
      return true;
    },

    /** 兩印記層數差值寫入 lastAmount（5028 永恆誓約「對手滴數高於自身時獲得等同差值」：b-a，低於 0 歸 0）。 */
    mark_gap_to_last: (ctx: BattleEventContext, p: any, st: RunState): boolean => {
      if (!['self', 'opp'].includes(p.sideA) || !['self', 'opp'].includes(p.sideB)) return false;
      if (typeof p.idA !== 'string' || !p.idA || typeof p.idB !== 'string' || !p.idB) return false;
      const readCount = (side: 'self' | 'opp') => {
        const s: Side = side === 'self' ? ctx.actor : ctx.targetSide;
        return (ctx.getMarks(s) || []).find((m: any) => m.id === (side === 'self' ? p.idA : p.idB))?.count || 0;
      };
      const gap = readCount(p.sideB) - readCount(p.sideA);
      st.lastAmount = Math.max(0, gap);
      return st.lastAmount > 0;
    },

    /** 本次技能威力提升 lastAmount×ratio（5028 王·洛浦凌波「每消耗1點威力+1」：clear_shield 寫入消耗量後消費）。 */
    power_from_last: (ctx: BattleEventContext, p: any, st: RunState): boolean => {
      const comp = (ctx as any).powerComp || st.event?.data?.powerComp;
      if (!comp || !Number.isFinite(comp.power) || ctx.skill?.category === '屬性') return false;
      if (!Number.isFinite(p.ratio) || p.ratio <= 0) return false;
      if (!(st.lastAmount > 0)) return false;
      comp.power += Math.floor(st.lastAmount * p.ratio);
      return true;
    },

    /** 無視自身負先制等級（5012 王·蒼銀之棺）：本次行動先制低於 0 時視為 0。
     *  寫入引擎讀取端 ignoreSelfNegativePriorityThisAction（battleEngine 先制結算）。 */
    ignore_negative_priority: (ctx: BattleEventContext): boolean => {
      ctx.setPlayerState('ignoreSelfNegativePriorityThisAction', true);
      return true;
    },

    /** 讀取能力值寫入 lastAmount（「附加自身攻擊值15%的肅霜之禁」等：stat×ratio 後供後續動作消費）。 */
    stat_to_last: (ctx: BattleEventContext, p: any, st: RunState): boolean => {
      if (!['self', 'opp'].includes(p.side)) return false;
      if (!['hp', 'atk', 'def', 'spatk', 'spdef', 'speed'].includes(p.stat)) return false;
      if (!Number.isFinite(p.ratio) || p.ratio <= 0) return false;
      const elf = p.side === 'self' ? ctx.self : ctx.target;
      const v = p.stat === 'hp' ? elf.maxHp : elf.calculatedStats?.[p.stat];
      if (!Number.isFinite(v)) return false;
      st.lastAmount = Math.floor(v * p.ratio);
      return st.lastAmount > 0;
    },

    /** 依前一句已造成傷害 st.lastAmount 反推互補傷害：max(0, (cap − 本次傷害) × ratio)。
     *  Qiling 神遊 (600−傷害)×1.2、Weiershi 溢出、Hathaway 原基數重算%：
     *  基數 cap／倍率 ratio／類型 type 全由 Kit 給，op 只提供反推與造成傷害機制。 */
    damage_complement_from_last: (ctx: BattleEventContext, p: any, st: RunState): boolean => {
      const dealt = Math.max(0, Math.floor(st.lastAmount || 0));
      const amount = Math.max(0, Math.floor((p.cap - dealt) * (p.ratio ?? 1)));
      if (!(amount > 0)) { st.lastAmount = 0; return false; }
      st.lastAmount = p.type === 'true'
        ? (ctx.applyTrueDamage(ctx.targetSide, amount, undefined, undefined, undefined, p.elem) ?? 0)
        : (ctx.applyPinkDamage(ctx.targetSide, amount, undefined, undefined, undefined, p.type === 'fixed' ? 'fixed' : 'percent', p.elem) ?? 0);
      return st.lastAmount > 0;
    },

    /** 致死後重生回收（通用容器）：消耗雙方在場精靈第五技能 PP → 重置自身 HP／PP →
     *  標記 rebirth（不開致死保留窗口）→ 傷害鏈尾驅逐雙方在場精靈。
     *  5059 神殞.無終奇談／5060 第五技能重生皆用；數值與開關全由 Kit 給。 */
    // PP 回響：讀 PP_CHANGED 事件的 consumedSlots／removed，回復自身同槽 PP（fromSlots=true 只回復被消耗槽）。
    // payload 一律在 ctx.effectEventData；st.event.data 在非觀察者路徑等於 ctx，不能先讀它。
    pp_restore_from_event: (ctx: BattleEventContext, p: any, st: RunState): boolean => {
      const d: any = ((ctx as any).effectEventData || st.event?.data || {});
      if (!(Number(d.removed) > 0)) return false;
      const side: Side = p.side === 'opp' ? ctx.targetSide : ctx.actor;
      const slots: number[] = Array.isArray(d.consumedSlots) ? d.consumedSlots : [];
      const amount = Number.isFinite(p.amount) ? p.amount : Math.max(1, Number(d.removed));
      const elf = helpers.liveElf(ctx, side);
      if (!elf) return false;
      const rep = changePp(ctx, side, elf, (s: any, i: number) => {
        const pick = p.fromSlots === false || slots.includes(i);
        const maxPp = getMaxPp(s, elf);
        const restore = Number.isFinite(p.maxPpRatio) ? Math.ceil(maxPp * p.maxPpRatio) : amount;
        return pick ? Math.min(maxPp, (s.pp || 0) + restore) : s.pp;
      }, true, 'restore');
      const ok = rep.restored > 0; st.last = ok; return ok;
    },
    fatal_rebirth_recycle: (ctx: BattleEventContext, p: any, st: RunState): boolean => {
      const selfSide: Side = ctx.actor, oppSide: Side = ctx.targetSide;
      if (p.consumeFifth !== false) {
        for (const side of [selfSide, oppSide]) {
          const active = side === 'p1' ? ctx.activeP1 : ctx.activeP2;
          if (active) changePp(ctx, side, active, (s: any) => s.isFifthSkill ? 0 : s.pp, false, 'normal_cost');
        }
      }
      const latest: any = ctx.self;
      const hp = Math.max(1, Math.floor((latest?.maxHp || 1) * (p.resetHpRatio ?? 1)));
      ctx.updateAnyElf(selfSide, identity(latest), { currentHp: hp } as any);
      if (p.restorePp !== false) restorePp(ctx, selfSide, ctx.getFullTeam(selfSide).find((e: any) => identity(e) === identity(latest)) || latest);
      reportFatalResult(ctx, 'rebirth');
      const ownId = identity(latest);
      const enemyId = identity(oppSide === 'p1' ? ctx.activeP1 : ctx.activeP2);
      if (p.expelSelf || p.expelOpp) {
        const chain = (ctx as any).afterDamageChain;
        const run = (settled: any) => {
          const settledSelf = settled?.activeP1 !== undefined ? (selfSide === 'p1' ? settled.activeP1 : settled.activeP2) : undefined;
          const settledOpp = settled?.activeP2 !== undefined ? (oppSide === 'p1' ? settled.activeP1 : settled.activeP2) : undefined;
          // 與 handler 一致：重生後仍在場的原本精靈才驅逐（避免驅逐到換上來的新精靈）。
          if (p.expelSelf && settledSelf && identity(settledSelf) === ownId) settled?.expel?.(selfSide);
          if (p.expelOpp && settledOpp && identity(settledOpp) === enemyId) settled?.expel?.(oppSide);
        };
        if (typeof chain === 'function') chain(run);
      }
      ctx.addLog('🔄 重生回收：消耗雙方第五技能 PP、重置體力與 PP 並重生！', 'effect');
      st.last = true;
      return true;
    },

    /** 每回合一次：同一 key 於同一回合僅第一次回傳 true（寫 st.last 供 chain）。
     *  供「先後手雙時點」的被動避免重複執行（自己出手與對手出手各派發一次）。 */
    round_once: (ctx: BattleEventContext, p: any, st: RunState): boolean => {
      if (typeof p.key !== 'string' || !p.key) return false;
      const stateKey = `blockRoundOnce:${p.key}`;
      const round = ctx.roundNumber ?? 0;
      if (ctx.getPlayerState(stateKey) === round) { st.last = false; return false; }
      ctx.setPlayerState(stateKey, round);
      st.last = true;
      return true;
    },

    /** 本次技能必定命中（自身擁有魂珠時）：寫入引擎 soulSureHitThisAction 讀取端。 */
    sure_hit: (ctx: BattleEventContext): boolean => {
      ctx.setPlayerState('soulSureHitThisAction', true);
      return true;
    },

    /** 場上存在技能 PP 值為 0 的精靈（敵我雙方在場任一；條件型動作，命中寫 st.last）。 */
    field_pp_zero: (ctx: BattleEventContext, _p: any, st: RunState): boolean => {
      const zero = [ctx.self, ctx.target].some((e: any) => (e?.skills || []).some((s: any) => (s.pp ?? 0) <= 0));
      st.last = zero;
      return zero;
    },

    /** 場上存在指定異常狀態的精靈（敵我雙方在場任一；條件型動作，命中寫 st.last）。 */
    field_status: (ctx: BattleEventContext, p: any, st: RunState): boolean => {
      if (typeof p.status !== 'string' || !p.status) return false;
      const present = [ctx.self, ctx.target].some((e: any) => Number((ctx.getStatuses?.(e) || {})[p.status] || 0) > 0);
      st.last = present;
      return present;
    },

    /** 吸取固定體力並把恢復溢出轉為下回合攻擊真傷（5034 戰鬥階段結束）：
     *  對對手造成 flat 固定傷害（自身體力低於 maxHp×belowRatio 時 ×double），
     *  以實際吸取量恢復自身，恢復溢出每溢出自身最大體力 percentPerMaxHp 則下回合
     *  攻擊額外附加對手最大體力同比例的真實傷害。數值與期限全由 Kit 給。 */
    drain_fixed_overflow: (ctx: BattleEventContext, p: any): boolean => {
      if (!(p.flat > 0)) return false;
      const doubled = p.doubleBelowRatio !== undefined && ctx.self.currentHp < ctx.self.maxHp * p.doubleBelowRatio;
      const amount = p.flat * (doubled ? (p.doubleMultiplier ?? 2) : 1);
      let done = false;
      ctx.applyPinkDamage(ctx.targetSide, amount, undefined, undefined, undefined, 'fixed', {
        onSettled: (r: any) => {
          const gained = Math.max(0, Number(r?.settledAmount) || 0);
          if (!gained) return;
          ctx.applyHeal(ctx.actor, gained, { onSettled: (recovery: any) => {
            // 只計超過體力上限的恢復量，不把減療／封回血造成的未恢復量當作溢出。
            const overflow = Math.max(0, (recovery?.hpBefore ?? 0) + (recovery?.settledAmount ?? 0) - ctx.self.maxHp);
            const percent = Math.floor(overflow / ctx.self.maxHp * 100) / 100;
            if (!percent) return;
            ctx.addTimerTo(ctx.actor, { id: p.id || 'orb_overflow', name: p.label || '魂珠溢出',
              kind: 'round_counter', source: 'soulmark', remaining: p.turns ?? 1, tickAt: 'round_end', scope: 'elf',
              ownerBattleId: identity(ctx.self), payload: { attackAdditionalTruePercent: percent } } as any, true);
            ctx.addLog(`🔮 恢復溢出 ${overflow} 點：下回合攻擊附加對手最大體力 ${Math.round(percent * 100)}% 真實傷害！`, 'effect');
          } });
        },
      } as any);
      ctx.addLog(`🔮 吸取對手 ${amount} 點固定體力${doubled ? '（低於半血翻倍）' : ''}！`, 'damage');
      done = true;
      return done;
    },

    /** 竭擇期武裝「己方下一次受到的技能攻擊傷害轉化」（5034 魂珠）。
     *  標記寫在 teamMogosOrbConvertArmed（team 前綴＝陣營共用，綁該顆魂珠而非單一精靈）：
     *  FATAL 轉竭擇後摩哥斯立即被驅逐，標記仍須對場下任一己方精靈生效；
     *  一般換人則由 ally_entered 條款再次武裝。僅在魂珠仍存在且階段吻合、remaining>0 時武裝。 */
    orb_convert_arm: (ctx: BattleEventContext, p: any, st: RunState): boolean => {
      const value = ctx.getPlayerState('teamMogosOrb');
      const phase = p.orbPhase || p.phase || '竭擇期';
      const armed = !!value && value.phase === phase && (value.remaining ?? 0) > 0;
      if (armed) ctx.setPlayerState('teamMogosOrbConvertArmed', true);
      st.last = armed;
      return armed;
    },

    /** 竭擇期出戰轉化：本次受到的技能攻擊傷害歸零、轉為等量體力回復、執行摩哥斯出戰效果
     *  （由 Kit 條目的 body 給定，通常為 orb_draw），再把該顆魂珠 remaining-1；用盡則移除魂珠。
     *  只處理武裝過（teamMogosOrbConvertArmed）且魂珠仍為竭擇期的 incoming skill_attack；
     *  無視傷害轉化（戰士等）不生效。值與後果全由 Kit 數值/算式給定，op 不含專屬邏輯。 */
    orb_attack_convert: (ctx: BattleEventContext, p: any, st: RunState): boolean => {
      const comp: any = (ctx as any).damageComp;
      if (!comp || !comp.isIncoming || comp.damageCategory !== 'skill_attack') { st.last = false; return false; }
      if (bypassesAttackDefense(comp, 'conversion')) { st.last = false; return false; }
      if (!ctx.getPlayerState('teamMogosOrbConvertArmed')) { st.last = false; return false; }
      const value = ctx.getPlayerState('teamMogosOrb');
      const phase = p.orbPhase || p.phase || '竭擇期';
      if (!value || value.phase !== phase || (value.remaining ?? 0) <= 0) { st.last = false; return false; }
      // 一次性武裝：命中即清除，避免同一次受擊連鎖重複轉化。
      ctx.setPlayerState('teamMogosOrbConvertArmed', false);
      let recovery = 0;
      (comp.beforeFinalDamage ||= []).push(() => {
        recovery = Math.max(0, Math.floor(comp.base * (1 + comp.increasePercent) * Math.max(0, 1 - comp.decreasePercent) * comp.multiplier - (comp.flatReduction || 0)));
        comp.multiplier = 0;
        comp.incomingDamageCancellation = 'conversion';
      });
      comp.afterDamage = combineSettlementCallbacks(comp.afterDamage, () => {
        if (recovery > 0) ctx.applyHeal(ctx.actor, recovery);
        // 執行摩哥斯出戰效果（吸取魂珠等）：由 Kit body 提供。
        if (Array.isArray(p.body) && p.body.length) helpers.run(ctx, p.body, { ...st, last: null, lastAmount: recovery });
        // 扣除該顆魂珠的轉化額度；用盡即移除。再次讀取以反映 body 內可能的 orb_draw。
        const after = ctx.getPlayerState('teamMogosOrb');
        if (after && after.phase === phase) {
          const left = Math.max(0, (after.remaining ?? 0) - 1);
          ctx.setPlayerState('teamMogosOrb', left <= 0 ? undefined : { ...after, remaining: left });
        }
        ctx.setPlayerState('teamMogosOrbConvertArmed', false);
        ctx.addLog(`🔮 魂珠轉化攻擊傷害為 ${recovery} 點體力（剩餘 ${Math.max(0, ((ctx.getPlayerState('teamMogosOrb') || {}).remaining ?? 0))} 次）！`, 'effect');
      });
      st.last = true;
      return true;
    },
  };
}
