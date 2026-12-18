import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { ELEMENTS, ENVIRONMENT_AI_INSTRUCTIONS, ENVIRONMENT_PRESETS, deriveEnvironmentProfile, estimateFor, readCustomEnvironments, sanitizeEnvironment, writeCustomEnvironments, type CustomEnvironmentStore, type ElementSymbol, type FieldEnvironment } from '../../battle/fieldEnvironment';
import { FREE_FIELD_GROUPS, FREE_FIELD_KEY } from '../../battle/freeBattleSetup';
import { SEER_TYPES } from '../../utils/typeQuery';
import { EnvironmentCard } from './EnvironmentCard';
// 樣式在畫面掛上時才載入（Node 下的 UI 測試無法載入 CSS 檔；瀏覽器中與靜態載入相同）。
// @ts-ignore 純樣式模組（由 Vite 處理）
const loadStyles = () => { void import('./fieldEnv.css').catch(() => {}); };

const SYMS = Object.keys(ELEMENTS) as ElementSymbol[];
const newId = () => `env_custom_${Date.now().toString(36).slice(-10)}`;
const clone = (e: FieldEnvironment): FieldEnvironment => JSON.parse(JSON.stringify(e));

/**
 * 場地管理（2026-12-05）：檢視全部環境場地、調整既有場地（存成覆寫，可還原）、新增自訂場地、AI 協助產生。
 * 自訂資料存在 localStorage（seer_custom_environments_v1），開戰時快照進戰況。
 */
export function FieldManager({ onClose, onPick }: { onClose: () => void; onPick?: (id: string) => void }) {
  useEffect(loadStyles, []);
  const [store, setStore] = useState<CustomEnvironmentStore>(() => readCustomEnvironments());
  const all = useMemo(() => ({ ...Object.fromEntries(Object.keys(ENVIRONMENT_PRESETS).map(id => [id, store.overrides[id] ?? ENVIRONMENT_PRESETS[id]])), ...store.custom }), [store]);
  const [selected, setSelected] = useState<string>(() => Object.keys(store.custom)[0] ?? 'env_volcano');
  const [draft, setDraft] = useState<FieldEnvironment>(() => clone(all[selected] ?? ENVIRONMENT_PRESETS.env_volcano));
  const [query, setQuery] = useState(''), [error, setError] = useState(''), [note, setNote] = useState(''), [armDelete, setArmDelete] = useState(false);
  const [aiOn, setAiOn] = useState(false), [aiText, setAiText] = useState(''), [aiBusy, setAiBusy] = useState(false), [paste, setPaste] = useState('');
  useEffect(() => { fetch('/api/ai-status').then(r => r.json()).then(d => setAiOn(!!d?.enabled)).catch(() => setAiOn(false)); }, []);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);
  const isPreset = Object.hasOwn(ENVIRONMENT_PRESETS, selected), overridden = isPreset && !!store.overrides[selected];
  const dirty = JSON.stringify(draft) !== JSON.stringify(all[selected]);
  const select = (id: string) => { setSelected(id); setDraft(clone(all[id])); setError(''); setNote(''); setArmDelete(false); };
  const save = (next: CustomEnvironmentStore, msg: string) => { if (writeCustomEnvironments(next)) { setStore(next); setNote(msg); setError(''); } else setError('未能儲存，請檢查可用空間'); };
  const commit = () => {
    const env = sanitizeEnvironment(draft); if (!env) { setError('名稱、溫度或組成格式不符'); return; }
    save(isPreset ? { ...store, overrides: { ...store.overrides, [selected]: env } } : { ...store, custom: { ...store.custom, [selected]: env } }, '已儲存');
    setDraft(clone(env));
  };
  const saveAsNew = (env0: FieldEnvironment = draft) => {
    const env = sanitizeEnvironment(env0); if (!env) { setError('名稱、溫度或組成格式不符'); return; }
    const id = newId(); save({ ...store, custom: { ...store.custom, [id]: env } }, '已新增自訂場地'); setSelected(id); setDraft(clone(env));
  };
  const reset = () => { const { [selected]: _, ...rest } = store.overrides; save({ ...store, overrides: rest }, '已還原預設'); setDraft(clone(ENVIRONMENT_PRESETS[selected])); };
  const remove = () => { if (!armDelete) { setArmDelete(true); return; } const { [selected]: _, ...rest } = store.custom; save({ ...store, custom: rest }, '已刪除'); select('env_volcano'); };
  const setEl = (sym: ElementSymbol, v: number | undefined) => setDraft(d => { const elements = { ...d.elements }; if (v === undefined || !(v > 0)) delete elements[sym]; else elements[sym] = Math.min(100, v); return { ...d, elements }; });
  const setVapor = (v: number) => setDraft(d => { const vapor = Math.max(0, Math.min(100, v)); return { ...d, vapor: vapor > 0 ? vapor : undefined }; });
  const used = (Object.values(draft.elements) as number[]).reduce((n, v) => n + (v || 0), 0), free = SYMS.filter(s => s !== 'N' && draft.elements[s] === undefined);
  const vapor = draft.vapor ?? 0, restPct = Math.max(0, 100 - used - vapor);
  /** 預覽與「重新推導效果」共用：輸入任何氣體數值，效果即時跟著變。 */
  const profile = deriveEnvironmentProfile(draft);
  const redrive = () => setNote(`已重新推導：估算 ${profile.estimatedTemperature}°C；主導 ${profile.favored.map(x => x.type).join('、') || '無'}；不利 ${profile.unfavored.map(x => x.type).join('、') || '無'}；危害 ${profile.hazards.map(h => `${h.status}${h.turns}`).join('、') || '無'}；轉化 ${profile.shifts.map(s => `${s.from}→${s.to}`).join('、') || '無'}；雷暴 ${profile.lightning} 次`);
  const generate = async () => {
    setAiBusy(true); setError('');
    try {
      const r = await fetch('/api/generate-environment', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prompt: aiText }) });
      const d = await r.json(); const env = sanitizeEnvironment(d?.data);
      if (!r.ok || !env) throw Error(d?.error || 'AI 回傳格式不符');
      saveAsNew(env);
    } catch (e) { setError((e as Error).message); } finally { setAiBusy(false); }
  };
  const copyPrompt = async () => { try { await navigator.clipboard.writeText(`${ENVIRONMENT_AI_INSTRUCTIONS}\n\n場地描述：${aiText || '（在此描述場地）'}`); setNote('提示詞已複製，貼給任一 AI 後把回覆的 JSON 貼回下方'); } catch { setError('無法存取剪貼簿'); } };
  const importPaste = () => { try { const m = paste.match(/\{[\s\S]*\}/); const env = sanitizeEnvironment(JSON.parse(m ? m[0] : paste)); if (!env) throw Error(); saveAsNew(env); setPaste(''); } catch { setError('JSON 格式不符'); } };
  const ids = Object.keys(all).filter(id => !query || all[id].name.includes(query.trim()));
  return createPortal(<div className="fman-overlay" role="dialog" aria-modal="true" aria-label="場地管理" onClick={onClose}>
    <div className="fman" onClick={e => e.stopPropagation()} data-field-manager>
      <header className="fman-top"><h2>場地管理<small>{Object.keys(ENVIRONMENT_PRESETS).length} 預設 · {Object.keys(store.custom).length} 自訂 · {Object.keys(store.overrides).length} 已調整</small></h2>
        <div className="fman-actions">{onPick && <button type="button" className="fman-btn" data-tone="primary" disabled={dirty} title={dirty ? '先儲存變更' : ''} onClick={() => { try { localStorage.setItem(FREE_FIELD_KEY, selected); } catch { /* 下方顯示錯誤 */ } onPick(selected); }}>用於自由戰</button>}
          <button type="button" className="fman-btn" aria-label="關閉場地管理" onClick={onClose}>關閉</button></div></header>
      <div className="fman-body">
        <nav className="fman-list" aria-label="場地清單">
          <input type="text" aria-label="搜尋場地" placeholder="搜尋場地" value={query} onChange={e => setQuery(e.target.value)} />
          {FREE_FIELD_GROUPS.filter(([g]) => g !== '基本').map(([g, has]) => { const list = ids.filter(has); return list.length ? <React.Fragment key={g}><div className="fman-group">{g}</div>
            {list.map(id => <button type="button" key={id} className="fman-item" aria-current={id === selected} onClick={() => select(id)}><span>{all[id].name}{store.overrides[id] && <i> 已調整</i>}</span><small>{all[id].temperature}°C</small></button>)}</React.Fragment> : null; })}
        </nav>
        <div className="fman-main">
          <section className="fman-panel" aria-label="編輯場地">
            <h3>{isPreset ? (overridden ? '預設場地（已調整）' : '預設場地') : '自訂場地'}</h3>
            <label className="fman-field"><span>名稱</span><input type="text" value={draft.name} maxLength={24} onChange={e => setDraft({ ...draft, name: e.target.value })} /><span /></label>
            <label className="fman-field"><span>溫度</span><input type="range" min={-200} max={600} value={draft.temperature} onChange={e => setDraft({ ...draft, temperature: Number(e.target.value) })} /><input type="number" aria-label="溫度數值" style={{ width: 64 }} value={draft.temperature} onChange={e => setDraft({ ...draft, temperature: Number(e.target.value) })} /></label>
            <label className="fman-field"><span>氣壓 atm</span><input type="number" step="0.1" min={0} value={draft.pressure ?? 1} onChange={e => setDraft({ ...draft, pressure: Number(e.target.value) })} /><span className="fman-actions"><button type="button" className="fman-btn" title="依溫室氣體（碳＋水氣）、氣壓估算" onClick={() => setDraft({ ...draft, temperature: estimateFor(draft) })}>依組成估算</button><button type="button" className="fman-btn" title="依目前的氣體含量重算全部效果（主導／不利／危害／轉化／雷暴）" onClick={redrive}>重新推導效果</button></span></label>
            <label className="fman-field" title="當地精靈的屬性：不受壓制、必定主導"><span>原生屬性</span>
              <select aria-label="加入原生屬性" value="" onChange={e => e.target.value && setDraft({ ...draft, natives: [...new Set([...(draft.natives ?? []), e.target.value])] })}><option value="">＋ 加入</option>{SEER_TYPES.filter(t => !draft.natives?.includes(t)).map(t => <option key={t} value={t}>{t}</option>)}</select>
              <span className="fman-actions">{(draft.natives ?? []).map(t => <button type="button" key={t} className="fman-btn" aria-label={`移除原生${t}`} onClick={() => setDraft({ ...draft, natives: draft.natives!.filter(x => x !== t) })}>{t} ×</button>)}</span></label>
            <div className="fman-elements" aria-label="空氣組成">
              {(Object.keys(draft.elements) as ElementSymbol[]).map(sym => <div className="fman-el" key={sym}><b>{sym}</b><small title={ELEMENTS[sym].basis}>{ELEMENTS[sym].name} · {Object.keys(ELEMENTS[sym].types).join('/')}</small>
                <input type="number" min={0} max={100} step="0.5" aria-label={`${ELEMENTS[sym].name} 百分比`} value={draft.elements[sym]} onChange={e => setEl(sym, Number(e.target.value))} />
                <button type="button" className="fman-btn" aria-label={`移除${ELEMENTS[sym].name}`} onClick={() => setEl(sym, undefined)}>×</button></div>)}
              <div className="fman-el"><b>H₂O</b><small title="水氣（H₂O）：溫室、雷暴、冰封轉化、水系親和都吃這個；與氫氣 H₂ 分開">水氣（vapor） · 水/飛行</small>
                <input type="number" min={0} max={100} step="0.5" aria-label="水氣百分比" value={vapor} onChange={e => setVapor(Number(e.target.value))} />
                <span /></div>
              <div className="fman-el"><b>N</b><small>氮（其餘）</small><span>{restPct.toFixed(1)}%</span><span /></div>
              <select aria-label="加入元素" value="" onChange={e => e.target.value && setEl(e.target.value as ElementSymbol, 5)}><option value="">＋ 加入元素</option>{free.map(s => <option key={s} value={s}>{s} {ELEMENTS[s].name}（{Object.keys(ELEMENTS[s].types).join('/')}）</option>)}</select>
              {used + vapor > 100 && <p className="fman-error">合計 {used.toFixed(1)}%＋水氣 {vapor}%，儲存時會等比縮放到 100%。</p>}
            </div>
            <div className="fman-actions">
              <button type="button" className="fman-btn" data-tone="primary" disabled={!dirty} onClick={commit}>儲存</button>
              <button type="button" className="fman-btn" onClick={() => saveAsNew()}>另存為新場地</button>
              {overridden && <button type="button" className="fman-btn" onClick={reset}>還原預設</button>}
              {!isPreset && <button type="button" className="fman-btn" data-tone="danger" onClick={remove}>{armDelete ? '再按一次確認刪除' : '刪除'}</button>}
              {dirty && <button type="button" className="fman-btn" onClick={() => setDraft(clone(all[selected]))}>放棄變更</button>}
            </div>
            {error && <p className="fman-error" role="alert">{error}</p>}{note && !error && <p className="fman-note" role="status">{note}</p>}
          </section>
          <section className="fman-panel" aria-label="預覽"><h3>預覽</h3>
            <p className="fman-note" data-profile-summary>推導：估算 {profile.estimatedTemperature}°C · 主導 {profile.favored.map(x => x.type).join('、') || '無'} · 不利 {profile.unfavored.map(x => x.type).join('、') || '無'} · 危害 {profile.hazards.map(h => `${h.status}${h.turns}`).join('、') || '無'} · 雷暴 {profile.lightning} 次</p>
            <EnvironmentCard env={draft} /></section>
          <section className="fman-panel" aria-label="AI 協助" style={{ gridColumn: '1 / -1' }}>
            <h3>AI 協助新增</h3>
            <textarea aria-label="場地描述" placeholder="例：酸雨不斷的硫磺峽谷，雷雲低垂" maxLength={600} value={aiText} onChange={e => setAiText(e.target.value)} />
            <div className="fman-actions">
              {aiOn && <button type="button" className="fman-btn" data-tone="primary" disabled={aiBusy || !aiText.trim()} onClick={generate}>{aiBusy ? '產生中…' : 'AI 產生'}</button>}
              <button type="button" className="fman-btn" onClick={copyPrompt} title="複製給任一 AI 使用">複製提示詞</button>
            </div>
            {!aiOn && <p className="fman-note">本機 AI 未啟用：複製提示詞給任一 AI，再把回覆的 JSON 貼回。</p>}
            <textarea aria-label="貼上 AI 回覆" placeholder='貼上 AI 回覆的 JSON（{"name":…}）' value={paste} onChange={e => setPaste(e.target.value)} />
            <div className="fman-actions"><button type="button" className="fman-btn" disabled={!paste.trim()} onClick={importPaste}>匯入為新場地</button></div>
          </section>
        </div>
      </div>
    </div>
  </div>, document.body);
}
export default FieldManager;
