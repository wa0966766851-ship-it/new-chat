import React,{useEffect,useRef,useState} from 'react';
import {BattlePresentation} from '../../battle/presentation';
import {animationSpeed,effectiveAnimationSettings,readAnimationSettings} from '../../battle/animationSettings';
import {BattleViewModeContext} from '../../battle/viewerMode';
import {active,type Raid,type RaidCue,type Seat} from '../../battle/worldBoss';
import {ProportionalSprite} from './ProportionalSprite';
import type {PetAction} from '../../battle/petAnimationRegistry';

export type RaidPlayback={start:Raid;end:Raid;cues:RaidCue[]};
type Frame={view:Raid;cue?:RaidCue;token?:object;action?:PetAction;popup?:string;index:number};

export function useRaidPlayback(paused:boolean,commit:(r:Raid)=>void){
  const [job,queue]=useState<RaidPlayback>();
  const [frame,setFrame]=useState<Frame>();
  const halted=useRef(paused);
  halted.current=paused;
  useEffect(()=>{
    if(!job)return;
    let live=true,view=job.start;
    const player=new BattlePresentation(()=>{},()=>false,readAnimationSettings);
    const wait=async(ms:number)=>{
      let time=performance.now();
      while(live&&(ms>0||halted.current)){
        await new Promise(done=>setTimeout(done,halted.current?80:24));
        const now=performance.now();
        if(!halted.current)ms-=(now-time)*animationSpeed(readAnimationSettings().speed);
        time=now;
      }
    };
    const play=async()=>{
      if(readAnimationSettings().staticMode)return;
      // 邏輯席位和畫面位置分離，友軍始終使用左側播放器。
      const stageAlly=(seat:Seat)=>player.stage({p1Team:view.sides[seat].units.map(u=>u.elf),p1ActiveIndex:view.sides[seat].active});
      let shown:Seat|undefined;
      for(const [index,cue] of job.cues.entries()){
        await wait(0);
        if(!live)return;
        const frame:Frame={view,cue,index};
        if(cue.kind==='order'){
          const {seat,order}=cue;
          const u=active(view,seat);
          const skill=order.kind==='skill'?u.elf.skills[order.slot]:undefined;
          if(order.kind==='switch'){
            view={...view,sides:view.sides.map((s,j)=>seat===j?{...s,active:order.slot}:s)};
            setFrame({...frame,view});shown=undefined;
          }else if(order.kind==='pass'||order.kind==='item'){
            setFrame({...frame,view,action:'standby'});
          }else{
            const category=order.kind==='guard'||skill?.category==='屬性'?'property':skill?.category==='特殊'?'special':'physical';
            if(shown!==seat){
              setFrame(frame);
              await stageAlly(seat);
              await wait(170);
              if(!live)return;
              shown=seat;
            }
            const token={side:'p1',category,isFifthSkill:skill?.isFifthSkill,name:cue.name};
            const enabled=effectiveAnimationSettings(readAnimationSettings(),u.elf).skill;
            frame.action=enabled?(category==='property'?'cp':category==='special'?'sa':'attack'):'standby';
            frame.token=token;
            setFrame(frame);
            await player.animate(token,390,enabled);
            await wait(0);
            if(!live)return;
            view={...view,hp:Math.max(0,view.hp-cue.damage)};
            setFrame({...frame,view,popup:cue.damage?'−'+cue.damage:undefined});
          }
        }else if(cue.kind==='life'){
          const delta=cue.hp-view.sides[cue.seat].units[cue.slot].hp;
          if(!delta)continue;
          view={...view,sides:view.sides.map((s,i)=>i!==cue.seat?s:{...s,
            units:s.units.map((u,j)=>j===cue.slot?{...u,hp:cue.hp}:u)})};
          setFrame({...frame,view,action:delta<0?'hited':'standby',token:cue,popup:(delta>0?'+':'−')+Math.abs(delta)});
        }else if(cue.kind==='restore'){
          const amount=cue.hp-view.hp;
          view={...view,hp:cue.hp};
          setFrame({...frame,view,popup:'+'+amount});
        }else setFrame(frame);
        await Promise.all([player.wait(),wait(cue.kind==='boss'?650:490)]);
      }
    };
    void play().catch(e=>console.error('[共鬥播放]',e)).finally(()=>{
      if(live){commit(job.end);queue(undefined);setFrame(undefined);}
    });
    return ()=>{live=false;player.dispose();};
  },[job,commit]);
  return {queue,frame,busy:!!job,skip:()=>{if(job){commit(job.end);queue(undefined);setFrame(undefined);}}};
}

export function WorldBossStage({raid,frame,children,seat}:{seat:Seat;raid:Raid;frame?:Frame;children:React.ReactNode}){
  const enemy=useRef<HTMLDivElement>(null);
  const targetBox=React.useCallback(()=>enemy.current?.getBoundingClientRect()??null,[]);
  const field=useRef<HTMLDivElement>(null);
  const [size,resize]=useState({w:0,h:0});
  useEffect(()=>{
    const el=field.current!;
    const measure=()=>resize({w:el.clientWidth,h:el.clientHeight});
    measure();
    const observer=typeof ResizeObserver==='function'?new ResizeObserver(measure):null;
    observer?.observe(el);
    return ()=>observer?.disconnect();
  },[]);
  const cue=frame?.cue;
  const actor=cue&&'seat' in cue?cue.seat:undefined;
  const target=cue?.kind==='life'?cue.seat:undefined;
  return <BattleViewModeContext.Provider value="PVP"><div className="wb-stage" data-ally={seat} ref={field}>
    <div ref={enemy} data-boss-side="p3" className="wb-enemy" data-hit={!!frame?.popup&&cue?.kind==='order'}>{children}</div>
    {size.w>0&&(()=>{
      const i=seat;
      const u=active(raid,i);
      const action=actor===i?frame?.action??'standby':'standby';
      const dx=1;
      const anim=action==='hited'?{x:[0,-dx*14,0],filter:['brightness(2)','brightness(1)']}:
        action==='cp'?{x:0,filter:['brightness(1)','brightness(2)','brightness(1)']}:
        action==='standby'?{x:0,filter:'brightness(1)'}:{x:[0,dx*size.w*0.18,0],filter:'brightness(1.2)'};
      return <ProportionalSprite key={i+'-'+raid.sides[i].active} side="p1" elf={u.elf}
        anchorX={size.w*0.245} targetX={size.w*0.755} targetBox={targetBox} stageW={size.w*0.43} stageH={size.h}
        canvasW={size.w} fieldH={size.h} heightRatio={0.76}
        dead={!u.hp} opacity={u.hp?1:0.25} action={action} actionToken={actor===i?frame?.token:undefined}
        anim={anim} overlay={()=>null}/>;
    })()}
    {cue&&<div key={frame.index} className="wb-cast">{actor===undefined?'首領':'P'+(actor+1)} · {cue.name}</div>}
    {frame?.popup&&readAnimationSettings().damage&&<b key={'hit'+frame.index} className="wb-impact" data-heal={frame.popup.startsWith('+')}
      style={{left:target===undefined?'75.5%':'24.5%'}}>{frame.popup}</b>}
  </div></BattleViewModeContext.Provider>;
}
