export async function providerStatus(signal?: AbortSignal) {
  const response = await fetch('/api/battle-ai/status',{cache:'no-store',signal});
  if (!response.ok) throw Error('僅支援本機服務');
  const status = await response.json();
  if (!status.supported || typeof status.session !== 'string') throw Error('本機決策服務尚未就緒');
  return status as {supported:boolean; configured:boolean; remembered:boolean; canRemember:boolean; session:string};
}
export async function providerPost(route: 'key'|'decide'|'plan'|'models', body: unknown, signal?: AbortSignal) {
  const status = await providerStatus(signal);
  const response = await fetch(`/api/battle-ai/${route}`,{method:'POST',signal,headers:{'Content-Type':'application/json','x-seer-ai-session':status.session},body:JSON.stringify(body)});
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw Error(providerErrorText(String(data.error || '')));
  }
  return response.json();
}
/** 伺服器錯誤碼 → 顯示文字（2026-11-30：不再只說「未完成」，要讓玩家知道為什麼沒用到模型）。 */
export function providerErrorText(code: string): string {
  if (code === 'KEY_MISSING') return '尚未設定模型金鑰';
  if (code === 'BUSY') return '模型忙碌（上一個請求還沒結束）';
  if (code === 'TIMEOUT') return '模型逾時（可延長模型等待時間）';
  if (code === 'INVALID_MODEL') return '模型名稱格式不符';
  if (code.startsWith('INVALID_ANSWER')) return `模型回答格式不符${code.includes(':') ? '（' + code.split(':')[1] + '）' : ''}`;
  const m = code.match(/^PROVIDER_(\d{3})(?::([A-Z_]+))?$/);
  if (m) {
    const hint = m[1] === '400' ? '請求被拒（模型名稱或參數不支援）' : m[1] === '401' || m[1] === '403' ? '金鑰無效或沒有權限' : m[1] === '404' ? '找不到這個模型（請在設定改選可用模型）'
      : m[1] === '429' ? '超過配額或頻率上限' : m[1].startsWith('5') ? 'Google 服務暫時錯誤' : '模型服務錯誤';
    return `${hint}（HTTP ${m[1]}${m[2] ? ' ' + m[2] : ''}）`;
  }
  if (code === 'LOCAL_ONLY') return '模型只能從本機啟動的專案使用';
  return '模型服務沒有回應（網路或本機服務）';
}
export async function providerModels(signal?: AbortSignal): Promise<string[]> {
  return (await providerPost('models', {}, signal)).models;
}
