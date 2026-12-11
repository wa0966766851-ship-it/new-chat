/**
 * 遠航出航準備面板（2026-12-07）：仿星蝕迴廊 eclipse/SetupPanels.tsx 的視覺語言
 * （卡片＋步驟＋圖示＋統一 class），把 VoyageLaunchView 第二頁從表單感改成步驟式畫面。
 *
 * 設計約束：純呈現＋既有 callback 轉發，不寫 localStorage、不新增全域 state。
 * 航道目前只有 II（見 VoyageEntrance），routeId/onRoute 可選，缺席時唯讀顯示。
 */
import React from 'react';
import { ArrowRight, Ban, Check, CheckCircle2, Compass, Swords, Trophy } from 'lucide-react';
import type { Elf } from '../../../types';
import type { PeakRuleSet } from '../../../battle/peakRuleSet';
import { DEFAULT_RULESET, elfPoints, poolBadge, poolGroupOf, poolUsage, readPeakRuleSet } from '../../../battle/peakRuleSet';
import { DIFFICULTY_MODIFIERS } from '../../../data/interstellarData';
import { POOL_KIND_CLASS, PoolUsageBar } from '../../PoolBadges';
import { Ornament } from '../eclipse/parts';

type Equip = { id: string; name: string; desc: string };

export interface VoyageSetupPanelsProps {
  setup: boolean;
  meta: { level: number; exp: number; lastLayerReached: number };
  corrupt: boolean;
  diamonds: number;
  equipType: 'suit' | 'title';
  equipId: string;
  suits: Equip[];
  titles: Equip[];
  modifiers: string[];
  multiplier: string;
  onEquip: (type: 'suit' | 'title', id: string) => void;
  onModifier: (id: string) => void;
  onBack: () => void;
  onStart: () => void;
  onAbandon: () => void;
  /** 可選：玩法說明入口；缺席時不顯示說明按鈕。 */
  onHelp?: () => void;
  /** 可選：限制池規則；缺席時讀本機（安全 fallback 到 DEFAULT_RULESET）。 */
  rules?: PeakRuleSet;
  /** 可選：背包精靈；用來在禁用池區塊顯示池別預覽。 */
  elves?: Elf[];
  /** 可選：出戰隊伍；PoolUsageBar 會據此顯示各池使用量。 */
  team?: Elf[];
  /** 可選：航道切換；缺席時顯示唯讀「遠航航道 II」。 */
  routeId?: string;
  onRoute?: (id: string) => void;
}

const SECTION = 'voyage-setup-section';
const STEP = 'voyage-step';

type StepId = 'route' | 'equip' | 'challenge' | 'sanction' | 'depart';
const STEPS: { id: StepId; label: string; icon: React.ReactNode }[] = [
  { id: 'route', label: '航道', icon: <Compass size={15} /> },
  { id: 'equip', label: '裝備', icon: <Check size={15} /> },
  { id: 'challenge', label: '難度', icon: <Swords size={15} /> },
  { id: 'sanction', label: '禁用池', icon: <Ban size={15} /> },
  { id: 'depart', label: '確認出發', icon: <CheckCircle2 size={15} /> },
];

function safeRules(explicit?: PeakRuleSet): PeakRuleSet {
  if (explicit) return explicit;
  try { return readPeakRuleSet(localStorage); } catch { return { ...DEFAULT_RULESET }; }
}

/** 步驟條：仿 eclipse 的流程視覺，改掛 voyage 既有 class。 */
function SetupSteps({ active }: { active: StepId }) {
  return (
    <nav className="voyage-steps" aria-label="出航準備步驟" data-testid="voyage-setup-steps">
      {STEPS.map((s, i) => (
        <React.Fragment key={s.id}>
          {i > 0 && <span className="voyage-step-sep" aria-hidden>→</span>}
          <button type="button" className={`${STEP} ${active === s.id ? 'is-active' : ''}`} aria-pressed={active === s.id} data-voyage-step={s.id}>
            <b>{String(i + 1).padStart(2, '0')}</b>{s.icon}{s.label}
          </button>
        </React.Fragment>
      ))}
    </nav>
  );
}

/** 分數預覽：沿用原 VoyageLaunchView 的加成公式，不改數值。 */
function ScorePreview({ modifiers, multiplier }: { modifiers: string[]; multiplier: string }) {
  const bonus = modifiers.reduce((sum: number, id: string) =>
    sum + Math.round((DIFFICULTY_MODIFIERS.find(m => m.id === id)?.scoreMult ?? 0) * 100), 0);
  const bossScale = modifiers.includes('strong_boss') ? '2.7' : '1.8';
  return (
    <div className="voyage-score-preview bt-panel" data-testid="voyage-score-preview" role="status" aria-label="分數與難度預覽">
      <span><Trophy size={14} /> 本次難度加成 <b>+{bonus}%</b></span>
      <span>經驗倍率 <b>×{multiplier}</b></span>
      <span>首領強度 <b>×{bossScale}</b></span>
    </div>
  );
}

/** 禁用池與分數預覽：池別卡片化，直接複用 PoolBadges 的配色與 PoolUsageBar。 */
function SanctionPreview({ rules, elves, team, modifiers, multiplier }: {
  rules: PeakRuleSet; elves: Elf[]; team: Elf[]; modifiers: string[]; multiplier: string;
}) {
  const usage = poolUsage(team, rules);
  const preview = elves.slice(0, 12).map(elf => {
    const group = poolGroupOf(elf, rules), badge = poolBadge(elf, rules);
    return { elf, group, text: badge?.text ?? '不限' };
  });
  return (
    <section className={`bt-panel ${SECTION} voyage-sanction`} data-voyage-setup-section="sanction">
      <div className="voyage-section-heading"><h2><Ban size={16} /> 禁用池與分數預覽</h2><span>限制池沿用競技規則</span></div>
      <div className="voyage-pool-cards">
        {preview.map(({ elf, group, text }) => (
          <div key={elf.battleId || elf.id} className="voyage-pool-card" title={group ? `${group.name}：${text}` : '不限'}>
            <span className="voyage-pool-card-name">{elf.name}</span>
            <span className={`voyage-pool-chip ${group ? POOL_KIND_CLASS[group.kind] : 'voyage-pool-chip-free'}`}>{text}</span>
            <span className="voyage-pool-card-meta">{group?.name ?? '不限'} · {elfPoints(elf, rules)} 點</span>
          </div>
        ))}
        {!preview.length && <p className="voyage-empty">尚無精靈可預覽；顯示池子使用量。</p>}
      </div>
      <PoolUsageBar team={team} rules={rules} label="出戰" />
      <div className="voyage-sanction-usage">
        {usage.map(u => (
          <span key={u.group.id} className={`voyage-pool-chip ${POOL_KIND_CLASS[u.group.kind]}`} title={u.names.join('、') || '尚未攜帶'}>
            {u.group.name} {u.count}/{u.limit}
          </span>
        ))}
      </div>
      <ScorePreview modifiers={modifiers} multiplier={multiplier} />
    </section>
  );
}

/**
 * 遠航出航準備面板：四個區塊（航道／難度／禁用池與分數預覽／出發確認）＋步驟條。
 * 所有 props 都有向後相容預設值，VoyageLaunchView 可直接 `{...p}` 傳入。
 */
export default function VoyageSetupPanels(p: VoyageSetupPanelsProps) {
  const [step, setStep] = React.useState<StepId>('route');
  const rules = React.useMemo(() => safeRules(p.rules), [p.rules]);
  const elves = p.elves ?? [];
  const team = p.team ?? [];
  const current = (p.equipType === 'suit' ? p.suits : p.titles).find(e => e.id === p.equipId);
  const route = p.routeId ?? 'II';
  const routeOptions = ['I', 'II', 'III'];
  const focus = (id: StepId) => setStep(id);

  return (
    <div className="voyage-setup-panels" data-testid="voyage-setup" data-voyage-setup="1">
      <SetupSteps active={step} />

      <div className="voyage-setup-grid voyage-setup-panels-grid">
          <section className={`bt-panel ${SECTION} voyage-route`} data-voyage-setup-section="route" data-step="route">
            <div className="voyage-section-heading"><h2><Compass size={16} /> 航道選擇</h2><span>{p.routeId ? '可切換' : '目前航道'}</span></div>
            <div className="voyage-route-cards">
              {routeOptions.map(id => {
                const active = route === id;
                const disabled = !p.onRoute;
                return (
                  <button key={id} type="button" className={`voyage-route-card ${active ? 'is-active' : ''}`} aria-pressed={active} disabled={disabled}
                    onClick={() => { if (p.onRoute) { p.onRoute(id); focus('route'); } }}>
                    <Compass size={22} />
                    <b>{id === 'II' ? '遠航航道 II' : `遠航航道 ${id}`}</b>
                    <small>{id === 'II' ? '目前所在的六層星區航道' : id === 'I' ? '初階航道（尚未開放）' : '進階航道（尚未開放）'}</small>
                    {active && <CheckCircle2 size={15} />}
                  </button>
                );
              })}
            </div>
            <Ornament className="voyage-route-ornament" />
          </section>

          <section className={`bt-panel ${SECTION} voyage-equipment`} data-voyage-setup-section="equip" data-step="equip">
            <div className="voyage-section-heading"><h2><Check size={16} /> 出戰裝備</h2><span>{p.equipType === 'suit' ? '套裝' : '稱號'}</span></div>
            <div className="voyage-equip-tabs" role="tablist" aria-label="裝備類別">
              <button type="button" role="tab" aria-selected={p.equipType === 'suit'} onClick={() => p.onEquip('suit', p.suits[0]?.id ?? '')}>套裝</button>
              <button type="button" role="tab" aria-selected={p.equipType === 'title'} onClick={() => p.onEquip('title', p.titles[0]?.id ?? '')}>稱號</button>
            </div>
            <div className="voyage-equip-list">
              {(p.equipType === 'suit' ? p.suits : p.titles).map(e => (
                <button key={e.id} type="button" className="voyage-option" aria-pressed={e.id === p.equipId} onClick={() => { p.onEquip(p.equipType, e.id); focus('equip'); }}>
                  <span><b>{e.name}</b><small>{e.desc}</small></span>
                  {e.id === p.equipId && <Check size={14} />}
                </button>
              ))}
            </div>
          </section>

          <section className={`bt-panel ${SECTION} voyage-challenges`} data-voyage-setup-section="challenge" data-step="challenge">
            <div className="voyage-section-heading"><h2><Swords size={16} /> 難度</h2><span>可複選</span></div>
            <div className="voyage-challenge-list">
              {DIFFICULTY_MODIFIERS.map(m => {
                const on = p.modifiers.includes(m.id);
                return (
                  <button key={m.id} type="button" className="voyage-option" aria-pressed={on} onClick={() => { p.onModifier(m.id); focus('challenge'); }}>
                    <span><b>{m.name}</b><small>{m.description}</small></span>
                    <span className="voyage-bonus">+{Math.round(m.scoreMult * 100)}% {on && <Check size={14} />}</span>
                  </button>
                );
              })}
            </div>
          </section>

          <SanctionPreview rules={rules} elves={elves} team={team} modifiers={p.modifiers} multiplier={p.multiplier} />

          <aside className={`bt-panel ${SECTION} voyage-departure`} data-voyage-setup-section="depart" data-step="depart">
            <div className="voyage-eyebrow">DEPARTURE</div>
            <h2><CheckCircle2 size={16} /> 出發確認</h2>
            <dl>
              <div><dt>航道</dt><dd>遠航航道 {route}</dd></div>
              <div><dt>裝備</dt><dd>{current?.name ?? '未選擇'}</dd></div>
              <div><dt>初始鑽石</dt><dd>{p.diamonds}</dd></div>
              <div><dt>初始燃料</dt><dd>5 / 10</dd></div>
              <div><dt>難度條件</dt><dd>{p.modifiers.length} 項</dd></div>
              <div><dt>經驗倍率</dt><dd>×{p.multiplier}</dd></div>
            </dl>
            <button type="button" className="voyage-primary" onClick={p.onStart} disabled={p.corrupt} data-testid="voyage-depart">
              發射啟航 <ArrowRight size={18} />
            </button>
            <button type="button" className="voyage-danger-link" onClick={p.onAbandon}>放棄進度並重新開始</button>
          </aside>
        </div>
    </div>
  );
}
