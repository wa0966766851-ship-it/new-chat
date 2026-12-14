import React from 'react';
import {ArrowLeft,ArrowRight,Compass,HelpCircle,Check,X,Swords} from 'lucide-react';
import type {Elf} from '../../../types';
import {VoyageSteps,VoyageLevelPicker,VoyageBanPicker,VoyageSummary,VoyageStartTeam} from './VoyageSetupPanels';
import {startTeamIssues} from '../../../modes/interstellar/legacy/management';
import {elfBaseId} from '../../../modes/interstellar/legacy/voyageLevels';
import {voyageBanCap,voyageStart,voyageLevelInfo} from '../../../modes/interstellar/legacy/voyageLevels';
import {DIFFICULTY_MODIFIERS} from '../../../data/interstellarData';
import ExpeditionEquipmentPicker from '../shared/ExpeditionEquipmentPicker';
import {useShellBack} from '../../../shell/shellBack';
import {usePageBack} from '../../../shell/pageBack';
type Equip={id:string;name:string;desc:string};
export type VoyageView='command'|'gear'|'setup'|'team';
const STEP_OF:Record<VoyageView,1|2|3>={command:1,gear:1,setup:2,team:3};const VIEW_OF={1:'gear',2:'setup',3:'team'} as const;
const TITLE:Record<VoyageView,[string,string,string]>={command:['COMMAND','遠航航道','以燃料換取每一步，沿航線前進，也能回頭補給。'],gear:['STEP 01 · ATTIRE','出戰裝備','套裝與稱號的效果套用到整支隊伍；局內可花賽爾豆更換'],setup:['STEP 02 · ROUTE','航道設定','航道等級、禁用名單與挑戰條件'],team:['STEP 03 · CREW','初始隊伍','自選開局精靈，確認後啟航']};
export default function VoyageLaunchView(p:{
 view:VoyageView;onView:(v:VoyageView)=>void;startTeam:string[];onStartTeam:(ids:string[])=>void;
 level:number;onLevel:(n:number)=>void;bans:string[];onBans:(ids:string[])=>void;pool:Elf[];
 meta:{level:number;exp:number;lastLayerReached:number};run:any;corrupt:boolean;diamonds:number;
 equipType:'suit'|'title';equipId:string;suits:Equip[];titles:Equip[];modifiers:string[];multiplier:string;
 onEquip:(type:'suit'|'title',id:string)=>void;onModifier:(id:string)=>void;onBack:()=>void;onPrepare:()=>void;onStart:()=>void;onAbandon:()=>void;
}){
 const setup=p.view!=='command';
 const shellBack=useShellBack();
 const [dialog,setDialog]=React.useState<'rules'|'abandon'|null>(null);
 usePageBack(()=>{if(!dialog)return false;setDialog(null);});
 const current=(p.equipType==='suit'?p.suits:p.titles).find(e=>e.id===p.equipId);
 return <div className="voyage-ui voyage-launch" data-battle-theme="default" data-testid={p.view==='command'?'voyage-launch':p.view==='gear'?'voyage-gear':p.view==='setup'?'voyage-setup':'voyage-team'} data-voyage-view={p.view}>
  <div className="voyage-page">
   <header className="voyage-heading">
    <div>{!shellBack&&<button className="voyage-back" data-testid="legacy-back" onClick={p.onBack}><ArrowLeft size={16}/>{setup?'返回':'返回主題入口'}</button>}
     <div className="voyage-eyebrow">VOYAGE / {TITLE[p.view][0]}</div>
     <h1 title={setup?TITLE[p.view][2]:undefined}>{TITLE[p.view][1]}</h1>{!setup&&<p>{TITLE[p.view][2]}</p>}</div>
    {setup&&<VoyageSteps step={STEP_OF[p.view]} onStep={s=>p.onView(VIEW_OF[s])}/>}
    <button className="bt-btn voyage-help" onClick={()=>setDialog('rules')}><HelpCircle size={16}/>玩法說明</button>
   </header>
   {!setup?<>
    <div className="voyage-launch-grid">
     <section className="bt-panel voyage-mission" data-testid="voyage-mission">
      <div className="voyage-eyebrow">{p.run?'ACTIVE VOYAGE':'NEW VOYAGE'}</div>
      <Compass size={36} className="text-cyan-300"/>
      <h2>{p.run?'接續這段航程':'規劃下一段航程'}</h2>
      <p>{p.run?`第 ${p.run.currentLayer} 星區 · ${p.run.runElves?.length??0} 隻同行精靈`:'招募隊伍、安排補給，穿越六層星區。可直接前往任一節點，距離越遠，燃料消耗越多。'}</p>
      {p.run&&<div className="voyage-inline-stats"><span>燃料 <b>{p.run.fuel}/{p.run.maxFuel??10}</b></span><span>賽爾豆 <b>{p.run.saerBeans}</b></span><span>藏品 <b>{p.run.collectibles?.length??0}</b></span></div>}
      {p.corrupt&&<p role="alert" className="text-rose-300">存檔無法讀取。原始資料已保留，請先處理存檔。</p>}
      <button className="voyage-primary" data-testid="voyage-prepare" disabled={p.corrupt} onClick={p.onPrepare}>{p.run?'返回航道':'配置隊伍與裝備'}<ArrowRight size={18}/></button>
      {p.run&&<button className="voyage-danger-link" onClick={()=>setDialog('abandon')}>放棄進度並重新開始</button>}
     </section>
     <aside className="bt-panel voyage-log">
      <div className="voyage-eyebrow">PILOT RECORD</div><h2>航行紀錄</h2>
      <div className="voyage-rank"><strong>{p.meta.level}</strong><span>探索等級</span></div>
      <progress value={p.meta.exp%1000} max={1000}/><p className="voyage-exp">{p.meta.exp%1000} / 1000 EXP</p>
      <dl><div><dt>最深星區</dt><dd>{p.meta.lastLayerReached||'—'}</dd></div><div><dt>初始鑽石</dt><dd>{p.diamonds}</dd></div><div><dt>可探索星區</dt><dd>6</dd></div></dl>
     </aside>
    </div>
    <section className="voyage-route-notes"><span>01　招募與整備</span><span>02　燃料往返</span><span>03　首領與藏品</span></section>
   </>:p.view==='gear'?<div className="voyage-gear">
    <section className="bt-panel voyage-equipment voyage-equipment-wide"><ExpeditionEquipmentPicker type={p.equipType} id={p.equipId} onChange={p.onEquip}/></section>
    <footer className="voyage-step-actions"><button className="bt-btn" onClick={()=>p.onView('command')}><ArrowLeft size={16}/>返回航道</button><span className="voyage-step-current">已選：<b>{current?.name??'未選擇'}</b></span><button className="voyage-primary" data-testid="voyage-gear-next" onClick={()=>p.onView('setup')}>下一步：航道設定<ArrowRight size={18}/></button></footer>
   </div>:p.view==='setup'?<div className="voyage-setup-grid">
    <div className="voyage-setup-main">
     <section className="bt-panel voyage-card voyage-card-level"><VoyageLevelPicker value={p.level} onChange={p.onLevel}/></section>
     <section className="bt-panel voyage-card voyage-card-bans"><VoyageBanPicker bans={p.bans} pool={p.pool} cap={voyageBanCap(p.level)} onChange={p.onBans}/></section>
     <section className="bt-panel voyage-card voyage-challenges"><div className="voyage-section-heading"><h2><Swords size={18}/>挑戰條件</h2><span>可複選</span></div>
      <div className="voyage-challenge-grid">{DIFFICULTY_MODIFIERS.map(m=>{const on=p.modifiers.includes(m.id);return <button key={m.id} className="voyage-option" data-modifier={m.id} aria-pressed={on} onClick={()=>p.onModifier(m.id)}><span><b>{m.name}</b><small>{m.description}</small></span><span className="voyage-bonus">+{Math.round(m.scoreMult*100)}%{on&&<Check size={14}/>}</span></button>;})}</div></section>
    </div>
    <aside className="bt-panel voyage-departure"><div className="voyage-eyebrow">DEPARTURE</div><h2>本次航程</h2>
     <VoyageSummary equip={current?.name??'未選擇'} start={voyageStart(p.level,p.diamonds)} level={p.level} modifiers={p.modifiers.length} multiplier={Number(p.multiplier)*voyageLevelInfo(p.level).exp} bans={p.bans.length}/>
     <button className="voyage-primary" data-testid="voyage-setup-next" onClick={()=>p.onView('team')}>下一步：初始隊伍<ArrowRight size={18}/></button>
     <button className="bt-btn voyage-prev" onClick={()=>p.onView('gear')}><ArrowLeft size={16}/>上一步：裝備</button>
    </aside>
   </div>:<div className="voyage-setup-grid">
    <div className="voyage-setup-main voyage-setup-single"><section className="bt-panel voyage-card"><VoyageStartTeam pool={p.pool} bans={p.bans} value={p.startTeam} onChange={p.onStartTeam}/></section></div>
    <aside className="bt-panel voyage-departure"><div className="voyage-eyebrow">DEPARTURE</div><h2>本次航程</h2>
     <VoyageSummary equip={current?.name??'未選擇'} start={voyageStart(p.level,p.diamonds)} level={p.level} modifiers={p.modifiers.length} multiplier={Number(p.multiplier)*voyageLevelInfo(p.level).exp} bans={p.bans.length}/>
     {(()=>{const issues=startTeamIssues(p.startTeam.map(id=>p.pool.find(e=>elfBaseId(e)===id)).filter(Boolean) as Elf[]);return <>{issues.length>0&&<p role="status" className="voyage-warn">{issues.join('・')}</p>}
     <button className="voyage-primary" data-testid="voyage-launch-start" onClick={p.onStart} disabled={p.corrupt||issues.length>0}>發射啟航<ArrowRight size={18}/></button></>;})()}
     <button className="bt-btn voyage-prev" onClick={()=>p.onView('setup')}><ArrowLeft size={16}/>上一步：航道</button>
    </aside>
   </div>}
  </div>
  {dialog&&<div className="voyage-dialog-backdrop"><section className="bt-panel voyage-dialog" role={dialog==='abandon'?'alertdialog':'dialog'} aria-modal="true" aria-label={dialog==='abandon'?'放棄探索確認':'遠航玩法說明'}><div className="voyage-section-heading"><h2>{dialog==='abandon'?'放棄這段航程？':'遠航玩法'}</h2><button aria-label="關閉" className="bt-btn" onClick={()=>setDialog(null)}><X size={18}/></button></div>{dialog==='abandon'?<><p>本局隊伍、資源及進度會被清除。</p><div className="voyage-dialog-actions"><button autoFocus className="bt-btn" onClick={()=>setDialog(null)}>返回繼續探索</button><button className="bt-btn text-rose-300" onClick={()=>{setDialog(null);p.onAbandon();}}>確認重新開始</button></div></>:<><p>可點選同層任一節點前進或後退。依地圖直線距離，每 20% 圖寬消耗 1 點燃料，向上取整；沿途不觸發事件，只處理目的地。補給站能補滿燃料與隊伍狀態；燃料耗盡時先尋找可用補給。</p><p>利用鑽石與招募令補充隊伍，用賽爾豆購買物資。已完成的戰鬥與事件不會重複發獎，商店、銀行及補給站可再次使用。</p><p>擊敗各層首領前往下一星區；隊伍全滅或擊敗最後首領時結束本局。可隨時暫離並保留進度。</p></>}</section></div>}
 </div>;
}
