import type { Elf } from '../types';

import {value as v,risk,type Pacts} from './eclipse';
import type {BattleState} from '../components/BattleManager';
import type {PlannedAction} from './ai/types';
export type Seat = 0 | 1;
export const seats = [0,1] as const;
export type Order = {kind:'skill';slot:number} | {kind:'switch';slot:number} | {kind:'guard'|'strike'|'pass'} | Extract<PlannedAction,{kind:'item'}>;
export type Orders = [Order|null,Order|null];
export type RaidMode = 'hunt'|'endless';
export const healing=(p:Pacts)=>Math.round(150*(1-v(p,'silence')/100));
export const cooldown=(p:Pacts,support:boolean)=>(support?2:1)+v(p,'cool');
export const guardRate=(p:Pacts)=>v(p,'guard',75);
const stat = (n:number|undefined)=>Math.max(1,Math.min(999,Number(n)||100));
export function fighter(elf:Elf,p:Pacts){
  const stats=elf.calculatedStats || elf.baseStats;
  const level=100-v(p,'level'), scale=level/100;
  const max=Math.max(1,Math.round((600+stat(stats?.hp))*scale*(1-v(p,'hp')/100)));
  const strike=Math.round(180*scale*(1-v(p,'strike')/100));
  const moves=(elf.skills || []).slice(0,5).map((s,i)=>{
    const support=s.category==='屬性';
    const attack=stat(s.category==='特殊'?stats?.spatk:stats?.atk)*(1-v(p,'attack')/100);
    const power=Math.min(250,Math.max(40,Number(s.power)||80));
    return {block:"",name:s.name,support,damage:support?0:Math.round((100+power*(1+attack/350))*scale),cool:0,sealed:i<v(p,'seal')};
  });
  return {elf,level,strike,max,hp:max,moves};
}
function squad(team:Elf[],p:Pacts){
  if(team.length!==6) throw Error('共鬥需要每隊六隻');
  return {retired:false,state:undefined as BattleState|undefined,choices:[] as Order[],forced:false,units:team.map(e=>fighter(e,p)),active:0,total:0};
}
export function bossMax(stage:number,mode:RaidMode,pacts:Pacts){
  return Math.round((mode==='hunt'?2100+(stage-1)*360:7000)*(1+v(pacts,'armor')/100));
}
export function bossMoves(elf?:Elf){
  return (elf?.skills??[]).slice(0,5).map(skill=>{
    const support=skill.category==='屬性';
    const potency=Math.min(250,Math.max(0,Number(skill.power)||100));
    return {name:skill.name,multiplier:support?80:Math.round(75+potency/4),restore:support?5:0};
  });
}
export function startRaid(teams:[Elf[],Elf[]],mode:RaidMode,pacts:Pacts,leader?:Elf){
  const max=bossMax(1,mode,pacts);
  return {native:false,intent:undefined as {slot:number;target:Seat}|undefined,leader,moves:bossMoves(leader),sides:[squad(teams[0],pacts),squad(teams[1],pacts)],mode,pacts:{...pacts},hp:max,max,
    revived:false,round:1,limit:(mode==='hunt'?10:12)-v(pacts,'haste'),stage:1,between:false,log:[] as string[],result:''};
}
export type Raid=ReturnType<typeof startRaid>;
export const active=(r:Raid,i:Seat)=>r.sides[i].units[r.sides[i].active];
export function forecast(r:Raid){
  const level=r.mode==='hunt'?r.stage:1;
  const area=r.round%(level>=8?2:3)===0 || (level>=4 && r.round===1);
  const final=level===12 && r.round%3===0;
  const both=final||area||(!!r.pacts.echo && r.round>=v(r.pacts,'echo'));
  const first:Seat=r.intent?.target??(r.round%2===1?0:1);
  const move=r.moves.length?r.moves[r.intent?.slot??0]:undefined;
  const damage=Math.round((move?.multiplier??100)/100*(final?500:area?390:280)*(r.mode==='hunt'?0.65:1)*(1+v(r.pacts,'wrath')/100)*
    (1+v(r.pacts,'fragile')/100)*(r.hp<=r.max/2?1+v(r.pacts,'frenzy')/100:1)*
    (r.round>=v(r.pacts,'doom',Infinity)?3:1)*
    (1+v(r.pacts,'surge')/100*(r.round-1)+(r.mode==='hunt'?0.105:0.15)*(r.stage-1)));
  const pattern=final?'終焉日蝕':area?'日冕崩落':first===0?'極晝穿刺':'暗面追獵';
  const restore=r.native?0:Math.floor(r.max*(move?.restore??0)/100);
  return {name:move?move.name+(restore?' · 回復 '+restore:'')+(final?' · 終焉':''):pattern,damage,restore,
    targets:seats.filter(i=>active(r,i).hp>0 && (both||i===first||!active(r,first).hp))};
}
export function hitPower(r:Raid,i:Seat,base:number,assisted=false){
  const p=r.pacts,u=active(r,i);
  if(p.eclipse && r.round%v(p,'eclipse')===0)return 0;
  const damage=base*(assisted?1+v(p,'aid',50)/100:1)*(u.hp<=u.max/2?1-v(p,'weaken')/100:1)
    *(r.round<=v(p,'opening')?0.1:1)*(1-v(p,'plating')/100);
  return Math.min(v(p,'cap',Infinity),Math.round(damage));
}
export function grade(r:Raid){
  const cleared=r.mode==='hunt'?r.stage-1+Number(r.between||r.result==='十二輪制霸'):r.stage-1;
  const difficulty=risk(r.pacts);
  const earned=r.mode==='hunt'?Math.floor(difficulty*cleared/12):
    r.result==='挑戰完成'&&cleared>0?difficulty:0;
  return {cleared,difficulty,earned};
}
function sameOrder(c:Order,a:Order){
  if(c.kind!==a.kind)return false;
  if('slot' in c)return 'slot' in a&&c.slot===a.slot;
  if(c.kind==='item')return a.kind==='item'&&c.id===a.id&&c.picked?.side===a.picked?.side&&c.picked?.battleId===a.picked?.battleId;
  return true;
}
export function valid(r:Raid,i:Seat,a:Order|null){
  const u=active(r,i);
  if(r.between || r.result || (!u.hp&&!r.sides[i].forced)) return false;
  if(!a||r.sides[i].retired||r.sides.some(s=>s.forced)&&!r.sides[i].forced)return false;
  if(r.native)return r.sides[i].choices.some(c=>sameOrder(c,a));
  if(a.kind==='switch')return r.sides[i].active!==a.slot && r.sides[i].units[a.slot]?.hp>0;
  if(a.kind==='skill')return u.moves[a.slot]?.cool===0&&!u.moves[a.slot].sealed;
  return a.kind==='strike'||a.kind==='guard';
}
export function autopilot(r:Raid,i:Seat):Order|null {
  const u=active(r,i);
  if(r.native)return r.sides[i].choices.find(c=>c.kind==='skill')??r.sides[i].choices.find(c=>c.kind==='switch')??r.sides[i].choices[0]??null;
  if(!u.hp||r.result||r.between)return null;
  const boss=forecast(r);
  const best=u.moves.reduce((n,m,k)=>!m.cool && !m.sealed && m.damage>(u.moves[n]?.damage??u.strike)?k:n,-1);
  const strike:Order=best<0?{kind:'strike'}:{kind:'skill',slot:best};
  const output=hitPower(r,i,u.moves[best]?.damage??u.strike);
  if(r.mode==='hunt' && r.hp<=output)return strike;
  const threatened=boss.targets.includes(i);
  const incoming=boss.damage+v(r.pacts,'pierce');
  if(!output && threatened && guardRate(r.pacts)>0)return {kind:'guard'};
  if(!output && !threatened)return {kind:'strike'};
  if(threatened&&u.hp<=incoming && r.round<r.limit){
    const spare=r.sides[i].units.findIndex(unit=>unit.hp-Math.ceil(unit.max*v(r.pacts,'switchCost')/100)>incoming);
    if(spare>=0)return {kind:'switch',slot:spare};
    if(boss.targets.length===1 && u.hp>Math.ceil(boss.damage*(1-guardRate(r.pacts)/100))+v(r.pacts,'pierce'))return {kind:'guard'};
  }
  const heal=u.moves.findIndex(m=>m.support&&!m.cool&&!m.sealed);
  if(heal>=0 && healing(r.pacts)>0 && r.round<r.limit &&
    seats.every(j=>active(r,j).hp>0 && active(r,j).hp<active(r,j).max*0.5) && i===0)
    return {kind:'skill',slot:heal};
  return strike;
}
export function nextStage(r:Raid):Raid{
  if(!r.between || r.stage>=12 || r.result)return r;
  const stage=r.stage+1,max=bossMax(stage,r.mode,r.pacts);
  return {...r,intent:undefined,stage,hp:max,max,revived:false,round:1,between:false,sides:r.sides.map(s=>({...s,active:0,
    units:s.units.map(u=>({...u,hp:u.max,moves:u.moves.map(m=>({...m,cool:0}))}))}))};
}
// 只有正式結算會收集演出，AI 推演不建立事件。
export type RaidCue =
  | {kind:'order';seat:Seat;order:Order;name:string;damage:number}
  | {kind:'life';seat:Seat;slot:number;hp:number;name:string}
  | {kind:'boss';name:string;targets:readonly Seat[]}
  | {kind:'restore';name:string;hp:number};
export function resolveRaid(prev:Raid,orders:Orders,cues?:RaidCue[]):Raid{
  if(prev.result||prev.between||seats.some(i=>active(prev,i).hp&&!valid(prev,i,orders[i])))return prev;
  // 僅複製兩隊的共鬥數值，保留唯讀精靈與圖片參照。
  const r={...prev,intent:undefined,sides:prev.sides.map(s=>({...s,units:s.units.map(u=>({...u,
    moves:u.moves.map(m=>({...m,cool:Math.max(0,m.cool-1)}))}))}))};
  const boss=forecast(prev), lines:string[]=[];
  const actions=seats.map(i=>active(prev,i).hp?orders[i]:null);
  const guards=[1,1],hits=[0,0];
  let supports=0;
  for(const i of seats){
    const a=actions[i];
    if(!a)continue;
    if(a.kind==='switch'){
      r.sides[i].active=a.slot;
      const unit=active(r,i);
      unit.hp=Math.max(1,unit.hp-Math.ceil(unit.max*v(r.pacts,'switchCost')/100));
      cues?.push({kind:'order',seat:i,order:a,name:'換入 '+unit.elf.name,damage:0});
      if(unit.hp!==prev.sides[i].units[a.slot].hp)cues?.push({kind:'life',seat:i,slot:a.slot,hp:unit.hp,name:'艙壓異常'});
      lines.push('P'+(i+1)+' 換入 '+active(r,i).elf.name);
    }else if(a.kind==='guard'){
      cues?.push({kind:'order',seat:i,order:a,name:'防禦',damage:0});
      guards[i]=1-guardRate(r.pacts)/100;
      lines.push('P'+(i+1)+' 防禦');
    }else if(a.kind==='strike')hits[i]=active(r,i).strike;
    else if(a.kind==='skill'){
      const m=active(r,i).moves[a.slot];
      m.cool=cooldown(r.pacts,m.support);
      if(m.support){cues?.push({kind:'order',seat:i,order:a,name:m.name,damage:0});supports++;lines.push('P'+(i+1)+' '+m.name+' · 支援');}
      else hits[i]=m.damage;
    }
  }
  // 兩邊指令同時生效。支援作用於換入後的存活隊友。
  for(const i of seats){
    const u=active(r,i);
    if(!u.hp)continue;
    const before=u.hp;
    u.hp=Math.min(u.max,u.hp+supports*healing(r.pacts));
    if(before!==u.hp)cues?.push({kind:'life',seat:i,slot:r.sides[i].active,hp:u.hp,name:'支援'});
    if(hits[i]){
      hits[i]=hitPower(prev,i,hits[i],supports>0);
      const a=actions[i];
      if(a)cues?.push({kind:'order',seat:i,order:a,name:a.kind==='skill'?u.moves[a.slot].name:'突擊',damage:hits[i]});
      lines.push('P'+(i+1)+' '+(a?.kind==='skill'?u.moves[a.slot].name:'突擊')+' −'+hits[i]);
    }
    r.sides[i].total+=hits[i];
    r.hp-=hits[i];
  }
  const p=r.pacts;
  if(r.hp<=0 && p.revive && !r.revived){
    r.hp=Math.ceil(r.max*v(p,'revive')/100);
    r.revived=true;
    cues?.push({kind:'restore',name:'不滅星心',hp:r.hp});
    lines.push('不滅星心 · 重構 '+r.hp);
  }
  if(r.hp<=0 && r.mode==='hunt'){
    r.hp=0;
    if(r.stage===12)r.result='十二輪制霸';
    else r.between=true;
  } else {
    if(r.hp<=0){r.stage++;r.hp+=r.max;cues?.push({kind:'restore',name:'核心重生',hp:r.hp});lines.push('核心重生 · 第 '+r.stage+' 階段');}
    cues?.push({kind:'boss',name:boss.name,targets:boss.targets});
    let heal=boss.restore+Math.floor(r.max*v(p,'regen')/100);
    for(const i of seats){
      const s=r.sides[i],u=active(r,i);
      if(!u.hp)continue;
      if(boss.targets.includes(i)){
        const damage=Math.min(u.hp,Math.ceil(boss.damage*guards[i])+v(p,'pierce'));
        u.hp-=damage;
        heal+=Math.floor(damage*v(p,'drain')/100);
        lines.push(boss.name+' → P'+(i+1)+' −'+damage);
        if(u.hp && u.hp*100<=u.max*v(p,'execute')){u.hp=0;lines.push('終止訊號 · P'+(i+1));}
      }
      const extra=Math.min(u.hp,Math.ceil(hits[i]*v(p,'reflect')/100)+Math.ceil(u.max*v(p,'poison')/100)
        +(r.round%2===0?v(p,'meteor'):0));
      if(extra){u.hp-=extra;lines.push('坍縮 → P'+(i+1)+' −'+extra);}
      if(u.hp!==active(prev,i).hp||boss.targets.includes(i)||extra)cues?.push({kind:'life',seat:i,slot:s.active,hp:u.hp,name:extra?'坍縮傷害':boss.name});
      for(const member of s.units)if(member!==u && member.hp)
        member.hp=Math.max(0,member.hp-Math.ceil(member.max*v(p,'bench')/100));
      if(!u.hp){
        const next=s.units.findIndex(v=>v.hp>0);
        if(next>=0){s.active=next;lines.push('P'+(i+1)+' '+active(r,i).elf.name+' 補位');}
        else lines.push('P'+(i+1)+' 隊伍全滅');
      }
    }
    const restored=Math.min(r.max-r.hp,heal);
    if(restored){r.hp+=restored;cues?.push({kind:'restore',name:'首領回復',hp:r.hp});lines.push('首領回復 +'+restored);}
    if(seats.every(i=>!active(r,i).hp))r.result='全隊撤離';
    else if(r.round===r.limit)r.result=r.mode==='hunt'?'討伐逾時':'挑戰完成';
  }
  r.log=['第'+prev.stage+'階 · T'+r.round+'　'+lines.join('　·　'),...prev.log].slice(0,12);
  if(!r.result&&!r.between)r.round++;
  return r;
}
