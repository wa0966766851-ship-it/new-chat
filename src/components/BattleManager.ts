import { Elf, Skill, BattleLog, BattleItem } from "../types";
import { Timer } from "../battle/timers";
import { Mark } from "../battle/marks";
import { switchBattleSide, writeScopedRegistry, addScopedTimer, setBattleSideMarks, replaceBattleElfMarks, type ElfScopeSnapshot } from "../battle/stateScopes";
import type { AddContext } from "../battle/timers";
import { skillSlot } from '../battle/skillSlot';
import type { BattleItemInventory } from '../battle/itemInventory';
import { createBattleItemInventory, isUnlimitedInventory } from '../battle/itemInventory';
import { normalizePpPatch } from '../battle/ppTransitions';
import { trackIllusionStatWrite } from '../battle/illusionStats';

export interface TurnDamageStats {
  skillDmg: number;
  fixedDmg: number;
  percentDmg: number;
  trueDmg: number;
  hpChange: number;
  heal: number;
  lastType: 'skill' | 'crit' | 'fixed' | 'percent' | 'true' | 'absorb' | 'heal' | 'adjust_up' | 'adjust_down' | null;
  lastAmount?: number;
}

export interface LastActionInfo {
  side: 'p1' | 'p2';
  targetElfName: string;
  amount: number;
  type: 'skill' | 'crit' | 'fixed' | 'percent' | 'true' | 'absorb' | 'heal' | 'adjust_up' | 'adjust_down';
  label: string;
}

export type BattlePhase = 
  | "p1_select" 
  | "p2_select" 
  | "resolving" 
  | "forced_switch_p1" 
  | "forced_switch_p2" 
  | "forced_switch_both" 
  | "game_over";

export interface EffectItem {
  type: 'damage' | 'heal' | 'adjust_hp' | 'environment_damage' | 'potion_damage' | 'instant_kill' | 'status' | 'stat_change' | 'log' | 'notice' | 'animation' | 'switch' | 'death';
  side: 'p1' | 'p2';
  data: any;
  delay?: number;
  /** 只在效果佇列內使用，識別一次效果及其衍生反應。 */
  chainId?: number;
  /** 傷害因果鏈：引發這個效果的反應者（battle/reactionChain.ts）。 */
  causeChain?: readonly string[];
}

export interface BattleState {
  /** 中央場地（場地環境 env_* 由戰鬥內讀取） */
  fieldId?: string;
  /** 場地環境快照（開戰時解析）。 */ fieldEnvironment?: import('../battle/fieldEnvironment').FieldEnvironment;
  p1ItemInventory?: BattleItemInventory;
  p2ItemInventory?: BattleItemInventory;
  /** 套裝 id（傷害鉤子／異常附加前的套裝效果由此讀取） */
  p1Suit?: string;
  p2Suit?: string;
  /** 星際探索藏品 id */
  p1Relics?: string[];
  p2Relics?: string[];
  p1Team: Elf[];
  p2Team: Elf[];
  p1ActiveIndex: number;
  p2ActiveIndex: number;
  p1: Elf;
  p2: Elf;
  p1StartHp: number;
  p2StartHp: number;
  turnNumber: number;
  phase: BattlePhase;
  logs: BattleLog[];
  p1SelectedSkill: Skill | null;
  p2SelectedSkill: Skill | null;
  p1SwitchIndex: number | null;
  p2SwitchIndex: number | null;
  p1SelectedItem: BattleItem | null;
  p2SelectedItem: BattleItem | null;
  winner: string | null;
  isAutoBattle: boolean;
  p1LastDamage: number;
  p2LastDamage: number;
  lastDamage: number;
  p1TurnStats: TurnDamageStats;
  p2TurnStats: TurnDamageStats;
  p1RegistryState: Record<string, any>;
  p2RegistryState: Record<string, any>;
  p1ElfState?: Record<string, ElfScopeSnapshot>;
  p2ElfState?: Record<string, ElfScopeSnapshot>;
  p1Timers: Timer[];
  p2Timers: Timer[];
  p1Marks: Mark[];
  p2Marks: Mark[];
  activeSkillAnim: any;
  floatingDamagePopups: any[];
  isTyrDuelField: boolean;
  consoleShake: { p1: boolean; p2: boolean };
  damageDealt: Record<string, number>;
  lastActionInfo?: LastActionInfo | null;
}

export type BattleAction =
  | { type: 'SET_ITEM_INVENTORY'; side: 'p1' | 'p2'; inventory: BattleItemInventory }
  | { type: 'UPDATE_ELF'; side: 'p1' | 'p2'; elf: Partial<Elf>; targetId?: string }
  | { type: 'UPDATE_TEAM'; side: 'p1' | 'p2'; team: Elf[] }
  | { type: 'MOVE_ELF_TO_END'; side: 'p1' | 'p2'; battleId: string }
  | { type: 'SET_ACTIVE_INDEX'; side: 'p1' | 'p2'; index: number }
  | { type: 'SET_PHASE'; phase: BattlePhase }
  | { type: 'ADD_LOG'; log: BattleLog }
  | { type: 'SET_SKILL'; side: 'p1' | 'p2'; skill: Skill | null }
  | { type: 'SET_SWITCH_INDEX'; side: 'p1' | 'p2'; index: number | null }
  | { type: 'SET_ITEM'; side: 'p1' | 'p2'; item: BattleItem | null }
  | { type: 'SET_WINNER'; winner: string | null }
  | { type: 'SET_AUTO_BATTLE'; isAuto: boolean }
  | { type: 'SET_START_HP'; side: 'p1' | 'p2'; hp: number }
  | { type: 'SET_TURN'; turn: number }
  | { type: 'UPDATE_TURN_STATS'; side: 'p1' | 'p2'; stats: Partial<TurnDamageStats> }
  | { type: 'UPDATE_REGISTRY_STATE'; side: 'p1' | 'p2'; state: Record<string, any> }
  | { type: 'UPDATE_SCOPED_REGISTRY_STATE'; side: 'p1' | 'p2'; owner: Elf; state: Record<string, any> }
  | { type: 'SET_TIMERS'; side: 'p1' | 'p2'; timers: Timer[] }
  | { type: 'ADD_SCOPED_TIMER'; side: 'p1' | 'p2'; owner: Elf; timer: Timer; context?: AddContext }
  | { type: 'SET_SCOPED_TIMERS'; side: 'p1' | 'p2'; ownerId:string; timers:Timer[]; ownerTimers?:Timer[] }
  | { type: 'SET_MARKS'; side: 'p1' | 'p2'; marks: Mark[] }
  | { type: 'SET_LAST_DAMAGE'; side: 'p1' | 'p2'; damage: number }
  | { type: 'SET_LAST_ACTION_INFO'; info: LastActionInfo | null }
  | { type: 'ADD_DAMAGE_POPUP'; popup: any }
  | { type: 'REMOVE_DAMAGE_POPUP'; id: string }
  | { type: 'SET_SKILL_ANIM'; anim: any }
  | { type: 'SET_TYR_FIELD'; active: boolean }
  | { type: 'SET_SHAKE'; side: 'p1' | 'p2'; isShaking: boolean }
  | { type: 'TRACK_DAMAGE'; amount: number; elfName: string }
  | { type: 'FORCED_SWITCH'; side: 'p1' | 'p2'; index: number; newElf: Elf }
  | { type: 'RESET_BATTLE'; initialState: Partial<BattleState> }
  | { type: 'REPLACE_STATE'; state: BattleState };

const MAX_LOGS = 400;

export const battleReducer = (state: BattleState, action: BattleAction): BattleState => {
  switch (action.type) {
    case 'SET_ITEM_INVENTORY':
      return { ...state, [`${action.side}ItemInventory`]: action.inventory };
    case 'UPDATE_ELF':
      if (action.side === 'p1') {
        const newTeam = [...state.p1Team];
        const targetIndex = action.targetId
          ? newTeam.findIndex((elf) => (elf.battleId || elf.id) === action.targetId || elf.id === action.targetId)
          : state.p1ActiveIndex;
        if (targetIndex < 0) return state;
        const resolvedIndex = targetIndex;
        const before = newTeam[resolvedIndex] || state.p1;
        const newElf = { ...before, ...normalizePpPatch(trackIllusionStatWrite(before, action.elf),before) };
        newTeam[resolvedIndex] = newElf;
        const isActive = resolvedIndex === state.p1ActiveIndex;
        const next = {
          ...state, 
          p1: isActive ? newElf : state.p1,
          p1Team: newTeam,
        };
        return action.elf.marks ? replaceBattleElfMarks(next,'p1',newElf,action.elf.marks) : next;
      } else {
        const newTeam = [...state.p2Team];
        const targetIndex = action.targetId
          ? newTeam.findIndex((elf) => (elf.battleId || elf.id) === action.targetId || elf.id === action.targetId)
          : state.p2ActiveIndex;
        if (targetIndex < 0) return state;
        const resolvedIndex = targetIndex;
        const before = newTeam[resolvedIndex] || state.p2;
        const newElf = { ...before, ...normalizePpPatch(trackIllusionStatWrite(before, action.elf),before) };
        newTeam[resolvedIndex] = newElf;
        const isActive = resolvedIndex === state.p2ActiveIndex;
        const next = {
          ...state, 
          p2: isActive ? newElf : state.p2,
          p2Team: newTeam,
        };
        return action.elf.marks ? replaceBattleElfMarks(next,'p2',newElf,action.elf.marks) : next;
      }
    case 'UPDATE_TEAM':
      return action.side === 'p1' 
        ? { ...state, p1Team: action.team }
        : { ...state, p2Team: action.team };
    case 'MOVE_ELF_TO_END': {
      // 只改背包順序並校正在場索引；不是切換，不觸發登場／下場。
      const teamKey = `${action.side}Team` as 'p1Team' | 'p2Team', indexKey = `${action.side}ActiveIndex` as 'p1ActiveIndex' | 'p2ActiveIndex';
      const team = state[teamKey] || [], from = team.findIndex(e => (e.battleId || e.id) === action.battleId);
      if (from < 0 || from === team.length - 1) return state;
      const active = team[(state as any)[indexKey]];
      const nextTeam = [...team.slice(0, from), ...team.slice(from + 1), team[from]];
      return { ...state, [teamKey]: nextTeam, [indexKey]: Math.max(0, nextTeam.indexOf(active)) } as any;
    }
case 'SET_ACTIVE_INDEX':
      return switchBattleSide(state, action.side, action.index);
    case 'SET_START_HP':
      return action.side === 'p1'
        ? { ...state, p1StartHp: action.hp }
        : { ...state, p2StartHp: action.hp };
    case 'SET_PHASE':
      return { ...state, phase: action.phase };
    case 'ADD_LOG': {
      // 日誌上限，避免長時間對戰後陣列無限成長
      const next = state.logs.length >= MAX_LOGS ? state.logs.slice(-(MAX_LOGS - 1)) : state.logs.slice();
      next.push(action.log);
      return { ...state, logs: next };
    }
    case 'SET_SKILL': {
      // 複製一份：效果處理可能改寫本次行動的技能（如威力），不可污染精靈技能欄位上的原物件
      const slot = skillSlot(state[action.side], action.skill);
      const picked = action.skill ? { ...action.skill, battleSlot: slot >= 0 ? slot : undefined } : null;
      return action.side === 'p1'
        ? { ...state, p1SelectedSkill: picked }
        : { ...state, p2SelectedSkill: picked };
    }
    case 'SET_SWITCH_INDEX':
      return action.side === 'p1'
        ? { ...state, p1SwitchIndex: action.index }
        : { ...state, p2SwitchIndex: action.index };
    case 'SET_ITEM':
      return action.side === 'p1'
        ? { ...state, p1SelectedItem: action.item }
        : { ...state, p2SelectedItem: action.item };
    case 'SET_WINNER':
      return { ...state, winner: action.winner };
    case 'SET_AUTO_BATTLE':
      return { ...state, isAutoBattle: action.isAuto };
    case 'SET_TURN':
      return { ...state, turnNumber: action.turn };
    case 'UPDATE_TURN_STATS':
      if (action.side === 'p1') {
        return { ...state, p1TurnStats: { ...state.p1TurnStats, ...action.stats } };
      } else {
        return { ...state, p2TurnStats: { ...state.p2TurnStats, ...action.stats } };
      }
    case 'UPDATE_REGISTRY_STATE':
      return action.side === 'p1'
        ? { ...state, p1RegistryState: { ...state.p1RegistryState, ...action.state } }
        : { ...state, p2RegistryState: { ...state.p2RegistryState, ...action.state } };
    case 'UPDATE_SCOPED_REGISTRY_STATE':
      return writeScopedRegistry(state, action.side, action.owner, action.state);
    case 'SET_TIMERS':
      return { ...state, [`${action.side}Timers`]: action.timers };
    case 'SET_SCOPED_TIMERS': {
      const key=`${action.side}ElfState` as const,bank=state[key]||{},snapshot=bank[action.ownerId];
      return {...state,[`${action.side}Timers`]:action.timers,...(action.ownerTimers!==undefined?{[key]:{...bank,[action.ownerId]:{...(snapshot||{registry:{}}),timers:action.ownerTimers}}}:{})};
    }
    case 'ADD_SCOPED_TIMER':
      return addScopedTimer(state, action.side, action.owner, action.timer, action.context);
    case 'SET_MARKS':
      return setBattleSideMarks(state, action.side, action.marks);
    case 'SET_LAST_DAMAGE':
      if (action.side === 'p1') {
        return { ...state, p1LastDamage: action.damage, lastDamage: action.damage };
      } else {
        return { ...state, p2LastDamage: action.damage, lastDamage: action.damage };
      }
    case 'SET_LAST_ACTION_INFO':
      return { ...state, lastActionInfo: action.info };
    case 'ADD_DAMAGE_POPUP':
      return { ...state, floatingDamagePopups: [...state.floatingDamagePopups, action.popup] };
    case 'REMOVE_DAMAGE_POPUP':
      return { ...state, floatingDamagePopups: state.floatingDamagePopups.filter(p => p.id !== action.id) };
    case 'SET_SKILL_ANIM':
      return { ...state, activeSkillAnim: action.anim };
    case 'SET_SHAKE':
      return { ...state, consoleShake: { ...state.consoleShake, [action.side]: action.isShaking } };
    case 'SET_TYR_FIELD':
      return { ...state, isTyrDuelField: action.active };
    case 'TRACK_DAMAGE':
      return { 
        ...state, 
        damageDealt: { 
          ...state.damageDealt, 
          [action.elfName]: (state.damageDealt[action.elfName] || 0) + action.amount 
        } 
      };
case 'FORCED_SWITCH': {
      const teamKey = action.side === 'p1' ? 'p1Team' : 'p2Team';
      const team = [...state[teamKey]];
      team[action.index] = action.newElf;
      return switchBattleSide({ ...state, [teamKey]: team }, action.side, action.index);
    }
    case 'REPLACE_STATE':
      return action.state;
    case 'RESET_BATTLE':
      return { ...state, p1ElfState: {}, p2ElfState: {},
        p1ItemInventory: state.p1ItemInventory ? createBattleItemInventory(isUnlimitedInventory(state.p1ItemInventory)) : undefined,
        p2ItemInventory: state.p2ItemInventory ? createBattleItemInventory(isUnlimitedInventory(state.p2ItemInventory)) : undefined,
        ...action.initialState };
    default:
      return state;
  }
};
