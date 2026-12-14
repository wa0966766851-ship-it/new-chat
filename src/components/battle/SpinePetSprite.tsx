import React from 'react';
import {battleClipCache,createPetClipPool} from '../../battle/petClipPool';
import {registerPurger} from '../../utils/memoryGovernor';
import {SPINE_PET_ASSETS} from '../../battle/spinePetAssets';
import type {Elf} from '../../types';
import type {SpinePetAsset,SpinePetAssetId} from '../../battle/spinePetAssets';
import {spineApproachOffset} from '../../battle/spineApproach';
import {registerPetPlayer,registerPetTimings,reportPetPlayback,degradePet,type PetAction,type PetSequenceTiming} from '../../battle/petAnimationRegistry';
import {attackTargetBox,registerVisibleBox,notifyVisibleBoxChanged,boxCenterX} from '../../battle/visibleBox';
import {animationSpeed,readAnimationSettings,BATTLE_ANIMATION_EVENT} from '../../battle/animationSettings';
import {isFifthSkillAnim} from '../../battle/petActionRouting';

/**
 * 新時代 Spine 動作播放（薇爾詩等 pskilltimeline）。只負責演出，不觸發結算。
 * - 待機尺寸對齊靜態立繪：待機骨架高度＝height，腳底貼齊、水平置中於 anchorX。
 * - 出招時整隻走向對手（battle/spinePetAssets.spineApproachOffset），招式落點對準對手，而不是官方佈局的場地中間。
 * - 命中標記：骨架沒有 action_hit 事件，取序列 45% 處；完成後回到待機。
 */
type Clip=import('@seer-pet-anim/spine-bundle').SpineClipData;
const clips=createPetClipPool<SpinePetAssetId,Clip>({
 battleCache:battleClipCache,
 limitBytes:512*1024*1024,idleBytes:128*1024*1024,maxIdleEntryBytes:64*1024*1024,
 bytes:id=>SPINE_PET_ASSETS[id].size,
 decodedBytes:clip=>[...clip.textures.values()].reduce((sum,t)=>sum+t.width*t.height*4,clip.skeletonBytes.byteLength),
 async load(id,signal){
  const res=await fetch('/api/pet-animations/bundle/'+id,{signal});
  if(!res.ok)throw Error('動作素材未就緒');
  const buffer=new Uint8Array(await res.arrayBuffer());
  const {parseSpineBundleCore,buildSpineClipData}=await import('@seer-pet-anim/spine-bundle');
  signal.throwIfAborted();
  const parsed=await parseSpineBundleCore(buffer);
  signal.throwIfAborted();
  return buildSpineClipData({petId:parsed.petId,name:parsed.name,atlasText:parsed.atlasText,animations:parsed.animations,scale:parsed.scale,defaultMix:parsed.defaultMix,
   textures:parsed.texturePixels.map(t=>({name:t.name,width:t.width,height:t.height}))},parsed.skeletonBytes,parsed.texturePixels);
 },
 dispose(clip){for(const texture of clip.textures.values())texture.close();}
});
registerPurger('spine-clips',()=>clips.purgeIdle());
const HIT_FRACTION=.45;
type Bounds={minX:number;maxX:number;minY:number;maxY:number};
function skeletonBounds(player:any):Bounds|null{
 const sk=player?.skeleton;if(!sk)return null;
 const v=()=>({x:0,y:0,set(a:number,b:number){this.x=a;this.y=b;return this;}});
 const o:any=v(),s:any=v();sk.getBounds(o,s,[]);
 return Number.isFinite(o.x)&&s.y>0?{minX:o.x,maxX:o.x+s.x,minY:o.y,maxY:o.y+s.y}:null;
}

export function SpinePetSprite({elf,side,assetId,meta,action,actionToken,width,height,viewport,sink=0,onReady,onLoadError}:{
 elf:Elf;side:'p1'|'p2';assetId:SpinePetAssetId;meta:SpinePetAsset;action:PetAction;actionToken?:unknown;width:number;height:number;
 viewport?:{width:number;height:number;anchorX:number;targetX?:number;targetBox?:()=>DOMRect|null};sink?:number;onReady?:(ready:boolean)=>void;onLoadError?:()=>void;
}){
 const host=React.useRef<HTMLDivElement>(null);
 const player=React.useRef<any>(null);
 const [ready,setReady]=React.useState(false);
 const rest=React.useRef<Bounds|null>(null);
 const timings=React.useRef<Partial<Record<PetAction,PetSequenceTiming>>>({});
 const playing=React.useRef<{action:PetAction;sequence:string;duration:number;started:number;hitSent:boolean}|null>(null);
 const offset=React.useRef(0);
 const dims=React.useRef({width,height,viewport,sink});dims.current={width,height,viewport,sink};
 const readyCb=React.useRef(onReady);readyCb.current=onReady;
 const errCb=React.useRef(onLoadError);errCb.current=onLoadError;
 const speed=React.useRef(1);
 const hostH=Math.max(height*1.6,viewport?.height??0);

 React.useEffect(()=>{const sync=()=>{speed.current=animationSpeed(readAnimationSettings().speed);player.current?.setSpeed?.(speed.current);};sync();
  window.addEventListener(BATTLE_ANIMATION_EVENT,sync);return()=>window.removeEventListener(BATTLE_ANIMATION_EVENT,sync);},[]);

 // 擺放：原點（內容座標）→ 畫布 CSS 像素。
 const place=React.useCallback(()=>{
  const p=player.current,el=host.current,b=rest.current;if(!p||!el||!b)return;
  const {width:w,height:h,viewport:vp}=dims.current,dir=side==='p1'?1:-1;
  const ppu=h/Math.max(1e-6,b.maxY-b.minY),anchor=vp?vp.anchorX:w/2,H=el.clientHeight||hostH;
  const x=anchor-dir*((b.minX+b.maxX)/2)*ppu+dir*offset.current,y=H+b.minY*ppu;
  p.setFixedTransform({x,y},{x:dir*ppu,y:ppu});
 },[side,hostH]);

 React.useEffect(()=>{
  let alive=true,raf=0,unsub:(()=>void)|undefined;
  setReady(false);
  const lease=clips.acquire(assetId);
  (async()=>{
   const [clip,{SpinePlayer}]=await Promise.all([lease.clip,import('@seer-pet-anim/spine-renderer')]);
   if(!alive||!host.current)return;
   const p=new SpinePlayer();
   try{await p.mount(host.current,clip,{mode:'fixed',transparent:true});}catch(error){p.destroy();throw error;}
   if(!alive){p.destroy();return;}
   player.current=p;p.setSpeed(speed.current);
   const seqs=p.getSequences();
   timings.current=Object.fromEntries((Object.keys(meta.sequences) as PetAction[]).flatMap(a=>{const s=seqs.find((x:any)=>x.name===meta.sequences[a]);return s?[[a,{duration:s.duration*1000,hit:s.duration*1000*(a==='hited'?0:HIT_FRACTION)}]]:[];}));
   p.playSequence(meta.sequences.standby,{loop:true});
   rest.current=skeletonBounds(p);
   if(!rest.current)throw Error('待機邊界無效');
   unsub=p.subscribe((event:any)=>{
    const cur=playing.current;
    if(event.type!=='complete'||!cur||event.sequence!==cur.sequence)return;
    reportPetPlayback(side,elf,{sequence:cur.action,type:'complete'});
    playing.current=null;offset.current=0;p.playSequence(meta.sequences.standby,{loop:true});place();notifyVisibleBoxChanged();
   });
   const loop=()=>{
    const cur=playing.current;
    if(cur){
     const progress=Math.min(1,p.getTime()/Math.max(.001,cur.duration));
     if(!cur.hitSent&&progress>=HIT_FRACTION){cur.hitSent=true;reportPetPlayback(side,elf,{sequence:cur.action,type:'marker',marker:{name:'action_hit'}});}
     if((meta.approach as readonly string[]).includes(cur.sequence)){
      const own=host.current?.getBoundingClientRect(),opp=attackTargetBox(side,dims.current.viewport?.targetBox),vp=dims.current.viewport,b=rest.current!;
      const anchor=vp?vp.anchorX:dims.current.width/2;
      const target=opp&&own?boxCenterX(opp)-own.left:vp?.targetX;
      const ppu=dims.current.height/Math.max(1e-6,b.maxY-b.minY);
      offset.current=target==null?0:spineApproachOffset(Math.abs(target-anchor),meta.reach,ppu,progress);
     }
     place();notifyVisibleBoxChanged();
    }
    raf=requestAnimationFrame(loop);
   };
   place();raf=requestAnimationFrame(loop);
   setReady(true);
  })().catch(error=>{if(!alive)return;player.current?.destroy();player.current=null;lease.release();console.warn('[spine-pet] 沿用靜態立繪',error);readyCb.current?.(false);errCb.current?.();degradePet(side,elf,'load-failed');});
  return()=>{alive=false;cancelAnimationFrame(raf);unsub?.();player.current?.destroy();player.current=null;lease.release();rest.current=null;readyCb.current?.(false);};
 },[assetId,side,elf.battleId,elf.id,elf.skinId]);

 React.useEffect(()=>{place();},[width,height,viewport?.width,viewport?.anchorX,place]);
 React.useEffect(()=>{readyCb.current?.(ready);},[ready]);
 // 戰鬥時間軸讀取的計時與可見框
 React.useLayoutEffect(()=>{if(!ready)return;const un=registerPetPlayer(side,elf),ut=registerPetTimings(side,elf,timings.current);return()=>{un();ut();};},[ready,side,elf.id,elf.battleId,elf.name,elf.skinId]);
 React.useLayoutEffect(()=>{
  if(!ready)return;
  const box=(withOffset:boolean)=>{
   const el=host.current,b=rest.current;if(!el||!b)return null;
   const r=el.getBoundingClientRect(),{width:w,height:h,viewport:vp}=dims.current,dir=side==='p1'?1:-1;
   const ppu=h/Math.max(1e-6,b.maxY-b.minY),half=(b.maxX-b.minX)*ppu/2,cx=r.left+(vp?vp.anchorX:w/2)+(withOffset?dir*offset.current:0);
   return {left:cx-half,right:cx+half,top:r.bottom-h,bottom:r.bottom};
  };
  const a=registerVisibleBox(side,'animation',()=>box(true)),b=registerVisibleBox(side,'rest',()=>box(false));
  return()=>{a();b();};
 },[ready,side]);
 // 動作切換
 React.useLayoutEffect(()=>{
  const p=player.current;if(!ready||!p)return;
  const fifth=isFifthSkillAnim(actionToken)&&(action==='attack'||action==='sa'||action==='cp');
  const act:PetAction=fifth?'ultimate':action;
  const sequence=meta.sequences[act]??meta.sequences.standby;
  if(act==='standby'){if(!playing.current)return;playing.current=null;offset.current=0;p.playSequence(sequence,{loop:true});place();return;}
  const seq=p.getSequences().find((s:any)=>s.name===sequence);
  if(!seq){reportPetPlayback(side,elf,{sequence:act,type:'complete'});return;}
  playing.current={action:act,sequence,duration:seq.duration,started:performance.now(),hitSent:false};
  offset.current=0;p.playSequence(sequence,{loop:false});
  reportPetPlayback(side,elf,{sequence:act,type:'start'});
  place();
 },[ready,action,actionToken]);

 return <div ref={host} aria-label={`${elf.name}動作`} data-spine-source={assetId} data-pet-ready={ready} data-pet-action={action}
  style={{position:'absolute',width:viewport?.width??width,height:hostH,left:viewport?-viewport.anchorX:-width/2,bottom:-sink,visibility:ready?'visible':'hidden',pointerEvents:'none'}}/>;
}
