import { decisionKnowledge, recentBattleEvents } from './knowledge';
import { gamePlanFor, kitBriefForModel } from './gamePlan';
import { actionKey, type DecisionReport, type DecisionRequest } from './types';
import { BATTLE_ITEMS, getItemCategory } from '../../utils/battleHelpers';
import { PEAK_TURN_LIMIT } from '../turnLimit';
import { checkElfDead } from '../elfAlive';
import { lethalPotion } from './tactics';
import { potionRecoveryBlocked, repeatableFatalSurvival } from './mechanicAwareness';
import type {BattleState} from '../../components/BattleManager';

export function decisionStillCurrent(request:DecisionRequest,now?:BattleState):boolean {
  return !!now && !now.winner && now.turnNumber===request.state.turnNumber && now.phase===request.state.phase
    && (now[request.side].battleId || now[request.side].id)===(request.state[request.side].battleId || request.state[request.side].id)
    && (!!request.forced || (!now[`${request.side}SelectedSkill`] && !now[`${request.side}SelectedItem`] && now[`${request.side}SwitchIndex`] == null));
}

const text = (value:unknown, max=500) => typeof value === 'string' ? value.slice(0,max) : '';
const numericMap = (value:unknown) => Object.fromEntries(Object.entries(value || {}).filter(([,v]) => typeof v === 'number' && Number.isFinite(v)));
/** 網路 DTO 用欄位白名單建立，絕不序列化整個 BattleState／隱藏選招／PRNG。 */
export function buildDecisionContext(request: DecisionRequest, report: DecisionReport) {
  const {state,assumptions} = decisionKnowledge(request.state,request.side);
  const brief = (e:typeof state.p1) => ({name:text(e.name,60),type:text(e.type,40),hp:e.currentHp,maxHp:e.maxHp,
    statuses:numericMap(e.battleStatuses),extra:!!e.isExtra,vanished:!!e.isVanished});
  const active = (e:typeof state.p1) => ({...brief(e), shield:e.shield, barrier:e.barrier,
    stats:numericMap(e.calculatedStats),stages:numericMap(e.statStages),
    skills:e.skills.slice(0,5).map(s=>({name:text(s.name,70),type:s.type,category:s.category,power:s.power,pp:s.pp,priority:s.priority})),
    soul:text(e.soulMark?.description,420),
    kit:kitBriefForModel(e)});
  const enemy = request.side === 'p1' ? 'p2' : 'p1';
  const recent = recentBattleEvents(request.state, request.side).map(l => ({turn:l.turn,event:l.text}));
  const threats = (side: typeof enemy) => ({
    repeatableFatalSurvival: repeatableFatalSurvival(state[side]),
    recoveryBlocked: potionRecoveryBlocked(state, side),
    possibleEnemyPotionDamage: lethalPotion(state, side, request.potionRemaining)?.amount,
  });
  const alive = (side: 'p1'|'p2')=>state[`${side}Team`].filter(e=>!e.isExtra&&!e.isVanished&&!checkElfDead(e)).length;
  const effects = (side:'p1'|'p2')=>({
    timers:state[`${side}Timers`].filter(t=>t.remaining>0).slice(0,10).map(t=>({name:text(t.name,50),remaining:t.remaining})),
    marks:state[`${side}Marks`].slice(0,10).map(m=>({name:text(m.name,50),count:m.count})),
  });
  const unique = new Map(report.candidates.map(c => [actionKey(c.action),c]));
  const ranked = [...unique.values()].sort((a,b) => b.score-a.score);
  const shortlist: typeof ranked = [];
  const pushUnique = (c?: (typeof ranked)[number]) => {
    if (c && shortlist.length < 8 && !shortlist.includes(c)) shortlist.push(c);
  };
  const itemMeta = (c: (typeof ranked)[number]) =>
    c.action.kind === 'item' ? BATTLE_ITEMS.find(i => i.id === (c.action as {id:string}).id) : undefined;
  const recoveryCats = new Set(['hp', 'pp', 'hybrid', 'regen', 'cleanse']);
  const tacticalCats = new Set(['offense', 'inflict', 'buff', 'special']);

  // 分桶保底制（上限 8 席）：避免藥劑或冷門關鍵變招被本地排名截斷，確保決策模型看得到各類代表。
  pushUnique(unique.get(actionKey(report.action))); // 1. 本地引擎首選
  pushUnique(ranked.find(c => c.action.kind === 'skill' && state[request.side].skills[c.action.slot]?.category !== '屬性')); // 2. 最佳攻擊技
  pushUnique(ranked.find(c => c.action.kind === 'skill' && state[request.side].skills[c.action.slot]?.category === '屬性')); // 3. 最佳屬性／強化／控場技
  pushUnique(ranked.find(c => c.action.kind === 'switch')); // 4. 最佳聯防換人
  pushUnique(ranked.find(c => { const m = itemMeta(c); return m ? recoveryCats.has(getItemCategory(m)) : false; })); // 5. 最佳回復／解除藥劑
  pushUnique(ranked.find(c => { const m = itemMeta(c); return m ? tacticalCats.has(getItemCategory(m)) : false; })); // 6. 最佳干擾／異常／特殊藥劑
  for (const c of ranked) {
    if (shortlist.length >= 8) break;
    pushUnique(c);
  }

  const ownAliveCount = alive(request.side);
  const foeAliveCount = alive(enemy);
  const battlePhase = (state.turnNumber <= 3 && ownAliveCount >= 5 && foeAliveCount >= 5)
    ? 'opening'
    : (ownAliveCount <= 2 || foeAliveCount <= 2 || (request.battleFormat === 'peak_6v6' && state.turnNumber >= 38))
      ? 'endgame'
      : 'midgame';
  const ownHpRatio = Number((state[request.side].currentHp / Math.max(1, state[request.side].maxHp)).toFixed(3));
  const tacticalState = {
    battlePhase,
    stalledSameMove: !!request.repeatedAttack,
    ownHpRatio,
    lowHpFodder: ownHpRatio <= 0.2 && ownAliveCount > 1 && !Object.values(state[request.side].statStages || {}).some(v => Number(v) >= 2),
  };

  // 與本地 AI 共用同一份「開局選定打法」先驗：從精靈資料自動推導，新精靈零配置。
  const ownPlan = gamePlanFor(state[request.side]);
  const opponentPlan = gamePlanFor(state[enemy]);
  return {input:{context:{turn:state.turnNumber,actingSide:request.side,forcedReplacement:!!request.forced,style:request.settings.style,
    tacticalState,
    gamePlan:{own:{archetype:ownPlan.archetype,focus:ownPlan.focus,avoid:ownPlan.avoid,reason:text(ownPlan.reason,200)},
      opponent:{archetype:opponentPlan.archetype,focus:opponentPlan.focus,avoid:opponentPlan.avoid,reason:text(opponentPlan.reason,200)}},
    format:request.battleFormat,mode:request.specialMode,risk:request.settings.risk,
    own:active(state[request.side]),opponent:active(state[enemy]),
    ownTeam:state[`${request.side}Team`].slice(0,12).map(brief),
    opponentTeam:state[`${enemy}Team`].slice(0,12).map(brief),
    living:{own:alive(request.side),opponent:alive(enemy)},
    turnsToLimit:request.battleFormat==='peak_6v6'?Math.max(0,PEAK_TURN_LIMIT-state.turnNumber+1):undefined,
    ownEffects:effects(request.side),opponentEffects:effects(enemy),ownThreats:threats(request.side),opponentThreats:threats(enemy),recent,assumptions},
    candidates:shortlist.map((c,index) => ({id:`a${index}`,label:text(c.label,300),score:c.score,
      details:{reason:text(c.reason,180),strategyBonus:c.strategyBonus,worst:c.worst,best:c.best,samples:c.samples,
        skill:c.action.kind==='skill' ? text(state[request.side].skills[c.action.slot]?.description,260) : undefined,
        item:c.action.kind === 'item' ? text(BATTLE_ITEMS.find(i => i.id === (c.action as {id:string}).id)?.description) : undefined}}))},shortlist};
}
