import React from 'react';
import type { Elf } from '../../types';
import { ChainImage } from '../SeerImages';
import { getStatuses } from '../../utils/battleHelpers';
import { StatusRegistry } from '../../effects/statusRegistry';
import { EFFECT_CATALOG } from '../../data/effectCatalog';
import { bossTraitInstanceText } from '../../data/bossTraits';
import { statusVisual, stageDesc, signIconFor, placeholderEffectIcon } from '../../battle/effectIcons';
import { activeEffectViews } from '../../battle/activeEffectViews';
import { describeEffectMeta, effectChipClasses, isUnlimitedCount, type BattleEffectViewModel } from '../../battle/effectViewModel';
import { statusCountClasses } from '../../battle/statusImmunityCount';

/**
 * 狀態圖標（2026-12-14）：所有對戰介面的狀態欄只顯示圖標，名稱與說明收在 tooltip／點擊詳情。
 * - 上方數字：剩餘回合。
 * - 右下數字：層數／次數／數值（不限次數不顯示）。
 */
export interface StatusIconChip {
  key: string; name: string; desc?: string; icon?: string; cls: string;
  /** 剩餘回合（顯示在圖標右上角，框內）。 */
  turns?: number;
  /** 層數／次數／數值（顯示在右下角，框內）。 */
  amount?: string;
  /** 能力等級：自繪圖示＋中文全名＋等級數值。 */
  stage?: { key: string; value: number };
  /** 能力等級的中文全名（攻擊／防禦／特攻／特防／速度／命中）；未給時由 stage.key 推導。 */
  stageLabel?: string;
}

/** 能力等級全名：六項都是兩個字，與原廠一致；圖示只作視覺輔助，不改形狀。 */
export const STAGE_SHORT: Record<string, string> = {
  atk: '攻擊', def: '防禦', spatk: '特攻', spdef: '特防', speed: '速度', accuracy: '命中',
};

const STAGE_PATHS: Record<string, string> = {
  // 攻擊：劍
  atk: 'M4 20l3-3m-1 4l-3-3M7 17L19 5V3h-2L5 15m2 2l-2-2',
  // 防禦：盾
  def: 'M12 3l7 3v5c0 5-3 8-7 10c-4-2-7-5-7-10V6z',
  // 特攻：星芒
  spatk: 'M12 2l2.5 6.5L21 11l-6.5 2.5L12 20l-2.5-6.5L3 11l6.5-2.5z',
  // 特防：六角護盾
  spdef: 'M12 2l8 4.5v9L12 20l-8-4.5v-9zM12 7l4 2.3v4.4L12 16l-4-2.3V9.3z',
  // 速度：雙箭頭
  speed: 'M4 6l7 6l-7 6M12 6l7 6l-7 6',
  // 命中：準星
  accuracy: 'M12 4a8 8 0 1 0 0 16a8 8 0 1 0 0-16M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6M12 1v5M12 18v5M1 12h5M18 12h5',
};

export function StageGlyph({ stat, className = 'h-4 w-4' }: { stat: string; className?: string }) {
  const d = STAGE_PATHS[stat];
  if (!d) return null;
  const filled = stat === 'spatk';
  return <svg viewBox="0 0 24 24" className={className} fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;
}

/** 單一狀態圖標。title 帶名稱＋說明（滑鼠停留即可看）；點擊交給呼叫端開詳情。 */
type StatusIconProps = {
  chip: StatusIconChip; onInspect?: (chip: StatusIconChip) => void; size?: 'sm' | 'md';
  /**
   * 能力等級的呈現方式（僅作用於 chip.stage）：
   * 'text'＝原廠直式方格：中文全名＋數值，正方形 44×44，不加圖示（預設，與原廠一致）。
   * 'icon'＝圖示模式：自繪圖示＋中文全名＋數值，格子較寬以容納圖示。
   * 兩者都不改圖示本身的形狀；'text' 根本沒有圖示，形狀完全等同原廠。
   */
  stageMode?: 'text' | 'icon';
};
export const StatusIcon: React.FC<StatusIconProps> = ({ chip, onInspect, size = 'md', stageMode = 'text' }) => {
  const stageIcon = !!chip.stage && stageMode === 'icon';
  // 只有圖示模式才需要加寬；原廠文字模式維持正方形。
  const box = stageIcon
    ? (size === 'sm' ? 'h-8 w-11' : 'h-10 w-12 short:h-8 short:w-11')
    : chip.stage
      ? (size === 'sm' ? 'h-[32px] w-[34px]' : 'h-[44px] w-[44px] short:h-[32px] short:w-[34px]')
      : (size === 'sm' ? 'h-8 w-8' : 'h-10 w-10 short:h-8 short:w-8');
  const img = size === 'sm' ? 'h-5 w-5' : 'h-6 w-6 short:h-5 short:w-5';
  const turns = chip.turns !== undefined && chip.turns > 0 && !isUnlimitedCount(chip.turns) ? chip.turns : undefined;
  const stageText = chip.stage ? (STAGE_SHORT[chip.stage.key] || chip.stageLabel || '') : '';
  const stageValue = chip.stage ? `${chip.stage.value > 0 ? '+' : ''}${chip.stage.value}` : '';
  return (
    <button type="button" data-status-icon={chip.key} aria-label={chip.name} title={`${chip.name}${turns !== undefined ? `（${turns}回合）` : ''}${chip.amount ? `［${chip.amount}］` : ''}\n${chip.desc || ''}`.trim()}
      onClick={() => onInspect?.(chip)}
      className={`relative inline-flex ${box} shrink-0 items-center justify-center overflow-hidden ${chip.stage && stageMode === 'text' ? 'rounded' : 'rounded-md'} border shadow-[0_2px_6px_rgba(0,0,0,.5)] hover:brightness-125 ${chip.cls}`}>
      {chip.stage
        ? (stageMode === 'icon'
          ? <span className="flex flex-col items-center justify-center leading-none">
              <StageGlyph stat={chip.stage.key} className={size === 'sm' ? 'h-3 w-3' : 'h-3.5 w-3.5'} />
              {/* 圖示模式：圖示＋中文全名＋數值。 */}
              <span className="mt-[1px] flex items-baseline justify-center gap-[1px] leading-none">
                {stageText && <span className="text-[9px] font-black opacity-90">{stageText}</span>}
                <span className="font-mono text-[11px] font-black">{stageValue}</span>
              </span>
            </span>
          // 原廠文字模式：沿用舊版排版（11px 名稱 ＋ 15px 數值），不加圖示、不加寬。
          : <span className="flex flex-col items-center justify-center text-center font-bold leading-none">
              <span className="text-[11px]">{stageText}</span>
              <span className="mt-0.5 font-mono text-[15px]">{stageValue}</span>
            </span>)
        : <ChainImage urls={[chip.icon || placeholderEffectIcon(chip.name, chip.desc)]} className={`${img} rounded-sm object-contain`} />}
      {/* 回合數：放在框內右上角，不再溢出邊界被裁掉；深色底＋亮字確保小尺寸也讀得到。 */}
      {turns !== undefined && <span data-icon-turns className="pointer-events-none absolute right-0 top-0 min-w-[13px] rounded-bl-[3px] rounded-tr-[4px] bg-slate-950/95 px-[2px] text-center font-mono text-[9px] font-black leading-[12px] text-amber-200 ring-1 ring-inset ring-amber-400/70">{turns}</span>}
      {/* 層數／數值：框內右下角，與回合數分居對角，互不遮蔽。 */}
      {chip.amount && <span data-icon-amount className="pointer-events-none absolute bottom-0 right-0 min-w-[12px] rounded-tl-[3px] rounded-br-[4px] bg-slate-950/95 px-[2px] text-center font-mono text-[9px] font-black leading-[12px] text-white ring-1 ring-inset ring-white/40">{chip.amount}</span>}
    </button>
  );
};

const STAGE_KEYS = ['atk', 'def', 'spatk', 'spdef', 'speed', 'accuracy'];
const STAGE_NAME: Record<string, string> = { atk: '攻擊', def: '防禦', spatk: '特攻', spdef: '特防', speed: '速度', accuracy: '命中' };

/** 去掉中文單位，只留數字（「3/5層」→「3/5」、「2次」→「2」）。 */
export function amountDigits(text?: string): string | undefined {
  const t = (text || '').replace(/待啟用/g, '').replace(/[^\d/.+\-×x]/g, '').trim();
  return t || undefined;
}

export function effectViewChip(effect: BattleEffectViewModel): StatusIconChip {
  const cls = effect.category === 'mark' ? effectChipClasses(effect)
    : effect.tone ? statusCountClasses(effect.tone)
    : effect.polarity === 'negative' ? 'bg-rose-950/70 text-rose-200 border-rose-500/40'
    : effect.category === 'count' ? 'bg-violet-950/70 text-violet-200 border-violet-500/40'
    : effect.polarity === 'neutral' ? 'bg-slate-950/70 text-slate-200 border-slate-500/40'
    : 'bg-cyan-950/70 text-cyan-200 border-cyan-500/40';
  const layers = effect.layers !== undefined ? `${effect.layers}${effect.maxLayers !== undefined ? `/${effect.maxLayers}` : ''}` : undefined;
  const value = effect.turns === undefined && effect.value !== undefined && !isUnlimitedCount(effect.value) ? String(effect.value) : undefined;
  return {
    key: effect.id, name: `${effect.sourceTag || ''}${effect.label}`, desc: describeEffectMeta(effect), icon: effect.icon, cls,
    turns: effect.turns, amount: layers ?? value,
  };
}

/** 依精靈現況組出全部圖標（能力等級 → 異常 → 印記／回合類 → 護盾護罩）。 */
export function statusIconChips(elf: Elf, opts: { marks?: any[]; timers?: any[]; registry?: Record<string, any>; sourceText?: string } = {}): StatusIconChip[] {
  const chips: StatusIconChip[] = [];
  const stages = (elf.statStages || {}) as Record<string, number>;
  for (const key of STAGE_KEYS) {
    const value = Number(stages[key] || 0);
    if (!value) continue;
    chips.push({ key: `stage-${key}`, name: `${STAGE_NAME[key]}能力等級 ${value > 0 ? '+' : ''}${value}`, desc: stageDesc(key, value), stage: { key, value }, stageLabel: STAGE_SHORT[key],
      cls: value > 0 ? 'border-amber-500/40 bg-amber-950/60 text-amber-200' : 'border-violet-500/40 bg-violet-950/60 text-violet-200' });
  }
  for (const [id, raw] of Object.entries(getStatuses(elf) as Record<string, any>)) {
    const n = Number(raw);
    if (!(n > 0)) continue;
    const reg = (StatusRegistry as any)[id], cat = (EFFECT_CATALOG as any)[id];
    const name = reg?.name || cat?.label || id, vis = statusVisual(name);
    chips.push({
      key: `s-${id}`, name, turns: n > 0 && n < 99 ? n : undefined,
      desc: bossTraitInstanceText(elf, id) || vis?.desc || reg?.description || name,
      icon: vis?.icon || placeholderEffectIcon(name, reg?.description, 'negative'),
      cls: reg?.categories?.includes('BOSS_ONLY') ? (name === '神話' ? 'bg-amber-950/70 text-amber-200 border-amber-500/50' : 'bg-sky-950/70 text-sky-200 border-sky-500/50') : 'bg-rose-950/70 text-rose-200 border-rose-500/40',
    });
  }
  for (const effect of activeEffectViews(elf, opts.marks || [], opts.timers || [], opts.registry || {}, opts.sourceText || ''))
    if (effect.category !== 'protection') chips.push(effectViewChip(effect));
  if ((elf.shield || 0) > 0) chips.push({ key: 'shield', name: '護盾', desc: '優先吸收技能攻擊傷害。', icon: signIconFor('護盾'), amount: String(elf.shield), cls: 'border-sky-500/40 bg-sky-950/60 text-sky-200' });
  if ((elf.barrier || 0) > 0) chips.push({ key: 'barrier', name: '護罩', desc: '優先吸收固定與百分比傷害。', icon: signIconFor('護罩'), amount: String(elf.barrier), cls: 'border-fuchsia-500/40 bg-fuchsia-950/60 text-fuchsia-200' });
  return chips;
}

export function StatusIconTray({ chips, align = 'start', onInspect, size, stageMode }: { chips: StatusIconChip[]; align?: 'start' | 'end'; onInspect?: (chip: StatusIconChip) => void; size?: 'sm' | 'md'; stageMode?: 'text' | 'icon' }) {
  if (!chips.length) return null;
  return (
    <div data-status-icons className={`flex flex-wrap gap-1.5 pt-1.5 ${align === 'end' ? 'justify-end' : ''}`}>
      {chips.map(chip => <StatusIcon key={chip.key} chip={chip} onInspect={onInspect} size={size} stageMode={stageMode} />)}
    </div>
  );
}

/** 詳情用文字：把回合數／層數一併寫進內容，避免只看到描述而不知道還剩幾回合。 */
export function chipDetailText(chip: StatusIconChip): string {
  const head: string[] = [];
  const turns = chip.turns !== undefined && chip.turns > 0 && !isUnlimitedCount(chip.turns) ? chip.turns : undefined;
  if (turns !== undefined) head.push(`剩餘 ${turns} 回合`);
  if (chip.amount) head.push(`數量 ${chip.amount}`);
  if (chip.stage) head.push(`目前等級 ${chip.stage.value > 0 ? '+' : ''}${chip.stage.value}`);
  return [...head, chip.desc || chip.name].filter(Boolean).join('\n');
}
