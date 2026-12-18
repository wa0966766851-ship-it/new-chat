/**
 * 介面回饋（2026-11-30）：點擊波紋＋輕量音效，全站共用（新舊兩個殼都適用）。
 * - 音效以 WebAudio 即時合成（無音檔、零下載），音量很低；可關閉（seer_ui_sound）。
 * - 波紋只在按鈕／連結／可點元素上出現；使用者設定「減少動態效果」時不顯示（seer_ui_ripple 可關）。
 * - 戰鬥中的技能按鈕也會有回饋，但不干擾戰鬥音樂（音量 0.04 以下）。
 */
const SOUND_KEY = 'seer_ui_sound', RIPPLE_KEY = 'seer_ui_ripple';
const read = (key: string) => { try { return localStorage.getItem(key) !== '0'; } catch { return true; } };
const write = (key: string, on: boolean) => { try { localStorage.setItem(key, on ? '1' : '0'); } catch { /* 無痕或容量不足：只影響本次 */ } };
export const isUiSoundEnabled = () => read(SOUND_KEY);
export const isRippleEnabled = () => read(RIPPLE_KEY);
export const setUiSoundEnabled = (on: boolean) => write(SOUND_KEY, on);
export const setRippleEnabled = (on: boolean) => write(RIPPLE_KEY, on);

export type UiSound = 'tap' | 'confirm' | 'back' | 'error';
let audio: AudioContext | undefined, lastSound = 0;
/** 播一個短音（按下、確認、返回、錯誤）。 */
export function playUiSound(kind: UiSound = 'tap') {
  if (typeof window === 'undefined' || !isUiSoundEnabled()) return;
  const now = performance.now();
  if (now - lastSound < 35) return; // 連點時不疊音
  lastSound = now;
  try {
    const Ctor = window.AudioContext || (window as any).webkitAudioContext;
    if (!Ctor) return;
    audio ??= new Ctor();
    if (audio.state === 'suspended') void audio.resume();
    const t = audio.currentTime, osc = audio.createOscillator(), gain = audio.createGain();
    const [f1, f2, dur, type] = kind === 'confirm' ? [660, 990, .09, 'triangle'] : kind === 'back' ? [520, 340, .07, 'triangle']
      : kind === 'error' ? [220, 160, .14, 'square'] : [880, 760, .035, 'sine'];
    osc.type = type as OscillatorType;
    osc.frequency.setValueAtTime(f1, t); osc.frequency.exponentialRampToValueAtTime(f2, t + dur);
    gain.gain.setValueAtTime(0.0001, t); gain.gain.exponentialRampToValueAtTime(kind === 'error' ? 0.03 : 0.04, t + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain).connect(audio.destination); osc.start(t); osc.stop(t + dur + 0.02);
  } catch { /* 沒有音訊裝置：略過 */ }
}

const CSS = `.seer-ripple-layer{position:fixed;inset:0;pointer-events:none;z-index:2147483000;overflow:hidden}
.seer-ripple{position:absolute;width:12px;height:12px;margin:-6px 0 0 -6px;border-radius:999px;border:2px solid rgba(132,225,245,.85);background:radial-gradient(circle,rgba(132,225,245,.35),rgba(132,225,245,0) 70%);animation:seer-ripple .42s cubic-bezier(.2,.7,.3,1) forwards}
@keyframes seer-ripple{from{transform:scale(.4);opacity:.95}to{transform:scale(4.2);opacity:0}}`;
const CLICKABLE = 'button,a[href],[role=button],[role=tab],[role=option],summary,label:has(>input[type=checkbox]),select';
let started = false;
/** 掛上全站點擊回饋（只掛一次）。 */
export function startUiFeedback(doc: Document | undefined = typeof document === 'undefined' ? undefined : document) {
  if (started || !doc) return;
  started = true;
  const style = doc.createElement('style'); style.textContent = CSS; doc.head.appendChild(style);
  const layer = doc.createElement('div'); layer.className = 'seer-ripple-layer'; layer.setAttribute('aria-hidden', 'true');
  const attach = () => { if (!layer.isConnected) doc.body.appendChild(layer); };
  doc.addEventListener('pointerdown', event => {
    const target = (event.target as Element | null)?.closest?.(CLICKABLE) as HTMLElement | null;
    if (!target || (target as HTMLButtonElement).disabled || target.getAttribute('aria-disabled') === 'true') return;
    const back = /返回|關閉|取消/.test(target.getAttribute('aria-label') || target.textContent?.slice(0, 8) || '');
    playUiSound(back ? 'back' : 'tap');
    if (!isRippleEnabled() || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    attach();
    const dot = doc.createElement('span'); dot.className = 'seer-ripple';
    dot.style.left = `${event.clientX}px`; dot.style.top = `${event.clientY}px`;
    layer.appendChild(dot);
    dot.addEventListener('animationend', () => dot.remove(), { once: true });
    setTimeout(() => dot.remove(), 800);
  }, { passive: true, capture: true });
}
