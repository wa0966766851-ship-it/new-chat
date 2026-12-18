import { createLocalAIClient } from './client';
import { fallbackDecision } from './decision';
import { decisionKnowledge, repeatedAttack } from './knowledge';
import { buildDecisionContext } from './decisionContext';
import { providerPost, providerErrorText } from './providerApi';
import { briefTeam, cachedStrategicPlan } from './strategicPrefetch';
import { AI_SETTINGS_EVENT } from './settings';
import { aiLegalActions } from './actionPolicy';
import { isCriticalDecision } from './tactics';
import { evaluatePosition } from './evaluation';
import { checkElfDead } from '../elfAlive';
import {
  activePlanSlot,
  buildLocalDirective,
  shouldReplan,
  switchToFallbackPlan,
  type BattleDirective,
  type OpeningFocus,
} from './strategicDirective';
import { actionKey, opposite, type AISide, type AIRisk, type AIStyle, type DecisionRequest, type DecisionReport } from './types';

type LocalAI = Omit<ReturnType<typeof createLocalAIClient>, 'cancel'> & {cancel?: () => void};
type Job = {
  request: DecisionRequest;
  controller: AbortController;
  local: DecisionReport;
  localDone: boolean;
  modelDone: boolean;
  modelTimedOut?: boolean;
  model?: DecisionReport['model'];
  complete: Promise<unknown>;
};

const positionFields = ['p1','p2','p1Team','p2Team','p1Timers','p2Timers','p1Marks','p2Marks',
  'p1ItemInventory','p2ItemInventory','p1RegistryState','p2RegistryState','p1ElfState','p2ElfState',
  'p1ActiveIndex','p2ActiveIndex','isTyrDuelField'] as const;

function preparationMismatch(a: DecisionRequest, b: DecisionRequest) {
  if (a.side !== b.side || !!a.forced !== !!b.forced || a.state.turnNumber !== b.state.turnNumber) return 'turn-or-phase';
  const field = positionFields.find(key => a.state[key] !== b.state[key]);
  if (field) return field;
  if (a.potionRemaining !== b.potionRemaining) return 'potion-limit';
  if (JSON.stringify(a.settings) !== JSON.stringify(b.settings)) return 'settings';
  if (JSON.stringify(a.prdCounters) !== JSON.stringify(b.prdCounters) ||
      JSON.stringify(a.prngCounters) !== JSON.stringify(b.prngCounters)) return 'random-state';
}

function waitBudget(request: DecisionRequest): number {
  const local = request.settings.mode === 'planner' && request.settings.budgetMs >= 600 && isCriticalDecision(request)
    ? Math.max(1200, request.settings.budgetMs) : request.settings.budgetMs;
  // strategic 模式下平時不等待每回合模型請求，僅在 per_turn 模式才延長等待。
  if (request.settings.modelMode !== 'per_turn') return local;
  return request.settings.modelEnabled ? Math.max(local, (request.settings.modelTimeoutMs || 15000) + 300) : local;
}
/** 模型主導時，只有本地引擎「驗算過」會輸掉關鍵局面才否決。 */
const VETO_WORST_GAP = 120;
/** 模型主導時，模型自己都沒把握（信心低於此值）就沿用本地選擇。 */
const LEAD_MIN_CONFIDENCE = 0.35;

/** 模型簡報的威脅排序／分工表：只收我方與對手實際存在的 id，缺的沿用本地戰略圖。 */
function strategicMap(plan: any, cur: BattleDirective): Pick<BattleDirective, 'threatIds' | 'answers'> {
  const threatIds = Array.isArray(plan?.threatIds) && plan.threatIds.length ? plan.threatIds.map(String) : cur.threatIds;
  const answers = { ...(cur.answers || {}) };
  if (plan?.answers && typeof plan.answers === 'object') for (const [foe, own] of Object.entries(plan.answers)) if (typeof own === 'string') answers[foe] = own;
  return { threatIds, answers };
}

export function createAssistedAIClient(local: LocalAI = createLocalAIClient(), call = providerPost,
  isCurrent: (request:DecisionRequest)=>boolean = ()=>true) {
  let disposed = false, calls = 0, prepared: Job | undefined, active: Job | undefined;
  const directives: Partial<Record<AISide, BattleDirective>> = {};
  const prevSnapshots: Partial<Record<AISide, { report: DecisionReport; scoreTotal: number; coreAliveIds: string[] }>> = {};
  const planInFlight: Partial<Record<AISide, boolean>> = {};
  // Only reuse successful answers for the exact public DTO and candidate mapping.
  // Memory-only, short lived and bounded; no credentials or full battle state.
  const answers = new Map<string, {expires: number; answer: Record<string, any>}>();
  const invalidate = () => {
    answers.clear();
    prepared?.controller.abort();
    active?.controller.abort();
    prepared = undefined;
    local.cancel?.();
  };
  if (typeof window !== 'undefined') {
    window.addEventListener(AI_SETTINGS_EVENT,invalidate);
    window.addEventListener('storage',invalidate);
  }

  const isStrategic = (request: DecisionRequest) => request.settings.modelMode !== 'per_turn';

  const summarizeTeam = (elves: DecisionRequest['state']['p1Team']) => briefTeam(elves);

  function triggerRemotePlan(request: DecisionRequest, phase: 'opening' | 'replan', triggerReason?: string) {
    const side = request.side;
    if (!request.settings.modelEnabled || disposed || planInFlight[side] || calls >= 200) return;
    planInFlight[side] = true;
    const foe = opposite(side);
    const ownTeam = summarizeTeam(request.state[`${side}Team`]);
    const opponentTeam = summarizeTeam(request.state[`${foe}Team`]);
    const current = directives[side];
    const slot = current ? activePlanSlot(current) : undefined;
    const timeoutMs = request.settings.modelTimeoutMs || 15000;
    // 開局簡報優先用開戰前預取的結果（入場動畫期間已在背景跑），沒有才現場請求。
    const prefetched = phase === 'opening' ? cachedStrategicPlan(ownTeam, opponentTeam) : undefined;
    if (!prefetched) calls++;
    (prefetched ?? call('plan', {
      input: { phase, ownTeam, opponentTeam, triggerReason, currentPlan: slot ? { style: slot.style, risk: slot.risk } : undefined },
      timeoutMs,
      model: request.settings.modelName,
    })).then((plan: any) => {
      if (disposed || !plan) return;
      const cur = directives[side] ?? buildLocalDirective(request.state, side);
      const nextSlot = {
        style: plan.planAStyle as AIStyle,
        risk: plan.risk as AIRisk,
        openingFocus: plan.openingFocus as OpeningFocus,
        reason: phase === 'replan' ? `緊急重規劃：${triggerReason || '戰況突變'}` : '開局決策模型定式規劃',
      };
      if (phase === 'opening') {
        directives[side] = {
          ...cur,
          activePlan: 'A',
          planA: nextSlot,
          planB: { ...cur.planB, style: plan.planBStyle as AIStyle, risk: plan.risk as AIRisk },
          coreElfIds: Array.isArray(plan.coreElfIds) && plan.coreElfIds.length ? plan.coreElfIds : cur.coreElfIds,
          starterIndex: Number.isInteger(plan.starterIndex) ? plan.starterIndex : cur.starterIndex,
          ...strategicMap(plan, cur),
          source: 'model',
        };
      } else {
        directives[side] = {
          ...cur,
          activePlan: 'emergency',
          emergencyPlan: nextSlot,
          coreElfIds: Array.isArray(plan.coreElfIds) && plan.coreElfIds.length ? plan.coreElfIds : cur.coreElfIds,
          ...strategicMap(plan, cur),
          replanCount: cur.replanCount + 1,
          lastReplanTurn: request.state.turnNumber,
          lastReplanReason: triggerReason,
          source: 'model',
        };
      }
    }).catch(() => {
      // 背景規劃失敗時保留本地 Plan A/B，絕不影響正常回合推進。
    }).finally(() => {
      planInFlight[side] = false;
    });
  }

  function applyStrategicDirective(request: DecisionRequest): { req: DecisionRequest; directive?: BattleDirective; replanReason?: string } {
    if (!isStrategic(request)) return { req: request };
    const side = request.side;
    if (!directives[side] || request.state.turnNumber <= 1 && directives[side]!.generatedTurn > request.state.turnNumber) {
      directives[side] = buildLocalDirective(request.state, side);
      triggerRemotePlan(request, 'opening');
    }
    let dir = directives[side]!;
    let replanReason: string | undefined;
    const prev = prevSnapshots[side];
    if (prev && request.state.turnNumber > prev.report.turn) {
      const check = shouldReplan({
        prevReport: prev.report,
        prevScoreTotal: prev.scoreTotal,
        currState: request.state,
        side,
        directive: dir,
        prevCoreAliveIds: prev.coreAliveIds,
        repeatedAttack: repeatedAttack(request.state, side),
      });
      if (check.trigger) {
        replanReason = check.reason;
        dir = switchToFallbackPlan(dir, request.state.turnNumber, check.reason);
        directives[side] = dir;
        triggerRemotePlan(request, 'replan', check.reason);
      }
    }
    const slot = activePlanSlot(dir);
    return {
      req: {
        ...request,
        directive: dir,
        settings: { ...request.settings, style: slot.style, risk: slot.risk },
      },
      directive: dir,
      replanReason,
    };
  }

  function launch(rawRequest:DecisionRequest, warm:boolean): Job {
    const { req: request } = applyStrategicDirective(rawRequest);
    const controller = new AbortController();
    let draft:DecisionReport;
    /** 同一份快照與快速評估交給本地推演沿用，不再各自複製一次戰局。 */
    let prepared: Parameters<LocalAI['decide']>[2];
    try {
      const knowledge = decisionKnowledge(request.state, request.side);
      const repeated = repeatedAttack(request.state,request.side);
      draft = fallbackDecision({...request,state:knowledge.state,repeatedAttack:repeated},
        undefined,knowledge.assumptions);
      prepared = {state:knowledge.state,assumptions:knowledge.assumptions,repeatedAttack:repeated,fallback:draft};
    } catch {
      draft = fallbackDecision(request,'戰局快照不可序列化，僅採用合法保底行動。',[],true);
    }
    const job:Job = {request,controller,local:draft,localDone:false,modelDone:false,complete:Promise.resolve()};
    const budget = warm ? Math.max(1400,waitBudget(request)) : waitBudget(request);
    const started = performance.now();
    const reportLocal = (report:DecisionReport) => {
      job.local = {...report,elapsedMs:performance.now()-started};
    };
    const planner = local.decide({...request,shortlistSearch:true,settings:{...request.settings,budgetMs:budget}},
      reportLocal,prepared).then(reportLocal,()=>{
        job.local = {...job.local,fallbackReason:'本地推演未完成，沿用最後有效比較。'};
      }).finally(()=>{job.localDone=true;});
    const provider = !isStrategic(request) && request.settings.modelEnabled && !disposed && (warm || isCurrent(request))
      ? requestModel(job,draft,warm) : Promise.resolve();
    job.complete = Promise.all([planner,provider.finally(()=>{job.modelDone=true;})]);
    return job;
  }

  async function requestModel(job:Job, draft:DecisionReport, warm:boolean) {
    const {request,controller} = job;
    let context:ReturnType<typeof buildDecisionContext>;
    try { context = buildDecisionContext(request,draft); }
    catch { job.model={status:'unavailable',prepared:warm};return; }
    const {input,shortlist} = context;
    if (shortlist.length < 2) { job.model={status:'skipped',reason:'只有一個可選行動',prepared:warm}; return; }
    const cacheKey = JSON.stringify({input, model:request.settings.modelName,
      actions:shortlist.map(c=>actionKey(c.action))});
    const now = Date.now();
    for (const [key, value] of answers) if (value.expires <= now) answers.delete(key);
    const cached = answers.get(cacheKey);
    const recordAnswer = (answer:Record<string, any>, providerMs:number, cacheHit=false) => {
      const selected = /^a[0-7]$/.test(answer.choice) ? shortlist[Number(answer.choice.slice(1))] : undefined;
      job.model = {status:'local',confidence:answer.confidence,inputTokens:answer.inputTokens,choice:answer.choice,reason:answer.reason,modelName:answer.model,
        suggestedAction:selected?.action,suggestedLabel:selected?.label,providerMs,prepared:warm,cacheHit};
      return !!selected || answer.choice === 'local';
    };
    if (cached) {recordAnswer(cached.answer, 0, true);return;}
    if (calls >= 200) {job.model={status:'limit'};return;}
    const timeoutMs = request.settings.modelTimeoutMs || 15000;
    // 預備（玩家選招期間）也給完整時間：等玩家選完時，模型多半已經回覆。
    const timeout = setTimeout(()=>{
      job.modelTimedOut = true;
      controller.abort();
    },timeoutMs);
    const start = performance.now();
    try {
      calls++;
      // 前一個（預備）請求剛被取消時伺服器可能還在收尾：忙碌就稍等再試一次。
      const ask = () => call('decide',{input,timeoutMs,model:request.settings.modelName},controller.signal);
      const answer = await ask().catch(async (error:Error) => {
        if (!/忙碌/.test(error?.message || '') || controller.signal.aborted) throw error;
        await new Promise(resolve => setTimeout(resolve, 700));
        if (controller.signal.aborted) throw error;
        return ask();
      });
      if (controller.signal.aborted) return;
      if (recordAnswer(answer,performance.now()-start) && !disposed && (warm || isCurrent(request))) {
        // Copy only response fields consumed by choose(); never retain provider extras.
        const {choice,confidence,inputTokens,reason,model} = answer;
        answers.set(cacheKey,{expires:Date.now()+15000,answer:{choice,confidence,inputTokens,reason,model}});
        if (answers.size > 12) answers.delete(answers.keys().next().value!);
      }
    } catch (error) {
      const timedOut = job.modelTimedOut || (error as Error)?.name === 'AbortError';
      job.model={status:timedOut?'timeout':'error',error:timedOut?providerErrorText('TIMEOUT'):(error as Error)?.message || providerErrorText(''),
        prepared:warm,providerMs:performance.now()-start,modelName:request.settings.modelName};
    } finally {clearTimeout(timeout);}
  }

  function choose(job:Job, request:DecisionRequest): DecisionReport {
    const report = job.local, answer = job.controller.signal.aborted ? undefined : job.model;
    const legal = aiLegalActions(request);
    if (disposed || !isCurrent(request) || !legal.some(a=>actionKey(a)===actionKey(report.action)))
      return {...fallbackDecision(request,undefined,[],true),model:{status:'stale'}};
    if (isStrategic(request)) {
      const dir = directives[request.side];
      const slot = dir ? activePlanSlot(dir) : undefined;
      const scoreTotal = evaluatePosition(request.state, request.side, { ...request.settings, style: slot?.style || request.settings.style, risk: slot?.risk || request.settings.risk }, request.battleFormat).total;
      const team = request.state[`${request.side}Team`].map((e, i) => i === request.state[`${request.side}ActiveIndex`] ? request.state[request.side] : e);
      const coreAliveIds = (dir?.coreElfIds || []).filter(id => team.some(e => String(e.battleId || e.id) === id && !checkElfDead(e)));
      const outReport: DecisionReport = {
        ...report,
        directivePlan: dir?.activePlan,
        replanTriggered: dir?.lastReplanTurn === request.state.turnNumber ? dir.lastReplanReason : undefined,
      };
      prevSnapshots[request.side] = { report: outReport, scoreTotal, coreAliveIds };
      return outReport;
    }
    const suggested = answer?.suggestedAction;
    if (!answer && request.settings.modelEnabled) return {...report,model:{status:job.modelTimedOut?'timeout':'unavailable',error:job.modelTimedOut?providerErrorText('TIMEOUT'):'這一步沒有收到模型回覆'}};
    if (answer && !suggested && answer.choice === 'local') return {...report,model:{...answer,status:'agreed',localAction:report.action}};
    if (!answer || !suggested || !legal.some(a=>actionKey(a)===actionKey(suggested))) return {...report,model:answer};
    const same = actionKey(suggested)===actionKey(report.action);
    const baseline = report.candidates.find(c=>actionKey(c.action)===actionKey(report.action));
    const compared = report.candidates.find(c=>actionKey(c.action)===actionKey(suggested));
    const gap = baseline && compared ? baseline.score-compared.score : undefined;
    const close = gap!==undefined && gap<=Math.max(4,Math.abs(baseline!.score)*0.08);
    const conservative = request.settings.risk==='conservative';
    const threshold = close ? (conservative?0.35:0.25) : (conservative?0.65:0.55);
    // 已有引擎比較時，模型只能挑近似候選，不能蓋過已驗算的生死差異。
    const comparable = report.mode !== 'planner' || !!(close && baseline && compared &&
      compared.worst >= baseline.worst - 40 && (!compared.losesToLethalPotion || !!baseline.losesToLethalPotion));
    if ((request.settings.modelAuthority ?? 'lead') === 'lead' && !same && (answer.confidence ?? 0) < LEAD_MIN_CONFIDENCE)
      return {...report,model:{...answer,status:'low-confidence',localAction:report.action,scoreGap:gap,threshold:LEAD_MIN_CONFIDENCE}};
    if ((request.settings.modelAuthority ?? 'lead') === 'lead' && !same) {
      // 模型主導：本地引擎只當安全網，驗算過「會被藥劑擊殺」或「最差情況明顯更糟」才否決。
      const veto = !compared ? '本地引擎沒有這個行動的驗算'
        : compared.losesToLethalPotion && !baseline?.losesToLethalPotion ? '本地驗算：這一步會被對手藥劑擊殺'
        : report.mode === 'planner' && baseline && compared.samples > 0 && compared.worst < baseline.worst - VETO_WORST_GAP ? `本地驗算：最差情況差 ${Math.round(baseline.worst - compared.worst)} 分`
        : undefined;
      return {...report,action:veto?report.action:suggested,model:{...answer,status:veto?'vetoed':'used',veto,localAction:report.action,scoreGap:gap}};
    }
    const accepted = same || (comparable && (answer.confidence ?? 0)>=threshold);
    return {...report,action:accepted?suggested:report.action,model:{...answer,
      status: same?'agreed':accepted?'used':comparable?'low-confidence':'local',
      localAction:report.action,scoreGap:gap,threshold:same?undefined:threshold}};
  }

  return {
    start: () => local.start(),
    cancel: invalidate,
    sync: () => { if (active && !isCurrent(active.request)) active.controller.abort(); },
    prepare(request:DecisionRequest) {
      if (disposed || (request.settings.mode!=='planner' && !request.settings.modelEnabled) ||
        (prepared && !preparationMismatch(prepared.request, request))) return;
      if (prepared) invalidate();
      prepared = launch(request,true);
    },
    async decide(request:DecisionRequest):Promise<DecisionReport> {
      const started = performance.now(), cached = prepared;
      const mismatch = cached && preparationMismatch(cached.request, request);
      const hit = !!cached && !mismatch;
      if (cached && !hit) invalidate();
      prepared = undefined;
      const job = hit ? cached! : launch(request,false);
      active = job;
      const budget = waitBudget(request);
      let timer:ReturnType<typeof setTimeout> | undefined;
      try {
        await Promise.race([job.complete,new Promise<void>(resolve=>{
          timer = setTimeout(resolve,Math.max(0,budget-(performance.now()-started)));
        })]);
        const modelWaitExpired = !!job.modelTimedOut || (!job.modelDone && request.settings.modelEnabled);
        if (modelWaitExpired) job.controller.abort();
        const report = choose(job,request);
        return {...report,selectionWaitMs:performance.now()-started,
          timedOut:report.timedOut || !job.localDone,
          timing:{preparation:hit?'hit':cached?'miss':'none',preparationMismatch:mismatch,localMs:report.elapsedMs,waitBudgetMs:budget,
            firstSweepMs:report.firstSweepMs,workerStartupMs:report.workerStartupMs,modelMs:job.model?.providerMs,modelWaitExpired}};
      } finally {
        if (timer) clearTimeout(timer);
        if (active===job) active=undefined;
      }
    },
    dispose() {
      disposed=true;invalidate();local.dispose();
      if (typeof window!=='undefined') {
        window.removeEventListener(AI_SETTINGS_EVENT,invalidate);
        window.removeEventListener('storage',invalidate);
      }
    },
    getDirective: (side: AISide) => directives[side],
  };
}

/** 選 Ban / BP 階段專用：透過單次批次決策產出建議禁用順位與首發索引。 */
export async function requestBanRecommendation(
  ownTeam: { id: string; name: string; type: string; roleHint?: string }[],
  opponentTeam: { id: string; name: string; type: string; roleHint?: string }[],
  settings: Pick<DecisionRequest['settings'], 'modelName' | 'modelTimeoutMs'>,
  call = providerPost,
) {
  return call('plan', {
    input: { phase: 'ban', ownTeam, opponentTeam },
    timeoutMs: settings.modelTimeoutMs || 15000,
    model: settings.modelName,
  });
}
