import React from 'react';
import type {Elf} from '../../../types';
import {ElfAvatar,TypeIcon} from '../../SeerImages';
import {ElfFilterBar,useElfFilter} from '../../shared/ElfPicker';
import {RECRUIT_DIAMOND_PRICE,canManageRun,canRecruitWith,legacyGrade,legacyRecruitPrice,type RecruitPayment,type RecruitTier} from '../../../modes/interstellar/legacy/management';
import ExpeditionDialog from '../shared/ExpeditionDialog';
import ExpeditionElfProfile from '../shared/ExpeditionElfProfile';
const TIERS:RecruitTier[]=['C','B','A','S'];
/**
 * 招募（2026-12-05 重做）：分級＝命運之輪等級。
 * - 鑽石招募：任何精靈，依等級付鑽石（開局即可用）。
 * - X 級令：自選 X 級或更低的任一精靈，消耗 1 張令、不收鑽石。
 */
export default function VoyageRecruit({run,pool,onRecruit,onClose}:{run:any;pool:Elf[];onOffer?:()=>void;onRecruit:(elf:Elf,pay:RecruitPayment,isTemp:boolean,destination:'team'|'warehouse',replaceIndex:number)=>boolean;onClose:()=>void}){
 const [pay,setPay]=React.useState<RecruitPayment>(()=>TIERS.slice().reverse().find(t=>run.vouchers?.[t]>0)??'diamond'),[selected,setSelected]=React.useState<Elf|null>(null),[inspect,setInspect]=React.useState<Elf|null>(null);
 const [destination,setDestination]=React.useState<'team'|'warehouse'>(run.runElves.length>=6?'warehouse':'team');const [replaceIndex,setReplaceIndex]=React.useState(0);
 const [error,setError]=React.useState('');const filter=useElfFilter();const [page,setPage]=React.useState(0);const [grade,setGrade]=React.useState<RecruitTier|'all'>('all');
 React.useEffect(()=>setPage(0),[filter.spec,pay,grade]);
 const lock=!canManageRun(run),mods=run.selectedModifiers??[];
 const owned=new Set([...(run.runElves??[]),...(run.warehouse??[])].map((e:Elf)=>String(e.id)));
 const eligible=React.useMemo(()=>{const seen=new Set<string>();return pool.filter(e=>!e.isExtra&&canRecruitWith(e,pay)&&(grade==='all'||legacyGrade(e)===grade)&&!seen.has(String(e.id))&&seen.add(String(e.id)));},[pool,pay,grade]);
 const filtered=filter.filter(eligible),pages=Math.max(1,Math.ceil(filtered.length/24)),current=Math.min(page,pages-1);
 const rows=filtered.slice(current*24,current*24+24);
 const price=selected?legacyRecruitPrice(selected,mods,pay):0;
 const afford=pay==='diamond'?run.diamonds>=price:run.vouchers?.[pay]>0;
 const choose=(next:RecruitPayment)=>{setPay(next);setSelected(null);setError('');};
 return <><ExpeditionDialog title="招募精靈" onClose={onClose}>
  <p className="bt-muted text-sm mb-4">持有 {run.diamonds} 鑽石 · 出戰 {run.runElves.length}/6 · 倉庫 {run.warehouse?.length??0}。確認才扣除，查看與取消不扣。</p>
  <div className="voyage-tabs" role="tablist" aria-label="招募方式">
   <button role="tab" aria-selected={pay==='diamond'} data-voucher="diamond" onClick={()=>choose('diamond')} title={`C ${RECRUIT_DIAMOND_PRICE.C}／B ${RECRUIT_DIAMOND_PRICE.B}／A ${RECRUIT_DIAMOND_PRICE.A}／S ${RECRUIT_DIAMOND_PRICE.S} 鑽石`}>鑽石招募</button>
   {TIERS.map(t=><button key={t} role="tab" aria-selected={pay===t} data-voucher={t} disabled={!(run.vouchers?.[t]>0)} onClick={()=>choose(t)}>{t} 級令 · {run.vouchers?.[t]??0}</button>)}
  </div>
  <p className="text-xs bt-muted mb-3">{pay==='diamond'?`依命運之輪等級付鑽石：C ${RECRUIT_DIAMOND_PRICE.C}、B ${RECRUIT_DIAMOND_PRICE.B}、A ${RECRUIT_DIAMOND_PRICE.A}、S ${RECRUIT_DIAMOND_PRICE.S}${mods.includes('cost_recruit')?'（招募加價 +1）':''}。`:`${pay} 級令：自選 ${pay} 級或更低等級的任一精靈，消耗 1 張令，不收鑽石。`}</p>
  <div className="voyage-tabs mb-2" role="tablist" aria-label="等級篩選">{(['all',...TIERS] as const).filter(t=>t==='all'||pay==='diamond'||TIERS.indexOf(t)<=TIERS.indexOf(pay as RecruitTier)).map(t=><button key={t} role="tab" aria-selected={grade===t} data-recruit-grade={t} onClick={()=>setGrade(t)}>{t==='all'?'全部':`${t} 級`}</button>)}</div>
  <ElfFilterBar state={filter} count={`${filtered.length}/${eligible.length}`}/>
  <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-3 my-4">{rows.map(elf=>{const cost=legacyRecruitPrice(elf,mods,pay);return <article key={String(elf.id)} className={`bt-sub p-4 ${selected?.id===elf.id?'ring-1 ring-cyan-300':''}`} data-recruit-candidate={String(elf.id)}>
   <div className="flex gap-3"><button className="w-12 h-12 shrink-0 overflow-hidden rounded-full" aria-label={`查看${elf.name}詳情`} onClick={()=>setInspect(elf)}><ElfAvatar elf={elf} kind="head" className="w-full h-full object-cover"/></button>
    <div><b>{elf.name}</b>{owned.has(String(elf.id))&&<span className="text-[10px] text-amber-200 ml-1">已持有</span>}<div className="flex items-center gap-1 mt-1 text-xs bt-muted"><TypeIcon type={elf.type} size={13}/>{elf.type} · {legacyGrade(elf)} 級</div>
     <div className="text-xs text-cyan-200 mt-2">{pay==='diamond'?`${cost} 鑽石`:`${pay} 級令 1 張`}</div></div></div>
   <div className="flex gap-2 mt-4"><button className="bt-btn" onClick={()=>setInspect(elf)}>詳情</button><button className="bt-btn" data-recruit-select={String(elf.id)} onClick={()=>{setSelected(elf);setError('');}}>選擇</button></div></article>;})}</div>
  {!rows.length&&<p className="bt-muted my-6">沒有符合的精靈，請調整篩選或更換招募方式。</p>}
  {pages>1&&<div className="flex justify-end items-center gap-3 text-xs"><button className="bt-btn" disabled={current===0} onClick={()=>setPage(current-1)}>上一頁</button>{current+1}/{pages}<button className="bt-btn" disabled={current+1>=pages} onClick={()=>setPage(current+1)}>下一頁</button></div>}
  {selected&&<section className="bt-sub p-4 mt-5" aria-label="招募確認"><h3 className="font-bold">招募 {selected.name}</h3><p className="text-sm bt-muted my-3">費用：{pay==='diamond'?`${price} 鑽石`:`${pay} 級令 1 張`}</p><div className="flex flex-wrap gap-3"><label><input type="radio" name="recruit-destination" checked={destination==='team'} onChange={()=>setDestination('team')}/> {run.runElves.length>=6?'替換出戰成員':'加入出戰'}</label><label><input type="radio" name="recruit-destination" checked={destination==='warehouse'} onChange={()=>setDestination('warehouse')}/> 存入倉庫</label></div>
   {destination==='team'&&run.runElves.length>=6&&<><select aria-label="替換出戰成員" className="voyage-search mt-3" value={replaceIndex} onChange={e=>setReplaceIndex(Number(e.target.value))}>{run.runElves.map((e:Elf,i:number)=><option key={e.battleId??i} value={i}>{i+1}. {e.name}</option>)}</select><p className="text-xs bt-muted">被替換者會移入倉庫，不會刪除。</p></>}
   {error&&<p role="alert" className="text-rose-200 text-sm mt-3">{error}</p>}<div className="voyage-dialog-actions"><button className="bt-btn" onClick={()=>setSelected(null)}>取消選擇</button><button className="voyage-primary" data-testid="recruit-confirm" disabled={lock||!afford} onClick={()=>{if(!onRecruit(selected,pay,false,destination,destination==='team'&&run.runElves.length>=6?replaceIndex:-1))setError('招募條件已變更，未扣費；請重新確認資源與目的地。');}}>確認招募</button></div></section>}
  {lock&&<p role="status" className="text-amber-200 mt-4">戰鬥或結算中，暫時不能招募。</p>}
 </ExpeditionDialog>{inspect&&<ExpeditionElfProfile elf={inspect} onClose={()=>setInspect(null)}/>}</>;
}
