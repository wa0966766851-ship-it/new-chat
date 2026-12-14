import React from "react";
import { createPortal } from "react-dom";

/**
 * 殼切換按鈕（兩殼共用同一顆）
 *
 * 用 portal 掛到 document.body：
 * 任何殼的 overflow / transform / backdrop-filter 都不會裁掉它或改變它的定位基準。
 * 位置固定右下；在 Aegis 直向版面時抬高到導航列之上。
 */
export function ShellSwitchButton({ onClick, target }: { onClick: () => void; target: "legacy" | "aegis" }) {
  const [offset, setOffset] = React.useState(76);

  React.useEffect(() => {
    const compute = () => {
      // Aegis 直向有底部導航列（約 64px + 安全區），需抬高；其餘情況貼右下
      const shell = document.getElementById("aegis-shell");
      const vertical = shell ? shell.dataset.layout : "legacy";
      setOffset(vertical === "vertical" ? 84 : 16);
    };
    compute();
    window.addEventListener("resize", compute);
    return () => window.removeEventListener("resize", compute);
  }, []);

  const label = target === "aegis" ? "Aegis 介面" : "Legacy 介面";

  return createPortal(
    <button
      type="button"
      onClick={onClick}
      title={target === "aegis" ? "切換到 Aegis 手遊介面" : "切換回 Legacy 桌面介面"}
      aria-label={target === "aegis" ? "切換到 Aegis 手遊介面" : "切換回 Legacy 桌面介面"}
      style={{ position: "fixed", right: 12, bottom: `${offset}px`, zIndex: 2147483000 }}
      className="flex items-center gap-2 px-3 py-2.5 rounded-2xl bg-slate-900/90 backdrop-blur-md border border-slate-700 text-slate-300 hover:text-white hover:border-cyan-400/60 hover:bg-slate-800 transition-all shadow-xl text-xs font-semibold select-none"
    >
      <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse" />
      {label}
    </button>,
    document.body
  );
}
