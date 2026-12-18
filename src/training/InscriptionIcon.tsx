import React, { useState } from 'react';
import { Diamond } from 'lucide-react';

/**
 * 刻印外觀圖示：圖片來自原廠伺服器（經本機服務代理與快取）。
 * 離線、原廠沒有這張圖或載入失敗時顯示預設圖樣，不留破圖（2026-11-29）。
 */
export function InscriptionIcon({ src, size = 36, className, alt = '刻印外觀' }: { src?: string; size?: number; className?: string; alt?: string }) {
  const [failed, setFailed] = useState<string>();
  if (!src || failed === src) return <Diamond size={size} aria-label={src ? '刻印外觀（圖片無法載入）' : undefined} />;
  return <img alt={alt} src={src} className={className} loading="lazy" decoding="async" onError={() => setFailed(src)} />;
}
