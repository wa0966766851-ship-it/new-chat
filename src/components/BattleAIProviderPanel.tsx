import React, {useEffect,useState} from 'react';
import type {AISettings} from '../battle/ai/types';
import {providerPost,providerStatus,providerModels} from '../battle/ai/providerApi';
import {DEFAULT_MODEL_NAME} from '../battle/ai/settings';

export function BattleAIProviderPanel({settings,update}:{settings:AISettings;update:(patch:Partial<AISettings>)=>void}) {
  const [key,setKey] = useState(''), [remember,setRemember] = useState(false), [status,setStatus] = useState<Awaited<ReturnType<typeof providerStatus>>>(), [message,setMessage] = useState(''), [busy,setBusy] = useState(false);
  const [models,setModels] = useState<string[]>([]);
  const model = settings.modelName || DEFAULT_MODEL_NAME;
  useEffect(() => { const controller = new AbortController(); void providerStatus(controller.signal).then(setStatus).catch(() => setMessage('模型設定僅支援本機啟動的專案。')); return () => controller.abort(); },[]);
  const run = async (action:'save'|'delete'|'test') => { setBusy(true); setMessage('處理中…');
    const controller = new AbortController(); const timer = setTimeout(() => controller.abort(),(settings.modelTimeoutMs || 15000)+1500);
    try {
      if (action === 'test') {
        // 先列出金鑰可用的模型（驗證金鑰），再用目前選的模型實際回答一題。
        const list = await providerModels(controller.signal); setModels(list);
        if (list.length && !list.includes(model)) { setMessage(`金鑰可用，但沒有「${model}」。請從清單選一個模型後再測試。`); return; }
        const started = performance.now();
        const result = await providerPost('decide',{timeoutMs:settings.modelTimeoutMs || 15000,model,input:{context:{test:'連線測試：選擇唯一的有效選項'},candidates:[{id:'a0',label:'有效選項',score:1},{id:'a1',label:'無效選項',score:-1}]}},controller.signal);
        setMessage(`連線成功：${result.model} 選了 ${result.choice}，信心 ${Math.round(result.confidence*100)}%，${((performance.now()-started)/1000).toFixed(1)} 秒，輸入 ${result.inputTokens} tokens。`);
      }
      else { await providerPost('key',{key:action === 'delete' ? '' : key.trim(),remember:action === 'save' && remember},controller.signal); setKey(''); setStatus(await providerStatus(controller.signal)); setMessage(action === 'delete' ? '已刪除金鑰。' : '金鑰已設定。'); }
    } catch (error) { setMessage(`未完成：${(error as Error)?.message || '模型服務沒有回應'}`); }
    finally { clearTimeout(timer); setBusy(false); }
  };
  return <div className="space-y-2 rounded-lg border border-slate-700 p-3" data-testid="battle-ai-provider">
    <label className="flex justify-between">Gemini 模型輔助（預設關閉）<input type="checkbox" checked={!!settings.modelEnabled} onChange={e => update({modelEnabled:e.target.checked})}/></label>
    <p className="text-slate-400" title="開啟後把精簡戰況傳給 Google，可能產生費用。AI 回合會等模型回覆（最多到請求上限）；每一步是否採用都寫在戰報。">傳送精簡戰況給 Google · 可能產生費用</p>
    <label className="flex items-center justify-between gap-2">模型<input aria-label="Gemini 模型名稱" list="seer-gemini-models" className="w-48 bg-slate-900 p-1" value={model} onChange={e => update({modelName:e.target.value.trim()})}/></label>
    <datalist id="seer-gemini-models">{models.map(name => <option key={name} value={name}/>)}</datalist>
    <label className="flex items-center justify-between gap-2" title="主導：採用模型的選擇，只有本地引擎驗算出會被藥劑擊殺或最差情況明顯更糟時才否決。輔助：只在分數相近且信心足夠時採用。">模型權重
      <select aria-label="模型權重" className="bg-slate-900 p-1" value={settings.modelAuthority || 'lead'} onChange={e => update({modelAuthority:e.target.value as 'lead'|'assist'})}>
        <option value="lead">主導（本地當安全網）</option><option value="assist">輔助（分數相近才採用）</option></select></label>
    <label className="flex items-center justify-between">模型請求上限（1–120 秒）<input aria-label="模型等待秒數" className="w-20 bg-slate-900 p-1" type="number" min="1" max="120" value={(settings.modelTimeoutMs || 15000)/1000} onChange={e => update({modelTimeoutMs:Number(e.target.value)*1000})}/></label>
    <p>{status?.configured ? `已設定金鑰 · ${status.remembered ? '已加密保存' : '僅本次執行'}` : '尚未設定金鑰'}</p>
    <input aria-label="Gemini API 金鑰" type="password" autoComplete="off" spellCheck={false} placeholder="輸入自己的 Gemini API 金鑰" value={key} onChange={e => setKey(e.target.value)} className="w-full bg-slate-900 p-2"/>
    <label className="flex gap-2"><input type="checkbox" disabled={!status?.canRemember} checked={remember} onChange={e => setRemember(e.target.checked)}/>在這台電腦記住（Windows 使用者加密）</label>
    <div className="flex gap-4"><button disabled={busy || !key.trim() || !status} onClick={() => void run('save')}>儲存金鑰</button><button disabled={busy || !status?.configured} onClick={() => void run('delete')}>刪除</button><button disabled={busy || !status?.configured} onClick={() => void run('test')}>測試連線（會呼叫 API）</button></div>
    <p role="status">{message}</p>
    <div className="border-t border-slate-700 pt-2">AI 藥劑使用（特殊藥劑、解除與指定幻化保留）</div>
    {([['allowOffensivePotions','允許攻擊／干擾藥劑'],['allowStatusPotions','允許控制／異常藥劑'],['allowDamagePotions','允許直接／附加藥劑傷害']] as const).map(([field,label]) => <label key={field} className="flex justify-between">{label}<input type="checkbox" checked={settings[field] !== false} onChange={e => update({[field]:e.target.checked})}/></label>)}
  </div>;
}
