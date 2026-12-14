import { voyageLevelInfo } from './voyageLevels';
import { DIFFICULTY_MODIFIERS, INTERSTELLAR_COLLECTIBLES } from '../../../data/interstellarData';
import { generateLayerMap,nodeTravelCost } from './map';
import { isAliveBySurvivalRule } from '../../../battle/survivalRules';
import {recordRunEvent} from './journal';
export const RUN_KEY = 'INTERSTELLAR_ACTIVE_RUN';
type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem'>;
export const newRunId = () => globalThis.crypto.randomUUID();
export function loadRun(storage: Storage): any | null {
  const raw = storage.getItem(RUN_KEY);
  if (!raw) return null;
  try {
    const run = JSON.parse(raw);
    if (!run || !Array.isArray(run.layers) || !Array.isArray(run.runElves ?? [])) return null;
    // Recover old terminal saves whose UI acknowledgement erased runOver/result.
    const pending=run.pendingBattle?.id===run.lastSettledBattleId?null:run.pendingBattle;
    const owned=[...(run.runElves??[]),...(Array.isArray(run.warehouse)?run.warehouse:[])];
    const wiped=!pending&&owned.length>0&&owned.every((e:any)=>Number.isFinite(e.currentHp)&&!isAliveBySurvivalRule(e.currentHp,e.survivalRule));
    const victory=!pending&&run.currentLayer>=6&&run.layers.some((l:any)=>l.id===6&&l.nodes?.some((n:any)=>n.type==='boss'&&(n.occupied||n.status==='occupied')));
    const ended=run.runOver||wiped||victory;
    const result=run.runResult??(victory?'victory':wiped?'wiped':undefined);
    return { ...run,warehouse:Array.isArray(run.warehouse)?run.warehouse:[],pendingBattle:pending,schemaVersion: 1, revision: run.revision ?? 0,
      ...(ended?{runOver:true,runResult:result,lastBattleResult:{isWin:result==='victory',beans:0,exp:0,...run.lastBattleResult,runOver:true,runResult:result}}:{}) };
  } catch { return null; }
}
/** UI快照不可覆蓋開戰／結算後的新修訂，也不寫入已卸載UI的舊值。 */
export function saveRun(storage: Storage, snapshot: any): any {
  const current = loadRun(storage);
  if (storage.getItem(RUN_KEY) && !current) throw new Error('探索存檔損壞，已保留原始資料，未覆寫。');
  if (current?.runId && current.runId !== snapshot.runId) return current;
  if (current && current.revision > (snapshot.revision ?? 0)) return current;
  const next = { ...snapshot, schemaVersion: 1, revision: (current?.revision ?? 0) + 1 };
  storage.setItem(RUN_KEY, JSON.stringify(next));
  return next;
}
export function prepareBattle(run: any, id: string, rolls: number[], teams?: any): any {
  if (run.pendingBattle||run.runOver||run.lastBattleResult) return run;
  const node = run.layers.find((l: any) => l.id === run.currentLayer)?.nodes.find((n: any) => n.status === 'current') ?? run.layers.find((l: any) => l.id === run.currentLayer)?.nodes[0];
  if (!node) throw new Error('探索節點不存在');
  return { ...run, pendingBattle: { id, nodeId: node.id, layer: run.currentLayer, type: node.type, rolls, teams } };
}
export function settleBattle(run: any, id: string, winner: string, team?: any[]): any {
  const battle = run.pendingBattle;
  if (!battle || battle.id !== id || !['p1','p2','exit','draw'].includes(winner)) return run;
  if ((run as any).runOver) return run;
  const win = winner === 'p1'; const boss = battle.type === 'boss'; const elite = battle.type === 'elite';
  const lvInfo = voyageLevelInfo(run.voyageLevel ?? 0);
  const beans = win ? Math.round((boss ? 400 : elite ? 200 : 80) * (1 + lvInfo.level * 0.05)) : 0;
  const multiplier = (run.selectedModifiers ?? []).reduce((m: number, key: string) => m + (DIFFICULTY_MODIFIERS.find(x => x.id === key)?.multiplier ?? 0), 1) * lvInfo.exp;
  const exp = win ? Math.floor((boss ? 300 : 100) * multiplier) : 0;
  const [drop, which, order, tier] = battle.rolls;
  const collectible = win && drop < (boss ? 1 : elite ? .6 : .2) ? INTERSTELLAR_COLLECTIBLES[Math.min(INTERSTELLAR_COLLECTIBLES.length-1, Math.floor(which*INTERSTELLAR_COLLECTIBLES.length))] : null;
  const vouchers = { ...run.vouchers };
  if (win && order < (boss ? 1 : elite ? .5 : .15)) { const key = boss || tier < .25 ? 'A' : 'B'; vouchers[key] = (vouchers[key] ?? 0) + 1; }
  let layers = run.layers.map((l: any) => l.id !== battle.layer ? l : { ...l, nodes: l.nodes.map((n: any) => n.id === battle.nodeId && win ? { ...n, occupied:true } : n) });
  let currentLayer = run.currentLayer; let fuel = winner === 'p2' ? Math.max(0,run.fuel-2) : run.fuel;
  // Boss 失敗懲罰：除扣 2 燃料外，加收 10% 賽爾豆撤退費（P0-B，不改其他經濟）
  let retreatFee = 0;
  if (!win && boss && winner === 'p2') { retreatFee = Math.floor((run.saerBeans ?? 0) * 0.1); }
  if (win && boss && battle.layer < 6) { currentLayer = battle.layer+1; if (!layers.some((l: any) => l.id === currentLayer)) layers = [...layers,{id:currentLayer,name:`第 ${currentLayer} 星區`,nodes:generateLayerMap(currentLayer)}]; fuel = run.maxFuel ?? 10; } // 2026-12-12：進入新星區直接補滿燃料（原本只 +3，常在新星區一開始就卡住）
  // P0-A 續：打贏後若隊伍已無存活（同歸類邊界），同樣視為滅團，避免以傷換傷白嫖 Boss 獎勵後繼續走圖
  const runElves = (run.runElves ?? []).map((elf: any) => {
    const after = team?.find(x => (x.battleId || x.id) === (elf.battleId || elf.id));
    if (!after) return elf;
    return {...elf,maxHp:after.maxHp,survivalRule:after.survivalRule,currentHp:Math.min(after.maxHp,isAliveBySurvivalRule(after.currentHp,after.survivalRule)?after.currentHp:Math.max(0,after.currentHp)),skills:elf.skills.map((s: any,i: number)=>({...s,pp:after.skills[i]?.pp??s.pp})),explorationVitals:true};
  });
  const owned=[...runElves,...(run.warehouse??[])];
  const wiped = owned.length > 0 && !owned.some((e: any) => isAliveBySurvivalRule(e.currentHp, e.survivalRule));
  const victory = win && boss && battle.layer >= 6;
  const runOver = Boolean(wiped || victory);
  const runResult = victory ? 'victory' : wiped ? 'wiped' : undefined;
  return recordRunEvent({ ...run, layers, currentLayer, fuel, runElves, piratePrincipal:win||winner==='p2'?0:run.piratePrincipal, saerBeans:Math.max(0, run.saerBeans+beans+(win?(run.piratePrincipal??0):0)-retreatFee), earnedExp:run.earnedExp+exp, vouchers,
    collectibles:collectible ? [...run.collectibles,collectible] : run.collectibles, pendingBattle:null,
    runOver: runOver ? true : (run as any).runOver, runResult: runResult ?? (run as any).runResult,
    lastBattleResult:{ isWin:win,outcome:winner,beans,exp,collectible,recoveredPrincipal:win?(run.piratePrincipal??0):0,retreatFee,runOver,runResult }, lastSettledBattleId:id },`第${battle.layer}星區戰鬥：${winner==='p1'?'勝利':winner==='p2'?'敗北':winner==='exit'?'撤退':'平手'}，賽爾豆+${beans}、經驗+${exp}。`);
}
export function settleStoredBattle(storage: Storage, runId: string, id: string, winner: string, team?: any[]): any {
  const run = loadRun(storage); if (!run || run.runId !== runId) return null;
  const next = settleBattle(run,id,winner,team); return next === run ? run : saveRun(storage,next);
}
export function consumePotion(storage: Storage, runId: string, id: string, max: number): boolean {
  const run=loadRun(storage); if (!run || run.runId!==runId || run.pendingBattle?.id!==id || (run.potionUsage??0)>=max) return false;
  saveRun(storage,{...run,potionUsage:(run.potionUsage??0)+1}); return true;
}
/** Acknowledging a result is durable before the page can be unmounted by Back. */
export function acknowledgeBattleResult(storage:Storage,runId:string):any|null{
 const run=loadRun(storage);if(!run||run.runId!==runId||run.pendingBattle)return null;
 return run.lastBattleResult?saveRun(storage,{...run,lastBattleResult:null}):run;
}
export function moveRun(run: any, targetId: string): any | null {
  const layer=run.layers.find((l: any)=>l.id===run.currentLayer);
  const from=layer?.nodes.find((n: any)=>n.status==='current') ?? layer?.nodes.find((n: any)=>n.id.endsWith('-start'));
  const target=layer?.nodes.find((n: any)=>n.id===targetId);
  if (!Number.isFinite(run.fuel)||run.pendingBattle || run.lastBattleResult || run.runOver || !target || !from || from.id===targetId) return null;
  const cost=nodeTravelCost(from,target);if(cost===null||run.fuel<cost)return null;
  return recordRunEvent({...run,fuel:run.fuel-cost,layers:run.layers.map((l: any)=>l!==layer?l:{...l,nodes:l.nodes.map((n: any)=>n===target?{...n,status:'current'}:n===from?{...n,status:n.occupied?'occupied':'unvisited'}:n)})},`移動：${from.name??from.id} → ${target.name??target.id}，消耗${cost}燃料。`);
}
/** 招募確認才原子扣券／鑽石；失敗不改任何資源。pay＝使用的招募令等級，或 'diamond'（只付鑽石）。 */
export function recruitRun(run: any, pay: string, elf: any, cost: number, replaceIndex: number,destination:'team'|'warehouse'='team'): any | null {
  const voucher = pay !== 'diamond';
  if (run.pendingBattle||run.lastBattleResult||run.runOver||!Number.isFinite(cost) || cost<0 || !Number.isFinite(run.diamonds)||run.diamonds<cost || voucher&&!(run.vouchers?.[pay]>0)) return null;
  const team=[...run.runElves],warehouse=[...(run.warehouse??[])];
  if(destination==='warehouse')warehouse.push(elf);
  else if(replaceIndex>=0) {if(replaceIndex>=team.length)return null;warehouse.push(team[replaceIndex]);team[replaceIndex]=elf;}
  else {if(team.length>=6)return null;team.push(elf);}
  return recordRunEvent({...run,diamonds:run.diamonds-cost,vouchers:voucher?{...run.vouchers,[pay]:run.vouchers[pay]-1}:run.vouchers,runElves:team,warehouse,recruitOffer:null},`招募${elf.name}至${destination==='warehouse'?'倉庫':'出戰'}，${voucher?`消耗${pay}級令 1 張`:`支付${cost}鑽石`}。`);
}
/**
 * 燃料耗盡（2026-12-05）：目前節點已沒有可做的事、不在補給站、買不起燃料箱，且燃料不夠飛到任何一個節點 → 探索失敗。
 */
export const FUEL_BOX_COST = 100;
export function isFuelStranded(run: any): boolean {
  if (!run||run.pendingBattle||run.lastBattleResult||run.runOver||!Number.isFinite(run.fuel)) return false;
  const layer=run.layers?.find((l: any)=>l.id===run.currentLayer);
  const cur=layer?.nodes.find((n: any)=>n.status==='current') ?? layer?.nodes.find((n: any)=>n.id.endsWith('-start'));
  if (!layer||!cur) return false;
  if (cur.type==='heal'||cur.type==='shop'&&(run.saerBeans??0)>=FUEL_BOX_COST) return false;
  const done=cur.occupied||cur.status==='occupied'||!['combat','elite','boss','event_chance','event_destiny','growth'].includes(cur.type);
  if (!done) return false;
  const costs=layer.nodes.filter((n: any)=>n.id!==cur.id).map((n: any)=>nodeTravelCost(cur,n)).filter((c: number|null): c is number=>c!==null);
  return costs.length>0&&run.fuel<Math.min(...costs);
}
/**
 * 緊急拖航（2026-12-12）：燃料不夠飛到任何節點時不再直接判定失敗。
 * 拖到本星區最近的補給站（沒有就給剛好夠飛到最近節點的燃料），收 25% 賽爾豆（至少 60，不夠就收光）。
 */
export const RESCUE_MIN_FEE = 60;
export function rescueRun(run: any): any {
  const layer=run.layers?.find((l: any)=>l.id===run.currentLayer);
  const cur=layer?.nodes.find((n: any)=>n.status==='current') ?? layer?.nodes.find((n: any)=>n.id.endsWith('-start'));
  if (!layer||!cur) return strandRun(run);
  const beans=Math.max(0,run.saerBeans??0),fee=Math.min(beans,Math.max(RESCUE_MIN_FEE,Math.floor(beans*.25)));
  const heals=layer.nodes.filter((n: any)=>n.type==='heal'&&n.id!==cur.id).map((n: any)=>({n,c:nodeTravelCost(cur,n)??99})).sort((a: any,b: any)=>a.c-b.c);
  if (heals.length) {
    const to=heals[0].n;
    return recordRunEvent({...run,saerBeans:beans-fee,layers:run.layers.map((l: any)=>l!==layer?l:{...l,nodes:l.nodes.map((n: any)=>n.id===to.id?{...n,status:'current',occupied:false}:n===cur?{...n,status:n.occupied?'occupied':'unvisited'}:n)})},`緊急拖航：燃料耗盡，被拖回${to.name??'補給站'}，支付${fee}賽爾豆。`);
  }
  const need=Math.min(...layer.nodes.filter((n: any)=>n.id!==cur.id).map((n: any)=>nodeTravelCost(cur,n)??99));
  return recordRunEvent({...run,saerBeans:beans-fee,fuel:Math.max(run.fuel??0,need)},`緊急補給：燃料耗盡，補到 ${need} 點，支付${fee}賽爾豆。`);
}
export function strandRun(run: any): any {
  const result={isWin:false,outcome:'fuel_out',beans:0,exp:0,runOver:true,runResult:'fuel_out'};
  return recordRunEvent({...run,runOver:true,runResult:'fuel_out',lastBattleResult:result},`燃料耗盡：剩餘 ${run.fuel} 點，無法前往任何節點，探索失敗。`);
}
