import React,{useState} from 'react';
import {Bot,User,Pause,Play,SkipForward,ScrollText,X} from 'lucide-react';
import {ElfAvatar,SkillTypeIcon} from '../SeerImages';
import {FifthMedallion,readBattleGameSkin,typeAccent} from './gameHud';
import {WorldBossStage,type useRaidPlayback} from './WorldBossStage';
import {BATTLE_ITEMS,getMaxPp} from '../../utils/battleHelpers';
import {needsCommand,participating} from '../../battle/raidRules';
import {itemRestrictions,switchRestrictions,restrictionText,switchTargetRestriction} from '../../battle/actionRestrictions';
import {active,forecast,grade,hitPower,guardRate,seats,valid,type Raid,type Seat,type Order,type Orders} from '../../battle/worldBoss';
import {keys,risk,describe,seals,weight,value} from '../../battle/eclipse';
import {battleLevelLabel,hiddenFromViewer} from '../../battle/viewerPerspective';
import {readAnimationSettings,writeAnimationSettings} from '../../battle/animationSettings';
import {useAnimationSpeed} from './AnimationSpeedControl';
import {localControlSide,nextLocalPhase} from '../../battle/localControl';
import {StatusIconTray,statusIconChips,type StatusIconChip} from './StatusIconTray';
import './worldBossBattle.css';
import {useAIName} from '../AIIdentity';

interface Props{
  watch:(i:Seat)=>void;error:string;dismiss:()=>void;
  raid:Raid;auto:boolean[];orders:Orders;locked:boolean;paused:boolean;source:string;
  playback:ReturnType<typeof useRaidPlayback>;core:React.ReactNode;
  toggle:(i:Seat)=>void;choose:(i:Seat,a:Order|null)=>void;pause:()=>void;
  close:()=>void;next:()=>void;reset:()=>void;confirm:boolean;cancel:()=>void;leave:()=>void;
}
const seatName=(i:Seat)=>'P'+(i+1);
export function WorldBossBattle(p:Props){
  const {raid:r,auto,orders,playback,locked}=p;
  const [skin]=useState(readBattleGameSkin);
  const [tab,setTab]=useState<'skills'|'roster'|'items'>('skills');
  const [sheet,open]=useState<'log'|'rules'>();
  const [retiring,retire]=useState<Seat>(0);
  const [hint,explain]=useState('');
  const speed=useAnimationSpeed();
  const ai=useAIName();
  const boss=forecast(r);
  const ended=r.between||!!r.result;
  const pending=seats.filter(i=>!auto[i]&&!orders[i]&&needsCommand(r,i));
  const phase=playback.busy||ended?'resolving':nextLocalPhase(pending.includes(0),pending.includes(1));
  const inputSeat=localControlSide('PVP',phase)==='p2'?1:0;
  const cue=playback.frame?.cue;
  const seat:Seat=cue&&'seat' in cue?cue.seat:cue?.kind==='boss'?cue.targets[0]??0:
    phase!=='resolving'?inputSeat:active(r,0).hp?0:1;
  const other=seat===0?1:0;
  const unit=active(r,seat);
  const side=r.sides[seat],forced=side.forced;
  const blocked=locked||auto[seat]||!needsCommand(r,seat)||!!orders[seat];
  const state=side.state;
  const items=side.choices.filter(a=>a.kind==='item');
  const tabNow=forced?'roster':tab;
  const requestExit=()=>{retire(seat);p.close();};
  // 狀態圖標：各隊在場精靈讀自己的鎖步狀態；首領狀態各隊同步（bindBoss），取任一隊即可。
  const inspect=(chip:StatusIconChip)=>explain(chip.name+(chip.desc?'：'+chip.desc.split('\n')[0]:''));
  const laneChips=(i:Seat)=>{const st=r.sides[i].state;return st&&!r.sides[i].retired?statusIconChips(st.p1,{marks:st.p1Marks,timers:st.p1Timers,registry:st.p1RegistryState}):[];};
  const bossState=r.sides.find(x=>x.state&&!x.retired)?.state;
  const bossChips=bossState?statusIconChips(bossState.p2,{marks:bossState.p2Marks,timers:bossState.p2Timers,registry:bossState.p2RegistryState}):[];
  function submit(order:Order){
    if(blocked||!valid(r,seat,order))return;
    explain('');p.choose(seat,order);setTab('skills');
  }
  const hud=(i:Seat)=>{
    const u=active(r,i),side=seatName(i);
    const marked=!ended&&!r.sides[i].forced&&r.intent&&boss.targets.includes(i);
    return <section className="btg-hud rb-hud" key={i} data-seat={i} data-current={seat===i} data-marked={!!marked}>
      <div className="btg-avatar"><ElfAvatar elf={u.elf} className="w-full h-full object-cover"/></div>
      <div className="rb-unit"><div className="rb-line"><b>{side}　{u.elf.name}</b><small>{battleLevelLabel(u.level,hiddenFromViewer(u.elf,undefined,'PVP'))}</small></div>
        <div className="rb-meter"><i style={{width:100*u.hp/u.max+'%'}}/></div>
        <div className="rb-line"><small>{u.hp} / {u.max}</small><b>{marked?'◎ 鎖定':r.sides[i].forced?'待補位':!u.hp?'全滅':orders[i]?'已選擇':'輸出 '+r.sides[i].total}</b></div>
        <div className="rb-line"><div className="rb-bench">{r.sides[i].units.map((v,j)=><button key={j} title={v.elf.name+' · '+v.hp+' HP'} data-active={j===r.sides[i].active}
          disabled={!v.hp||!!orders[i]||auto[i]||locked||ended} onClick={()=>{setTab('roster');}}>
          <ElfAvatar elf={v.elf} className="w-full h-full object-cover"/></button>)}</div>
          <button className="rb-tool" aria-label={side+' '+ai+' 接管'} aria-pressed={auto[i]} onClick={()=>{p.toggle(i);setTab('skills');}}>
            {auto[i]?<Bot/>:<User/>}{auto[i]?ai:'手動'}</button></div>
        <StatusIconTray chips={laneChips(i)} onInspect={inspect} size="sm"/></div>
    </section>;
  };
  const move=(m:typeof unit.moves[number],i:number)=>{
    const skill=unit.elf.skills[i],a:Order={kind:'skill',slot:i};
    const reason=m.block;
    const hidden=hiddenFromViewer(unit.elf,undefined,'PVP');
    const info=hidden?'未知':skill.category==='屬性'?'屬性':skill.category+' · 威力 '+skill.power;
    const max=getMaxPp(skill,unit.elf);
    const cd=hidden?'':skill.charge!==undefined?'充能 '+skill.charge:'PP '+skill.pp+' / '+max;
    if(skill.isFifthSkill&&!hiddenFromViewer(unit.elf,undefined,'PVP'))return <FifthMedallion name={m.name} type={skill.type}
      ppText={cd} powerText={reason||info} title={reason||skill.description||info} ppFrac={max?skill.pp/max:0} disabled={!!reason||blocked} reason={reason} onClick={()=>submit(a)}/>;
    return <button type="button" key={i} className="btg-skill" data-idx={String(i+1).padStart(2,'0')} style={{'--type-c':typeAccent(skill.type)} as React.CSSProperties}
      aria-disabled={!!reason||blocked} data-disabled={!!reason||blocked} title={reason||skill.description||info} onClick={()=>reason?explain(reason):submit(a)}>
      {!hiddenFromViewer(unit.elf,undefined,'PVP')&&<SkillTypeIcon skill={skill} size={32}/>}
      <span><b>{m.name}</b><small>{reason||info} · {cd}</small></span></button>;
  };
  const fifth=unit.moves.findIndex((_,i)=>unit.elf.skills[i].isFifthSkill&&!hiddenFromViewer(unit.elf,undefined,'PVP'));
  return <div className="rb" data-world-boss-battle data-phase={phase} data-act-side={seatName(seat).toLowerCase()} data-layout="game" data-gskin={skin} role="dialog" aria-modal="true" aria-label="世界首領對戰">
    <header className="rb-head">{hud(seat)}
      <section className="rb-turn">
        <small>{r.mode==='hunt'?'討伐 '+r.stage+' / 12':'核心 '+r.stage}　·　回合 {r.round} / {r.limit}</small>
        <strong aria-live="polite">{ended?'結算':p.paused?'暫停':phase==='resolving'?'回合演出':seatName(seat)+(forced?' 選擇補位':' 選擇指令')}</strong>
        <button className="rb-tool" disabled={r.sides[other].retired} aria-label={seatName(other)+' '+ai+' 接管'} aria-pressed={auto[other]} onClick={()=>{p.toggle(other);setTab('skills');}}>
          {auto[other]?<Bot/>:<User/>}{seatName(other)} · {r.sides[other].retired?'觀戰':r.sides[other].forced?'待補位':!active(r,other).hp?'全滅':auto[other]?ai:orders[other]?'已選擇':'手動'}</button>
      </section>
      <section className="rb-core" data-seat="p3">
        <small>P3 · 世界首領</small>
        <h1>{r.leader?.name||'蝕日之眼'} <small>{battleLevelLabel(120,hiddenFromViewer(r.leader,undefined,'PVP'))}</small></h1>
        <div className="rb-meter"><i style={{width:100*r.hp/r.max+'%'}}/></div>
        <b>{r.hp.toLocaleString()} / {r.max.toLocaleString()} HP</b>
        <StatusIconTray chips={bossChips} onInspect={inspect} size="sm" align="end"/>
        <div role="status" className="wb-intent">{r.result||(r.between?'本輪擊破':p.paused?'戰鬥暫停':playback.busy?'演出中':forced?'等待陣亡補位':!r.intent?'首領選招中…':
          'T '+r.round+' / '+r.limit+'　'+boss.name+' → '+boss.targets.map(seatName).join(' + ')+(r.leader?'':'　預估 −'+(boss.damage+value(r.pacts,'pierce'))+' HP'))}</div>
      </section>
    </header>
    <WorldBossStage seat={seat} raid={r} frame={playback.frame}>{p.core}</WorldBossStage>
    <nav className="rb-line rb-bar">
      <div>{seats.map(i=><button key={i} className="rb-tool" aria-pressed={seat===i} disabled={!!auto[i]||!needsCommand(r,i)||playback.busy||ended||(!orders[i]&&seat!==i)}
        onClick={()=>{setTab('skills');if(orders[i])p.choose(i,null);}}>{seatName(i)} · {r.sides[i].retired?'觀戰':auto[i]?ai:orders[i]?'取消指令':'選招'}</button>)}</div>
      <div>
        {!ended&&!blocked&&!forced&&<>
          <button className="rb-tool" onClick={()=>submit({kind:'pass'})}>空過</button>
          <button className="rb-tool" onClick={()=>submit({kind:'guard'})}>防禦 −{guardRate(r.pacts)}%</button>
        </>}
        <button className="rb-tool" onClick={()=>open('rules')}>坍縮級 {risk(r.pacts)}</button>
        <button className="rb-tool" onClick={()=>open('log')}><ScrollText/>戰報</button>
        <button className="rb-tool" title={p.paused?'繼續':'暫停'} aria-label={p.paused?'繼續':'暫停'} onClick={p.pause}>{p.paused?<Play/>:<Pause/>}</button>
        <button className="rb-tool" aria-label="切換播放速度" onClick={()=>writeAnimationSettings({...readAnimationSettings(),speed:[1,2,5,10].find(n=>n>speed)??1})}>×{speed}</button>
        <button className="rb-tool" title="跳過演出" aria-label="跳過演出" disabled={!playback.busy||p.paused} onClick={playback.skip}><SkipForward/></button>
        <button className="rb-tool" aria-label="離開世界首領" onClick={requestExit}><X/></button></div>
    </nav>
    <footer key={seat+"-"+r.round} className="btg-dock rb-dock">
      {ended?<div className="rb-summary"><strong>{r.result||'第 '+r.stage+' 輪擊破'}</strong>
        <p>雙隊輸出 {r.sides[0].total+r.sides[1].total}　·　已擊破 {grade(r).cleared}　·　實得 {grade(r).earned} 分</p>
        <button className="btg-cmd" disabled={!!p.error} onClick={r.between?p.next:p.reset}>{r.between?'整備並進入第 '+(r.stage+1)+' 輪':'返回編成'}</button></div>:
        <>{!pending.length||playback.busy?<div className="rb-summary"><strong>{playback.busy?'回合演出中':p.source||'等待雙隊行動'}</strong>
          <p>{r.log[0]||'可從上方隊伍面板隨時接手操作'}</p></div>:
          tabNow==='items'?<div className="rb-cards rb-items">
            {state&&itemRestrictions(state,'p1').backlash&&<b>藥劑反噬中</b>}
            {!items.length&&<p>{state&&itemRestrictions(state,'p1').list.map(restrictionText).join('、')||'目前無可用道具'}</p>}
            {items.map((a,j)=>{
              const item=BATTLE_ITEMS.find(x=>x.id===a.id)!;
              const target=a.picked?.side==='p2'?'P3':a.picked&&side.units.find(u=>u.elf.battleId===a.picked?.battleId)?.elf.name;
              return <button key={j} className="btg-skill" title={item.description} onClick={()=>submit(a)}>{item.name}{target?' → '+target:''}</button>;
            })}</div>:
          tabNow==='roster'?<div className="rb-cards">{side.units.map((u,j)=>{
            const action={kind:'switch',slot:j} as const;
            const reason=valid(r,seat,action)?'':j===side.active?'在場':!u.hp?'陣亡':
              state&&switchTargetRestriction(state,'p1',u.elf,{forcedReplace:forced})?.reason||
              state&&switchRestrictions(state,'p1').list.map(restrictionText).join('、')||'目前不可切換';
            return <button className="btg-skill" key={j} aria-disabled={blocked||!!reason} data-disabled={blocked||!!reason} title={reason}
              onClick={()=>reason?explain(reason):submit(action)}>
              <ElfAvatar elf={u.elf} className="h-12 w-12 object-contain"/><span>{u.elf.name}<small>{reason||u.hp+' / '+u.max+' HP'}</small></span></button>;
          })}</div>:
          <div className="rb-skills">{fifth>=0&&move(unit.moves[fifth],fifth)}
            <div className="rb-cards">{unit.moves.map((m,i)=>i===fifth?null:move(m,i))}
            {!unit.moves.length&&<button className="btg-skill" onClick={()=>submit({kind:'strike'})}>突擊</button>}</div></div>}
          <div className="rb-cmds">
            <button className="btg-cmd" disabled={forced} data-active={tabNow==='skills'} onClick={()=>setTab('skills')}>戰鬥</button>
            <button className="btg-cmd" disabled={forced} data-active={tabNow==='items'} onClick={()=>setTab('items')}>道具</button>
            <button className="btg-cmd" data-active={tabNow==='roster'} onClick={()=>setTab('roster')}>精靈</button>
            <button className="btg-cmd" data-danger="true" onClick={requestExit}>撤退</button>
          </div></>}
    </footer>
    {hint&&<button className="rb-tool rb-hint" onClick={()=>explain('')}>{hint} ×</button>}
    {p.error&&<div className="rb-mask"><section role="alert">{p.error}<button className="rb-tool" onClick={p.dismiss}>返回</button></section></div>}
    {(sheet||p.confirm)&&<div className="rb-mask"><section>
      {p.confirm?<><h2>{seatName(retiring)} 要撤退嗎？</h2>
          {!playback.busy&&!ended&&r.sides.every(participating)&&<>
            <p>{seatName(retiring===0?1:0)} 可繼續挑戰。撤退後本次挑戰無法重新加入。</p>
            <button className="rb-tool" onClick={()=>{p.watch(retiring);setTab('skills');}}>{seatName(retiring)} 撤退並觀戰</button>
          </>}<button className="rb-tool" onClick={p.cancel}>留在戰場</button><button className="rb-tool" onClick={p.leave}>{r.sides.every(participating)?'兩隊一起撤退':'結束挑戰'}</button></>:
        <><div className="rb-line"><h2>{sheet==='log'?'戰報':'坍縮級 '+risk(r.pacts)}</h2><button className="rb-tool" onClick={()=>open(undefined)}>關閉</button></div>
        {sheet==='log'?<><p>P1 輸出 {r.sides[0].total}　·　P2 輸出 {r.sides[1].total}</p>{r.log.map((line,i)=><p key={i}>{line}</p>)}</>:
          <>{!risk(r.pacts)&&<p>未啟用坍縮因子</p>}{keys.filter(k=>r.pacts[k]).map(k=><p key={k}>{seals[k][0]} +{weight(k,r.pacts[k]!)}　·　{describe(k,r.pacts[k]!)}</p>)}</>}</>}
    </section></div>}
  </div>;
}
