import React from 'react';

/**
 * 新版外觀範圍（2026-11-30）：把共用頁面（更新與精靈、效能探針…）的 ios-* 樣式在新版殼裡換成
 * 巔峰選禁同一套切角面板與色系。邏輯與元件只有一份，舊版殼不包這層，外觀完全不變。
 * 樣式內嵌：Node 下的 UI 測試無法載入 CSS 檔。
 */
export const AEGIS_SKIN_CSS = `.aegis-skin{color:#d7edf6}
.aegis-skin .ios-card,.aegis-skin.ios-card,.aegis-skin .ios-panel{background:linear-gradient(145deg,#0f2a3c,#071725);border:1px solid #639ab669;border-top:2px solid #84e1f5;border-radius:2px 16px 2px 2px;box-shadow:none}
.aegis-skin h1{letter-spacing:.06em;color:#e6f7fc}
.aegis-skin h2{color:#9beef7}
.aegis-skin .ios-segment{display:flex;gap:6px;background:none;border:0;padding:0}
.aegis-skin .ios-segment>button{padding:9px 14px;border:1px solid #639ab655;border-radius:2px 10px 2px 2px;background:#0c2638;color:#8fb3c4;font-size:12px}
.aegis-skin .ios-segment>button[data-active=true]{background:#194157;color:#a8eef9;border-color:#84e1f5}
.aegis-skin .ios-button,.aegis-skin button:not([class]){padding:8px 14px;border:1px solid #639ab666;border-radius:2px 10px 2px 2px;background:#0c2638;color:#a8eef9;font-size:12px}
.aegis-skin .ios-button-primary{padding:9px 16px;border:1px solid #b8f4ff;border-radius:2px 10px 2px 2px;background:linear-gradient(110deg,#9beef7,#5dbbd8);color:#082330;font-weight:700}
.aegis-skin button:disabled{opacity:.4}
.aegis-skin select,.aegis-skin input:not([type=checkbox]):not([type=range]),.aegis-skin textarea{background:#061420;border:1px solid #639ab655;border-radius:2px 8px 2px 2px;color:#d7edf6}
.aegis-skin .text-slate-400,.aegis-skin .text-slate-500{color:#8fb3c4}`;

export function AegisSkin({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <div className={`aegis-skin ${className}`}><style>{AEGIS_SKIN_CSS}</style>{children}</div>;
}
