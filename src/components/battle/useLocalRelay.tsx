import React, {useMemo, useState} from 'react';
import type { BattleEngine } from '../../engine/battleEngine';
import type { BattleState } from '../BattleManager';
import {relayOwners} from '../../battle/localRelay';
import {relayFromSnapshot} from '../../battle/relaySnapshot';

/** 只接受目前展示中的在場者送出的指令。換人成功後才切換席位。 */
export function useLocalRelay(engine:BattleEngine, view:BattleState, enabled:boolean,
  initial: readonly {battleId?:string}[], intro:boolean) {
  const [owners] = useState(()=>enabled ? relayOwners(initial) : undefined);
  const [accepted,accept] = useState('');
  const id=view.p1.battleId ?? '';
  const seat=owners?.p1.get(id);
  const selecting=['p1_select','forced_switch_p1','forced_switch_both'].includes(view.phase);
  const pending=!!seat && accepted!==seat && selecting && !intro && !view.winner;
  const controls=useMemo(()=>{
    if (!owners) return engine;
    const allow=(side:'p1'|'p2', index?:number)=>{
      const live=engine.getState();
      if (side!=='p1'||!seat||intro||accepted!==seat||view.phase!==live.phase||engine.presentation.busy) return false;
      const target=index===undefined ? undefined : view.p1Team[index]?.battleId;
      if (index!==undefined && (!target || live.p1Team[index]?.battleId!==target)) return false;
      const decision=relayFromSnapshot(live,owners,seat,{side,battleId:id},view.turnNumber,
        target ? {side,battleId:target} : undefined);
      return index===undefined ? decision?.kind==='act' : decision?.kind==='switch' && decision.index===index;
    };
    return {
      onSkillSelect:(side,skill)=>{if(allow(side))engine.onSkillSelect(side,skill);},
      onUseItem:(side,item)=>{if(allow(side))engine.onUseItem(side,item);},
      onSwitchElf:(side,index)=>{if(allow(side,index))engine.onSwitchElf(side,index);},
      onPass:side=>{if(allow(side))engine.onPass(side);},
    } satisfies Pick<BattleEngine,'onSkillSelect'|'onSwitchElf'|'onUseItem'|'onPass'>;
  },[owners,engine,view,seat,id,intro,accepted]);
  return {controls,active:!!owners,seat,overlay:pending && (
    <div className="fixed inset-0 z-[9999] grid place-items-center bg-slate-950/75" role="dialog" aria-modal="true" aria-label="共鬥交接">
      <div className="rounded-2xl border border-cyan-500 bg-slate-900 p-6 text-center text-white shadow-xl">
        <p className="text-sm text-cyan-200">同屏共鬥 · 第 {view.turnNumber} 回合</p>
        <h2 className="my-3 text-2xl font-bold">請交給{seat}</h2>
        <p>{view.p1.name} · {view.phase==='p1_select'?'選擇行動':'陣亡，請指定補位精靈'}</p>
        <p className="my-3 text-xs text-slate-300">玩家一 1～3 格　玩家二 4～6 格</p>
        <button type="button" className="rounded-xl bg-cyan-300 px-6 py-2 font-bold text-slate-950"
          onClick={()=>accept(seat)}>我是{seat}，開始操作</button>
      </div>
    </div>
  )};
}
