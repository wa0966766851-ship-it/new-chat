import React from 'react';
import type {Elf} from '../../../types';
import {ElfAvatar,TypeIcon} from '../../SeerImages';
import {ElfFilterBar,useElfFilter} from '../../shared/ElfPicker';
import {canManageRun,legacyGrade,legacyRecruitPrice,matchesLegacyVoucher} from '../../../modes/interstellar/legacy/management';
import ExpeditionDialog from '../shared/ExpeditionDialog';
import ExpeditionElfProfile from '../shared/ExpeditionElfProfile';
type Tier='C'|'B'|'A'|'S';
export default function VoyageRecruit({run,pool,onOffer,onRecruit,onClose}:{run:any;pool:Elf[];onOffer:()=>void;onRecruit:(elf:Elf,tier:Tier,isTemp:boolean,destination:'team'|'warehouse',replaceIndex:number)=>boolean;onClose:()=>void}){
 const [tier,setTier]=React.useState<Tier|null>(null),[selected,setSelected]=React.useState<{elf:Elf;isTemp:boolean}|null>(null),[inspect,setInspect]=React.useState<Elf|null>(null);
 const [destination,setDestination]=React.useState<'team'|'warehouse'>(run.runElves.length>=6?'warehouse':'team');const [replaceIndex,setReplaceIndex]=React.useState(0);
 const [error,setError]=React.useState('');const filter=useElfFilter();const [page,setPage]=React.useState(0);
 React.useEffect(()=>setPage(0),[filter.spec,tier]);
 const lock=!canManageRun(run);
 const eligible=tier==='S'?(run.recruitOffer??[]).map((o:any)=>({elf:pool.find(e=>String(e.id)===o.elfId&&matchesLegacyVoucher(e,'S')),isTemp:o.isTemp})).filter((x:any)=>x.elf):pool.filter(e=>tier&&matchesLegacyVoucher(e,tier)).map(elf=>({elf,isTemp:false}));
 const filtered=filter.filter(eligible.map((x:any)=>x.elf) as Elf[]),pages=Math.max(1,Math.ceil(filtered.length/24)),current=Math.min(page,pages-1);
 const rows=filtered.slice(current*24,current*24+24);
 const price=selected?(selected.isTemp?0:legacyRecruitPrice(selected.elf,run.selectedModifiers??[])):0;
 const chooseTier=(next:Tier)=>{setTier(next);setSelected(null);setError('');if(next==='S')onOffer();};
 return <><ExpeditionDialog title="招募精靈" onClose={onClose}>
  <p className="bt-muted text-sm mb-4">持有 {run.diamonds} 鑽石 · 出戰 {run.runElves.length}/6 · 倉庫 {run.warehouse?.length??0}。確認才扣券及鑽石，查看與取消不扣費。</p>
  <div className="voyage-tabs" role="tablist" aria-label="招募令等級">{(['C','B','A','S'] as Tier[]).map(t=><button key={t} role="tab" aria-selected={tier===t} data-voucher={t} disabled={!(run.vouchers[t]>0)} onClick={()=>chooseTier(t)}>{t} 級令 · {run.vouchers[t]??0}</button>)}</div>
  {tier?<><p className="text-xs bt-muted mb-3">{tier==='S'?'高階三選一（種族值總和至少650）。取消與重開保留同一組，完成招募後才清除。':`${tier} 級令可選本級及以下精靈；原本的分級與鑽石價格不變。`}</p><ElfFilterBar state={filter} count={`${filtered.length}/${eligible.length}`}/>
   <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-3 my-4">{rows.map(elf=>{const entry=eligible.find((x:any)=>String(x.elf.id)===String(elf.id));const cost=entry?.isTemp?0:legacyRecruitPrice(elf,run.selectedModifiers??[]);return <article key={String(elf.id)} className={`bt-sub p-4 ${selected?.elf.id===elf.id?'ring-1 ring-cyan-300':''}`} data-recruit-candidate={String(elf.id)}><div className="flex gap-3"><button className="w-12 h-12 shrink-0 overflow-hidden rounded-full" aria-label={`查看${elf.name}詳情`} onClick={()=>setInspect(elf)}><ElfAvatar elf={elf} kind="head" className="w-full h-full object-cover"/></button><div><b>{elf.name}</b><div className="flex items-center gap-1 mt-1 text-xs bt-muted"><TypeIcon type={elf.type} size={13}/>{elf.type} · {legacyGrade(elf)} 級</div><div className="text-xs text-cyan-200 mt-2">{entry?.isTemp?'本次免鑽':`${cost} 鑽石`} ＋ {tier} 級令 1 張</div></div></div><div className="flex gap-2 mt-4"><button className="bt-btn" onClick={()=>setInspect(elf)}>詳情</button><button className="bt-btn" data-recruit-select={String(elf.id)} onClick={()=>{setSelected({elf,isTemp:!!entry?.isTemp});setError('');}}>選擇</button></div></article>;})}</div>
   {!rows.length&&<p className="bt-muted my-6">沒有符合的精靈，請調整篩選或更換招募令。</p>}
   {pages>1&&<div className="flex justify-end items-center gap-3 text-xs"><button className="bt-btn" disabled={current===0} onClick={()=>setPage(current-1)}>上一頁</button>{current+1}/{pages}<button className="bt-btn" disabled={current+1>=pages} onClick={()=>setPage(current+1)}>下一頁</button></div>}
  </>:<p className="bt-muted my-6">選擇持有的招募令，查看可招募精靈。</p>}
  {selected&&tier&&<section className="bt-sub p-4 mt-5" aria-label="招募確認"><h3 className="font-bold">招募 {selected.elf.name}</h3><p className="text-sm bt-muted my-3">費用：{price} 鑽石、{tier} 級令 1 張</p><div className="flex flex-wrap gap-3"><label><input type="radio" name="recruit-destination" checked={destination==='team'} onChange={()=>setDestination('team')}/> {run.runElves.length>=6?'替換出戰成員':'加入出戰'}</label><label><input type="radio" name="recruit-destination" checked={destination==='warehouse'} onChange={()=>setDestination('warehouse')}/> 存入倉庫</label></div>
   {destination==='team'&&run.runElves.length>=6&&<><select aria-label="替換出戰成員" className="voyage-search mt-3" value={replaceIndex} onChange={e=>setReplaceIndex(Number(e.target.value))}>{run.runElves.map((e:Elf,i:number)=><option key={e.battleId??i} value={i}>{i+1}. {e.name}</option>)}</select><p className="text-xs bt-muted">被替換者會移入倉庫，不會刪除。</p></>}
   {error&&<p role="alert" className="text-rose-200 text-sm mt-3">{error}</p>}<div className="voyage-dialog-actions"><button className="bt-btn" onClick={()=>setSelected(null)}>取消選擇</button><button className="voyage-primary" data-testid="recruit-confirm" disabled={lock||run.diamonds<price||!(run.vouchers[tier]>0)} onClick={()=>{if(!onRecruit(selected.elf,tier,selected.isTemp,destination,destination==='team'&&run.runElves.length>=6?replaceIndex:-1))setError('招募條件已變更，未扣費；請重新確認資源與目的地。');}}>確認招募</button></div></section>}
  {lock&&<p role="status" className="text-amber-200 mt-4">戰鬥或結算中，暫時不能招募。</p>}
 </ExpeditionDialog>{inspect&&<ExpeditionElfProfile elf={inspect} onClose={()=>setInspect(null)}/>}</>;
}
