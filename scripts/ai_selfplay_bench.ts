/**
 * 零空間佔用自我對戰聚合腳本原型（Stateless Streaming Self-Play Benchmark）。
 *
 * 設計目的：
 * 1. 以無頭模式執行大量 6v6 自我對戰，每場結束立即丟棄 BattleState，硬碟不落地 Replay。
 * 2. 使用 Welford 線上統計 + 上限 4096 桶的情境動作計數器，無論跑 1 千或 100 萬場，
 *    記憶體維持常數級，最終輸出摘要 JSON 體積 < 100 KB。
 *
 * 用法：
 *   npx tsx scripts/ai_selfplay_bench.ts --games=4 --max-turns=15 --dry-run
 *   npx tsx scripts/ai_selfplay_bench.ts --games=1000 --out=docs/audits/ai_selfplay_summary.json
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { createServer } from 'vite';
import type { Elf } from '../src/types';

interface WelfordState {
  n: number;
  mean: number;
  m2: number;
}

interface BucketStat {
  total: number;
  wins: number;
}

const MAX_BUCKETS = 4096;

function updateWelford(stat: WelfordState, x: number) {
  stat.n += 1;
  const delta = x - stat.mean;
  stat.mean += delta / stat.n;
  stat.m2 += delta * (x - stat.mean);
}

function parseArg(name: string, fallback: string): string {
  const prefix = `--${name}=`;
  const hit = process.argv.find(a => a.startsWith(prefix));
  return hit ? hit.slice(prefix.length) : fallback;
}

function pickRandomTeam(pool: Elf[], size: number, rng: () => number): Elf[] {
  const picked: Elf[] = [];
  const used = new Set<string>();
  for (let guard = 0; picked.length < size && guard < pool.length * 3; guard++) {
    const candidate = pool[Math.floor(rng() * pool.length)];
    const key = String(candidate.id);
    if (used.has(key)) continue;
    used.add(key);
    picked.push(structuredClone(candidate));
  }
  return picked;
}

async function main() {
  const games = Math.max(1, Number(parseArg('games', '4')) || 4);
  const maxTurns = Math.max(5, Number(parseArg('max-turns', '50')) || 50);
  const dryRun = process.argv.includes('--dry-run');
  const outPath = parseArg('out', 'docs/audits/ai_selfplay_summary.json');

  const server = await createServer({
    server: { middlewareMode: true, hmr: false, watch: null },
    appType: 'custom',
    logLevel: 'silent',
  });
  const quietErr = console.error;
  const quietWarn = console.warn;
  console.error = () => {};
  console.warn = () => {};

  try {
    const { createBattleEngine } = await server.ssrLoadModule('/src/engine/battleEngine.ts');
    const { DEFAULT_ELVES } = await server.ssrLoadModule('/src/data/defaultElvesLoaded.ts');
    const { pickAiAction, pickAiForcedSwitch } = await server.ssrLoadModule('/src/utils/ai.ts');
    const { makeRng } = await server.ssrLoadModule('/src/utils/rng.ts');
    const { DEFAULT_AI_SETTINGS } = await server.ssrLoadModule('/src/battle/ai/settings.ts');

    const pool: Elf[] = DEFAULT_ELVES.filter((e: Elf) => !e.isExtra && Array.isArray(e.skills) && e.skills.length > 0 && !e.isBoss);
    const turnsStats: WelfordState = { n: 0, mean: 0, m2: 0 };
    const buckets = new Map<string, BucketStat>();
    let p1Wins = 0;
    let p2Wins = 0;
    let draws = 0;
    const started = performance.now();

    const submitAction = (engine: any, side: 'p1' | 'p2', rng: () => number) => {
      const st = engine.getState();
      const action = pickAiAction(st, side, undefined, undefined, rng, {
        settings: { ...DEFAULT_AI_SETTINGS, mode: 'heuristic', difficulty: 'balanced', explain: false },
        battleFormat: 'peak_6v6',
      });
      if (action.type === 'skill' && action.skill) {
        if (action.skill.name === '等待') engine.onPass(side);
        else engine.onSkillSelect(side, action.skill);
      } else if (action.type === 'switch' && action.switchIndex !== undefined) {
        engine.onSwitchElf(side, action.switchIndex);
      } else if (action.type === 'item' && action.item) {
        engine.onUseItem(side, action.item);
      } else {
        engine.onPass(side);
      }
      return action.type as string;
    };

    for (let i = 0; i < games; i++) {
      const seed = 0x9e3779b9 ^ (i + 1);
      const rng = makeRng(seed);
      const p1Team = pickRandomTeam(pool, 6, rng);
      const p2Team = pickRandomTeam(pool, 6, rng);
      const engine = createBattleEngine({
        initialP1Team: p1Team,
        initialP2Team: p2Team,
        p1StarterId: p1Team[0].id,
        p2StarterId: p2Team[0].id,
        battleMode: 'PVP',
        preparedTeams: true,
        simulation: true,
        randomSeed: seed,
        battleFormat: 'peak_6v6',
        isFast: () => true,
      });

      const turnEvents: { key: string; side: 'p1' | 'p2' }[] = [];
      engine.mount();
      try {
        await engine.idle();
        let guard = 0;
        while (!engine.getState().winner && engine.getState().turnNumber <= maxTurns && guard < maxTurns * 4) {
          guard++;
          const st = engine.getState();
          if (st.phase.startsWith('forced_switch')) {
            for (const side of ['p1', 'p2'] as const) {
              if (st.phase !== 'forced_switch_both' && st.phase !== `forced_switch_${side}`) continue;
              const idx = pickAiForcedSwitch(st, side, undefined, undefined, rng, {
                settings: { ...DEFAULT_AI_SETTINGS, mode: 'heuristic', explain: false },
              });
              if (idx >= 0) engine.onSwitchElf(side, idx);
            }
            await engine.idle();
            continue;
          }

          const phase = st.turnNumber <= 3 ? 'opening' : st.turnNumber >= maxTurns - 10 ? 'endgame' : 'midgame';
          const p1HpTier = st.p1.currentHp / Math.max(1, st.p1.maxHp) <= 0.25 ? 'low' : 'ok';
          const p2HpTier = st.p2.currentHp / Math.max(1, st.p2.maxHp) <= 0.25 ? 'low' : 'ok';
          const p1Kind = submitAction(engine, 'p1', rng);
          const p2Kind = submitAction(engine, 'p2', rng);
          turnEvents.push({ key: `${phase}|${p1HpTier}|${p1Kind}`, side: 'p1' });
          turnEvents.push({ key: `${phase}|${p2HpTier}|${p2Kind}`, side: 'p2' });
          await engine.idle();
        }
        const finalState = engine.getState();
        const winner = (finalState.winner as 'p1' | 'p2' | undefined) ?? 'draw';
        if (winner === 'p1') p1Wins++;
        else if (winner === 'p2') p2Wins++;
        else draws++;
        updateWelford(turnsStats, finalState.turnNumber);

        for (const ev of turnEvents) {
          const bucketKey = buckets.has(ev.key) || buckets.size < MAX_BUCKETS ? ev.key : '__overflow__';
          const cur = buckets.get(bucketKey) ?? { total: 0, wins: 0 };
          cur.total += 1;
          if (winner === ev.side) cur.wins += 1;
          buckets.set(bucketKey, cur);
        }
      } finally {
        engine.unmount();
      }
    }

    const elapsedMs = Math.round(performance.now() - started);
    const summary = {
      generatedAt: new Date().toISOString(),
      games,
      maxTurns,
      elapsedMs,
      msPerGame: Number((elapsedMs / games).toFixed(2)),
      outcomes: { p1Wins, p2Wins, draws },
      avgTurns: Number(turnsStats.mean.toFixed(2)),
      stdTurns: Number(Math.sqrt(turnsStats.n > 1 ? turnsStats.m2 / (turnsStats.n - 1) : 0).toFixed(2)),
      bucketCount: buckets.size,
      actionBuckets: Object.fromEntries(
        [...buckets.entries()].map(([k, v]) => [k, { total: v.total, winRate: Number((v.wins / Math.max(1, v.total)).toFixed(4)) }]),
      ),
    };

    const json = JSON.stringify(summary, null, 2);
    if (!dryRun) {
      const fullOut = path.resolve(process.cwd(), outPath);
      await fs.mkdir(path.dirname(fullOut), { recursive: true });
      await fs.writeFile(fullOut, json, 'utf8');
    }
    console.log(`完成 ${games} 場無頭自我對戰（耗時 ${elapsedMs}ms，約 ${summary.msPerGame} ms/場），摘要大小 ${Buffer.byteLength(json, 'utf8')} bytes`);
  } finally {
    console.error = quietErr;
    console.warn = quietWarn;
    await server.close();
  }
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
