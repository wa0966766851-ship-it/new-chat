import type { Elf, Skill } from '../../types';
import type { BattleState } from '../../components/BattleManager';
import type { AIHook } from './hooks';
import { recentBattleEvents } from './knowledge';
import type { AISide, AIStyle, PlannedAction } from './types';

/**
 * AI 大局觀策略原型（gamePlan）。
 *
 * 設計原則（2026-12-08）：
 * - 新精靈零配置：從精靈的 type / 種族值 / 技能列表自動推導打法原型，
 *   不依賴硬編碼 id 名單。唯一特例表只是可選覆寫，不參與通用邏輯。
 * - 只加減候選分數，不改合法性、不改傷害公式、不改 state。
 * - 失誤學習：從已結算 log 找最近同招的壞結果，這次降權（帶冷卻與衰減）。
 * - Worker 隔離：hooks.ts 的 strategyAdjustment 直接回退到 gamePlanBonus，
 *   search.ts 呼叫它，Worker 也載入同一份模組 → 新精靈在兩邊都自動覆蓋。
 */

export interface GamePlan {
  archetype: AIStyle;
  focus: string[];
  avoid: string[];
  reason: string;
}

export interface WeaknessPlan {
  prefer: string[];
  reason: string;
}

const clamp = (n: number) => Math.max(-100, Math.min(100, Number.isFinite(n) ? n : 0));

interface Stats {
  hp: number;
  atk: number;
  def: number;
  spatk: number;
  spdef: number;
  speed: number;
}

/** 只讀數值：優先用即時能力值，其次種族值；缺欄位補 0，不拋錯。 */
function readStats(elf: Elf): Stats {
  const raw = { ...(elf.baseStats || {}), ...(elf.calculatedStats || {}) } as Partial<Stats>;
  return {
    hp: Number(raw.hp) || 0,
    atk: Number(raw.atk) || 0,
    def: Number(raw.def) || 0,
    spatk: Number(raw.spatk) || 0,
    spdef: Number(raw.spdef) || 0,
    speed: Number(raw.speed) || 0,
  };
}

const hpRatio = (elf: Elf) =>
  Math.max(0, Math.min(1, (Number(elf.currentHp) || 0) / Math.max(1, Number(elf.maxHp) || 1)));

/** 從技能描述／效果欄位推導效果關鍵詞（純讀，不改字）。 */
function skillTokens(skill: Skill): string[] {
  const text = `${skill.description || ''} ${(skill as any).effectDetail || ''} ${(skill as any).effectType || ''}`;
  const tokens: string[] = [];
  if (/控制|睡眠|麻痹|麻痺|冰封|害怕|沉默|束縛|束缚|定身|空定|癱瘓|瘫痪|繳械|缴械|status_inflict/.test(text)) tokens.push('control');
  if (/吸取|恢復|恢复|回復|回复|治癒|治愈|吸血|回血|治療|治疗|absorb|heal/.test(text)) tokens.push('sustain');
  if (/強化|强化|提升|全屬性|全属性|buff|stat_up/.test(text) || /[+＋][12]/.test(text)) tokens.push('setup');
  if ((Number(skill.priority) || 0) > 0 || /先制/.test(text)) tokens.push('priority');
  if (/免疫|反彈|反弹|護盾|护盾|護罩|护罩|屏障|守護|守护|protect|shield/.test(text)) tokens.push('protect');
  if (/無效|无效|消除|清除|封印|封鎖|封锁|禁止|降低|下降|dispel|stat_down/.test(text)) tokens.push('disrupt');
  if (/pp/i.test(text) && /歸零|归零|清除|減少|减少|消耗|清空/.test(text)) tokens.push('ppDrain');
  if (/致命|暴擊|暴击|必殺|必杀|crit/.test(text)) tokens.push('crit');
  if (skill.isSureHit || /必中/.test(text)) tokens.push('sure');
  return tokens;
}

/** 系別傾向：只當作無明顯數值偏向時的弱先驗。 */
const TYPE_STYLE: Record<string, AIStyle> = {
  '火': 'aggressive', '戰鬥': 'aggressive', '战斗': 'aggressive', '格鬥': 'aggressive', '格斗': 'aggressive',
  '龍': 'aggressive', '龙': 'aggressive',
  '水': 'sustain', '草': 'sustain', '聖靈': 'sustain', '圣灵': 'sustain', '自然': 'sustain', '飛行': 'sustain', '飞行': 'sustain',
  '冰': 'disruptive', '超能': 'disruptive', '暗影': 'disruptive', '惡': 'disruptive', '恶': 'disruptive', '混沌': 'disruptive',
  '鋼': 'defensive', '钢': 'defensive', '機械': 'defensive', '机械': 'defensive', '岩石': 'defensive', '地面': 'defensive',
  '普通': 'balanced', '電': 'balanced', '电': 'balanced', '無': 'balanced', '无': 'balanced',
};

const STYLE_FOCUS: Record<AIStyle, string> = {
  aggressive: 'power', disruptive: 'control', defensive: 'protect',
  sustain: 'sustain', attrition: 'ppDrain', balanced: 'power',
};

const ACTIONABLE = new Set([
  'power', 'physical', 'special', 'control', 'disrupt', 'sustain',
  'protect', 'ppDrain', 'priority', 'setup', 'crit', 'blessing',
]);

/** 自動推導打法原型：新精靈零配置，it/type/技能/種族值皆納入。 */
export function deriveGamePlan(elf: Elf): GamePlan {
  const skills = Array.isArray(elf.skills) ? elf.skills : [];
  const stats = readStats(elf);
  const attacks = skills.filter(skill => skill.category !== '屬性');
  const statusSkills = skills.filter(skill => skill.category === '屬性');
  const tokens = new Set(skills.flatMap(skillTokens));
  const maxPower = Math.max(0, ...attacks.map(skill => Number(skill.power) || 0));

  // 用「自身佔比」而非絕對門檻，等級／自訂數值不同也一致。
  const combat = Math.max(1, stats.atk + stats.def + stats.spatk + stats.spdef + stats.speed);
  const rAtk = stats.atk / combat, rSpA = stats.spatk / combat;
  const rDef = stats.def / combat, rSpD = stats.spdef / combat, rSpd = stats.speed / combat;
  const physicalBias = rAtk / Math.max(0.01, rSpA);
  const specialBias = rSpA / Math.max(0.01, rAtk);
  const bulk = rDef + rSpD, offense = rAtk + rSpA;

  const focus: string[] = [], avoid: string[] = [];
  const typeStyle = TYPE_STYLE[elf.type] || 'balanced';
  let archetype: AIStyle = 'balanced';
  let reason = '均衡：無明顯偏向';
  const choose = (style: AIStyle, nextFocus: string[], why: string) => {
    archetype = style;
    focus.push(...nextFocus);
    reason = why;
  };

  if (tokens.has('control') && statusSkills.length >= 2) {
    choose('disruptive', ['control', 'priority'], '多控制技：干擾對手節奏');
  } else if (tokens.has('sustain') && bulk >= offense * 1.15) {
    choose('attrition', ['sustain', 'ppDrain'], '高雙防＋續航：消耗戰');
  } else if (tokens.has('protect')) {
    choose('defensive', ['protect', 'setup'], '保護／反制傾向：穩守反擊');
  } else if (maxPower >= 150 && (physicalBias >= 1.15 || specialBias >= 1.15)) {
    choose('aggressive', ['power', physicalBias >= specialBias ? 'physical' : 'special', 'crit'], '高威力主力技：強攻收割');
  } else if (tokens.has('setup') && bulk >= offense) {
    choose('defensive', ['setup', 'protect'], '強化＋耐久：穩守反擊');
  } else if (bulk >= offense * 1.3) {
    choose('attrition', ['ppDrain', 'sustain'], '耐久偏向：磨盤消耗');
  } else if (tokens.has('sustain')) {
    choose('sustain', ['sustain', 'priority'], '續航技能：持久作戰');
  } else if (typeStyle !== 'balanced') {
    choose(typeStyle, [STYLE_FOCUS[typeStyle]], `${elf.type || '未知'}系傾向：${STYLE_FOCUS[typeStyle]}`);
  } else if (physicalBias >= 1.15) {
    choose('aggressive', ['physical', 'power'], '物攻偏向');
  } else if (specialBias >= 1.15) {
    choose('aggressive', ['special', 'power'], '特攻偏向');
  }

  // 弱點紀錄：只描述「不要跟對方比什麼」，不會影響合法性。
  if (rSpD < rDef * 0.75) avoid.push('special-exchange');
  else if (rDef < rSpD * 0.75) avoid.push('physical-exchange');
  if (rSpd < 0.125) avoid.push('speed-contest');
  const lowPp = skills.filter(skill =>
    !skill.ppUnlimited && Number(skill.pp) > 0 && (skill.currentPp ?? skill.pp) <= 2).length;
  if (lowPp >= 2) avoid.push('pp-waste');

  if (!focus.some(token => ACTIONABLE.has(token))) focus.push('power');
  return {
    archetype,
    focus: [...new Set(focus)],
    avoid: [...new Set(avoid)],
    reason,
  };
}

/** 少量特殊精靈特例覆寫（可選；不影響通用推導）。 */
const OVERRIDES: Record<string, (elf: Elf) => GamePlan> = {
  // 聖光·莫妮卡（5062）：自然祝福層數為核心資源，避免無謂消耗。
  '5062': () => ({
    archetype: 'disruptive',
    focus: ['control', 'ppDrain', 'priority', 'blessing'],
    avoid: ['waste-setup'],
    reason: '自然祝福／瓊華之庇：控制與 PP 消耗為核心',
  }),
  '聖光·莫妮卡': () => ({
    archetype: 'disruptive',
    focus: ['control', 'ppDrain', 'priority', 'blessing'],
    avoid: ['waste-setup'],
    reason: '自然祝福／瓊華之庇：控制與 PP 消耗為核心',
  }),
};

export function gamePlanFor(elf: Elf): GamePlan {
  const override = OVERRIDES[String(elf.id)] || OVERRIDES[elf.name];
  return override ? override(elf) : deriveGamePlan(elf);
}

/** 弱點針對：從對手種族值／技能推導偏好招式類型。 */
export function targetWeaknessPlan(opponent: Elf, self: Elf): WeaknessPlan {
  const stats = readStats(opponent);
  const prefer: string[] = [];
  const reasons: string[] = [];
  if (stats.spdef < stats.def * 0.85) {
    prefer.push('special');
    reasons.push('對手特防偏低');
  }
  if (stats.def < stats.spdef * 0.85) {
    prefer.push('physical');
    reasons.push('對手物防偏低');
  }
  if (hpRatio(opponent) < 0.35) {
    prefer.push('power', 'priority');
    reasons.push('對手殘血，優先收割');
  }
  const opponentSkills = Array.isArray(opponent.skills) ? opponent.skills : [];
  if (opponentSkills.filter(skill => skill.category === '屬性').length >= 3) {
    prefer.push('disrupt', 'priority');
    reasons.push('對手多屬性技，優先干擾');
  }
  if ((Number(opponent.shield) || 0) > 0 || (Number(opponent.barrier) || 0) > 0) {
    prefer.push('disrupt');
    reasons.push('對手有護盾／屏障，先干擾');
  }
  // PP 吃緊時應速戰速決，不是繼續消耗。
  const ownSkills = Array.isArray(self.skills) ? self.skills : [];
  const lowPp = ownSkills.filter(skill =>
    !skill.ppUnlimited && Number(skill.pp) > 0 && (skill.currentPp ?? skill.pp) <= 2).length;
  if (lowPp >= 2) {
    prefer.push('power', 'priority');
    reasons.push('自身 PP 吃緊，改採速攻');
  }
  return { prefer: [...new Set(prefer)], reason: reasons.join('；') };
}

/** 失誤學習：從已結算 log 找最近同招的壞結果，給予冷卻＋衰減式降權。 */
export function mistakePenalty(state: BattleState, side: AISide, action: PlannedAction): { penalty: number; reason: string } {
  if (action.kind !== 'skill') return { penalty: 0, reason: '' };
  const self = state[side];
  if (!self) return { penalty: 0, reason: '' };
  const skill = (self.skills || [])[action.slot];
  if (!skill?.name) return { penalty: 0, reason: '' };

  const now = Number(state.turnNumber) || 0;
  const events = recentBattleEvents(state, side);
  const window = 4;
  const selfName = self.name || '';
  const marker = `【${selfName}】使用了【${skill.name}】`;
  const used = events.filter(event => event.turn >= now - window && event.text.includes(marker));
  const turns = new Set(used.map(event => event.turn));
  if (turns.size < 2) return { penalty: 0, reason: '' };

  const first = Math.min(...turns), last = Math.max(...turns);
  const viewed = events.filter(event => event.turn >= first);
  const opponent = state[side === 'p1' ? 'p2' : 'p1'];
  const opponentName = opponent?.name || '';
  // 對手陣亡是好事，不算失誤；自身陣亡才算。
  const selfDeath = viewed.some(event =>
    /陣亡/.test(event.text) && event.text.includes(selfName) && !(opponentName && event.text.includes(opponentName)));
  const countered = viewed.some(event =>
    /無效|无效|抵抗|免疫|未命中|沒有|没有|反制|反擊|反击|失效/.test(event.text) && !/陣亡/.test(event.text));

  let raw = Math.min(10, turns.size * 4);
  const reasons = [`連續 ${turns.size} 回合使用【${skill.name}】未見改善`];
  if (countered) {
    raw += 6;
    reasons.push('近期遭反制／效果無效');
  }
  if (selfDeath) {
    raw += 8;
    reasons.push('近期使用後自身陣亡');
  }
  const decay = Math.max(0, 1 - Math.max(0, now - last) / 6);
  const penalty = -Math.min(20, Math.round(raw * decay));
  return { penalty, reason: penalty < 0 ? reasons.join('；') : '' };
}

/** 組合成 AIHook 的戰略加分（只加減分，不改 state）。 */
export function gamePlanBonus(state: BattleState, side: AISide, action: PlannedAction) {
  const self = state[side];
  if (!self) return { bonus: 0, reason: '' };
  const plan = gamePlanFor(self);
  const opponent = state[side === 'p1' ? 'p2' : 'p1'];
  let bonus = 0;
  const reasons: string[] = [];

  if (action.kind === 'skill' && opponent) {
    const skill = (self.skills || [])[action.slot];
    if (skill) {
      const tokens = new Set(skillTokens(skill));
      const weak = targetWeaknessPlan(opponent, self);
      let offensive = 0;
      if (weak.prefer.includes('special') && skill.category === '特殊') {
        offensive += 10;
        reasons.push(weak.reason || '針對低特防');
      }
      if (weak.prefer.includes('physical') && skill.category === '物理') {
        offensive += 10;
        reasons.push(weak.reason || '針對低物防');
      }
      if (weak.prefer.includes('power') && (Number(skill.power) || 0) >= 150) {
        offensive += 8;
        reasons.push('收割');
      }
      if (weak.prefer.includes('priority') && ((Number(skill.priority) || 0) > 0 || tokens.has('priority'))) {
        offensive += 7;
        reasons.push('搶先手');
      }
      if (weak.prefer.includes('disrupt') && tokens.has('control')) {
        offensive += 8;
        reasons.push('干擾');
      }
      if (plan.focus.includes('physical') && skill.category === '物理') offensive += 4;
      if (plan.focus.includes('special') && skill.category === '特殊') offensive += 4;
      if (plan.focus.includes('power') && (Number(skill.power) || 0) > 0) offensive += 3;
      if (plan.focus.includes('control') && tokens.has('control')) offensive += 5;
      if (plan.focus.includes('sustain') && tokens.has('sustain')) offensive += 4;
      if (plan.focus.includes('protect') && tokens.has('protect')) offensive += 4;
      if (plan.focus.includes('ppDrain') && tokens.has('ppDrain')) offensive += 4;
      bonus += Math.min(18, offensive);
    }
  }

  const mistake = mistakePenalty(state, side, action);
  bonus += mistake.penalty;
  if (mistake.reason) reasons.push(mistake.reason);
  return {
    bonus: clamp(bonus),
    reason: [...new Set(reasons.filter(Boolean))].join('；') || `${plan.archetype}：${plan.reason}`,
  };
}

/**
 * 可選的顯式註冊 API：若呼叫端想把 gamePlan 包成 AIHook 註冊到 hooks.ts，
 * 傳入 registerAIHook 即可。一般情況不需要——`strategyAdjustment` 已在
 * 查不到显式 id hook 時自動呼叫 `gamePlanBonus`（見 hooks.ts），
 * 而 `search.ts` 呼叫 `strategyAdjustment`，所以 Worker 與主執行緒皆自動覆蓋。
 *
 * 显式 id hook 仍然優先；這個 wildcard 只補上沒有显式 hook 的所有精靈。
 */
export const GAME_PLAN_HOOK_ID = '*';
let installed = false;
export function installGamePlanHooks(register: (id: string, hook: AIHook) => void) {
  if (installed) return;
  installed = true;
  register(GAME_PLAN_HOOK_ID, {
    strategy: (state: BattleState, side: AISide, action: PlannedAction) => gamePlanBonus(state, side, action),
  });
}

/** 餵給決策模型的 Kit 結構摘要：每招列出 node/cond/op（只讀可見資料，不含隱藏選招）。 */
export function kitBriefForModel(elf: Elf): { skills: {name:string;type:string;category:string;power:number;priority:number;nodeOps:string[]}[]; soulNodeOps:string[] } {
  const describe = (entry:any): string => {
    const node = String(entry.node || '');
    const clause = entry.params?.clause;
    const ops: string[] = [];
    if (clause?.body && Array.isArray(clause.body)) {
      for (const stmt of clause.body) {
        const conds = Array.isArray(stmt.cond) ? stmt.cond.map((c:any)=>c.c).filter(Boolean) : [];
        const acts = Array.isArray(stmt.acts) ? stmt.acts : [];
        for (const a of acts) if (a && typeof a.op === 'string') {
          const p = a.p || {};
          const target = p.side ? ':' + p.side : '';
          const key = p.status || p.id || p.kind || '';
          ops.push(node + (conds.length ? '[' + conds.join('+') + ']' : '') + '>' + a.op + target + (key ? '(' + key + ')' : ''));
        }
      }
    }
    return ops.slice(0, 4).join(',');
  };
  const skills = (elf.skills || []).slice(0, 6).map((sk:any) => ({
    name: String(sk.name || '').slice(0, 40), type: String(sk.type || '').slice(0, 20),
    category: String(sk.category || ''), power: Number(sk.power || 0), priority: Number(sk.priority || 0),
    nodeOps: Array.isArray(sk.kit) ? sk.kit.slice(0, 6).map(describe).filter(Boolean) : [],
  }));
  const soul:any = (elf as any).soulMark;
  const soulNodeOps = soul && Array.isArray(soul.kit) ? soul.kit.slice(0, 8).map(describe).filter(Boolean) : [];
  return { skills, soulNodeOps };
}
