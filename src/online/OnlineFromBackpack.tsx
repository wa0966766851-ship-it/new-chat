import React, { lazy, Suspense, useMemo } from 'react';
import { createPortal } from 'react-dom';
import type { Elf } from '../types';
import { DEFAULT_ELVES } from '../data/defaultElves';
import { asRosterMember } from '../battle/rosterIdentity';
import { withAnnualBonus } from '../utils/elfStats';
import { readFreeBattleSetup } from '../battle/freeBattleSetup';
import { encodeLoadout } from './lockstep';
import { preparationError, type OnlinePreparation } from './preparation';
import './peerRoom.css';

const PeerRoom = lazy(() => import('./PeerRoom'));

/**
 * 用單機背包開雙人連線（2026-11-29）：P1 背包的出戰 6 隻、首發、配裝、P1 火焰。
 * 單挑 1V1 時只帶首發一隻（房間內仍可改選）。隊伍不另存一份，背包改了連線就跟著改。
 */
export function OnlineFromBackpack({ team, starterBattleId, annual, equipment, format, onClose }: {
  team: Elf[]; starterBattleId: string; annual: boolean;
  equipment: { suit: string; eyewear: string; title: string };
  format: string; onClose: () => void;
}) {
  const solo = format === 'solo_1v1';
  const { prepared, problem, starterId } = useMemo(() => {
    const active = team.slice(0, 6).filter(Boolean).map(e => withAnnualBonus(asRosterMember(e), annual)) as Elf[];
    const starter = active.find(e => e.battleId === starterBattleId) ?? active[0];
    if (solo) return { prepared: undefined, problem: '', starterId: starter?.id };
    const value: OnlinePreparation = {
      schemaVersion: 1, mode: 'peak', team: active, starterId: starter?.id || '',
      equipment: { ...equipment, flame: readFreeBattleSetup().flames.p1 || '' },
    };
    let problem = preparationError(value);
    if (!problem) {
      try { encodeLoadout(value.team, value.starterId, value.equipment, DEFAULT_ELVES.filter(e => !e.isExtra && !e.isCustom)); }
      catch (cause) { problem = cause instanceof Error ? cause.message : String(cause); }
    }
    return { prepared: problem ? undefined : value, problem, starterId: starter?.id };
  }, [team, starterBattleId, annual, equipment, solo]);

  if (problem) return createPortal(<div className="peer-room-overlay" role="dialog" aria-label="雙人連線">
    <section className="peer-room">
      <h2 style={{ margin: 0 }}>雙人連線</h2>
      <p role="alert">{problem}</p>
      <p style={{ opacity: .8, fontSize: 12 }}>連線使用 P1 背包的出戰 6 隻（自製與額外精靈不能連線）。</p>
      <button type="button" className="peer-button" data-primary onClick={onClose}>返回背包</button>
    </section>
  </div>, document.body);
  return <Suspense fallback={<p role="status" className="p-3 text-sm text-cyan-200">載入雙人連線…</p>}>
    <PeerRoom prepared={prepared} starterId={starterId} onClose={onClose} />
  </Suspense>;
}
