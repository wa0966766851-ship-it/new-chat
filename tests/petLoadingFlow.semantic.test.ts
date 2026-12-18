import assert from 'node:assert/strict';
import {createBattleClipCache,createPetClipPool} from '../src/battle/petClipPool';
import {startPetRenderLoop} from '../src/battle/petRenderLoop';

let time=0,nextId=0;const timers=new Map<number,{at:number;fn:()=>void}>(),disposed:string[]=[];
let loads=0;const pool=createPetClipPool<string,string>({bytes:id=>id==='large'?256:8,limitBytes:272,idleBytes:32,idleMs:15000,handoffMs:250,load:async id=>{loads++;return id;},dispose:clip=>{disposed.push(clip);},now:()=>time,schedule:(fn,ms)=>{const id=++nextId;timers.set(id,{at:time+ms,fn});return id;},cancel:id=>{timers.delete(id as number);}});
const flush=async()=>{await Promise.resolve();await Promise.resolve();};
const advance=async(ms:number)=>{time+=ms;for(const [id,t] of [...timers])if(t.at<=time){timers.delete(id);t.fn();}await flush();};
const p1=pool.acquire('rey'),p2=pool.acquire('rey');assert.equal(p1.clip,p2.clip);await p1.clip;assert.equal(loads,1,'雙側共用一次解碼');
p1.release();p1.release();assert.equal(pool.snapshot()[0].users,1,'釋放冪等');p2.release();
await advance(100);const third=pool.acquire('rey');await third.clip;assert.equal(loads,1,'三種雷伊皮膚切換重用小圖');third.release();
const large=pool.acquire('large');await large.clip;large.release();await advance(100);const remount=pool.acquire('large');await remount.clip;assert.equal(loads,2,'整場重掛在緩衝期內重用大圖');
remount.release();await advance(251);assert.ok(disposed.includes('large'),'大圖閒置迅速釋放');assert.ok(!disposed.includes('rey'));
await advance(15000);assert.ok(disposed.includes('rey'),'小圖也有保留期限，不常駐整庫');
const compactPool=createPetClipPool<string,string>({bytes:id=>id==='full'?128:64,limitBytes:256,idleBytes:128,maxIdleEntryBytes:64,idleMs:15000,handoffMs:250,load:async id=>id,dispose:()=>{},now:()=>time,schedule:(fn,ms)=>{const id=++nextId;timers.set(id,{at:time+ms,fn});return id;},cancel:id=>{timers.delete(id as number);}});
for(const id of ['compact','other','full']){const lease=compactPool.acquire(id);await lease.clip;lease.release();}
await advance(1500);
assert.deepEqual(compactPool.snapshot().map(entry=>entry.id),['compact','other'],'只保溫符合單份上限的圖集');
const reused=compactPool.acquire('compact');await reused.clip;assert.equal(compactPool.diagnostics().hits,1,'來回換皮重用精簡圖集');reused.release();
let attempts=0;const retry=createPetClipPool<string,string>({bytes:()=>1,limitBytes:2,idleBytes:1,load:async()=>{if(!attempts++)throw Error('網路失敗');return 'ok';},dispose:()=>{}});
const failed=retry.acquire('asset');await assert.rejects(failed.clip);failed.release();const recovered=retry.acquire('asset');assert.equal(await recovered.clip,'ok','失敗不污染快取');recovered.release();
// 取消後即使解碼器忽略 signal、稍後才完成，也必須釋放結果。
let finish!:(value:string)=>void,signal!:AbortSignal;const cancelled=createPetClipPool<string,string>({bytes:()=>1,limitBytes:1,idleBytes:0,load:async(_,s)=>{signal=s;return new Promise(resolve=>finish=resolve);},dispose:x=>{disposed.push(x);},now:()=>time,schedule:(fn,ms)=>{const id=++nextId;timers.set(id,{at:time+ms,fn});return id;},cancel:id=>{timers.delete(id as number);}});
const gone=cancelled.acquire('pending');await flush();gone.release();await advance(251);assert.ok(signal.aborted);finish('late');await gone.clip;await flush();assert.ok(disposed.includes('late'));

let now=0,raf:FrameRequestCallback|undefined,dirtyFrame=-1,draws=0,visible=true;
const loop=startPetRenderLoop({now:()=>now,visible:()=>visible,request:fn=>{raf=fn;return 1;},cancel:()=>{raf=undefined;},advance:seconds=>{const frame=Math.floor(now/1000*24+1e-8);if(frame!==dirtyFrame){dirtyFrame=frame;loop.invalidate();}assert.ok(seconds>=0);},draw:()=>{draws++;}});
for(let i=1;i<=60;i++){now=i*1000/60;raf!(now);}assert.ok(draws>=24&&draws<=25,'60 次螢幕刷新只繪製約 24 張原生影格');
const before=draws;visible=false;for(let i=61;i<=120;i++){now=i*1000/60;raf!(now);}assert.equal(draws,before,'背景不繪製');
visible=true;loop.resetTime();loop.invalidate();now+=16.7;raf!(now);assert.equal(draws,before+1);loop.stop();assert.equal(raf,undefined);
let actionTime=0,standbyTime=0,actionFrames=0,standbyFrames=0;
const pendingFrames=new Map<number,FrameRequestCallback>();
let requestId=0;now=0;
const common={now:()=>now,visible:()=>true,request:(fn:FrameRequestCallback)=>{pendingFrames.set(++requestId,fn);return requestId;},cancel:(id:number)=>{pendingFrames.delete(id);},draw:()=>{}};
const actionLoop=startPetRenderLoop({...common,advance:seconds=>{actionTime+=seconds;actionFrames++;}});
let busy=true;
const standbyLoop=startPetRenderLoop({...common,minimumFrameIntervalMs:()=>busy?50:0,advance:seconds=>{standbyTime+=seconds;standbyFrames++;}});
for(let i=1;i<=60;i++){
 now=i*1000/60;
 const callbacks=[...pendingFrames.values()];pendingFrames.clear();
 for(const callback of callbacks)callback(now);
}
assert.equal(actionFrames,60);assert.equal(standbyFrames,20);
assert.ok(Math.abs(actionTime-1)<1e-9&&Math.abs(standbyTime-1)<1e-9,'讓出待機繪製時間而不改變兩側播放速度');
busy=false;now+=1000/60;
const callbacks=[...pendingFrames.values()];pendingFrames.clear();for(const callback of callbacks)callback(now);
assert.equal(standbyFrames,21,'前景動作結束後立即恢復待機更新');
actionLoop.stop();standbyLoop.stop();
console.log('原生解碼共用、有限保溫、錯誤重試、取消回收、24fps 單次繪製及背景暫停通過');

{
 const cache=createBattleClipCache(128);
 const leave=cache.enter();
 let decoded=0;
 const freed:string[]=[];
 const makePool=()=>createPetClipPool<string,string>({
  battleCache:cache,limitBytes:512,idleBytes:128,maxIdleEntryBytes:64,
  bytes:()=>8,decodedBytes:()=>64,load:async id=>{decoded++;return id;},
  dispose:id=>{freed.push(id);},now:()=>time,
  schedule:(fn,ms)=>{const id=++nextId;timers.set(id,{at:time+ms,fn});return id;},
  cancel:id=>{timers.delete(id as number);}
 });
 const native=makePool(),spine=makePool();
 const p1=native.acquire('skin'),p2=native.acquire('skin');
 assert.equal(p1.clip,p2.clip);
 await p1.clip;p1.release();p2.release();
 await advance(60000);
 const again=native.acquire('skin');
 assert.equal(await again.clip,'skin');assert.equal(decoded,1,'同場超過一分鐘換回仍共用已完成解碼');
 again.release();
 const b=spine.acquire('other');await b.clip;b.release();
 const active=native.acquire('skin');
 const c=spine.acquire('third');await c.clip;c.release();active.release();
 await advance(1);
 assert.deepEqual(freed,['other'],'兩種播放器依解碼大小共用閒置上限，移除最舊未使用素材');
 const inUse=spine.acquire('third');
 assert.equal(native.purgeIdle(),64);assert.equal(spine.purgeIdle(),0);
 assert.equal(await inUse.clip,'third','回收不碰播放中的素材');
 inUse.release();leave();leave();await advance(1);
 assert.deepEqual(freed,['other','skin','third']);
 // 2026-12-12：同場快取不受單張閒置上限（64）限制，換下的大圖集（200）也保留；閒置修剪不碰同場快取
 {
  const big=createBattleClipCache(512),out=big.enter();let loads2=0;const gone:string[]=[];
  const pool2=createPetClipPool<string,string>({battleCache:big,limitBytes:1024,idleBytes:32,maxIdleEntryBytes:64,bytes:id=>id==='huge'?200:8,load:async id=>{loads2++;return id;},dispose:id=>{gone.push(id);},now:()=>time,
   schedule:(fn,ms)=>{const id=++nextId;timers.set(id,{at:time+ms,fn});return id;},cancel:id=>{timers.delete(id as number);}});
  for(const id of ['huge','a','b']){const l=pool2.acquire(id);await l.clip;l.release();}
  await advance(60000);assert.deepEqual(gone,[],'戰鬥中換下的大圖集不因單張上限或閒置修剪被丟');
  const back=pool2.acquire('huge');await back.clip;assert.equal(loads2,3,'換回時直接重用，不重新解碼');back.release();
  out();await advance(1);assert.deepEqual(gone.sort(),['a','b','huge'],'離開戰鬥全部釋放');
 }
 assert.equal(spine.snapshot().length,0);
}
