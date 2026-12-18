import type { Elf } from '../../types';
import { providerPost } from './providerApi';
import { readAISettings } from './settings';

/**
 * 戰略簡報預取（2026-12-14）：決策模型一次要 20 秒以上，等到第 1 回合才問就來不及影響開局。
 * 改在「確定陣容、按下開戰」的當下送出，入場動畫與前幾回合期間在背景完成；
 * 戰鬥中第一次需要時直接取用，不再重複請求。只存在記憶體，10 分鐘過期。
 */
export interface TeamBrief { id: string; name: string; type: string; maxHp?: number; speed?: number; roleHint?: string }
export const briefTeam = (elves: readonly Elf[]): TeamBrief[] => elves.filter(e => !e.isExtra).slice(0, 6).map(e => ({
  id: String(e.battleId || e.id), name: e.name, type: e.type, maxHp: e.maxHp, speed: e.calculatedStats?.speed,
  roleHint: e.skills?.slice(0, 4).map(s => s.name).join('/'),
}));
/** 以名稱＋屬性比對（開戰前的隊伍可能還沒有戰鬥 id）。 */
export const teamSignature = (own: readonly TeamBrief[], opp: readonly TeamBrief[]) => own.map(e => e.name + e.type).join(',') + '|' + opp.map(e => e.name + e.type).join(',');

const TTL = 10 * 60_000;
const cache = new Map<string, { at: number; plan: Promise<any>; own: TeamBrief[]; opp: TeamBrief[] }>();

export function cachedStrategicPlan(own: readonly TeamBrief[], opp: readonly TeamBrief[]): Promise<any> | undefined {
  const hit = cache.get(teamSignature(own, opp));
  if (!hit) return;
  if (Date.now() - hit.at > TTL) { cache.delete(teamSignature(own, opp)); return; }
  // 預取時的 id 可能不是戰鬥 id：依同名同屬性的位置換成現在的 id。
  const ids = new Map<string, string>();
  hit.own.forEach((e, i) => own[i] && ids.set(e.id, own[i].id));
  hit.opp.forEach((e, i) => opp[i] && ids.set(e.id, opp[i].id));
  const map = (id: unknown) => ids.get(String(id)) ?? String(id);
  return hit.plan.then(plan => plan && {
    ...plan,
    coreElfIds: Array.isArray(plan.coreElfIds) ? plan.coreElfIds.map(map) : plan.coreElfIds,
    banPriority: Array.isArray(plan.banPriority) ? plan.banPriority.map(map) : plan.banPriority,
    threatIds: Array.isArray(plan.threatIds) ? plan.threatIds.map(map) : plan.threatIds,
    answers: plan.answers && typeof plan.answers === 'object' ? Object.fromEntries(Object.entries(plan.answers).map(([k, v]) => [map(k), map(v)])) : plan.answers,
  });
}

/** 開戰前預取；沒開模型、或每回合模式時不做事。回傳是否送出。 */
export function prefetchStrategicPlan(ownTeam: readonly Elf[], opponentTeam: readonly Elf[], call = providerPost): boolean {
  const settings = readAISettings();
  if (!settings.modelEnabled || settings.modelMode === 'per_turn') return false;
  const own = briefTeam(ownTeam), opp = briefTeam(opponentTeam);
  if (!own.length || !opp.length || cachedStrategicPlan(own, opp)) return false;
  const plan = Promise.resolve(call('plan', { input: { phase: 'opening', ownTeam: own, opponentTeam: opp }, timeoutMs: settings.modelTimeoutMs || 15000, model: settings.modelName }))
    .catch(() => undefined);
  cache.set(teamSignature(own, opp), { at: Date.now(), plan, own, opp });
  if (cache.size > 8) cache.delete(cache.keys().next().value!);
  return true;
}

export function clearStrategicPlanCache() { cache.clear(); }

/** 選禁階段（命運之輪等）：請 NONO 的戰略模型排出禁用順位；沒開模型或失敗時回傳 undefined，由本地演算法保底。 */
export function requestBanBrief(ownTeam: TeamBrief[], opponentTeam: TeamBrief[], call = providerPost): Promise<string[] | undefined> | undefined {
  const settings = readAISettings();
  if (!settings.modelEnabled || !ownTeam.length || !opponentTeam.length) return;
  return Promise.resolve(call('plan', { input: { phase: 'ban', ownTeam, opponentTeam }, timeoutMs: settings.modelTimeoutMs || 15000, model: settings.modelName }))
    .then((plan: any) => Array.isArray(plan?.banPriority) ? plan.banPriority.map(String) : undefined)
    .catch(() => undefined);
}

/** 模型禁用順位與本地禁用合併：先取模型排序中確實在對方池裡的，不足再用本地補滿。 */
export function mergeBans(model: readonly string[] | undefined, local: readonly string[], pool: readonly string[], count: number): string[] {
  const valid = new Set(pool), out: string[] = [];
  for (const id of [...(model || []), ...local]) if (valid.has(id) && !out.includes(id) && out.length < count) out.push(id);
  return out;
}
