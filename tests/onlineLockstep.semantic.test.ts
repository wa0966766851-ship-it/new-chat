/**
 * 雙人連線（同步回合制）：兩份引擎各自只替自己那一側選擇，彼此只交換選擇，
 * 整場每回合的戰況摘要必須完全相同（2026-11-27）。
 * 不凍結 Math.random／Date.now：兩份引擎共用同一個環境亂數，正好模擬雙方電腦的環境亂數不同。
 * 兩份引擎各自從獨立的模組實例載入，檢查 PRD 等狀態不共用。
 * 此測試僅證明引擎隔離與確定性；不能證明跨電腦傳輸、NAT 穿透或遠距連線品質。
 */
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { SEEDED_SCENARIOS } from './helpers/seededBattle';

const mkServer = () => createServer({ optimizeDeps: { noDiscovery: true, include: [] }, resolve: { preserveSymlinks: true }, server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'silent' });
const server = await mkServer(), server2 = await mkServer();
const quiet = console.error; console.error = (...a: any[]) => { if (String(a[0]).includes('[onNode]')) quiet(...a); };
let checks = 0;
try {
  const { createBattleEngine } = await server.ssrLoadModule('/src/engine/battleEngine.ts');
  const createEngine2 = (await server2.ssrLoadModule('/src/engine/battleEngine.ts')).createBattleEngine;
  const { DEFAULT_ELVES } = await server.ssrLoadModule('/src/data/defaultElvesLoaded.ts');
  const { legalActions } = await server.ssrLoadModule('/src/battle/ai/legalActions.ts');
  const { makeRng } = await server.ssrLoadModule('/src/utils/rng.ts');
  const { battleChecksum, createRemoteQueue, validSelection, encodeLoadout, decodeLoadout } = await server.ssrLoadModule('/src/online/lockstep.ts');
  const { createSelectionExchange } = await server.ssrLoadModule('/src/online/commitReveal.ts');
  const { validRoomMessage } = await server.ssrLoadModule('/src/online/protocol.ts');
  const byId = (id: string) => DEFAULT_ELVES.find((e: any) => String(e.id) === id);
  const team = (ids: string[], tag: string) => ids.map((id, i) => { const e = structuredClone(byId(id)); e.battleId = `${tag}${i}_${id}`; return e; });

  // 一、隊伍交換：編碼→解碼後與原隊伍摘要一致；被竄改時拒絕
  {
    const catalog = DEFAULT_ELVES.filter((e: any) => !e.isExtra && !e.isCustom);
    const mine = ['5000', '5029', '5041'].map(id => structuredClone(catalog.find((e: any) => String(e.id) === id)));
    // 培養欄位是 evs（學習力）；舊版測試寫成不存在的 ev，連線規則會把未知欄位去掉。
    mine[1].evs = { hp: 0, atk: 252, def: 0, spatk: 0, spdef: 6, speed: 252 };
    const loadout = encodeLoadout(mine, '5029', { suit: '', eyewear: '', title: '', flame: '' }, catalog);
    const back = decodeLoadout(JSON.parse(JSON.stringify(loadout)), catalog, 3);
    assert.deepEqual(back.team.map((e: any) => e.id), mine.map(e => e.id));
    assert.equal(back.team[1].evs.atk, 252, '培養差異保留');
    // 合法範圍內的改動（等級 110）但沒有重算摘要 → 摘要不符；超出範圍的竄改由 onlineRedTeam 測試。
    const tampered = JSON.parse(JSON.stringify(loadout)); tampered.team[0].level = 110;
    assert.throws(() => decodeLoadout(tampered, catalog, 3), /資料不同/);
    assert.throws(() => decodeLoadout(JSON.parse(JSON.stringify(loadout)), catalog, 6), /數量不同/);
    checks++;
  }

  // LOCKSTEP_SOAK=N：再加 N 場不同種子、打到分出勝負（找雙方同時補位等少見路徑）。
  const soak = Number(process.env.LOCKSTEP_SOAK || 0);
  // 雙方同時補位（P2 在 P1 補位前預選）：雙方首發以 0 體力開場，引擎一開始就進入雙方同時補位。
  const doubleKo = (team: any[]) => { team[0].currentHp = 0; };
  const scenarios: any[] = [...SEEDED_SCENARIOS, { name: 'double-ko', seed: 4545, p1: ['5029', '5000', '5041'], p2: ['5029', '5000', '5041'], turns: 6, mutate: doubleKo, expectForcedBoth: true }, ...Array.from({ length: soak }, (_, i) => { const b = SEEDED_SCENARIOS[i % SEEDED_SCENARIOS.length]; return { ...b, name: `soak-${i}`, seed: 9000 + i * 37, turns: 200 }; })];
  let forcedBoth = 0;
  for (const sc of scenarios) {
    const p1 = team(sc.p1, 'a'), p2 = team(sc.p2, 'b');
    if (sc.mutate) { sc.mutate(p1); sc.mutate(p2); }
    const forcedBefore = forcedBoth;
    const engines: Record<'p1' | 'p2', any> = {} as any;
    const queues: Record<'p1' | 'p2', any> = {} as any;
    const exchanges: Record<'p1' | 'p2', any> = {} as any;
    /** 各方已送出鎖定的配對輪（回合:S）；用來證明 P2 一定是在看到 P1 的選擇前決定。 */
    const committed = { p1: new Set<string>(), p2: new Set<string>() };
    let rejected = 0, blindChecks = 0;
    for (const local of ['p1', 'p2'] as const) {
      const remote = local === 'p1' ? 'p2' : 'p1';
      exchanges[local] = createSelectionExchange({
        send: (message: any) => {
          const wire = JSON.parse(JSON.stringify(message));
          assert.ok(validRoomMessage(wire), `送出的${wire.kind}通過房間訊息格式檢查`);
          if (wire.kind === 'commit') committed[local].add(wire.key.split(':').slice(0, 2).join(':'));
          if (wire.kind === 'action') {
            assert.ok(validSelection(wire.sel, local), '送出的選擇通過格式檢查');
            // 一般選招：公開時對手必須已經鎖定（或對手已直接公開）——收到這筆公開的一方不可能還沒決定。
            if (wire.key?.includes(':S:')) { assert.ok(committed[remote].has(`${wire.sel.turn}:S`), `${sc.name} 第 ${wire.sel.turn} 回合 ${local} 公開前 ${remote} 已鎖定`); blindChecks++; }
          }
          exchanges[remote].receive(wire);
          return true;
        },
        deliver: (sel: any) => queues[local].push(sel),
        fail: (reason: string) => assert.fail(`${sc.name} 交換失敗：${reason}`),
      });
    }
    for (const local of ['p1', 'p2'] as const) {
      const remote = local === 'p1' ? 'p2' : 'p1';
      engines[local] = (local === 'p1' ? createBattleEngine : createEngine2)({
        initialP1Team: structuredClone(p1), initialP2Team: structuredClone(p2), p1StarterId: p1[0].battleId, p2StarterId: p2[0].battleId,
        battleMode: 'PVP', randomSeed: sc.seed, isFast: () => true, preparedTeams: true,
        lockstep: { localSide: local, onLocalSelection: (sel: any, meta: any) => exchanges[local].local(sel, meta.paired) },
      });
    }
    for (const local of ['p1', 'p2'] as const) {
      const e = engines[local];
      queues[local] = createRemoteQueue((sel: any) => e.applyRemoteSelection(sel), (sel: any) => { const st = e.getState(); return st.turnNumber === sel.turn && st.phase === sel.phase; });
      e.mount(); e.start();
    }
    const rng = { p1: makeRng(sc.seed + 1), p2: makeRng(sc.seed + 2) };
    const pick = (st: any, side: 'p1' | 'p2', forced: boolean) => {
      const l = legalActions(st, side, forced).filter((a: any) => a.kind === 'skill' || a.kind === 'switch');
      const skills = l.filter((a: any) => a.kind === 'skill'), pool = forced ? l : (skills.length ? skills : l);
      return pool.length ? pool[Math.floor(rng[side]() * pool.length)] : null;
    };
    const idle = async () => { for (let i = 0; i < 4; i++) { await engines.p1.idle(); await engines.p2.idle(); queues.p1.flush(); queues.p2.flush(); } };
    // 本機側在輪到自己（含 P2 在 P1 選擇時預選）時才選；遠端側一律不可由本機直接操作
    let preselects = 0;
    const step = (side: 'p1' | 'p2') => {
      const e = engines[side], st = e.getState();
      if (st.winner) return false;
      const choice = e.lockstepChoice();
      if (!choice) return false;
      const forced = choice.forced;
      if (side === 'p2' && choice.phase !== st.phase) { preselects++; if (choice.phase === 'forced_switch_p2') forcedBoth++; }
      const a = pick(st, side, forced);
      if (a?.kind === 'skill') e.onSkillSelect(side, st[side].skills[a.slot]);
      else if (a?.kind === 'switch') e.onSwitchElf(side, a.index);
      else e.onPass(side);
      return true;
    };
    // 遠端側被本機直接呼叫時不生效
    {
      const st = engines.p1.getState();
      engines.p1.onSkillSelect('p2', st.p2.skills[0]);
      assert.equal(engines.p1.getState().p2SelectedSkill ?? null, st.p2SelectedSkill ?? null, `${sc.name} 本機不能替對手選招`);
    }
    let turns = 0, lastTurn = -1;
    for (let guard = 0; guard < sc.turns * 6 + 100 && turns < sc.turns; guard++) {
      await idle();
      const a = engines.p1.getState(), b = engines.p2.getState();
      if (a.winner || b.winner) break;
      if (a.phase === 'p1_select' && b.phase === 'p1_select' && a.turnNumber === b.turnNumber && a.turnNumber > lastTurn) {
        lastTurn = a.turnNumber;
        assert.equal(battleChecksum(a), battleChecksum(b), `${sc.name} 第 ${a.turnNumber} 回合開始時戰況一致`);
        turns++;
        if (turns >= sc.turns) break; // 停在雙方都在回合開始的同步點（P1 鎖定後要等 P2 鎖定才公開）
      }
      const moved = step('p1') || step('p2');
      if (!moved && !queues.p1.pending && !queues.p2.pending) { await idle(); if (!step('p1') && !step('p2')) rejected++; }
      if (rejected > 20) break;
    }
    await idle();
    const fa = engines.p1.getState(), fb = engines.p2.getState();
    // 沒分出勝負又沒打滿回合＝卡住（例如雙方都在等對方鎖定）。
    assert.ok(fa.winner || turns >= sc.turns, `${sc.name} 沒有卡住：第 ${fa.turnNumber} 回合 P1=${fa.phase} P2=${fb.phase} 可決定 P1=${JSON.stringify(engines.p1.lockstepChoice())} P2=${JSON.stringify(engines.p2.lockstepChoice())} P2預選中=${engines.p2.lockstepPending()} 待公開=${exchanges.p1.pendingReveals}/${exchanges.p2.pendingReveals} 佇列=${queues.p1.pending}/${queues.p2.pending} p1Sel=${JSON.stringify([fa.p1SelectedSkill?.name, fa.p1SelectedItem?.id, fa.p1SwitchIndex, fa.p1.currentHp, fa.p1.name])}`);
    assert.ok(turns >= 5, `${sc.name} 至少打 5 回合（實際 ${turns}）`);
    if (sc.expectForcedBoth) assert.ok(forcedBoth > forcedBefore, `${sc.name} 走到雙方同時補位、P2 預選補位`);
    // P2 無可用行動時由引擎自動預選空過（不經過這裡的 step），所以預選次數可能略少於回合數；先鎖定後公開每回合雙向都要檢查到。
    // 每一筆公開都已在 send 裡逐筆檢查「對手已鎖定」；這裡只確認確實走過這條路（預選被拒後重選的那步是直接公開，不計入）。
    assert.ok(preselects > turns / 2 && blindChecks >= turns - 1, `${sc.name} P2 走預選、雙方先鎖定後公開（預選 ${preselects}、檢查 ${blindChecks}）`);
    // 停在同步點時，最多只有一方（通常是 P2 預選）已鎖定、正在等對手鎖定；不會越積越多。
    assert.ok(exchanges.p1.pendingReveals + exchanges.p2.pendingReveals <= 1, `${sc.name} 沒有卡住未公開的選擇`);
    assert.equal(battleChecksum(fa), battleChecksum(fb), `${sc.name} 最終戰況一致`);
    assert.equal(fa.winner ?? null, fb.winner ?? null, `${sc.name} 勝負一致`);
    for (const e of Object.values(engines)) e.unmount();
    console.log(`  ✓ ${sc.name}：${turns} 回合雙方戰況一致、P2 預選 ${preselects} 次、先鎖定後公開檢查 ${blindChecks} 次${fa.winner ? '，勝方 ' + fa.winner : ''}`);
    checks++;
  }
  console.log(`onlineLockstep: ${checks} checks passed（雙方同時補位的預選 ${forcedBoth} 次）`);
} finally { console.error = quiet; await server.close(); await server2.close(); }
