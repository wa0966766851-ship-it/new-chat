import {battleFormAsset} from './battleFormPresentation';
import {appearanceElf} from './illusionPresentation';
import {waitPetFormTransition} from './petFormTransitions';
import {animationModeFor} from './animationSettings';
/** 播放層只保存已結算的紀錄，永遠不寫回 BattleState。 */
import { DEFAULT_BATTLE_ANIMATION, effectiveAnimationSettings, animationSpeed, type BattleAnimationSettings } from './animationSettings';
import { damagePopupLabel, noticeVariant } from './damagePopupStyle';
import { formatCompactHud } from '../utils/formatBigNumber';
import {readyPetTiming,observePetPlayback,petRecoveryTimeout,degradePet,type PetAction} from './petAnimationRegistry';
import {routeUltimate} from './petActionRouting';
export type PresentationKind = 'skill' | 'fixed' | 'percent' | 'heal' | 'true' | 'adjust_up' | 'adjust_down' | 'notice' | 'potion_backlash' | 'environment';
export interface PresentationEvent {
  side: 'p1' | 'p2'; elfId: string; type: PresentationKind;
  amount: number; delta: number; before: number; after: number; maxHp: number;
  label?: string; text?: string; isCrit?: boolean; immediate?: boolean;
  /** 附屬標籤（例：附加效果失效）：跟著同一筆傷害跳字顯示，不另佔一段播放時間。 */
  tags?: string[];
  /** 0／負體力仍存活的事件不應視為陣亡播放邊界。 */
  alive?: boolean;
  /** 播放通道（由播放層填入）：決定受哪個動畫開關控制。 */
  channel?: PresentationChannel;
  /** 攻擊傷害的克制標示（原廠：克制／微弱／普通／無效） */
  effectiveness?: Effectiveness;
  /** 只同步體力、不顯示跳字。 */
  silent?: boolean;
  /** 攻擊方與技能名（技能名顯示在攻擊方本體上） */
  sourceSide?: 'p1' | 'p2'; skillName?: string; skillType?: string;
}
export type Effectiveness = '克制' | '微弱' | '普通' | '無效';
export function effectivenessLabel(typeMultiplier: unknown): Effectiveness | undefined {
  if (typeof typeMultiplier !== 'number' || !Number.isFinite(typeMultiplier)) return undefined;
  return typeMultiplier <= 0 ? '無效' : typeMultiplier > 1 ? '克制' : typeMultiplier < 1 ? '微弱' : '普通';
}
/**
 * 彈出數字停留時間（毫秒，2026-11-08 調整：舊值 1300／1000／340 每筆約 1.6 秒，一回合累積 6～8 秒，使用者反映延遲過高）。
 * 依據：跳字進場 280ms＋辨識一個數字約 400～600ms；技能紅字是主角多留一點，其他（粉傷、回血、真傷）次之；
 * 退場動畫 280ms，需等它播完（避免殘留交疊），等 300ms。
 * 同一批連續多筆（例如回合末多段結算）逐筆遞減到 60%，讀得到又不拖。
 */
export const POPUP_HOLD_MS = { skill: 800, other: 600, exit: 300 };
/**
 * 幻化（外觀換成另一隻精靈）與額外行動的演出時間（2026-11-08 使用者回報「馬上就跳完」）：
 * - 幻化：外觀切換後留一拍讓人看清楚變成誰（簡易演出另播變身閃光）；精靈動作模式先等變身片段，再留短暫停頓。
 * - 額外行動（簡易演出）：原本只閃 0.4 秒亮光，改為至少 0.7 秒的衝刺＋金色光暈，與一般出招區分。
 */
export const ILLUSION_BEAT_MS = { simple: 750, actions: 300 };
export const EXTRA_ANIM_MIN_MS = 700;
const illusionKey = (elf: any) => elf ? `${elf.battleId || elf.id}|${elf.illusion?.target?.name ?? ''}|${elf.illusion?.target?.skinId ?? ''}` : '';
export const POPUP_HOLD_MIN_RATIO = 0.6;
export function popupHoldMs(isSkill: boolean, indexInBatch: number): number {
  const base = isSkill ? POPUP_HOLD_MS.skill : POPUP_HOLD_MS.other;
  return Math.round(base * Math.max(POPUP_HOLD_MIN_RATIO, 1 - 0.12 * Math.max(0, indexInBatch)));
}
export type PresentationChannel = 'damage' | 'extra' | 'potion' | 'roundEnd';
export class BattlePresentation {
  turnNumber = 1;
  hp = new Map<string, number>();
  popups: any[] = [];
  /**
   * 畫面看到的戰鬥狀態：引擎整批算完後以 stage() 排進播放時間軸，播到該點才換成這份狀態
   * （日誌、異常圖示、能力等級、phase 都跟著動畫進度走；體力另由 hp 表逐筆播放）。
   */
  view: any = null;
  /** 出招動畫（原本寫在 BattleState.activeSkillAnim）。 */
  skillAnim: any = null;
  /** 受擊晃動側（DSH 20261020 規格：非致命受擊晃動延到收尾與體變化同幀播放）。 */
  shakeSide: 'p1' | 'p2' | null = null;
  /** 幻化變身閃光中的一側（播放層驅動，UI 依此播變身效果）。 */
  morphSide: { p1: boolean; p2: boolean } = { p1: false, p2: false };
  /** 出手期間的真實傷害：先收集，同精靈合併為一筆白字後再播（DSH 20261020：多筆統一，避免逐筆串行卡頓）。 */
  private truePending: PresentationEvent[] = [];
  private mergeTruePending(): PresentationEvent[] {
    const merged = new Map<string, PresentationEvent>();
    for (const e of this.truePending) {
      const k = this.key(e);
      const prev = merged.get(k);
      merged.set(k, prev ? { ...prev, amount: prev.amount + e.amount, delta: prev.delta + e.delta, after: e.after, maxHp: e.maxHp, alive: e.alive } : { ...e });
    }
    this.truePending = [];
    return [...merged.values()];
  }
  /** 時間軸上尚未播完的段數；> 0 代表畫面還落後於引擎。 */
  private pending = 0;
  get busy() { return this.pending > 0 || this.skillAnim !== null; }
  /** 排入時間軸：前面的演出播完才執行（不等待也不阻擋引擎）。 */
  private schedule(step: () => void | Promise<void>): Promise<void> {
    this.pending++;
    this.tail = this.tail.then(async () => {
      try { if (this.active) await step(); }
      catch (error) { console.error('[battle presentation]', error); }
      finally { this.pending--; }
    });
    return this.tail;
  }
  /** 引擎提交的狀態：播到這裡時畫面才換成它。 */
  stage(state: any): Promise<void> {
    if (!this.active) return Promise.resolve();
    if (this.view === null) { this.view = state; this.notify(); return this.tail; }
    return this.schedule(async () => {
      await this.recovery;if(!this.active)return;
      const changed=(['p1','p2'] as const).filter(side=>{
        const before=this.view?.[side+'Team']?.[this.view?.[side+'ActiveIndex']],after=state?.[side+'Team']?.[state?.[side+'ActiveIndex']];
        if(!before||!after||(before.battleId||before.id)!==(after.battleId||after.id)||animationModeFor(this.settings(),after)!=='actions')return false;
        const source=(elf:any,s:any)=>battleFormAsset(appearanceElf(elf),elf.illusion?undefined:s?.[side+'RegistryState']);
        return source(before,this.view)!==source(after,state);
      });
      // 幻化開始／解除（同一隻在場精靈的外觀身分改變）：靜態模式與快速模式不留時間。
      const morph=(['p1','p2'] as const).filter(side=>{
        const before=this.view?.[side+'Team']?.[this.view?.[side+'ActiveIndex']],after=state?.[side+'Team']?.[state?.[side+'ActiveIndex']];
        return !!before&&!!after&&(before.battleId||before.id)===(after.battleId||after.id)&&illusionKey(before)!==illusionKey(after)&&animationModeFor(this.settings(),after)!=='static';
      });
      if(morph.length&&!this.fast()){this.morphSide={p1:morph.includes('p1'),p2:morph.includes('p2')};}
      this.view = state; this.notify();
      await Promise.all(changed.map(side=>waitPetFormTransition(side,state[side+'Team'][state[side+'ActiveIndex']])));
      if(morph.length&&!this.fast()){
        const actions=morph.some(side=>animationModeFor(this.settings(),state[side+'Team'][state[side+'ActiveIndex']])==='actions');
        await this.pause(actions?ILLUSION_BEAT_MS.actions:ILLUSION_BEAT_MS.simple);
        this.morphSide={p1:false,p2:false};this.notify();
      }
    });
  }
  /** 出招動畫：排在前面的演出之後；duration 毫秒（快速模式為 0）。 */
  animate(anim: any, duration: number, enabled = true): Promise<void> {
    if (!this.active || !enabled) return Promise.resolve();
    return this.schedule(()=>this.playAnimation(anim,duration));
  }
  private async playAnimation(anim:any,duration:number):Promise<void> {
      await this.recovery;
      if(!this.active)return;
      // ProportionalSprite 以幻化後的外觀登記播放器；等待方也必須使用同一身分。
      // 戰鬥本體的名稱／皮膚仍是原值，直接拿它查詢會漏掉已就緒的長片段，
      // 退回 700ms 短演出並在收招前切掉下一次額外行動。
      const combatOwner=this.view?.[`${anim.side}Team`]?.[this.view?.[`${anim.side}ActiveIndex`]];
      const owner=combatOwner?appearanceElf(combatOwner):undefined;
      const sequence:PetAction=routeUltimate(anim.category==='extra'?'extra':anim.category==='property'?'cp':anim.category==='special'?'sa':'attack',anim,!!owner&&!!readyPetTiming(anim.side,owner,'ultimate'));
      // 額外行動演出者一律是在場的主戰精靈（額外精靈沿用主戰精靈的額外行動序列）；該精靈沒有額外序列時退回屬性技(cp)序列。
      const timing=owner?readyPetTiming(anim.side,owner,sequence)??(sequence==='extra'?readyPetTiming(anim.side,owner,'cp'):undefined):undefined;
      if(timing&&!this.fast()) {
        const isExtraAnim=anim.category==='extra';
        // 先訂閱再通知 React：命中放行紅字，收招則阻擋下一次出手。
        let hit!:()=>void,complete!:()=>void;
        const impact=new Promise<void>(r=>{hit=r;});
        this.recovery=new Promise<void>(r=>{complete=r;});
        // 額外行動收招期間：下一個行動的跳字要等收招完成（額外行動自己的紅字仍在命中時播出）。
        if(isExtraAnim)this.extraRecoveryActive=true;
        let settled=false;
        const finish=()=>{if(settled)return;settled=true;clearTimeout(endTimer);off();this.animationCancels.delete(finish);if(isExtraAnim)this.extraRecoveryActive=false;hit();complete();if(this.active&&this.skillAnim===anim){this.skillAnim=null;this.notify();}};
        const off=observePetPlayback(anim.side,owner,event=>{if(event.sequence!==sequence)return;if(event.type==='marker'&&event.marker?.name==='action_hit')hit();if(event.type==='complete'||event.type==='cancel')finish();});
        // 收招等待上限＝片段長度＋寬限（petRecoveryTimeout）。逾時代表播放器停住：降級為靜態圖並記錄，戰鬥繼續，
        // 不再被動畫無限鎖住。背景分頁暫停播放屬正常，只放行不降級。標記只控制演出，不執行戰鬥積木。
        const endTimer=setTimeout(()=>{if(!settled&&!(typeof document!=='undefined'&&document.hidden))degradePet(anim.side,owner,'timeout');finish();},petRecoveryTimeout(timing.duration));
        this.animationCancels.add(finish);
        this.skillAnim=anim;this.notify();
        await impact;
        return;
      }
      this.skillAnim = anim;
      try {
        this.notify();
        if (!this.fast()) await this.pause(anim?.category==='extra'?Math.max(duration,EXTRA_ANIM_MIN_MS):duration);
      } finally {
        this.skillAnim = null; this.notify();
      }
  }
  private recovery:Promise<void>=Promise.resolve();
  private extraRecoveryActive=false;
  private animationCancels=new Set<()=>void>();
  /** 回合數顯示：播到回合收尾才換。 */
  setTurn(n: number): Promise<void> { return this.schedule(() => { this.turnNumber = n; this.notify(); }); }
  private deferred: PresentationEvent[] = [];
  private dead = new Set<string>();
  /** 已排入播放（含尚未播完）的預定體力；用於對帳直接改體力的效果。 */
  private planned = new Map<string, number>();
  private tail = Promise.resolve();
  private active = true;
  private sequence = 0;
  private cancelWait?: () => void;
  /** 額外行動節點中的技能傷害：先收集，節點結束只播一次。 */
  private extraDepth = 0;
  /** 是否在某隻精靈的出手流程中。出手外（回合開始／結束等節點）的技能傷害不即時播，留到回合末或致死時。 */
  private inAction = true;
  /** 出手中致死的非紅字（真傷、粉傷等）：先讓出招與紅字播完，出手結束（或陣亡判定）時再結算。 */
  private fatalPending = false;
  setInAction(v: boolean) {
    this.inAction = v;
    // 出手結束仍未附著到傷害跳字的標籤（例：屬性技能的附加效果失效）→ 單獨播一次。
    if (!v && this.tagPending.size) { const left = [...this.tagPending.values()].flat(); this.tagPending.clear(); void this.enqueue(left); }
    // DSH 20261020：出手結束——真傷合併池清空（併入 flush 一次播出）。
    if (!v && (this.fatalPending || this.truePending.length)) { this.fatalPending = false; void this.flush(); }
  }
  /**
   * 出招時目標已被前置傷害擊敗：技能傷害不落地、不修改戰鬥體力。
   * displayAmount 有已算出的傷害值時，照常顯示紅字（暴擊、克制標示）；沒有（計算前就已倒下）則不顯示跳字，絕不補 0。
   */
  skippedAttack(side: 'p1' | 'p2', elf: { id: string; battleId?: string; currentHp: number; maxHp: number },
    sourceSide: 'p1' | 'p2', skillName: string, displayAmount = 0,
    shown?: { isCrit?: boolean; label?: string; effectiveness?: Effectiveness; skillType?:string }): Promise<void> {
    const amount = Number.isFinite(displayAmount) ? Math.max(0, Math.floor(displayAmount)) : 0;
    return this.record({ side, elfId: elf.battleId || elf.id, type: 'skill', amount, delta: 0,
      before: elf.currentHp, after: elf.currentHp, maxHp: elf.maxHp, alive: true, sourceSide, skillName, silent: amount <= 0,
      isCrit: shown?.isCrit, label: shown?.label, effectiveness: shown?.effectiveness, skillType:shown?.skillType });
  }
  private extraPending: PresentationEvent[] = [];
  constructor(private notify: () => void, private fast: () => boolean,
    private settings: () => BattleAnimationSettings = () => DEFAULT_BATTLE_ANIMATION) {}
  private visible(e: PresentationEvent) {
    const team=this.view?.[`${e.side}Team`];
    const elf=team?.find((elf:any)=>(elf.battleId||elf.id)===e.elfId);
    const s = effectiveAnimationSettings(this.settings(),elf);
    return e.channel === 'extra' ? s.extra : e.channel === 'potion' ? s.potion : e.channel === 'roundEnd' ? s.roundEnd : s.damage;
  }
  /** 開始額外行動節點；期間的紅字合併成一筆，不論額外行動幾次。 */
  beginExtra() { this.extraDepth++; }
  /** 結束額外行動節點：紅字播完後多播一次（合併）。 */
  endExtra(): Promise<void> {
    if (this.extraDepth > 0) this.extraDepth--;
    if (this.extraDepth > 0) return this.tail;
    return this.enqueue(this.mergeExtra());
  }
  private mergeExtra(): PresentationEvent[] {
    const pending = this.extraPending.splice(0);
    const merged = new Map<string, PresentationEvent>();
    for (const e of pending) {
      const key = this.key(e);
      const previous = merged.get(key);
      merged.set(key, previous ? { ...previous, amount: previous.amount + e.amount, delta: previous.delta + e.delta,
        after: e.after, maxHp: e.maxHp, isCrit: previous.isCrit || e.isCrit, alive: e.alive } : { ...e });
    }
    return [...merged.values()].map(e => ({ ...e, type: 'skill' as const, channel: 'extra' as const, label: '額外行動', skillName: e.skillName || '額外行動' }));
  }
  private key(e: Pick<PresentationEvent, 'side' | 'elfId'>) { return `${e.side}:${e.elfId}`; }
  /**
   * 播放規則（依原廠）：
   * - 出手：（藥劑綠字）→ 出招 → 紅字技能傷害（克制標示、實際傷害值）→ 額外行動合併紅字。
   * - 技能傷害＝受屬性克制影響的傷害，發生當下即播（含回合開始等節點，不另外重排）。
   * - 固定／百分比／回血／體力調整：延到回合結束，依精靈合併為「體力淨變化」一筆；正→綠字黃框、負→粉字、0 不播。
   * - 真實傷害：收尾合併白字，與同一收尾節點的粉／綠字同步展示，不重排效果結算。
   * - 陣亡不再把累積的延後紀錄提前插播；只在延後紀錄本身致命時，先把延後紀錄依上述規則結算。
   */
  /** 出手中待附著的「附加效果失效」：同目標下一筆傷害跳字帶上標籤（DSH 20261107：不再先單獨停 1 秒）。 */
  private tagPending = new Map<string, PresentationEvent[]>();
  record(e: PresentationEvent): Promise<void> {
    if (!this.active) return Promise.resolve();
    if (e.type === 'notice' && this.inAction && noticeVariant(e.text) === 'addInvalid') {
      const list = this.tagPending.get(e.side) || [];
      list.push(e); this.tagPending.set(e.side, list);
      return Promise.resolve();
    }
    if (!this.hp.has(this.key(e))) this.hp.set(this.key(e), e.before);
    // DSH 20261020（使用者規格）：真實傷害與技能傷害同通道——出手期間即時顯示實際傷害並影響血條；
    // 不再延到收尾合併白字（收尾合併僅保留給出手外的真傷與粉傷理論值）。
    const instant = ((e.type === 'skill' || e.type === 'true') && this.inAction) || e.type === 'notice' || e.immediate;
    const extra = this.extraDepth > 0 && e.type === 'skill';
    const fatal = e.alive !== true && e.after <= 0 && e.delta < 0;
    if (extra) {
      this.extraPending.push(e);
      // 額外行動中擊倒：立即播出合併的額外行動紅字
      // 致死也不搶在動畫前：額外行動動畫已在第一筆額外行動結算前排入時間軸（engine 的 extraWindow），
      // enqueue 依時間軸接在它後面，所以目標要等動畫命中點才倒下；這裡不另外插隊。
      return fatal ? this.enqueue(this.mergeExtra()) : Promise.resolve();
    }
    if (e.type === 'true' && this.inAction) {
      // DSH 20261020：出手期間的真實傷害進合併池；遇到非真傷事件或收尾時一次播出（每精靈一筆累計白字）。
      this.truePending.push(e);
      if (fatal) this.fatalPending = true;
      return Promise.resolve();
    }
    if (instant) {
      // 前置傷害致死時仍先顯示本次技能紅字；白字保留到該出手收尾，不能搶在紅字前。
      const flushTrue = this.truePending.length && !this.fatalPending ? this.mergeTruePending() : [];
      return this.enqueue([...flushTrue.map(x => ({ ...x, channel: 'damage' as const })), { ...e, channel: e.immediate && (e.type === 'heal' || e.type === 'potion_backlash') ? 'potion' : 'damage' }]);
    }
    this.deferred.push(e);
    // DSH 20261020（使用者規格）：擊倒當下立即結算顯示——先出手方打死對手時，
    // 體力淨變化（粉）與真實傷害（白）累計立刻播出，不再等雙方出手收尾。
    if (fatal) { this.fatalPending = true; return this.inAction ? Promise.resolve() : this.flush(); }
    return Promise.resolve();
  }
  /** 同一收尾節點的體力淨變化（綠／粉）與真實傷害（白）同步播；不重排戰鬥結算。 */
  flush(_chronological = false): Promise<void> {
    this.fatalPending = false;
    const events = [...this.mergeTruePending(), ...this.deferred.splice(0)];
    // 出手外的技能傷害（回合開始等）：紅字先播（保留克制標示），再播體力淨變化與真傷
    const skills = events.filter(e => e.type === 'skill');
    const rest = events.filter(e => e.type !== 'skill');
    const net = new Map<string, PresentationEvent & { n: number }>();
    const trueDmg = new Map<string, PresentationEvent & { n: number }>();
    for (const e of rest) {
      const k = this.key(e);
      const bucket = e.type === 'true' ? trueDmg : net;
      const prev = bucket.get(k);
      if (e.type === 'true') {
        bucket.set(k, prev ? { ...prev, amount: prev.amount + e.amount, delta: prev.delta + e.delta, after: e.after, maxHp: e.maxHp, alive: e.alive, n: prev.n + 1 }
          : { ...e, n: 1 });
      } else {
        bucket.set(k, prev ? { ...prev, delta: prev.delta + e.delta, after: e.after, maxHp: e.maxHp, alive: e.alive, n: prev.n + 1 }
          : { ...e, n: 1 });
      }
    }
    const out: PresentationEvent[] = skills.map(e => ({ ...e }));
    for (const g of net.values()) {
      const { n: _n, ...e } = g;
      if (e.delta === 0) { out.push({ ...e, type: 'adjust_up', amount: 0, label: undefined, silent: true }); continue; }
      out.push({ ...e, type: e.delta > 0 ? 'heal' : 'fixed', amount: Math.abs(e.delta), label: undefined, isCrit: false, effectiveness: undefined });
    }
    for (const g of trueDmg.values()) {
      const { n, ...e } = g;
      out.push({ ...e, type: 'true', label: n > 1 ? `真實傷害（${n}筆）` : e.label });
    }
    return this.enqueue(out.map(e => ({ ...e, channel: 'roundEnd' as const })), true);
  }
  async wait() { await this.tail;await this.recovery; }
  /**
   * 回合末對帳：有些效果直接改體力而沒有留下紀錄（例如部分魂印回血）。
   * 預定體力（已排入＋待播）與實際不符時，差額補成一筆體力調整，併入回合末淨變化。
   */
  reconcile(side: 'p1' | 'p2', elf: { id: string; battleId?: string; currentHp: number; maxHp: number }) {
    if (!this.active) return;
    const key = `${side}:${elf.battleId || elf.id}`;
    if (this.dead.has(key) || !this.hp.has(key) && !this.planned.has(key)) return;
    const base = this.planned.get(key) ?? this.hp.get(key)!;
    const pending = [...this.deferred, ...this.extraPending].filter(e => this.key(e) === key).reduce((n, e) => n + e.delta, 0);
    const expected = base + pending;
    const diff = elf.currentHp - expected;
    if (!diff) return;
    this.deferred.push({ side, elfId: elf.battleId || elf.id, type: diff > 0 ? 'adjust_up' : 'adjust_down', amount: Math.abs(diff), delta: diff,
      before: expected, after: elf.currentHp, maxHp: elf.maxHp, alive: true });
  }
  private enqueue(events: PresentationEvent[], simultaneous = false): Promise<void> {
    for (const e of events) {
      if (e.type !== 'notice' && !e.silent && this.tagPending.has(e.side)) {
        const tags = this.tagPending.get(e.side)!.map(t => t.text || '').filter(Boolean);
        this.tagPending.delete(e.side);
        e.tags = [...(e.tags || []), ...tags];
      }
      const k = this.key(e);
      const cur = this.planned.get(k) ?? this.hp.get(k) ?? e.before;
      this.planned.set(k, e.alive !== true && e.after <= 0 ? e.after : cur + e.delta);
    }
    const play = async () => {
      if(simultaneous||(this.extraRecoveryActive&&events.every(e=>e.channel!=='extra')))await this.recovery;
      const frames = simultaneous ? [events] : events.map(e => [e]);
      let shown = 0;
      for (const frame of frames) {
        if (!this.active) return;
        const alreadyDead = new Set(this.dead);
        const popups: any[] = [];
        for (const e of frame) {
          const key = this.key(e);
          // 同一畫面中先記錄致死粉字，不得吞掉一起播放的白字。
          // 真實／粉字可先結算、後播放：主傷害動畫已致死不能吞掉生前已結算的紀錄。
          if (alreadyDead.has(key) && e.type !== 'skill' && e.before <= 0 && e.alive !== true) continue;
          const cur = this.hp.get(key) ?? e.before;
          const fatal = e.alive !== true && e.after <= 0;
          // DSH 20261020（使用者規格）：體力不受上限者（HP已為0／負數仍存活）——跳字照常，血條不因後續傷害變動。
          const nonPositiveAlive = e.alive === true && e.after <= 0 && cur <= 0;
          // 致命：直接顯示真實結果；非致命：相對變化，不製造假陣亡。
          // 生前事件延後播放時，已陣亡者只顯示數字，不回放其舊HP而製造假復活。
          if (nonPositiveAlive && e.delta < 0) {
            // 負血存活的傷害：只跳字，血條凍結。
          } else if (!alreadyDead.has(key) || fatal || e.before <= 0 && e.after > 0 && e.delta > 0) {
            this.hp.set(key, fatal ? e.after : e.after > 0 ? Math.min(e.maxHp, Math.max(1, cur + e.delta)) : cur + e.delta);
          }
          if (fatal) this.dead.add(key);
          // DSH 20261020 规格非美术描述：非致命受击晃动——净变化为负的精灵本帧晃动（skill 红字即播已有攻击表现）。
          if (this.settings().staticMode) this.shakeSide = null;
          else if (!fatal && e.delta < 0 && e.type !== 'skill') this.shakeSide = e.side;
          if (e.silent || !this.visible(e)) continue;
          const id = `presentation_${++this.sequence}`;
          popups.push({ ...e, label: damagePopupLabel(e.label), id, noticeKind: e.type === 'notice' ? noticeVariant(e.text) : undefined,
            text: e.text ?? `${e.type === 'heal' || e.type === 'adjust_up' ? '+' : '-'}${formatCompactHud(e.amount)}` });
        }
        this.popups = popups;
        this.notify();
        if (!popups.length) continue;
        if (!this.fast()) await this.pause(popupHoldMs(popups.some(e => e.type === 'skill'), shown++));
        if (!this.active) return;
        this.popups = [];
        this.notify();
        // 等待退場完成才放行下一筆與下一回合，避免 AnimatePresence 殘留交疊。
        if (!this.fast()) await this.pause(POPUP_HOLD_MS.exit);
      }
    };
    return this.schedule(play);
  }
  private pause(ms: number) {
    return new Promise<void>((resolve, reject) => {
      let remaining = ms, last = performance.now(), timer: ReturnType<typeof setTimeout>;
      const finish = () => { clearTimeout(timer); this.cancelWait = undefined; resolve(); };
      const tick = () => {
        try {
          const now = performance.now();
          remaining -= (now - last) * animationSpeed(this.settings().speed);
          last = now;
          if (remaining <= 0) finish();
          else timer = setTimeout(tick, Math.min(16, remaining));
        } catch (error) {
          this.cancelWait = undefined;
          reject(error);
        }
      };
      timer=setTimeout(tick,0);
      this.cancelWait=finish;
    });
  }
  /** 以戰鬥狀態校正顯示體力（換人、回合收尾）。排進時間軸，不提前顯示尚未播放的結果。 */
  align(side: 'p1' | 'p2', elf: { id: string; battleId?: string; currentHp: number }) {
    if (!this.active) return;
    const key = `${side}:${elf.battleId || elf.id}`;
    const hp = elf.currentHp;
    this.planned.set(key, hp);
    void this.schedule(() => {
      this.hp.set(key, hp);
      if (hp > 0) this.dead.delete(key);
      this.notify();
    });
  }
  dispose() {
    this.active = false;
    for(const cancel of this.animationCancels)cancel();
    this.deferred = [];
    this.extraPending = [];
    this.tagPending.clear();
    this.extraDepth = 0;
    this.popups = [];
    this.skillAnim = null;
    this.hp.clear();
    this.dead.clear();
    this.planned.clear();
    this.cancelWait?.();
  }
}
