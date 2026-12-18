import React from 'react';
/** 賽爾豆圖示：與星蝕迴廊共用同一張圖（/eclipse/relic/_beans.webp）。 */
export default function BeanIcon({ size = 16, className = '' }: { size?: number; className?: string }) {
  return <img src="/eclipse/relic/_beans.webp" alt="" aria-hidden="true" draggable={false} width={size} height={size} className={`voyage-bean ${className}`} style={{ width: size, height: size, objectFit: 'contain', display: 'inline-block', verticalAlign: 'middle' }} />;
}
