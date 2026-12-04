import React from 'react';

/**
 * 載入畫面（2026-11-30 改為動畫）：雙軌道光環＋掃描線。不模擬百分比、不宣稱不存在的狀態。
 * 樣式內嵌（Node 下的 UI 測試無法載入 CSS 檔）；「減少動態效果」時只顯示靜態圖樣。
 */
const CSS = `.tls-root{position:fixed;inset:0;z-index:1000;display:grid;place-items:center;padding:24px;background:radial-gradient(ellipse at 50% 40%,#0c2a3d 0,#070d16 62%)}
.tls-card{display:flex;flex-direction:column;align-items:center;gap:14px;text-align:center;color:#d7edf6}
.tls-orb{position:relative;width:96px;height:96px}
.tls-orb i{position:absolute;inset:0;border-radius:50%;border:2px solid transparent;border-top-color:#84e1f5;border-right-color:#84e1f566;animation:tls-spin 1.1s linear infinite}
.tls-orb i:nth-child(2){inset:14px;border-top-color:#f0b7ca;border-right-color:#f0b7ca55;animation-duration:1.6s;animation-direction:reverse}
.tls-orb b{position:absolute;inset:36px;border-radius:50%;background:radial-gradient(circle,#c9f7ff,#3aa8c9 60%,transparent 72%);animation:tls-pulse 1.4s ease-in-out infinite}
.tls-bar{position:relative;width:180px;height:3px;border-radius:3px;background:#1a3547;overflow:hidden}
.tls-bar::after{content:"";position:absolute;inset:0;width:40%;background:linear-gradient(90deg,transparent,#84e1f5,transparent);animation:tls-scan 1.2s ease-in-out infinite}
.tls-card h2{margin:0;font-size:16px;font-weight:700;letter-spacing:.08em}
.tls-card p{margin:0;font-size:12px;color:#8fb3c4}
@keyframes tls-spin{to{transform:rotate(360deg)}}
@keyframes tls-pulse{0%,100%{transform:scale(.82);opacity:.75}50%{transform:scale(1);opacity:1}}
@keyframes tls-scan{from{transform:translateX(-110%)}to{transform:translateX(260%)}}
@media (prefers-reduced-motion: reduce){.tls-orb i,.tls-orb b,.tls-bar::after{animation:none}}`;

export default function TechLoadingScreen() {
  return (
    <div role="status" aria-live="polite" aria-label="正在載入頁面" className="tls-root">
      <style>{CSS}</style>
      <div className="tls-card">
        <div className="tls-orb" aria-hidden="true"><i /><i /><b /></div>
        <h2>正在載入頁面</h2>
        <div className="tls-bar" aria-hidden="true" />
        <p>首次開啟需載入此頁的程式與資料，請稍候。</p>
      </div>
    </div>
  );
}
