import React from 'react';
import {motion} from 'motion/react';
import type {LegacyMeta} from '../../../modes/interstellar/legacy/meta';
import {Ornament} from '../eclipse/parts';
import '../../battle/battleSkin.css';
const CREW=[['luojie','羅傑船長','掌舵者'],['pate','派特博士','技術顧問'],['xixi','茜茜','機械師'],['ailisi','愛麗絲','導航員'],['suk','蘇克','工程師']] as const;
function CrewPortrait({member}:{member:typeof CREW[number];key?:React.Key}){
 const [failed,setFailed]=React.useState(false);
 return <span className="relative inline-grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-full border border-cyan-400/30 bg-slate-950 text-xs text-cyan-200" title={`${member[1]}｜${member[2]}`}>
  {failed?<span role="img" aria-label={member[1]}>{member[1][0]}</span>:<img src={`/seer/npc/${member[0]}.png`} alt={member[1]} draggable={false} width={36} height={36} onError={()=>setFailed(true)} className="h-full w-full object-contain"/>}
 </span>;
}
/** Same left/right skeleton as the eclipse title, using the default battle theme. */
export default function VoyageEntrance({meta,collectibles,onStart,onCollectibles}:{meta:LegacyMeta;collectibles:number;onStart:()=>void;onCollectibles:()=>void}){
 const progress=Math.max(0,Number(meta.exp)||0)%1000;
 return <motion.section key="expeditions" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} data-battle-theme="default" data-testid="expedition-hub"
  className="mt-10 grid ecl-md:grid-cols-[1fr_auto] gap-10 items-center font-sans text-slate-200">
  <div className="min-w-0">
   <div className="text-xs uppercase tracking-[.2em] bt-muted">Voyage Expedition</div>
   <h2 className="bt-title text-5xl ecl-md:text-7xl mt-2 leading-tight">遠航航道</h2>
   <Ornament className="my-5 opacity-60" color="var(--bt-accent)"/>
   <p className="max-w-xl leading-8 text-[15px] bt-muted">另一段完全獨立的航程：從星港出發，靠燃料推進六層地圖，沿途招募船員、拆卸遺跡、累積賽爾豆。羅傑船長掌舵、派特博士解讀遺跡——這條航道的故事線與星蝕迴廊無關，進度也各自分開。</p>
   <div className="flex flex-wrap gap-4 mt-8">
    <button className="bt-btn !px-6 !py-3 !text-sm" data-testid="legacy-interstellar-entry" onClick={onStart}>啟航</button>
    <button className="bt-btn !px-6 !py-3 !text-sm" data-testid="legacy-collectibles-entry" onClick={onCollectibles}>藏品</button>
   </div>
  </div>
  <div className="bt-panel p-6 w-full ecl-md:w-72" data-testid="voyage-statistics">
   <div className="flex items-center gap-4">
    <div className="flex -space-x-2 shrink-0" data-testid="voyage-crew">{CREW.map(member=><CrewPortrait key={member[0]} member={member}/>)}</div>
    <div className="min-w-0"><div className="text-[10px] uppercase tracking-[.12em] bt-muted">Voyage Rank</div><div className="text-3xl font-black bt-accent">{meta.level}</div></div>
   </div>
   <div className="mt-4 h-1 overflow-hidden rounded bg-white/10" role="progressbar" aria-label="遠航等級經驗" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={1000}><i className="block h-full bg-cyan-300" style={{width:`${progress/10}%`}}/></div>
   <div className="text-[11px] bt-muted mt-1 text-right tabular-nums">{progress} / 1000</div>
   <div className="grid grid-cols-3 gap-2 mt-4 text-center text-xs" data-testid="voyage-stats">
    <div><div className="bt-muted">航道</div><div className="font-black text-lg bt-accent">II</div></div>
    <div><div className="bt-muted">最深</div><div className="font-black text-lg bt-accent">{meta.lastLayerReached||'—'}</div></div>
    <div><div className="bt-muted">藏品圖錄</div><div className="font-black text-lg bt-accent">{collectibles}</div></div>
   </div>
  </div>
 </motion.section>;
}
