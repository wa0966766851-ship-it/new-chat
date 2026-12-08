import React from 'react';
import type {Elf} from '../../../types';
import {useSlotMover} from '../../shared/useSlotMover';
import {ElfFilterBar,useElfFilter} from '../../shared/ElfPicker';
import {isAliveBySurvivalRule} from '../../../battle/survivalRules';
import {canManageRun,legacyGrade,type MemberLocation} from '../../../modes/interstellar/legacy/management';
import {loadLegacyMeta} from '../../../modes/interstellar/legacy/meta';
import {classicCollectibles,CLASSIC_STATUS_LABEL} from '../../../modes/interstellar/legacy/classicCollectibles';
import type {PeakRuleSet} from '../../../battle/peakRuleSet';
import {DEFAULT_RULESET,elfPoints,poolGroupOf,readPeakRuleSet} from '../../../battle/peakRuleSet';
import {PoolBadge,POOL_KIND_CLASS} from '../../PoolBadges';
import ExpeditionDialog from '../shared/ExpeditionDialog';
import ExpeditionMemberSummary from '../shared/ExpeditionMemberSummary';
import ExpeditionElfProfile from '../shared/ExpeditionElfProfile';
const ITEMS=classicCollectibles();
export default function VoyageBag({run,snapshot,onMove,onStarter,onRecruit,onClose,peakRules}:{run:any;snapshot:(e:Elf)=>Elf;onMove:(from:MemberLocation,to:MemberLocation)=>void;onStarter:(index:number)=>void;onRecruit:()=>void;onClose:()=>void;peakRules?:PeakRuleSet}){
 const voyageLevel=React.useMemo(()=>{try{return loadLegacyMeta(localStorage).level;}catch{return 1;}},[]);
 // 限制池別：與巔峰／背包共用同一套規則（PoolBadges 配色），缺席時安全讀本機。
 const rules=React.useMemo<PeakRuleSet>(()=>{if(peakRules)return peakRules;try{return readPeakRuleSet(localStorage);}catch{return {...DEFAULT_RULESET};}},[peakRules]);
 const [tab,setTab]=React.useState<'team'|'relics'|'chronicle'>('team');const [inspected,setInspected]=React.useState<Elf|null>(null);const filter=useElfFilter();
 const editable=canManageRun(run);const team:Elf[]=run.runElves,warehouse:Elf[]=run.warehouse??[];
 const [page,setPage]=React.useState(0);React.useEffect(()=>setPage(0),[filter.spec,warehouse.length]);
 const shown=filter.filter(warehouse),pages=Math.max(1,Math.ceil(shown.length/24)),current=Math.min(page,pages-1),visible=new Set(shown.slice(current*24,current*24+24));
 const entries=[...team.map((e,i)=>({elf:e,zone:'team' as const,index:i,key:e.battleId??`team:${i}:${e.id}`})),...warehouse.map((e,i)=>({elf:e,zone:'warehouse' as const,index:i,key:e.battleId??`warehouse:${i}:${e.id}`}))];
 const mover=useSlotMover<MemberLocation>((key,to)=>{const from=entries.find(e=>e.key===key);if(from&&editable)onMove(from,to);});
 const first=team.findIndex(e=>isAliveBySurvivalRule(e.currentHp,e.survivalRule));
 const card=(entry:typeof entries[number])=><article key={entry.key} data-voyage-member={entry.key} data-zone={entry.zone} className={`bt-sub p-4 ${mover.selected===entry.key?'ring-1 ring-cyan-300':''}`} {...(editable?{...mover.source(entry.key),...mover.target(entry)}:{})} onClick={()=>editable&&mover.click(entry.key,entry)}>
  <ExpeditionMemberSummary elf={snapshot(entry.elf)} tag={entry.zone==='team'&&entry.index===first?'首發':!isAliveBySurvivalRule(entry.elf.currentHp,entry.elf.survivalRule)?'陣亡':undefined} onInspect={()=>setInspected(snapshot(entry.elf))}/>
  {/* 遠航池別（2026-12-06）：依種族值分級，讓玩家一眼看出這隻落在哪個敵人池；與巔峰限制池是不同的系統。 */}
  <div className="flex flex-wrap items-center gap-1.5 mt-2">{(()=>{const v=Object.values(snapshot(entry.elf).baseStats||{}).reduce((n:number,x:any)=>n+(Number(x)||0),0);
    const tier=v>=700?{t:'首領池',c:'border-rose-400/40 bg-rose-500/10 text-rose-200',tip:'種族值 ≥ 700：僅見於首領池'}
      :v>=670?{t:'精英池',c:'border-amber-400/40 bg-amber-500/10 text-amber-200',tip:'種族值 670–709：精英池'}
      :{t:'一般池',c:'border-sky-400/40 bg-sky-500/10 text-sky-200',tip:'種族值 < 670：一般遭遇'};
    const snap=snapshot(entry.elf);const group=poolGroupOf(snap,rules);
    return <><span className={"inline-flex rounded border px-1.5 py-0.5 text-[10px] " + tier.c} title={tier.tip} data-voyage-tier>{tier.t} · {v}</span>
      <span className="rounded border border-violet-400/40 bg-violet-500/10 px-1.5 py-0.5 text-[10px] text-violet-200" title="遠航永久等級：每次結算依層數獲得經驗">遠航 Lv.{voyageLevel}</span>
      <span className="rounded border border-emerald-400/40 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] text-emerald-200" title="招募級（S/A/B/C）：決定招募令需求與價格">招募 {legacyGrade(snap)}</span>
      {/* 限制池別（2026-12-07）：與巔峰／背包共用 PoolBadges 配色，不另寫一套。池名一併顯示。 */}
      <span className="inline-flex flex-wrap items-center gap-1" data-voyage-pool-badges>
        <PoolBadge elf={snap} rules={rules} />
        <span className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-black ${group?POOL_KIND_CLASS[group.kind]:'border-white/15 bg-white/5 text-slate-300'}`}
          title={group?`${group.name}：最多 ${group.kind==='banned'?0:group.kind==='limit2'?2:3} 隻`:'不限池'}>{group?group.name:'不限'}</span>
      </span>
      {/* 等級／分數：參考分級・競技點，讓與限制池規則的關係一眼可見。 */}
      <span className="rounded border border-slate-400/30 bg-slate-500/10 px-1.5 py-0.5 text-[10px] text-slate-200" title="參考分級／競技點（與限制池規則同源）">{legacyGrade(snap)} 級 · {elfPoints(snap,rules)} 點</span></>;})()}</div>
  <div className="flex flex-wrap gap-2 text-xs" onClick={e=>e.stopPropagation()}>
   <button className="bt-btn" onClick={()=>setInspected(snapshot(entry.elf))}>詳情</button>
   {entry.zone==='team'?<><button className="bt-btn" disabled={!editable||entry.index===first||!isAliveBySurvivalRule(entry.elf.currentHp,entry.elf.survivalRule)} onClick={()=>{mover.clear();onStarter(entry.index);}}>設為首發</button><button className="bt-btn" disabled={!editable||team.length<=1} title={team.length<=1?'出戰至少保留一隻':undefined} onClick={()=>{mover.clear();onMove(entry,{zone:'warehouse',index:warehouse.length});}}>存入倉庫</button></>:<button className="bt-btn" disabled={!editable||team.length>=6} title={team.length>=6?'出戰已滿：先選此精靈，再點出戰精靈互換':undefined} onClick={()=>onMove(entry,{zone:'team',index:team.length})}>加入出戰</button>}
  </div>
 </article>;
 const counts=new Map<string,{item:any;count:number}>();for(const item of run.collectibles??[]){const prev=counts.get(item.id);counts.set(item.id,{item,count:(prev?.count??0)+1});}
 return <><ExpeditionDialog title="探險背包" onClose={onClose}>
  <div className="voyage-tabs" role="tablist">{(['team','relics','chronicle'] as const).map(t=><button key={t} role="tab" aria-selected={tab===t} onClick={()=>setTab(t)}>{t==='team'?`隊伍與倉庫 · ${team.length}+${warehouse.length}`:t==='relics'?`藏品 · ${run.collectibles?.length??0}`:`紀錄 · ${run.chronicle?.length??0}`}</button>)}</div>
  {!editable&&<p role="status" className="text-amber-200 text-sm mb-4">戰鬥或結算中可查看詳情，完成後才能整理隊伍。</p>}
  {tab==='team'?<><p className="text-sm bt-muted mb-4">拖曳換位，或先點一隻再點目標互換。倉庫不出戰，保留 HP／PP；補給站同時恢復兩邊。</p><section><h3 className="font-bold mb-3">出戰 · {team.length}/6</h3><div className="grid md:grid-cols-2 xl:grid-cols-3 gap-3">{entries.filter(e=>e.zone==='team').map(card)}{team.length<6&&<button className="bt-sub p-6 border-dashed" disabled={!editable} {...mover.target({zone:'team',index:team.length})} onClick={()=>mover.click(null,{zone:'team',index:team.length})}>＋ 選擇倉庫精靈放入出戰</button>}</div></section>
   <section className="mt-6"><div className="flex justify-between items-center mb-3"><h3 className="font-bold">倉庫 · {warehouse.length}</h3><button className="bt-btn" disabled={!editable} onClick={onRecruit}>招募精靈</button></div><ElfFilterBar state={filter} count={`${shown.length}/${warehouse.length}`}/><div className="grid md:grid-cols-2 xl:grid-cols-3 gap-3 mt-3">{entries.filter(e=>e.zone==='warehouse'&&visible.has(e.elf)).map(card)}<button className="bt-sub p-6 border-dashed" disabled={!editable||team.length<=1} {...mover.target({zone:'warehouse',index:warehouse.length})} onClick={()=>mover.click(null,{zone:'warehouse',index:warehouse.length})}>＋ 將選取的出戰精靈存入倉庫</button></div>{pages>1&&<div className="flex gap-3 justify-end items-center mt-4 text-xs"><button className="bt-btn" disabled={current===0} onClick={()=>setPage(current-1)}>上一頁</button>{current+1}/{pages}<button className="bt-btn" disabled={current+1>=pages} onClick={()=>setPage(current+1)}>下一頁</button></div>}</section></>:tab==='chronicle'?<ol className="space-y-3 text-sm bt-muted">{(run.chronicle??[]).map((text:string,i:number)=><li className="border-l border-cyan-500/30 pl-3" key={i}>{text}</li>)}{!run.chronicle?.length&&<li>尚無航行紀錄。</li>}</ol>:<div className="grid md:grid-cols-2 gap-3">{[...counts.values()].map(({item,count})=>{const status=ITEMS.find(x=>x.key===`v1:${item.id}`);return <article className="bt-sub p-4" key={item.id}><div className="flex justify-between gap-3"><b>{item.name} ×{count}</b><span className="text-xs bt-muted">{status?CLASSIC_STATUS_LABEL[status.status]:'待核對'}</span></div><p className="text-sm bt-muted mt-2">{status?.description??item.description}</p></article>;})}{!counts.size&&<p className="bt-muted">尚未獲得藏品。</p>}</div>}
 </ExpeditionDialog>{inspected&&<ExpeditionElfProfile elf={inspected} onClose={()=>setInspected(null)}/>}</>;
}
