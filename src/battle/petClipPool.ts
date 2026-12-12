/** 只有不再播放的圖集可以進入同場快取。兩種播放器共用 LRU，活動中的圖集不被淘汰。 */
export function createBattleClipCache(limitBytes:number) {
 const idle=new Map<object,{bytes:number;evict:()=>void}>();
 let used=0, battles=0;
 function forget(key:object) {
  const item=idle.get(key);
  if(item){used-=item.bytes;idle.delete(key);}
 }
 function evictOldest(){
  const key=idle.keys().next().value!;
  const item=idle.get(key)!;
  forget(key);
  item.evict();
 }
 return {
  enter(){
   battles++;
   let left=false;
   return ()=>{
    if(left)return;
    left=true;
    if(--battles===0)while(idle.size)evictOldest();
   };
  },
  forget,
  retain(key:object,bytes:number,evict:()=>void){
   if(!battles||bytes>limitBytes)return false;
   forget(key);
   while(used+bytes>limitBytes)evictOldest();
   idle.set(key,{bytes,evict});used+=bytes;
   return true;
  }
 };
}
export const battleClipCache=createBattleClipCache(128*1024*1024);


export function createPetClipPool<K,T>(options:{battleCache?:ReturnType<typeof createBattleClipCache>;decodedBytes?:(clip:T)=>number;bytes:(id:K)=>number;load:(id:K,signal:AbortSignal,stage:(name:string)=>void)=>Promise<T>;dispose:(clip:T)=>void|Promise<void>;limitBytes:number;idleBytes:number;maxIdleEntryBytes?:number;idleMs?:number;handoffMs?:number;now?:()=>number;schedule?:(fn:()=>void,ms:number)=>unknown;cancel?:(timer:unknown)=>void}){
 type Entry={id:K;users:number;bytes:number;abort:AbortController;promise:Promise<T>;state:'loading'|'ready'|'error';stage:string;stageStarted:number;phaseMs:Record<string,number>;start:number;loadMs?:number;timer?:unknown;last:number};
 const entries=new Map<K,Entry>(),history:{id:K;loadMs:number;phaseMs:Readonly<Record<string,number>>;result:'ready'|'error'}[]=[];
 const now=options.now??Date.now,schedule=options.schedule??setTimeout,cancel=options.cancel??(id=>clearTimeout(id as ReturnType<typeof setTimeout>));
 const maxIdleEntryBytes=Math.min(options.idleBytes,options.maxIdleEntryBytes??options.idleBytes);
 let loads=0,hits=0;
 function changeStage(entry:Entry,name:string){
  if(entry.stage===name)return;
  const time=now();
  entry.phaseMs[entry.stage]=(entry.phaseMs[entry.stage]??0)+time-entry.stageStarted;
  entry.stage=name;entry.stageStarted=time;
 }
 function remove(e:Entry){if(entries.get(e.id)!==e)return;if(e.timer!==undefined)cancel(e.timer);options.battleCache?.forget(e);entries.delete(e.id);e.abort.abort();void e.promise.then(clip=>options.dispose(clip),()=>{});}
 function trimIdle(){const idle=[...entries.values()].filter(e=>!e.users&&e.state==='ready'&&e.bytes<=maxIdleEntryBytes);let used=idle.reduce((n,e)=>n+e.bytes,0);for(const e of idle.sort((a,b)=>a.last-b.last)){if(used<=options.idleBytes)break;used-=e.bytes;remove(e);}}
 function releaseLater(e:Entry){
  if(e.timer!==undefined){cancel(e.timer);e.timer=undefined;}
  const reusable=e.state==='ready'&&e.bytes<=maxIdleEntryBytes;
  if(reusable && options.battleCache?.retain(e,e.bytes,()=>remove(e))){
   trimIdle();
   return;
  }
  const ms=reusable?(options.idleMs??15000):(options.handoffMs??250);
  e.timer=schedule(()=>{if(!e.users)remove(e);},ms);
  trimIdle();
 }
 return {
  acquire(id:K){
   let e=entries.get(id);
   if(e){options.battleCache?.forget(e);hits++;if(e.timer!==undefined){cancel(e.timer);e.timer=undefined;}}
   else{
    const bytes=options.bytes(id);
    for(const idle of [...entries.values()].filter(v=>!v.users).sort((a,b)=>a.last-b.last)){if([...entries.values()].reduce((n,v)=>n+v.bytes,0)+bytes<=options.limitBytes)break;remove(idle);}
    if([...entries.values()].reduce((n,v)=>n+v.bytes,0)+bytes>options.limitBytes)return {clip:Promise.reject<T>(Error('動畫圖集超出同時使用預算')),release:()=>{}};
    const entry:Entry={id,users:0,bytes,abort:new AbortController(),promise:undefined!,state:'loading',stage:'準備',stageStarted:now(),phaseMs:{},start:now(),last:now()};e=entry;entries.set(id,e);loads++;
    entry.promise=Promise.resolve().then(()=>options.load(id,entry.abort.signal,name=>changeStage(entry,name))).then(clip=>{
     if(options.decodedBytes)entry.bytes=options.decodedBytes(clip);
     entry.state='ready';changeStage(entry,'就緒');entry.loadMs=now()-entry.start;history.push({id,loadMs:entry.loadMs,result:'ready',phaseMs:{...entry.phaseMs}});if(history.length>20)history.shift();if(!entry.users&&entries.get(id)===entry)releaseLater(entry);return clip;
    },error=>{entry.state='error';changeStage(entry,'失敗');history.push({id,loadMs:now()-entry.start,result:'error',phaseMs:{...entry.phaseMs}});if(history.length>20)history.shift();if(entries.get(id)===entry){if(entry.timer!==undefined)cancel(entry.timer);entries.delete(id);}throw error;});
   }
   const current=e;current.users++;current.last=now();let released=false;
   return {clip:current.promise,release:()=>{if(released)return;released=true;current.users--;current.last=now();if(!current.users&&entries.get(id)===current)releaseLater(current);}};
  },
  /** 記憶體回收：立刻釋放所有沒人使用的圖集（載入中與使用中的不動）；回傳釋放的位元組。 */
  purgeIdle:()=>{let freed=0;for(const e of [...entries.values()])if(!e.users&&e.state!=='loading'){freed+=e.bytes;remove(e);}return freed;},
  snapshot:()=>[...entries.values()].map(e=>({id:e.id,users:e.users,rgbaBytes:e.bytes,stage:e.stage,loadMs:e.loadMs,elapsedMs:now()-e.start})),
  diagnostics:()=>({loads,hits,history:[...history]}),
 };
}
