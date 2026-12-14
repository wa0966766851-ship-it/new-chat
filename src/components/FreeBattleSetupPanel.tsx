import React,{lazy,Suspense,useState} from 'react';
import {resolveBattlefield} from '../battle/battlefields';
import {resolveEnvironment} from '../battle/fieldEnvironment';
import {EnvironmentCard} from './fields/EnvironmentCard';
const FieldManager=lazy(()=>import('./fields/FieldManager'));
import {BATTLE_FLAMES} from '../data/battleFlames';
import {FREE_FIELD_GROUPS,FREE_FIELD_KEY,freeFieldIds,readFreeBattleSetup} from '../battle/freeBattleSetup';
import {readAnnualBonus} from '../battle/annualBonusPreference';
import {RELAY_KEY,relayEnabled} from '../battle/localRelay';
export function FreeBattleSetupPanel(){
 const [setup,setSetup]=useState(()=>readFreeBattleSetup()),[error,setError]=useState(''),[manage,setManage]=useState(false);
 const field=(id:string)=>resolveBattlefield(undefined,undefined,id),env=resolveEnvironment(setup.fieldId);
 const [annual,setAnnual]=useState(()=>({p1:readAnnualBonus('p1'),p2:readAnnualBonus('p2')}));
 const write=(key:string,value:string)=>{try{localStorage.setItem(key,value);setSetup(readFreeBattleSetup());setAnnual({p1:readAnnualBonus('p1'),p2:readAnnualBonus('p2')});setError('');}catch{setError('設定未儲存，請檢查可用空間');}};
 return <section className="rounded-xl border border-cyan-800 bg-slate-950/80 p-3 space-y-2 text-xs" aria-label="自由戰場地與火焰">
  <label className="flex items-center gap-2 rounded-lg bg-cyan-950/60 p-2 text-cyan-100">
    <input type="checkbox" checked={relayEnabled()} onChange={e=>write(RELAY_KEY,e.target.checked?'1':'0')}/>
    <span>同屏共鬥接力 · 自由戰 6V6 對 AI<br/>我方第 1～3 格由玩家一操作，第 4～6 格由玩家二操作。換人後交接，陣亡者選擇補位。共用道具，停用倒數與自動戰鬥。</span>
  </label>
  <h3>自由戰 · 場地與火焰</h3><div className="flex flex-wrap gap-3"><label>中央場地 <select aria-label="自由戰場地" value={setup.fieldId} onChange={e=>write(FREE_FIELD_KEY,e.target.value)}>{FREE_FIELD_GROUPS.map(([g,has])=>{const ids=freeFieldIds().filter(has);return ids.length?<optgroup key={g} label={g}>{ids.map(id=><option key={id} value={id} title={field(id).description}>{field(id).name}</option>)}</optgroup>:null;})}</select></label>
  <button type="button" className="px-2 py-1 rounded border border-cyan-700 text-cyan-200" onClick={()=>setManage(true)}>場地管理</button>
  {(['p1','p2'] as const).map(side=><label key={side}>{side.toUpperCase()} 火焰 <select aria-label={`${side.toUpperCase()}自由戰火焰`} value={setup.flames[side]||''} onChange={e=>write(`seer_${side}_flame`,e.target.value)}><option value="">不使用</option>{BATTLE_FLAMES.map(f=><option key={f.id} value={f.id}>{f.name}</option>)}</select></label>)}</div>
  {env?<EnvironmentCard env={env} compact/>:<p className="text-slate-400">{field(setup.fieldId).description}{setup.fieldId==='eclipse'&&' 自由戰不載入肉鴿進度與關卡遺物。'}</p>}
  {manage&&<Suspense fallback={null}><FieldManager onClose={()=>{setManage(false);setSetup(readFreeBattleSetup());}} onPick={()=>{setManage(false);setSetup(readFreeBattleSetup());}}/></Suspense>}
  {(['p1','p2'] as const).map(side=>{const f=BATTLE_FLAMES.find(v=>v.id===setup.flames[side]);return f&&<p key={side}>{side.toUpperCase()} {f.short}：{f.effect}</p>;})}
  <div className="flex flex-wrap gap-5">{(['p1','p2'] as const).map(side=><label key={side} className="flex items-center gap-2"><input type="checkbox" aria-label={`${side.toUpperCase()}年費加成`} checked={annual[side]} onChange={e=>write(`seer_${side}_annual_bonus`,e.target.checked?'1':'0')}/>{side.toUpperCase()} 年費加成 · 全能力+10</label>)}</div>
  {error&&<p role="alert">{error}</p>}
 </section>;
}
