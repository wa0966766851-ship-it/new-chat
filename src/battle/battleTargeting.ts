/** 戰鬥中的目標由陣營和個體識別。圖鑑 ID、選招位置、顯示名稱不能代替 battleId。 */
export type Side='p1'|'p2';
type Member={battleId?:string;id:string};
export type UnitRef={side:Side;battleId:string};
export const identityOf=(unit:Member)=>unit.battleId||unit.id;

export function findBattleUnit<T extends Member>(team:readonly T[],id:string):T|undefined {
  if(!id) return;
  let found:T|undefined;
  for(const unit of team) if(identityOf(unit)===id){
    if(found) return; // 舊隊伍中有歧義的 ID 不應隨機指向第一隻
    found=unit;
  }
  return found;
}

export type TargetChoice =
  | {kind:'unit';ref:UnitRef}
  | {kind:'slot';side:Side;slot:number}
  | {kind:'allActive';side:Side};
export interface Formation<T extends Member>{
  teams:Record<Side,readonly T[]>;
  active:Record<Side,readonly string[]>;
}

/** 明確指定個體可命中後備。位置指令在執行時才取得該位置的個體。範圍技依位置順序固定名單。 */
export function targetsFor<T extends Member>(state:Formation<T>,choice:TargetChoice,eligible:(unit:T)=>boolean):UnitRef[]{
  const side=choice.kind==='unit'?choice.ref.side:choice.side;
  const ids=choice.kind==='unit'?[choice.ref.battleId]:choice.kind==='slot'?
    [state.active[side][choice.slot]]:state.active[side];
  const result:UnitRef[]=[];
  for(const battleId of new Set(ids)){
    const target=findBattleUnit(state.teams[side],battleId);
    if(target&&eligible(target)) result.push({side,battleId});
  }
  return result;
}

/** 共鬥與接力原型。席位只能替自己控制的在場個體下指令。連線身分由伺服器提供。 */
export function canCommand<T extends Member>(state:Formation<T>,owners:Record<Side,ReadonlyMap<string,string>>,
  seat:string,actor:UnitRef,eligible:(unit:T)=>boolean){
  return !!seat && owners[actor.side].get(actor.battleId)===seat &&
    state.active[actor.side].includes(actor.battleId) && targetsFor(state,{kind:'unit',ref:actor},eligible).length===1;
}
export function sameSource(source:{sourceSide?:Side;sourceBattleId?:string}|undefined,ref:UnitRef){
  return !!ref.battleId && source?.sourceSide===ref.side && source.sourceBattleId===ref.battleId;
}
