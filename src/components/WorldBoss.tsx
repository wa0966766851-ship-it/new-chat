import React,{useEffect,useState} from 'react';
import {createPortal} from 'react-dom';
import {Orbit, X, Bot, User, Shield, Swords} from 'lucide-react';
import type {Elf} from '../types';
import {battleLevelLabel,maskElfIdentity,hiddenFromViewer} from '../battle/viewerPerspective';
import {ElfAvatar} from './SeerImages';
import {bossOptions,teamOptions,createRaidAI} from '../battle/ai/worldBossAI';
import {AI_SETTINGS_EVENT,AI_SETTINGS_KEY,readAISettings} from '../battle/ai/settings';
import {useAIName} from './AIIdentity';
import {needsCommand,needsReplacement,spectate} from '../battle/raidRules';
// 戰鬥引擎在開打時才載入：編成頁不必先下載整套引擎。
const raidEngine=()=>import('../battle/raidEngine');
import {active,autopilot,grade,forecast,nextStage,seats,startRaid,valid,
  type Seat,type Orders,type Order,type RaidMode,type Raid} from '../battle/worldBoss';
import {seals,groups,keys,risk,weight,describe,ceiling,preset,value,type Pacts} from '../battle/eclipse';
import {WorldBossBattle} from './battle/WorldBossBattle';
import {useRaidPlayback} from './battle/WorldBossStage';
import {useAnimationSpeed} from './battle/AnimationSpeedControl';
import {readLastUsedRecord} from '../shell/lastTeam';
import {prepareSavedBattleRoster} from '../data/prepareSavedBattleRoster';
import {readAnnualBonus} from '../battle/annualBonusPreference';
import type {RaidCue} from '../battle/worldBoss';
import './worldBoss.css';

type Props={elves:Elf[];p1:Elf[];p2:Elf[];onClose:()=>void};
const empty=():Orders=>[null,null];
const labels=['P1','P2'];
const recordKey=(mode:RaidMode)=>'seer_collapse_best_v1_'+mode;
function bestOf(mode:RaidMode){
  try{
    const saved=Number(localStorage.getItem(recordKey(mode)));
    return Number.isInteger(saved)&&saved>=0&&saved<=ceiling?saved:0;
  }catch{return 0;}
}
const Core=React.memo(function Core(){
  return <svg className="wb-core" viewBox="-160 -108 320 216" aria-hidden="true">
    <defs>
      <radialGradient id="wb-sun"><stop stopColor="#fffbd9"/><stop offset=".24" stopColor="#ffd36b"/><stop offset=".52" stopColor="#ff6039"/><stop offset="1" stopColor="#350e21"/></radialGradient>
      <linearGradient id="wb-metal" x2=".7" y2="1"><stop stopColor="#fff6ca"/><stop offset=".22" stopColor="#d48855"/><stop offset=".45" stopColor="#421826"/><stop offset=".85" stopColor="#110f24"/><stop offset="1" stopColor="#f58340"/></linearGradient>
    </defs>
    <g fill="none" stroke="#df9058"><circle r="94" strokeDasharray="1 5"/><circle r="82" strokeDasharray="45 7"/><ellipse rx="151" ry="39" transform="rotate(-15)"/></g>
    {[0,60,120,180,240,300].map(a=><g key={a} transform={'rotate('+a+')'}><path fill="url(#wb-metal)" stroke="#ffac68" d="M0 -106 L19 -57 6 -40 -19 -54Z"/><path fill="#ffdb98" d="M0 -90 L5 -62 0 -54 -3 -61Z"/></g>)}
    <circle r="52" fill="url(#wb-sun)" stroke="#ffbc68" strokeWidth="2"/>
    <path d="M-53 0 Q0 -58 53 0 Q0 58 -53 0Z" fill="#160f20" stroke="#ffc177" strokeWidth="2"/>
    <path d="M0 -30 L13 0 0 30 -13 0Z" fill="#fff6b3"/>
  </svg>;
});
function seed(team:Elf[],pool:Elf[],offset:number){
  const side=offset?'p2':'p1';
  let preferred=team;
  if(!preferred.length){
    const saved=readLastUsedRecord(side);
    if(saved?.team.length)try{preferred=prepareSavedBattleRoster(saved.team,pool,readAnnualBonus(side),side);}catch{/* 名冊已變更，使用目前可用者 */}
  }
  const ids=new Set(preferred.map(e=>e.id));
  const roster=[...preferred,...[...pool.slice(offset),...pool.slice(0,offset)].filter(e=>!ids.has(e.id))];
  return Array.from({length:6},(_,i)=>roster[i%roster.length]);
}
export default function WorldBoss({elves,p1,p2,onClose}:Props){
  const [teams,setTeams]=useState<[Elf[],Elf[]]>(()=>[seed(p1,elves,0),seed(p2,elves,6)]);
  const [auto,setAuto]=useState([false,true]);
  const viewport=React.useRef<HTMLDivElement>(null);
  const [records,setRecords]=useState(()=>({hunt:bestOf('hunt'),endless:bestOf('endless')}));
  const [mode,setMode]=useState<RaidMode>('hunt');
  const [page,setPage]=useState(0);
  const [pacts,setPacts]=useState<Pacts>({});
  const [raid,setRaid]=useState<Raid>();
  const [orders,setOrders]=useState<Orders>(empty);
  const [pause,setPause]=useState(false);
  const [quit,setQuit]=useState(false);
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState('');
  async function begin(base:Raid){
    setLoading(true);setError('');
    try{setRaid(await (await raidEngine()).openRaid(base));setOrders(empty());}
    catch(e){setError(String(e));}
    finally{setLoading(false);}
  }
  const [picker,setPicker]=useState<[Seat,number]|'boss'>();
  const [leader,setLeader]=useState<Elf>();
  const [factors,setFactors]=useState(false);
  const [search,setSearch]=useState('');
  const [hidden,setHidden]=useState(()=>document.hidden);
  useEffect(()=>{
    const onChange=()=>setHidden(document.hidden);
    document.addEventListener('visibilitychange',onChange);
    return ()=>document.removeEventListener('visibilitychange',onChange);
  },[]);
  const preview=React.useMemo(()=>{
    if(!elves.length)return;
    const visible=(e:Elf)=>maskElfIdentity(e,'p2','PVP');
    return startRaid([teams[0].map(visible),teams[1].map(visible)],mode,pacts,leader&&visible(leader));
  },[teams,mode,pacts,elves.length,leader]);
  const playback=useRaidPlayback(pause||quit||hidden,setRaid);
  const speed=useAnimationSpeed();
  const r=playback.frame?.view??raid??preview;
  useEffect(()=>{
    if(viewport.current)viewport.current.scrollTop=0;
  },[!!raid,raid?.stage]);
  useEffect(()=>{
    if(!raid||(!raid.result&&!raid.between))return;
    const {earned}=grade(raid);
    if(earned<=records[raid.mode])return;
    const best=Math.max(earned,bestOf(raid.mode));
    try{localStorage.setItem(recordKey(raid.mode),String(best));}catch{/* 本次仍顯示紀錄 */}
    setRecords(prev=>({...prev,[raid.mode]:best}));
  },[raid,records]);
  const [settings,setSettings]=useState(readAISettings);
  const aiLabel=useAIName();
  const [ai]=useState(()=>createRaidAI());
  const [source,setSource]=useState('');
  useEffect(()=>{
    const refresh=(event:Event)=>{
      if(event.type==='storage' && (event as StorageEvent).key!==AI_SETTINGS_KEY)return;
      setSettings(readAISettings());
    };
    window.addEventListener(AI_SETTINGS_EVENT,refresh);
    window.addEventListener('storage',refresh);
    return ()=>{window.removeEventListener(AI_SETTINGS_EVENT,refresh);window.removeEventListener('storage',refresh);};
  },[]);
  const stopped=loading||!!error||pause||quit||hidden||playback.busy;
  const locked=stopped||!!raid&&!raid.intent;
  const playing=!!raid&&!raid.result&&!raid.between;
  const pending=!!raid&&seats.some(i=>needsCommand(raid,i)&&!auto[i]&&!orders[i]);
  useEffect(()=>{
    if(!raid||stopped||!playing||raid.intent)return;
    if(needsReplacement(raid)){setRaid({...raid,intent:{slot:0,target:0}});return;}
    const job=new AbortController();
    const run=async()=>{
      try{
        const choice=await ai(raid,'boss',bossOptions(raid,settings),settings,job.signal);
        if(job.signal.aborted)return;
        setSource('首領 · '+choice.source);
        setRaid({...raid,intent:choice.action});
      }catch{
        if(!job.signal.aborted){
          setSource('首領 · 備援');
          setRaid({...raid,intent:{slot:0,target:active(raid,0).hp?0:1}});
        }
      }
    };
    void run();
    return ()=>job.abort();
  },[raid,stopped,playing,ai,settings]);
  useEffect(()=>{
    if(!raid||locked||!playing||pending)return;
    const job=new AbortController();
    const timer=setTimeout(async()=>{
      let planned=orders,reason='手動';
      if(needsReplacement(raid)){
        planned=seats.map(i=>auto[i]&&needsCommand(raid,i)?autopilot(raid,i):orders[i]) as Orders;
      }else if(seats.some(i=>auto[i]&&needsCommand(raid,i))){
        try{
          if(settings.modelEnabled)setSource('小隊決策中');
          const choice=await ai(raid,'team',teamOptions(raid,auto,orders,settings),settings,job.signal);
          planned=choice.action;reason=choice.source;
        }catch{
          planned=seats.map(i=>auto[i]?autopilot(raid,i):orders[i]) as Orders;
          reason='備援';
        }
      }
      if(job.signal.aborted)return;
      const cues:RaidCue[]=[];
      let next:Raid;
      try{next=await (await raidEngine()).resolveNative(raid,planned,cues);}
      catch(e){if(!job.signal.aborted){setError(String(e));setOrders(empty());}return;}
      if(job.signal.aborted)return;
      if(next!==raid)next.log[0]+=' · '+source+' · 小隊 '+reason;
      if(next!==raid)playback.queue({start:raid,end:next,cues});
      setOrders(empty());
    },auto.every(Boolean)?Math.max(300,1150/speed):360);
    return ()=>{clearTimeout(timer);job.abort();};
  },[raid,auto,orders,locked,playing,pending,ai,settings,speed]);
  if(!r)return null;
  const boss=forecast(r);
  function choose(i:Seat,a:Order|null){
    if(!raid||locked||auto[i]||!playing||(a&&!valid(raid,i,a)))return;
    setOrders(old=>{const next:Orders=[old[0],old[1]];next[i]=a;return next;});
  }
  function toggle(i:Seat){
    setAuto(old=>old.map((v,j)=>i===j?!v:v));
    setOrders(old=>{const next:Orders=[old[0],old[1]];next[i]=null;return next;});
  }
  function panel(i:Seat){
    const s=r!.sides[i],u=active(r!,i);
    return <section className="wb-wing" key={i} data-seat={i}>
      <div className="wb-row"><b>{labels[i]}　出擊小隊</b>
        <button aria-label={labels[i]+' '+aiLabel+' 接管'} aria-pressed={auto[i]} onClick={()=>toggle(i)}>
          {auto[i]?<Bot/>:<User/>}{auto[i]?aiLabel+' 接管':'手動'}</button></div>
      <div className="wb-hero"><ElfAvatar elf={u.elf} kind="body" battleSide="p1" className="w-full h-full object-contain"/></div>
      <strong>{battleLevelLabel(u.level,hiddenFromViewer(u.elf,undefined,'PVP'))}　{u.elf.name}</strong>
      <div className="wb-life"><i style={{width:100*u.hp/u.max+'%'}}/></div>
      <small>{u.hp} / {u.max} HP</small>
      <div className="wb-team">{s.units.map((v,j)=><button key={j} title={v.elf.name} aria-pressed={j===s.active}
        onClick={()=>{setSearch('');setPicker([i,j]);}}>
        <ElfAvatar elf={v.elf} className="w-10 h-10 object-contain"/><small>{(j?j+1+' · ':'首發 · ')+v.elf.name}</small></button>)}</div>
      <small>點頭像換編成 · 每隊六隻</small>
    </section>;
  }
  const advance=()=>{
    if(!raid||loading||!raid.between)return;
    const fresh=startRaid(teams,mode,pacts,leader);
    const sides=fresh.sides.map((s,i)=>({...s,retired:raid.sides[i].retired,total:raid.sides[i].total}));
    void begin({...nextStage(raid),leader,sides});
  };
  const reset=()=>{setLeader(undefined);setRaid(undefined);setOrders(empty());setPause(false);setQuit(false);};
  if(raid)return createPortal(<WorldBossBattle raid={r} auto={auto} orders={orders} locked={locked} paused={pause}
    source={source} playback={playback} core={r.leader?<ElfAvatar elf={r.leader} battleSide="p2" kind="body" className="w-full h-full object-contain"/>:<Core/>}
    toggle={toggle} choose={choose} pause={()=>setPause(v=>!v)} next={advance}
    error={error} dismiss={()=>setError('')} watch={i=>{setRaid(spectate(raid,i));setOrders(old=>i===0?[null,old[1]]:[old[0],null]);setQuit(false);}} reset={reset}
    close={()=>raid.result?onClose():setQuit(true)} confirm={quit} leave={onClose} cancel={()=>setQuit(false)}/>,document.body);
  return createPortal(<div ref={viewport} className="wb" role="dialog" aria-modal="true" aria-label="世界首領">
    <div className="wb-wrap">
      <header className="wb-row"><strong><Orbit/> 世界首領　<small>WORLD BOSS</small></strong>
        <button aria-label="離開世界首領" onClick={onClose}><X/></button></header>
      <div className="wb-grid">
        {panel(0)}
        <main>
          <small>{battleLevelLabel(120,hiddenFromViewer(r.leader,undefined,'PVP'))}　/　{mode==='hunt'?'第 '+r.stage+' 輪 · 共 12 輪':'無盡核心 · 階段 '+r.stage}　/　坍縮級 {risk(pacts)}／{ceiling}</small>
          <h1>{r.leader?.name||'蝕日之眼'}</h1><small>本機最高 {records[mode]} 分</small>
          <div className="wb-life wb-boss"><i style={{width:100*r.hp/r.max+'%'}}/></div>
          <b>{r.hp.toLocaleString()} / {r.max.toLocaleString()} HP</b>
          {r.leader?<div className="wb-core wb-custom"><ElfAvatar elf={r.leader} kind="body" className="w-full h-full object-contain"/></div>:<Core/>}
          <div className="wb-choose">
            <button onClick={()=>{setSearch('');setPicker('boss');}}>替換首領</button>
            {leader&&<button onClick={()=>setLeader(undefined)}>恢復預設</button>}
          </div>
          {r.leader&&<details><summary>首領招式 · {r.moves.length?'AI 選招':'沿用蝕日之眼'}</summary>
            <p>保留首領體力與鎖定規則。替換後由 AI 從首領技能選招，套用原版魂印與技能效果。</p>
            {r.moves.map((m,i)=><p key={i}>{i+1} · {m.name}　傷害 {m.multiplier}% {m.restore?' · 回復 5%':''}</p>)}
          </details>}
          <div className="wb-tabs">
            <button aria-pressed={mode==='hunt'} onClick={()=>setMode('hunt')}>十二輪討伐</button>
            <button aria-pressed={mode==='endless'} onClick={()=>setMode('endless')}>累積傷害</button>
          </div>
          <p>{mode==='hunt'?'每輪限 '+r.limit+' 回合，擊破後全隊回滿。逐輪強化，第 4、8、12 輪升級招式。':'限 '+r.limit+' 回合。核心每次重生後傷害提高 15%，挑戰總輸出。'}</p>
          <div className="wb-row"><strong>坍縮因子　{risk(pacts)} / {ceiling}</strong>
            <button onClick={()=>setPacts({})}>重置</button></div>
          <div className="wb-tabs">
            <button onClick={()=>setPacts({level:1,wrath:1,echo:1,haste:1,meteor:1})}>初蝕</button>
            <button onClick={()=>setPacts({level:2,wrath:2,regen:1,echo:3,revive:2,seal:1,guard:2,drain:2,meteor:1})}>深淵</button>
            <button onClick={()=>setPacts(preset(1))}>全域 I</button>
            <button onClick={()=>setPacts(preset(3))}>極限 920</button>
          </div>
          <p aria-live="polite">預估首擊 {boss.name} −{boss.damage+value(pacts,'pierce')} · {boss.targets.length===2?'雙隊':'單隊'} · 上限 {r.limit} 回合</p>
          <button className="wb-config" onClick={()=>setFactors(true)}>自選坍縮因子 · 已啟用 {keys.filter(k=>pacts[k]).length} / 32</button>
          <p>可改變首領技能、我方等級、招式冷卻與回合限制。每項只選一級。</p>
          {factors&&<div className="wb-mask"><section className="wb-factors">
          <div className="wb-row"><strong>坍縮因子　<small>FACTOR MATRIX</small></strong><strong>坍縮級 {risk(pacts)}／{ceiling}</strong><button onClick={()=>setFactors(false)}>完成設定</button></div>
          <p>同列擇一，跨列疊加 · 首領 {r.max} HP · 預估首擊 {boss.damage+value(pacts,'pierce')} · 我方 {active(r,0).level} 級 · 上限 {r.limit} 回合</p>
          <div className="wb-tabs">{groups.map((name,j)=><button key={name} aria-pressed={page===j} onClick={()=>setPage(j)}>
            {name} +{keys.slice(j*8,j*8+8).reduce((n,k)=>n+weight(k,pacts[k]??0),0)}</button>)}</div>
          <div className="wb-matrix"><div className="wb-table">{keys.slice(page*8,page*8+8).map(k=><section key={k} className="wb-factor">
            <button aria-label={seals[k][0]+' 0 級'} aria-pressed={!pacts[k]} onClick={()=>setPacts(prev=>({...prev,[k]:0}))}>
              <strong>{seals[k][0]}</strong><small>{pacts[k]?'點此關閉':'未啟用'}</small>
            </button>
            {([1,2,3] as const).map(n=><button key={n} aria-label={seals[k][0]+' '+n+' 級'}
              aria-pressed={pacts[k]===n} onClick={()=>setPacts(prev=>({...prev,[k]:prev[k]===n?0:n}))}>
              <strong>{['','Ⅰ','Ⅱ','Ⅲ'][n]}　+{weight(k,n)}</strong><small>{describe(k,n)}</small></button>)}
          </section>)}</div>
          <aside><small>已啟用　{keys.filter(k=>pacts[k]).length} / 32</small>
            <h2>{mode==='hunt'?'十二輪討伐':'累積傷害'}</h2>
            <p>{mode==='hunt'?'每擊破一輪獲得總分的 1/12，結算捨去小數。':'時限內擊破核心，並存活至最後一回合。'}</p>
            <div className="wb-picked">{keys.filter(k=>pacts[k]).map(k=><button key={k} onClick={()=>setPacts(prev=>({...prev,[k]:0}))} title="點擊移除">
              {seals[k][0]} +{weight(k,pacts[k]!)}　×<small>{describe(k,pacts[k]!)}</small></button>)}
              {!risk(pacts)&&<p>尚未啟用。可從任一類別開始，同列只保留一個等級。</p>}</div>
            <button onClick={()=>setPacts({})}>清除全部</button>
          </aside></div></section></div>}
          <button className="wb-go wb-start" disabled={loading} onClick={()=>void begin(startRaid(teams,mode,pacts,leader))}><Swords/>{loading?'準備中…':'開始共鬥'}</button>
          {error&&<p role="alert">{error}</p>}
          {risk(pacts)>0&&<details><summary>已選因子 · {keys.filter(k=>pacts[k]).length} 項</summary>
            {keys.filter(k=>pacts[k]).map(k=><p key={k}>{seals[k][0]} +{weight(k,pacts[k]!)}　{describe(k,pacts[k]!)}</p>)}</details>}
          <small>{settings.modelEnabled?aiLabel+' · 戰略模型已啟用':aiLabel+' · 本機戰術'}</small>
          <details><summary><Shield/> 共鬥規則與操作</summary>
            <p>P1、P2 依序在左側選招，兩隊都決定後一起結算。右側 P3 首領依預告反擊。切換佔一次行動，陣亡時另選補位，補位不耗行動。兩席都可手動或交給 AI。每項只取目前一級，跨項累加。十二輪討伐按已擊破輪數占比計分並捨去小數。累積傷害須撐到最後且至少擊破一次核心才獲得所選坍縮級分數。</p>
            <p>兩隊共同攻擊 P3，首領體力共用。兩隊依序與同一首領交手，首領保留異常與印記。己方效果限本隊。若首領已被擊破，後一隊保留 PP。技能消耗原版 PP 或充能。單隊撤退後可觀戰，另一隊繼續挑戰。</p>
            <p>預告傷害僅供參考，實際依屬性克制、速度與技能效果結算。</p>
            <p>第四輪起開場全體攻擊，第八輪起每兩回合全體攻擊，第十二輪每三回合改用高威力招式。新一輪回滿體力與 PP，已撤退的隊伍維持觀戰。</p>
          </details>
        </main>
        {panel(1)}
      </div>
      {picker&&<div className="wb-mask"><section><div className="wb-row"><b>{picker==='boss'?'替換首領':labels[picker[0]]} · 選擇精靈</b><button onClick={()=>setPicker(undefined)}>取消</button></div>
        <input aria-label="搜尋精靈" placeholder="搜尋名稱" value={search} onChange={e=>setSearch(e.target.value)}/>
        {picker==='boss'&&<button onClick={()=>{setLeader(undefined);setPicker(undefined);}}>蝕日之眼 · 預設</button>}
        {!elves.some(e=>maskElfIdentity(e,'p2','PVP').name.includes(search.trim()))&&<p>找不到符合的精靈</p>}
        <div className="wb-actions">{elves.filter(e=>maskElfIdentity(e,'p2','PVP').name.includes(search.trim())).map((e,k)=><button key={k} onClick={()=>{
          if(picker==='boss'){setLeader(e);setPicker(undefined);return;}
          const next:[Elf[],Elf[]]=[[...teams[0]],[...teams[1]]];next[picker[0]][picker[1]]=e;setTeams(next);setPicker(undefined);
        }}>{maskElfIdentity(e,'p2','PVP').name}</button>)}</div></section></div>}
    </div>
  </div>,document.body);
}
