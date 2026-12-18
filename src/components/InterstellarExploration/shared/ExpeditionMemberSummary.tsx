import React from 'react';
import type {Elf} from '../../../types';
import {ElfAvatar,TypeIcon} from '../../SeerImages';
import {formatBigNumber} from '../../../utils/formatBigNumber';
const STATS=[['hp','體'],['atk','攻'],['def','防'],['spatk','特攻'],['spdef','特防'],['speed','速']] as const;
export default function ExpeditionMemberSummary({elf,tag,onInspect}:{elf:Elf;tag?:string;onInspect:()=>void}){
 const hp=Math.max(0,elf.currentHp??0),max=Math.max(1,elf.maxHp??elf.calculatedStats?.hp??1);
 return <><div className="flex items-start gap-3"><button className="h-14 w-14 shrink-0 overflow-hidden rounded-full border border-cyan-500/30" aria-label={`查看${elf.name}詳情`} onClick={e=>{e.stopPropagation();onInspect();}}><ElfAvatar elf={elf} kind="head" className="w-full h-full object-cover"/></button><div className="min-w-0 flex-1"><div className="flex items-center gap-2"><b>{elf.name}</b>{tag&&<span className="text-xs text-cyan-200">{tag}</span>}</div><div className="flex items-center gap-1 text-xs bt-muted mt-1"><TypeIcon type={elf.type} size={14}/>{elf.type}</div><div className="text-xs bt-muted mt-2">HP {formatBigNumber(hp)} / {formatBigNumber(max)}</div><progress value={Math.min(hp,max)} max={max}/></div></div>
  <div className="grid grid-cols-6 gap-1 my-3 text-center text-xs">{STATS.map(([k,label])=><div key={k}><div className="bt-muted">{label}</div><b>{formatBigNumber(elf.calculatedStats?.[k]??elf.baseStats[k])}</b></div>)}</div>
  <div className="flex flex-wrap gap-1 mb-3">{elf.skills.map((s,i)=><span key={i} className="text-[10px] border border-white/10 px-1.5 py-1" title={s.name}>{s.name} · {s.pp}/{s.maxPp??s.pp} PP</span>)}</div>
 </>;
}
