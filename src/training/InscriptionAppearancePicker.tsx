import React,{useDeferredValue,useEffect,useMemo,useState} from 'react';
import allRows from './inscriptionSkins.json';
import noIcon from './inscriptionSkinsNoIcon.json';
import {InscriptionIcon} from './InscriptionIcon';
/** 原廠沒有圖片的外觀不列出（選了只會是破圖）；已存檔的舊選擇仍可顯示與恢復預設。 */
const missing=new Set(noIcon.ids);
const rows=allRows.filter(s=>!missing.has(s.id));
const byId=new Map(allRows.map(s=>[s.id,s]));
const PAGE_SIZE=36;
const normalize=(s:string)=>s.normalize('NFKC').trim().toLocaleLowerCase();
export function InscriptionAppearancePicker({value,onChange,expanded=false}:{value?:string;onChange:(id?:string)=>void;expanded?:boolean}){
 const [open,setOpen]=useState(expanded),[query,setQuery]=useState(''),[page,setPage]=useState(0),[group,setGroup]=useState('all');
 const deferredQuery=useDeferredValue(query);
 useEffect(()=>setOpen(expanded),[expanded]);
 const found=useMemo(()=>{
  if(!open)return [];
  const words=normalize(deferredQuery).split(/\s+/).filter(Boolean);
  return rows.filter(s=>(group==='all'||s.name.includes('專屬')===(group==='exclusive'))&&words.every(w=>normalize(`${s.id} ${s.name}`).includes(w)));
 },[open,deferredQuery,group]);
 const pages=Math.max(1,Math.ceil(found.length/PAGE_SIZE)),currentPage=Math.min(page,pages-1),busy=query!==deferredQuery;
 return <details open={open} onToggle={e=>setOpen(e.currentTarget.open)} className="text-xs space-y-2" aria-label="刻印皮膚"><summary className="text-cyan-200 cursor-pointer">刻印外觀 · {value&&byId.get(value)?.name||'預設圖樣'}</summary>
 {open&&<>
  <p className="text-slate-400">只改外觀，保留能力與寶石。可按名稱、編號搜尋，空格可組合多個關鍵字。</p><input aria-label="搜尋刻印外觀" className="w-full bg-slate-900 rounded p-2" placeholder="輸入刻印名稱或編號" value={query} onChange={e=>{setQuery(e.target.value);setPage(0);}}/>
  <div className="flex gap-2">{[['all','全部'],['general','通用'],['exclusive','精靈專屬']].map(([id,label])=><button type="button" key={id} aria-pressed={group===id} className={`p-2 border rounded ${group===id?'border-cyan-400':'border-slate-700'}`} onClick={()=>{setGroup(id);setPage(0);}}>{label}</button>)}</div>
  {value&&<div className="flex items-center gap-3"><InscriptionIcon alt="已選刻印外觀" src={`/seer/countermark/${value}.png`} className="w-14 h-14 object-contain"/><span>{byId.get(value)?.name||`#${value}`}{missing.has(value)?' · 原廠無此圖':' · 已選外觀'}</span></div>}
  <button type="button" className="p-2 text-cyan-200" onClick={()=>onChange(undefined)}>恢復預設圖樣</button>
  <div className="grid grid-cols-3 gap-1 max-h-64 overflow-auto" aria-label="刻印外觀結果" aria-busy={busy}>{found.slice(currentPage*PAGE_SIZE,(currentPage+1)*PAGE_SIZE).map(s=><button type="button" data-inscription-id={s.id} aria-pressed={s.id===value} className={`p-2 border rounded ${s.id===value?'border-cyan-400':'border-slate-700'}`} key={s.id} onClick={()=>onChange(s.id)}>{s.name}<small className="block text-slate-500">#{s.id}</small></button>)}</div>
  {!found.length&&<p role="status">找不到符合的外觀，請調整關鍵字或分類。</p>}
  <nav aria-label="刻印外觀分頁" className="flex items-center justify-between gap-2"><button type="button" className="p-2" disabled={currentPage===0||busy} onClick={()=>setPage(currentPage-1)}>上一頁</button><span role="status">第 {currentPage+1}／{pages} 頁 · 共 {found.length} 款</span><button type="button" className="p-2" disabled={currentPage+1>=pages||busy} onClick={()=>setPage(currentPage+1)}>下一頁</button></nav>
  <small className="text-slate-500">每頁最多 {PAGE_SIZE} 款，圖片只載入已選外觀；收合後釋放列表。</small>
 </>}
 </details>;
}
