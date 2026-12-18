import React, { lazy, Suspense } from "react";
import { useDestinyDraft, type DestinyScreenProps } from "./destiny/useDestinyDraft";

export type { DestinyScreenProps } from "./destiny/useDestinyDraft";

// B 頁（拾光行記風格）獨立 lazy chunk：不進首頁初始區塊。
const DestinyWheelB = lazy(() => import("./destiny/DestinyWheelB/DestinyWheelB"));

/**
 * 命運之輪入口：2026-12-03 起只有拾光行記版（B）。
 * 舊的經典版（A）與 B 共用同一份 useDestinyDraft 流程，差別只有外觀，已從所有入口隱藏；
 * 檔案與回歸測試仍保留（tests/destinyFlow、destinyLegacyFixes 直接 import Classic），
 * 日後要還原只要恢復這裡的 A/B 切換即可。
 */
export default function DestinyWheelScreen(props: DestinyScreenProps) {
  const draft = useDestinyDraft(props);
  return (
    <Suspense fallback={<div className="min-h-screen" style={{ background: "#F2EDE4" }} aria-busy="true" />}>
      <DestinyWheelB draft={draft} onBack={props.onBack} />
    </Suspense>
  );
}
