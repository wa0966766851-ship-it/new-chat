import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import type { Elf } from '../../types';
import { ElfPicker } from '../../components/shared/ElfPicker';
import { ElfAvatar, TypeIcon, ImageLoadingContext } from '../../components/SeerImages';
import { ElfTierTags } from '../../components/PoolBadges';
import type { PeakRuleSet } from '../../battle/peakRuleSet';
/** 樣式內嵌（不另開 CSS 檔：UI 測試在 Node 下載入元件時無法讀 CSS）。沿用巔峰選禁的切角面板與色系。 */
const CSS = `.aps-overlay{position:fixed;inset:0;z-index:10040;display:grid;place-items:center;padding:16px;background:#020a12cc}
.aps-panel{display:flex;flex-direction:column;width:min(960px,100%);max-height:calc(100dvh - 32px);color:#d7edf6;border:1px solid #639ab669;border-top:2px solid #84e1f5;border-radius:2px 20px 2px 2px;background:#071725f5;overflow:hidden}
.aps-panel>header{display:flex;align-items:center;gap:12px;padding:12px 16px;border-bottom:1px solid #639ab644;background:#0a2030}
.aps-panel>header small{display:block;font-size:11px;letter-spacing:.18em;color:#8fb3c4}
.aps-panel>header h2{font-size:18px;font-weight:750;margin:2px 0 0}
.aps-panel>header button{margin-left:auto;display:grid;place-items:center;width:34px;height:34px;border:1px solid #639ab666;border-radius:2px 8px 2px 2px;background:#0c2638;color:#a8eef9}
.aps-body{padding:12px 16px;overflow:auto;min-height:0}
.aps-item{display:flex;align-items:center;gap:10px;min-width:0;padding:8px;border:1px solid #638da34d;border-radius:2px 12px 2px 2px;background:linear-gradient(145deg,#112d40,#061420);text-align:left;cursor:pointer}
.aps-item:hover,.aps-item:focus-visible{border-color:#84e1f5;outline:none;box-shadow:inset 0 0 0 1px #84e1f5}
.aps-avatar{width:48px;height:48px;flex:none;border-radius:2px 10px 2px 2px;overflow:hidden;background:#0c2638}
.aps-avatar img{width:100%;height:100%;object-fit:cover}
.aps-text{min-width:0;flex:1;display:flex;flex-direction:column;gap:2px}
.aps-text strong{font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.aps-text span{display:flex;align-items:center;gap:4px;font-size:10px;color:#8fb3c4;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.aps-text em{font-style:normal;color:#84e1f5}
@media(max-width:520px){.aps-overlay{padding:6px}.aps-body{padding:8px}}`;

/**
 * 新版背包頁的「選擇精靈」視窗（2026-11-30）。
 * 與舊版視窗同一份搜尋／屬性篩選（ElfPicker）與同一個放入規則（由呼叫端的 onPick 處理）；
 * 卡片保留舊版資訊：頭像、名稱、屬性、身高體重、命運評級、魂印。舊版殼仍用原本視窗。
 */
export function AegisElfPickerSheet({ elves, side, slot, onPick, onClose, peakRules }: {
  elves: Elf[]; side: 'p1' | 'p2'; slot: number; onPick: (elf: Elf) => void; onClose: () => void; peakRules?: PeakRuleSet;
}) {
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    close.current?.focus();
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose]);
  return createPortal(<div className="aps-overlay" role="dialog" aria-modal="true" aria-label="選擇替換精靈" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
    <style>{CSS}</style>
    <section className="aps-panel">
      <header><div><small>{side.toUpperCase()} · 第 {slot + 1} 格</small><h2>選擇精靈</h2></div>
        <button ref={close} type="button" aria-label="關閉選擇精靈" onClick={onClose}><X size={18} /></button></header>
      <div className="aps-body">
        <ImageLoadingContext.Provider value="lazy">
          <ElfPicker elves={elves} getKey={(elf, index) => `${elf.id}-${index}`} itemClassName="aps-item" onPick={onPick}
            renderItem={elf => <>
              <span className="aps-avatar"><ElfAvatar elf={elf} kind="head" /></span>
              <span className="aps-text"><strong>{elf.name}</strong>
                <span><TypeIcon type={elf.type} size={12} showLabelWhenMissing={false} />{elf.type}<ElfTierTags elf={elf} rules={peakRules} /></span>
                <span title={`身高 ${elf.height ?? 0}cm · 體重 ${elf.weight ?? 0}kg`}>{elf.soulMark?.name || '—'}</span></span>
            </>} />
        </ImageLoadingContext.Provider>
      </div>
    </section>
  </div>, document.body);
}
