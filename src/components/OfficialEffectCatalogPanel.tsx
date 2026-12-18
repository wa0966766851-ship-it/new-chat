import React,{useDeferredValue,useEffect,useMemo,useState} from 'react';
import {loadOfficialEffectCatalog,type OfficialEffectRow} from '../data/officialEffectCatalog';
import {filterOfficialEffects,OFFICIAL_EFFECT_PAGE_SIZE as PAGE_SIZE} from '../utils/officialEffectSearch';

const statuses=['已有積木','部分已有','可預做積木','待歸類','需專屬積木'];
const kinds=['全部','攻擊','物理','特殊','技能','非真實','固定','百分比','真實'];
type Props={onSelectOperation:(op:string)=>void;operationCode?:(op:string)=>string|undefined};
export function OfficialEffectCatalogView({rows,onSelectOperation,operationCode}:Props&{rows:OfficialEffectRow[]}){
 const [query,setQuery]=useState(''),deferred=useDeferredValue(query);
 const [status,setStatus]=useState('all'),[kind,setKind]=useState('all'),[pending,setPending]=useState(false);
 const [page,setPage]=useState(0),[selected,setSelected]=useState<number|null>(null),[copyMessage,setCopyMessage]=useState('');
 const matches=useMemo(()=>filterOfficialEffects(rows,deferred,status,kind,pending),[rows,deferred,status,kind,pending]);
 const pages=Math.max(1,Math.ceil(matches.length/PAGE_SIZE)),current=Math.min(page,pages-1);
 useEffect(()=>{setPage(0);setSelected(null);setCopyMessage('');},[deferred,status,kind,pending]);
 const detail=selected===null?undefined:matches.find(r=>r.id===selected);
 const control='rounded border border-white/15 bg-slate-950 px-2 py-2 text-xs text-slate-200';
 return <section className="space-y-3" data-testid="official-effect-catalog">
  <p className="text-xs text-slate-400">查對官方原文、傷害類型與待補原因。「已有積木」代表解析及契約通過；實戰效果仍需對應測試。</p>
  <div className="flex flex-wrap items-center gap-2">
   <input className={`${control} flex-1 min-w-48`} aria-label="搜尋官方效果" placeholder="編號、原文、積木或多個關鍵字" value={query} onChange={e=>setQuery(e.target.value)}/>
   <select className={control} aria-label="實裝分類" value={status} onChange={e=>setStatus(e.target.value)}><option value="all">所有實裝分類</option>{statuses.map(s=><option key={s}>{s}</option>)}</select>
   <select className={control} aria-label="傷害類型" value={kind} onChange={e=>setKind(e.target.value)}><option value="all">所有傷害類型</option>{kinds.map(k=><option key={k}>{k}</option>)}</select>
   <label className="text-xs text-slate-300"><input type="checkbox" checked={pending} onChange={e=>setPending(e.target.checked)}/> 僅看待補</label>
  </div>
  <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
   <span role="status">{matches.length} 筆 · 第 {current+1} / {pages} 頁</span>
   <div className="flex gap-2"><button className={control} disabled={current===0} onClick={()=>setPage(current-1)}>上一頁</button><button className={control} disabled={current+1>=pages} onClick={()=>setPage(current+1)}>下一頁</button></div>
  </div>
  <div className="grid gap-3 lg:grid-cols-2">
   <div className="max-h-[520px] overflow-auto space-y-1" aria-label="官方效果列表">
    {matches.slice(current*PAGE_SIZE,(current+1)*PAGE_SIZE).map(row=><button key={row.id} type="button" data-effect-id={row.id} aria-pressed={selected===row.id} onClick={()=>{setSelected(row.id);setCopyMessage('');}} className="w-full rounded border border-white/10 p-3 text-left text-xs hover:bg-white/5 aria-pressed:bg-cyan-500/10">
     <span className="font-mono text-cyan-300">#{row.id}</span> <span className="text-amber-200">{row.status}</span><span className="ml-2 text-slate-500">{row.skills} 技能引用</span>
     <p className="mt-1 text-slate-200">{row.info}</p>
    </button>)}
    {!matches.length&&<p className="p-4 text-sm text-slate-400">查無符合效果，請調整關鍵字或篩選。</p>}
   </div>
   <div className="rounded border border-white/10 p-4 text-xs space-y-3 max-h-[520px] overflow-auto">
    {!detail?<p className="text-slate-500">選取效果查看原文、範圍與對應積木。</p>:<>
     <h4 className="font-bold text-cyan-200">#{detail.id} · {detail.status}</h4>
     <p className="whitespace-pre-wrap text-slate-100">{detail.info}</p>
     <p className="text-slate-400">參數示例：{detail.sample}</p>
     <p className="text-slate-300">{detail.reason}</p>
     {detail.parameterReview&&<p className="text-amber-300">此示例的參數尚待完整展開，不能只憑示例判定缺少機制。</p>}
     <p>傷害範圍：{detail.damageKinds.join('、')||'未明示'}{detail.damageKindInferred?'（含上下文推定）':''}</p>
     {detail.damageNeedsReview&&<p className="text-amber-300">原文仍有未確認的傷害類型。</p>}
     {detail.damageEvidence?.map((e,i)=><p key={i} className="text-slate-400">{e.text} → {e.kind}{e.inferred?'（推定）':''}</p>)}
     {detail.rest.length>0&&<p className="text-amber-300">待補句型：{detail.rest.join('；')}</p>}
     {detail.contractIssues?.length>0&&<p className="text-amber-300">待補契約：{detail.contractIssues.join('；')}</p>}
     <div className="flex flex-wrap gap-2">{[...new Set([...detail.ops,...detail.suggest])].map(op=>operationCode?.(op)?<button className={control} key={op} onClick={()=>onSelectOperation(op)}>{operationCode(op)} · {op}</button>:<span key={op} className="p-2 text-slate-400">{op==='skill_property'?'技能屬性積木':op}</span>)}</div>
     {detail.propertyPreset?.length&&<div className="space-y-2">
      <button className={control} onClick={async()=>{try{await navigator.clipboard.writeText(JSON.stringify(detail.propertyPreset,null,2));setCopyMessage('已複製技能屬性積木');}catch{setCopyMessage('無法複製，請從下方選取JSON');}}}>複製技能屬性積木</button>
      <p role="status">{copyMessage}</p><pre className="overflow-auto whitespace-pre-wrap text-[11px] text-slate-400">{JSON.stringify(detail.propertyPreset,null,2)}</pre>
     </div>}
    </>}
   </div>
  </div>
 </section>;
}
export default function OfficialEffectCatalogPanel(props:Props){
 const [rows,setRows]=useState<OfficialEffectRow[]>(),[error,setError]=useState(''),[retry,setRetry]=useState(0);
 useEffect(()=>{let active=true;setError('');loadOfficialEffectCatalog().then(data=>{if(active)setRows([...data].sort((a,b)=>b.skills-a.skills||a.id-b.id));},()=>{if(active)setError('官方效果資料載入失敗');});return()=>{active=false;};},[retry]);
 if(error)return <div role="alert">{error} <button onClick={()=>setRetry(n=>n+1)}>重試</button></div>;
 return rows?<OfficialEffectCatalogView {...props} rows={rows}/>:<p role="status">載入官方效果對照…</p>;
}
