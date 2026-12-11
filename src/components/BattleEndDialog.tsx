import React, { useEffect, useRef } from "react";
import { createPortal } from "react-dom";

/** 特殊模式（命運之輪、星際探索）結束：只提供返回模式，不提供重來。 */
export function SpecialBattleEndDialog({ winner, mode, variant, onBack }: { winner: "p1" | "p2" | "draw"; mode: "destiny" | "interstellar"; variant?:import('../modes/interstellar/presentation').InterstellarVariant;onBack: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current; d?.showModal?.(); return () => d?.close?.(); }, []);
  const win = winner === "p1";
  const voyage=mode==='interstellar'&&variant==='legacy';
  return createPortal(
    <dialog ref={ref} aria-labelledby="special-end-title" onCancel={e => e.preventDefault()}
      data-battle-theme={voyage?'default':undefined}
      className={`fixed inset-0 m-auto w-[min(92vw,400px)] rounded-2xl border p-8 text-center text-slate-100 shadow-2xl backdrop:bg-black/70 ${voyage?'border-cyan-400/30 bg-slate-950':'border-amber-400/40 bg-[#0b0810]'}`}>
      <p className={`text-xs tracking-[.3em] ${voyage?'text-cyan-300/80':'text-amber-300/80'}`}>{voyage?'遠航航道':mode === "interstellar" ? "星蝕回廊" : "命運之輪"}</p>
      <h2 id="special-end-title" className={`mt-3 text-3xl font-black ${win ? voyage?'text-cyan-200':"text-amber-200" : winner === "draw" ? "text-slate-200" : "text-rose-300"}`}>{win ? "勝利" : winner === "draw" ? "平手" : "敗北"}</h2>
      <button autoFocus onClick={onBack} className={`mt-6 w-full rounded-xl border px-4 py-3 font-bold ${voyage?'border-cyan-400/40 text-cyan-100 hover:bg-cyan-400/10':'border-amber-400/60 text-amber-100 hover:bg-amber-400/10'}`}>{voyage?'返回遠航地圖':mode === "interstellar" ? "返回回廊" : "返回命運之輪"}</button>
    </dialog>, document.body);
}
