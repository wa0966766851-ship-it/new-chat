import { useId, useRef, useState } from 'react';
import { ChevronRight, ChevronLeft, FastForward, Pause, Play, SkipForward, SlidersHorizontal } from 'lucide-react';
import { FullscreenButton } from '../FullscreenSettings';
import { BattlePauseButton } from './BattlePauseButton';
import { readAnimationSettings, writeAnimationSettings } from '../../battle/animationSettings';
import { AnimationSpeedControl, useAnimationSpeed } from './AnimationSpeedControl';

interface BattleControlsProps {
  paused?: boolean;
  onPause?: () => void;
  auto: boolean;
  onAuto: () => void;
  canPass: boolean;
  onPass: () => void;
  passMode: string;
  onPassMode: () => void;
  onDisplay: () => void;
  onSettings: () => void;
  onInspect?: () => void;
  onLayout: () => void;
  game: boolean;
  /** 圓形紧凑模式：放在指令列上方，點開後往下展開，避免遮住上方面板。 */
  variant?: 'inline' | 'circle';
}

export function BattleControls(p: BattleControlsProps) {
  const [expanded,setExpanded]=useState(true);
  const speed=useAnimationSpeed();
  const next=[1,2,5,10].find(n=>n>speed)??1;
  const circle=p.variant==='circle';
  const toggle=expanded?'收合快捷操作':'展開快捷操作';
  const pause=p.paused?'繼續對戰':'暫停對戰';
  const boost='動畫 '+speed+' 倍速，切換為 '+next+' 倍速';
  const [open, setOpen] = useState(false);
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const close = () => { setOpen(false); trigger.current?.focus(); };
  const openPanel = (action: () => void) => { close(); action(); };
  return (
    <div className={`battle-controls ${p.variant === 'circle' ? 'battle-controls-circle' : ''}`} data-battle-controls onKeyDown={event => {
      if (open && event.key === 'Escape') { event.stopPropagation(); close(); }
    }}>
      {!circle&&<BattlePauseButton paused={p.paused} onToggle={p.onPause} />}
      {circle&&<>
        <button type="button" className="bt-btn battle-controls-trigger" aria-expanded={expanded}
          title={toggle} aria-label={toggle} onClick={()=>setExpanded(v=>!v)}>
          {expanded?<ChevronRight size={17}/>:<ChevronLeft size={17}/>}
        </button>
        {expanded&&<>
          {p.onPause&&<button type="button" className="bt-btn battle-controls-trigger" data-battle-pause data-on={!!p.paused}
            data-active={!!p.paused} onClick={p.onPause} title={pause} aria-label={pause}>
            {p.paused?<Play size={17}/>:<Pause size={17}/>}
          </button>}
          <button type="button" className="bt-btn battle-controls-trigger battle-speed-cycle" title={boost} aria-label={boost}
            onClick={()=>writeAnimationSettings({...readAnimationSettings(),speed:next})}>
            <FastForward size={15}/><small>×{speed}</small>
          </button>
          <button type="button" className="bt-btn battle-controls-trigger" data-pass-button title="跳過本回合（空過）"
            aria-label="跳過本回合（空過）" disabled={!p.canPass||p.paused} onClick={p.onPass}><SkipForward size={17}/></button>
        </>}
      </>}
      <button aria-label={circle?'對戰控制':undefined} title="對戰控制" ref={trigger} type="button" className="bt-btn battle-controls-trigger" aria-expanded={open}
        aria-controls={open ? id : undefined} data-active={open || p.paused} onClick={() => setOpen(value => !value)}>
        <SlidersHorizontal size={p.variant === 'circle' ? 20 : 15} aria-hidden="true" />
        {p.variant !== 'circle' && (p.paused ? '對戰控制 · 已暫停' : '對戰控制')}
      </button>
      {open && <section id={id} className="battle-controls-panel bt-panel" aria-label="對戰控制選項">
        <div className="battle-controls-options">
          {circle&&!expanded&&<BattlePauseButton paused={p.paused} onToggle={p.onPause} />}
          <button type="button" className="bt-btn" disabled={p.paused} aria-pressed={p.auto} onClick={p.onAuto}>自動託管</button>
          {(!circle||!expanded)&&<button type="button" className="bt-btn" data-pass-button disabled={!p.canPass||p.paused} onClick={() => openPanel(p.onPass)}>空過</button>}
          <button type="button" className="bt-btn" data-pass-mode={p.passMode} aria-pressed={p.passMode === 'auto'} onClick={p.onPassMode}>自動空過</button>
        </div>
        <AnimationSpeedControl />
        <div className="battle-controls-options">
          <FullscreenButton className="bt-btn inline-flex items-center gap-1.5" />
          <button type="button" className="bt-btn" onClick={() => openPanel(p.onDisplay)}>顯示設定</button>
          <button type="button" className="bt-btn" onClick={() => openPanel(p.onSettings)}>戰鬥設定</button>
          {p.onInspect && <button type="button" className="bt-btn" onClick={() => openPanel(p.onInspect!)}>效果總覽</button>}
          <button type="button" className="bt-btn" onClick={() => window.dispatchEvent(new Event('toggle-battle-audio'))}>切換音樂播放</button>
          <button type="button" className="bt-btn" onClick={() => openPanel(() => window.dispatchEvent(new Event('toggle-battle-shell-tools')))}>顯示／隱藏工作台工具</button>
          <button type="button" className="bt-btn" onClick={() => openPanel(p.onLayout)}>{p.game ? '切換為實用風' : '切換為原廠風'}</button>
        </div>
      </section>}
    </div>
  );
}
