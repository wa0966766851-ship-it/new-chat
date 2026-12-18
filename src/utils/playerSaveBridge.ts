import { slimTeamRecord, slimTeamPresets } from '../data/savedTeamCompact';

// 瀏覽器仍使用原有 localStorage；桌面另保存不依賴網址埠號的副本。
const META='seer_desktop_save_revision';
/** 2026-12-12：寫入中的同步（base＝送出時的版本，hash＝送出的內容）。頁面在回應前被重新載入時，
 * 下次啟動能認出「磁碟較新的那一版其實是自己剛送出的」，不會拿較舊的磁碟資料蓋掉本機剛改的設定。 */
const PENDING='seer_desktop_save_pending';
function entriesHash(entries:Record<string,string>):string{
  let h=0x811c9dc5;const text=JSON.stringify(Object.keys(entries).sort().map(k=>[k,entries[k]]));
  for(let i=0;i<text.length;i++){h^=text.charCodeAt(i);h=Math.imul(h,0x01000193)>>>0;}
  return h.toString(36)+':'+text.length;
}
let flushBeforeReload:(()=>Promise<void>)|undefined;
let bridgeBlocked=false;
/** Configuration import must reach the desktop save before reloading, or startup can restore the old disk copy. */
export async function flushPlayerSaveNow(){
 if(bridgeBlocked)throw Error('桌面存檔同步目前不可用，請先處理畫面上的存檔提示；尚未重新載入');
 await flushBeforeReload?.();
}
const LEGACY_BACKUP_PREFIXES=['seer_before_builtin_kit_repair_','seer_before_desktop_restore_'];
const TEAM_RECORD_KEYS=new Set(['seer_last_used_p1_team','seer_last_used_p2_team']);
const TEAM_PRESET_KEYS=new Set(['seer_p1_backpack_presets','seer_p2_backpack_presets']);
const isLegacyBackupKey=(key:string)=>LEGACY_BACKUP_PREFIXES.some(p=>key.startsWith(p));
function purgeLegacyBackupKeys(storage:Storage){
  const drop:string[]=[];
  for(let i=0;i<storage.length;i++){
    const key=storage.key(i);
    if(key && isLegacyBackupKey(key))drop.push(key);
  }
  for(const key of drop){try{storage.removeItem(key);}catch{/* 略過 */}}
}
function compactEntryForStorage(key:string,value:string):string{
  try{
    if(TEAM_RECORD_KEYS.has(key)){
      const next=JSON.stringify(slimTeamRecord(JSON.parse(value)));
      return next.length<value.length?next:value;
    }
    if(TEAM_PRESET_KEYS.has(key)){
      const next=JSON.stringify(slimTeamPresets(JSON.parse(value)));
      return next.length<value.length?next:value;
    }
  }catch{/* 原樣保留 */}
  return value;
}
function compactLocalEntries(storage:Storage){
  for(const key of [...TEAM_RECORD_KEYS,...TEAM_PRESET_KEYS]){
    try{
      const raw=storage.getItem(key);if(!raw)continue;
      const next=compactEntryForStorage(key,raw);
      if(next.length<raw.length)storage.setItem(key,next);
    }catch{/* 略過 */}
  }
}
export function readPlayerEntries(storage:Storage):Record<string,string> {
  const entries:Record<string,string>={};
  for(let i=0;i<storage.length;i++){
    const key=storage.key(i);
    if(key && key!==META && key!==PENDING && !isLegacyBackupKey(key) && /^seer_[a-zA-Z0-9_.:-]+$/.test(key))entries[key]=storage.getItem(key)!;
  }
  return entries;
}
export async function initializePlayerSave(storage:Storage=localStorage,request:typeof fetch=fetch) {
  if(!['localhost','127.0.0.1','[::1]'].includes(location.hostname))return;
  bridgeBlocked=true;flushBeforeReload=undefined;
  const warn=(message:string)=>{
    console.error('[桌面存檔]',message);
    // 持續顯示；不能讓使用者誤以為已安全保存。
    const notice=document.createElement('div');notice.setAttribute('role','alert');
    notice.textContent=message;notice.style.cssText='position:fixed;top:0;left:0;right:0;z-index:2147483647;background:#422006;color:#fef3c7;padding:12px;text-align:center';
    document.body.appendChild(notice);
  };
  let saved:{schema:number;revision:string;entries:Record<string,string>};
  try{
    const response=await request('/api/player-save',{signal:AbortSignal.timeout(3000),cache:'no-store'});
    if(response.status===404){bridgeBlocked=false;return;}
    if(response.ok && !response.headers.get('content-type')?.includes('application/json')){bridgeBlocked=false;return;}
    if(!response.ok)throw Error('桌面存檔無法讀取；目前瀏覽器資料保留，暫停同步，請先匯出備份。');
    saved=await response.json();
    if(saved.schema!==1 || typeof saved.revision!=='string' || !saved.entries || typeof saved.entries!=='object' ||
      Array.isArray(saved.entries) || !Object.entries(saved.entries).every(([k,v])=>/^seer_[a-zA-Z0-9_.:-]+$/.test(k)&&typeof v==='string'))throw Error('桌面存檔格式異常，未套用。');
  }catch(error){warn(String(error));return;}
  // 2026-12-05：磁碟端 history/ 已有完整歷史備份；還原與同步前先清掉瀏覽器內的舊一次性備份鍵，
  // 且略過磁碟中殘留的舊備份鍵並對隊伍紀錄先瘦身，避免還沒清理就先撐爆 ~5 MB localStorage 配額。
  purgeLegacyBackupKeys(storage);
  const restorable=Object.entries(saved.entries)
    .filter(([key])=>!isLegacyBackupKey(key))
    .map(([key,value])=>[key,compactEntryForStorage(key,value)] as const);
  const restorableEntries:Record<string,string>=Object.fromEntries(restorable);
  let local=readPlayerEntries(storage), previousRevision=storage.getItem(META);
  const hasSaved=restorable.length>0;
  // 上次離開時有一筆送出中的同步，而磁碟現在的內容正是那一筆：是自己寫的，接受新版本號，保留本機（較新）的資料。
  try{
    const pending=JSON.parse(storage.getItem(PENDING)||'null');
    if(pending && previousRevision && pending.base===previousRevision && saved.revision!==previousRevision && pending.hash===entriesHash(saved.entries)){
      storage.setItem(META,saved.revision);previousRevision=saved.revision;
    }
    storage.removeItem(PENDING);
  }catch{/* 標記損壞：照原流程處理 */}
  // 新埠沒有資料，或是已知舊副本：在 React 與資料遷移之前還原。
  if(hasSaved && (!Object.keys(local).length || previousRevision && previousRevision!==saved.revision)){
    // 磁碟端已有 history/ 完整備份，瀏覽器端不再另外寫入一份整包
    // seer_before_desktop_restore_*（那會額外吃掉一份 local 的量，是配額爆掉的主因）。
    // 逐 key 寫入（小鍵優先）：單一 key 失敗時保留已成功的部分，不整包回滾成「未完成」。
    const failed:string[]=[];
    for(const [key,value] of [...restorable].sort((a,b)=>a[1].length-b[1].length)){
      try{storage.setItem(key,value);}catch{failed.push(key);}
    }
    for(const key of Object.keys(local))if(!(key in restorableEntries)){
      try{storage.removeItem(key);}catch{/* 刪除失敗不影響已還原的資料 */}
    }
    local=readPlayerEntries(storage);
    if(failed.length){
      warn(`瀏覽器儲存空間不足，${failed.length} 個存檔項目未還原（${failed.slice(0,3).join('、')}${failed.length>3?'…':''}）；磁碟原存檔保留，其餘資料已還原，暫停同步。`);
      return;
    }
  }else if(hasSaved && !previousRevision && (Object.keys(local).length!==restorable.length ||
    Object.entries(local).some(([key,value])=>compactEntryForStorage(key,value)!==restorableEntries[key]))){
    warn('發現兩份不同的舊存檔，已保留雙方並暫停同步；請先匯出目前資料，避免覆蓋。');return;
  }
  compactLocalEntries(storage);
  let revision=saved.revision, last=saved.entries, stopped=false, busy=false;
  const flush=async()=>{
    if(stopped || busy)return;
    const entries=readPlayerEntries(storage);
    if(Object.keys(entries).length===Object.keys(last).length && Object.entries(entries).every(([key,value])=>last[key]===value))return;
    busy=true;
    try{try{storage.setItem(PENDING,JSON.stringify({base:revision,hash:entriesHash(entries)}));}catch{/* 空間不足時不影響同步 */}
      const response=await request('/api/player-save',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({revision,entries}),signal:AbortSignal.timeout(5000)});
      if(!response.ok)throw Error(response.status===409?'另一視窗已有新存檔，未覆蓋；請先匯出目前資料再重開。':'桌面存檔寫入失敗，請先匯出目前資料；瀏覽器資料仍保留。');
      revision=(await response.json()).revision;last=entries;storage.setItem(META,revision);try{storage.removeItem(PENDING);}catch{/* 略過 */}
    }catch(error){stopped=true;warn(String(error));}finally{busy=false;}
  };
  // 先保存舊資料，再讓既有來源升級與畫面初始化寫入。
  await flush();if(stopped)return;
  try{storage.setItem(META,revision);}catch{
    purgeLegacyBackupKeys(storage);
    compactLocalEntries(storage);
    try{storage.setItem(META,revision);}catch{
      warn('瀏覽器儲存空間不足，無法記錄同步版本；磁碟存檔保留，暫停同步。');return;
    }
  }
  const timer=setInterval(()=>void flush(),1500);
  const hidden=()=>{if(document.hidden)void flush();};
  document.addEventListener('visibilitychange',hidden);
  bridgeBlocked=false;
  flushBeforeReload=async()=>{
    const deadline=Date.now()+6500;
    while(busy){if(Date.now()>deadline)throw Error('桌面存檔仍在同步，請稍後再試');await new Promise(r=>setTimeout(r,25));}
    if(stopped)throw Error('桌面存檔同步已暫停，未重新載入');
    await flush();if(stopped)throw Error('桌面存檔同步未完成，配置仍保留於本機，未重新載入');
  };
  return {flush,stop:()=>{stopped=true;clearInterval(timer);document.removeEventListener('visibilitychange',hidden);}};
}
