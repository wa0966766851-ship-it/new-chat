import React, { useEffect, useState } from 'react';
import { Bot } from 'lucide-react';
import { AI_AVATAR, AI_SETTINGS_EVENT, AI_SETTINGS_KEY, aiName } from '../battle/ai/settings';

/** AI 稱呼（預設 NONO）：設定頁改名後即時同步到所有畫面。 */
export function useAIName(): string {
  const [name, setName] = useState(aiName);
  useEffect(() => {
    const refresh = (e?: Event) => { if (e?.type === 'storage' && (e as StorageEvent).key !== AI_SETTINGS_KEY) return; setName(aiName()); };
    window.addEventListener(AI_SETTINGS_EVENT, refresh); window.addEventListener('storage', refresh);
    return () => { window.removeEventListener(AI_SETTINGS_EVENT, refresh); window.removeEventListener('storage', refresh); };
  }, []);
  return name;
}

/** AI 頭像：public/seer/nono/nono.png；圖檔不存在時退回機器人圖示。 */
export function AIAvatar({ size = 20, className = '' }: { size?: number; className?: string }) {
  const [failed, setFailed] = useState(false);
  const name = useAIName();
  if (failed) return <Bot width={size} height={size} className={className} aria-label={name} />;
  return <img src={AI_AVATAR} alt={name} width={size} height={size} className={`inline-block object-contain ${className}`} onError={() => setFailed(true)} />;
}

export function AIName() { return <>{useAIName()}</>; }
