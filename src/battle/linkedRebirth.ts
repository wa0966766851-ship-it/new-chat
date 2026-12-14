import type {BaseStats,Elf} from '../types';
import type {BattleEventContext} from '../effects/types';
import {getMaxPp} from '../utils/battleHelpers';
import {checkElfDead} from './elfAlive';

type Observer=BattleEventContext&{observedEventSide?:'p1'|'p2';observedEventOwnerBattleId?:string};
type Record={ownerId?:string;entrantId?:string;preferred?:{id:string;stats:BaseStats}};
const id=(elf:Elf)=>elf.battleId||elf.id;
function restore(ctx:BattleEventContext,elf:Elf,recorded?:BaseStats){
  const maxHp=recorded?.hp??elf.maxHp;
  if(maxHp<=0||(!recorded&&elf.isVanished))return false;
  const skills=elf.skills.map(s=>{const pp=getMaxPp(s,elf);return {...s,pp,currentPp:pp};});
  ctx.updateAnyElf(ctx.actor,id(elf),{
    skills,currentHp:maxHp,maxHp,isVanished:false,deathImmunity:undefined,fatalHold:undefined,
    ...(recorded?{calculatedStats:{...recorded}}:{}),
  });
  if(recorded)ctx.moveElfToEnd?.(ctx.actor,id(elf));
  return true;
}

export function reviveBenchAndLink(ctx:Observer,key:string){
  const owner=ctx.self, ownerId=id(owner);
  if(ctx.observedEventSide!==ctx.actor||ctx.observedEventOwnerBattleId!==ownerId||!checkElfDead(owner))return false;
  const old:Record=ctx.getPlayerState(key)||{};
  if(old.ownerId===ownerId&&old.entrantId)return false;
  const others=ctx.getFullTeam(ctx.actor).filter(e=>!e.isExtra&&id(e)!==ownerId);
  const preferred=others.find(e=>id(e)===old.preferred?.id&&checkElfDead(e));
  const valid=others.filter(e=>checkElfDead(e)&&!e.isVanished&&e.maxHp>0);
  const pick=preferred??valid[Math.min(valid.length-1,Math.floor((ctx.rng??Math.random)()*valid.length))];
  if(!pick)return false;
  const record=preferred&&(preferred.isVanished||preferred.maxHp<=0)?old.preferred?.stats:undefined;
  ctx.setPlayerState(key,{...old,ownerId,entrantId:id(pick)});
  if(!restore(ctx,pick,record)){ctx.setPlayerState(key,old);return false;}
  ctx.addLog(`【${pick.name}】從背包中重生！`,'effect');
  return true;
}

export function reviveLinkedOwner(ctx:Observer,key:string){
  const old:Record=ctx.getPlayerState(key)||{};
  if(ctx.observedEventSide!==ctx.actor||old.ownerId!==id(ctx.self)||!old.entrantId||ctx.observedEventOwnerBattleId!==old.entrantId)return false;
  if(!checkElfDead(ctx.self)||ctx.self.isVanished||ctx.self.maxHp<=0)return false;
  ctx.setPlayerState(key,{...old,ownerId:undefined,entrantId:undefined});
  return restore(ctx,ctx.self);
}
