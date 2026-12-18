import type {Elf,Skill} from '../types';
import type {BattleState} from '../components/BattleManager';
import {createBattleEngine,checkElfDead} from '../engine/battleEngine';
import {resetElfStateForBattle} from '../utils/statCalculator';
import {BATTLE_ITEMS} from '../utils/battleHelpers';
import {legalActions,skillSelectionBlock} from './ai/legalActions';
import {itemRestrictions} from './actionRestrictions';
import {hasBattleItem} from './itemInventory';
import {maskElfIdentity,visibleSkills,maskViewerText,viewerMaskTerms} from './viewerPerspective';
import {bossMoves,active,fighter,forecast,hitPower,guardRate,seats,valid,type Raid,type Seat,type Orders,type Order,type RaidCue} from './worldBoss';
import {value as v} from './eclipse';

type Squad=Raid['sides'][number];
// 純規則判斷移到 raidRules（介面不必為此載入整個戰鬥引擎）；此處沿用舊匯出。
import {participating,needsReplacement,needsCommand} from './raidRules';
export {participating,needsReplacement,needsCommand};
const stats={hp:700,atk:300,def:245,spatk:300,spdef:245,speed:200};
const normal=(name:string,power:number):Skill=>({name,type:'普通',category:'物理',power,pp:99,maxPp:99,priority:0,isSureHit:true,description:''} as Skill);
function prepare(elf:Elf,id:string,hp:number,level:number,starter:boolean,attack=1){
  const baseStats={...stats,...elf.baseStats};
  const calculatedStats={...stats,...(elf.calculatedStats??elf.baseStats),hp};
  for(const k of ['atk','spatk'] as const)calculatedStats[k]=Math.max(1,Math.round(calculatedStats[k]*attack));
  return resetElfStateForBattle({...elf,battleId:id,level,type:elf.type||'普通',skills:elf.skills??[],
    baseStats,calculatedStats,maxHp:hp,currentHp:hp},starter);
}
function project(r:Raid,s:Squad,state:BattleState,used?:Order):Squad{
  const forced=checkElfDead(state.p1)&&state.p1Team.some(e=>!e.isExtra&&!checkElfDead(e));
  const choices:Order[]=[];
  const units=state.p1Team.map((member,index)=>{
    const raw=index===state.p1ActiveIndex?state.p1:member;
    const elf=maskElfIdentity({...raw,skills:visibleSkills(raw)},'p1','PVP');
    const u=fighter(elf,r.pacts);
    const prior=s.units.find(x=>x.elf.battleId===raw.battleId);
    u.moves.forEach((m,slot)=>{
      m.cool=used?.kind==='skill'&&used.slot===slot&&s.units[s.active]?.elf.battleId===raw.battleId
        ?v(r.pacts,'cool'):Math.max(0,(prior?.moves[slot]?.cool??0)-(used?1:0));
      m.block=m.sealed?'封鎖':m.cool?'過熱 '+m.cool:skillSelectionBlock(state,'p1',raw,slot);
    });
    return {...u,level:raw.level??u.level,max:raw.maxHp,hp:checkElfDead(raw)?0:raw.currentHp};
  });
  const current=units[state.p1ActiveIndex];
  for(const a of legalActions(state,'p1',forced)){
    if(a.kind==='switch')choices.push({kind:'switch',slot:a.index});
    if(a.kind==='skill'&&current.moves[a.slot]&&!current.moves[a.slot].block)choices.push(a);
    if(a.kind==='item')choices.push(a);
  }
  const lock=itemRestrictions(state,'p1');
  if(!forced&&!checkElfDead(state.p1)){
    // AI 會避開反噬，玩家仍能自行選擇。
    if(lock.backlash&&!lock.blocked)for(const item of BATTLE_ITEMS){
      if(!item.unusable&&!item.pickTarget&&hasBattleItem(state.p1ItemInventory,item.id)&&!choices.some(a=>a.kind==='item'&&a.id===item.id))
        choices.push({kind:'item',id:item.id});
    }
    if(!current.moves.length)choices.push({kind:'strike'});
    choices.push({kind:'pass'},{kind:'guard'});
  }
  return {...s,units,active:state.p1ActiveIndex,state,forced,choices};
}

// P3 是單一對手。交接時只帶走對手的持久狀態，不複製另一隊的選招或場地操作。
function bindBoss(local:BattleState,shared:BattleState,hp:number){
  const p2={...shared.p2,currentHp:hp};
  return {...local,p2,p2Team:shared.p2Team.map((e,j)=>j===shared.p2ActiveIndex?p2:e),
    p2ActiveIndex:shared.p2ActiveIndex,p2RegistryState:shared.p2RegistryState,p2Timers:shared.p2Timers,
    p2ElfState:shared.p2ElfState,p2Marks:shared.p2Marks,p2ItemInventory:shared.p2ItemInventory};
}
function syncBoss(r:Raid,shared?:BattleState){
  if(!shared)return;
  for(const i of seats){
    const side=r.sides[i];
    if(!side.state||side.retired)continue;
    r.sides[i]=project(r,side,bindBoss(side.state,shared,r.hp));
  }
  if(r.leader){
    r.leader=maskElfIdentity(shared.p2,'p2','PVP');
    r.moves=bossMoves(r.leader);
  }
}
// 每隊各有獨立的背包、計時器、印記來源與決策狀態。只把 P3 放入敵方位置。
async function runLane(r:Raid,i:Seat,order?:Order,shared?:BattleState,remaining=r.hp,assisted=false){
  const s=r.sides[i],boss=forecast(r),targeted=boss.targets.includes(i);
  const initial=s.state&&shared?bindBoss(s.state,shared,remaining):s.state;
  const allies=initial?.p1Team??s.units.map((u,j)=>prepare(u.elf,'raid-'+i+'-'+j,u.max,u.level,j===0,1-v(r.pacts,'attack')/100));
  const template=r.leader??({id:'raid-core',name:'蝕日之眼',skills:[],baseStats:stats,calculatedStats:stats} as unknown as Elf);
  const opponent=initial?.p2??prepare(template,'raid-p3',r.max,120,true);
  const enemy={...opponent,currentHp:remaining,maxHp:r.max};
  if(!r.moves.length)enemy.skills=[normal(boss.name,90)];
  const state=initial&&{...initial,...(initial.winner?{winner:null,phase:s.forced?'forced_switch_p1' as const:'p1_select' as const,p1SelectedSkill:null,p2SelectedSkill:null}:{}),p2:enemy,p2Team:initial.p2Team.map((e,j)=>j===initial.p2ActiveIndex?enemy:e)};

  let budget=v(r.pacts,'cap',Infinity);
  const continuing=!!shared;
  const engine=createBattleEngine({initialP1Team:allies,initialP2Team:[enemy],p1StarterId:allies[0].battleId!,p2StarterId:'raid-p3',
    battleMode:'PVP',preparedTeams:true,initialState:state,isFast:()=>true,
    sharedOpponent:{
      first:!continuing,last:i===1||!needsCommand(r,1),
      openingDispatched:!!initial&&r.round===1,
      join:!initial&&shared?fresh=>bindBoss(fresh,shared,remaining):undefined,
      // 首領在本路被打倒時仍跑完回合結束（含重生前的計時扣減），勝負交由回合後判死。
      settleRoundOnOpponentDeath:true,
    },
    modeRecoveryRate:{p1:1-v(r.pacts,'silence')/100},
    adjustModeDamage:(side,amount,source)=>{
      if(source===side)return amount;
      if(side==='p1')return Math.round(amount*(order?.kind==='guard'?1-guardRate(r.pacts)/100:1)*(targeted?boss.damage/182:1));
      const n=Math.min(budget,hitPower(r,i,amount,assisted));
      budget-=n;
      return n;
    }});
  engine.mount();
  try{
    engine.start();
    await engine.idle();
    if(order){
      const before=engine.getState();
      if(order.kind==='switch')engine.onSwitchElf('p1',order.slot);
      else if(order.kind==='skill')engine.onSkillSelect('p1',before.p1.skills[order.slot]);
      else if(order.kind==='item'){
        const item=BATTLE_ITEMS.find(x=>x.id===order.id);
        if(item)engine.onUseItem('p1',{...item,picked:order.picked});
      }else engine.onPass('p1');
      if(!s.forced){
        const now=engine.getState();
        if(now.phase==='p1_select')throw Error('指令已失效，請重新選擇');
        const slot=r.intent?.slot??0;
        if(targeted&&!skillSelectionBlock(now,'p2',now.p2,slot))engine.onSkillSelect('p2',now.p2.skills[slot]);
        else engine.onPass('p2');
      }
      await engine.idle();
    }
    const next=engine.getState();
    const snapshot={...next,logs:next.logs.slice(-80)};
    const squad=project(r,s,snapshot,s.forced?undefined:order);
    const delta=Math.min(remaining,remaining-next.p2.currentHp+(order?.kind==='strike'?hitPower(r,i,active(r,i).strike):0));
    const terms=viewerMaskTerms([...next.p1Team,...next.p2Team,...allies,enemy]);
    const lines=next.logs.slice(initial?.logs.length??0).map(log=>maskViewerText(log.text,terms));
    return {squad,delta,lines};
  }finally{engine.unmount();}
}

export async function openRaid(base:Raid){
  const r={...base,native:true,sides:base.sides.map(s=>({...s,state:undefined as BattleState|undefined,forced:false}))};
  let loss=0;
  let shared:BattleState|undefined;
  for(const i of seats){
    if(r.sides[i].retired){
      r.sides[i]={...r.sides[i],choices:[],units:r.sides[i].units.map(u=>({...u,hp:0}))};
      continue;
    }
    if(loss>=r.hp)break;
    const {squad,delta,lines}=await runLane(r,i,undefined,shared,r.hp-loss);
    shared=squad.state;
    for(const line of lines.slice(-8))r.log.unshift('P'+(i+1)+' · '+line);
    squad.total+=Math.max(0,delta);
    r.sides[i]=squad;
    loss+=delta;
  }
  r.hp=Math.min(r.max,Math.max(0,r.hp-loss));
  finish(r);
  syncBoss(r,shared);
  return r;
}

export {spectate} from './raidRules';

function finish(r:Raid){
  if(r.hp<=0&&r.pacts.revive&&!r.revived){
    r.hp=Math.ceil(r.max*v(r.pacts,'revive')/100);
    r.revived=true;
    r.log.unshift('不滅星心 · 重構 '+r.hp);
  }
  if(!r.sides.some(participating))r.result='全隊撤離';
  else if(r.hp<=0&&r.mode==='hunt'){
    if(r.stage===12)r.result='十二輪制霸';
    else r.between=true;
  }else if(r.hp<=0){r.hp=r.max;r.stage++;}
}
function applyCosts(r:Raid,i:Seat,s:Squad,order:Order,damage:number){
  const state=s.state!,p=r.pacts;
  const targets=forecast(r).targets;
  const team=state.p1Team.map((member,j)=>{
    const current=j===state.p1ActiveIndex;
    const elf=current?state.p1:member;
    if(checkElfDead(elf))return elf;
    let hp=elf.currentHp;
    if(current){
      if(order.kind==='switch')hp=Math.max(1,hp-Math.ceil(elf.maxHp*v(p,'switchCost')/100));
      if(targets.includes(i)){
        hp-=v(p,'pierce');
        if(p.execute&&hp<=elf.maxHp*v(p,'execute')/100)hp=0;
      }
      hp-=Math.ceil(damage*v(p,'reflect')/100)+Math.ceil(elf.maxHp*v(p,'poison')/100)+(r.round%2===0?v(p,'meteor'):0);
    }else hp-=Math.ceil(elf.maxHp*v(p,'bench')/100);
    return hp===elf.currentHp?elf:{...elf,currentHp:Math.max(0,hp)};
  });
  const unit=team[state.p1ActiveIndex];
  const forced=checkElfDead(unit)&&team.some(e=>!e.isExtra&&!checkElfDead(e));
  const phase=forced?'forced_switch_p1':state.phase;
  return project(r,s,{...state,p1Team:team,p1:unit,phase});
}

export async function resolveNative(prev:Raid,orders:Orders,cues:RaidCue[]){
  if(prev.result||prev.between)return prev;
  const forced=needsReplacement(prev);
  const r={...prev,sides:prev.sides.slice(),log:prev.log.slice(),intent:undefined as Raid['intent']};
  const boss=forecast(prev);
  const life:RaidCue[]=[];
  let loss=0,restore=0;
  let shared:BattleState|undefined;
  const assisted=seats.some(i=>{
    const a=orders[i];
    return a?.kind==='skill'&&active(prev,i).moves[a.slot]?.support;
  });
  for(const i of seats){
    if(loss>=prev.hp)break;
    if(!needsCommand(prev,i))continue;
    const a=orders[i];
    if(!a||(!prev.sides[i].forced&&!valid(prev,i,a))||
       (forced&&(a.kind!=='switch'||!prev.sides[i].choices.some(c=>c.kind==='switch'&&c.slot===a.slot))))throw Error('指令已失效，請重新選擇');
    const {squad,delta,lines}=await runLane(prev,i,a,shared,prev.hp-loss,assisted);
    shared=squad.state;
    for(const line of lines.slice(-12))r.log.unshift('P'+(i+1)+' · '+line);
    const damage=Math.max(0,delta);
    const s=forced?squad:applyCosts(prev,i,squad,a,damage);
    s.total+=damage;
    r.sides[i]=s;
    loss+=delta;
    const before=active(prev,i),after=active(r,i);
    const name=a.kind==='skill'?before.moves[a.slot].name:a.kind==='switch'?'換入 '+after.elf.name:
      a.kind==='item'?BATTLE_ITEMS.find(x=>x.id===a.id)?.name??'使用道具':a.kind==='pass'?'空過':a.kind==='strike'?'突擊':'防禦';
    cues.push({kind:'order',seat:i,order:a,name,damage});
    if(after.hp!==prev.sides[i].units[s.active]?.hp)life.push({kind:'life',seat:i,slot:s.active,hp:after.hp,name:boss.name});
    if(boss.targets.includes(i))restore+=Math.floor(Math.max(0,(prev.sides[i].units[s.active]?.hp??0)-after.hp)*v(r.pacts,'drain')/100);
    r.log.unshift('T'+prev.round+' · P'+(i+1)+' '+name+(delta>0?' → P3　':'　')+(delta>0?'−'+delta:delta<0?'+'+(-delta):''));
  }
  r.hp=Math.max(0,Math.min(r.max,r.hp-loss));
  if(!forced){
    if(r.hp>0)cues.push({kind:'boss',name:boss.name,targets:boss.targets});
    cues.push(...life);
    if(r.hp>0)r.hp=Math.min(r.max,r.hp+restore+Math.floor(r.max*v(r.pacts,'regen')/100));
  }
  finish(r);
  syncBoss(r,shared);
  if(r.hp>Math.max(0,prev.hp-loss))cues.push({kind:'restore',name:'首領回復',hp:r.hp});
  if(!r.between&&!r.result&&!forced){
    if(r.round>=r.limit)r.result=r.mode==='hunt'?'討伐逾時':'挑戰完成';
    else r.round++;
  }
  r.log=r.log.slice(0,32);
  return r;
}

