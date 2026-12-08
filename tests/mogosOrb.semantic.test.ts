// 5034 邪靈主宰·摩哥斯 魂珠「竭擇期出戰轉化」語義驗收。
// 1) Kit 含竭擇轉化條款並通過合約；2) 竭擇期武裝後轉化 2 次用完魂珠消失；
// 3) 新魂珠 remaining/fatalUsed 重置；4) 圖示存在且為 128×128。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { MIGRATED_MOGOS_SOUL_KIT } from '../src/data/migratedMogosSoulKit';
import { astralOperations } from '../src/effects/astralOperations';
import { kitEntryIssue } from '../src/effects/effectConnection';
import { signIconFor } from '../src/battle/effectIcons';
import type { RunState } from '../src/blocks/runtime';

const PHASE_EXHAUST = '竭擇期';
const kit = MIGRATED_MOGOS_SOUL_KIT.kit as any[];
const bodyText = (e: any) => JSON.stringify(e?.params?.clause?.body || '');

// ── (1) Kit 條款存在、合約合法 ──────────────────────────────────────────
for (const entry of kit) assert.equal(kitEntryIssue(entry), null, `Kit entry order ${entry.order} 合約須通過`);
const conversion = kit.filter((e: any) => bodyText(e).includes('orb_attack_convert'));
assert.ok(conversion.length >= 1, 'Kit 須含竭擇期出戰轉化條款（orb_attack_convert）');
const convertEntry = conversion[0];
const raw = String(convertEntry.customText || '');
assert.ok(raw.includes('竭擇期'), '轉化條款須指明竭擇期');
assert.ok(raw.includes('轉化為等量體力'), '轉化條款須寫明轉為等量體力');
assert.ok(raw.includes('最多執行2次失去魂珠'), '轉化條款須寫明最多 2 次失去魂珠');
const armEntries = kit.filter((e: any) => bodyText(e).includes('orb_convert_arm'));
assert.ok(armEntries.length >= 2, '須有 FATAL 與 ally_entered 兩處武裝轉化');
assert.ok(armEntries.some((e: any) => e.node === 'self_fatal'), 'FATAL 轉竭擇後須武裝');
assert.ok(armEntries.some((e: any) => e.node === 'ally_entered'), '己方精靈出戰時須武裝');
assert.ok(kit.some((e: any) => e.node === 'before_damage' && e.params?.clause?.trig === 'team_before_damage'),
  '須在受擊（team_before_damage）時結算轉化');
// 新魂珠 initialPhase/remaining，與吸取魂珠不重置既有珠。
assert.ok(bodyText(kit.find((e: any) => e.order === 0)).includes('"initialPhase":"豐腴期"'), '新魂珠初始為豐腴期');
assert.ok(bodyText(kit.find((e: any) => e.order === 0)).includes('"remaining":2'), '新魂珠 remaining=2');
const absorb = bodyText(conversion[0]);
assert.ok(!absorb.includes('"initialPhase"') && !absorb.includes('"remaining":2'),
  '轉化後執行摩哥斯出戰效果時不得重置既有魂珠額度');

// ── 以 stub ctx 直接跑 op ───────────────────────────────────────────────
const seenOps: string[] = [];
const ops = astralOperations({
  liveElf: () => ({}),
  run: (_ctx, body, st) => { for (const stmt of body as any[]) for (const act of stmt.acts || []) seenOps.push(act.op); void st; },
});
const state: Record<string, any> = {};
const logs: string[] = [];
const healed: number[] = [];
const ctx: any = {
  actor: 'p1', targetSide: 'p2',
  self: { name: '摩哥斯', battleId: 'm', maxHp: 5000, currentHp: 4000, skills: [] },
  target: { name: '對手', battleId: 'o', maxHp: 5000, currentHp: 5000, skills: [] },
  getFullTeam: () => [],
  getPlayerState: (k: string) => state[k],
  setPlayerState: (k: string, v: any) => { state[k] = v; },
  applyHeal: (_side: string, amt: number) => { healed.push(amt); },
  addLog: (t: string) => { logs.push(t); },
};
const st = (): RunState => ({ last: false, lastAmount: 0 } as RunState);
const mkComp = (base: number) => ({ base, increasePercent: 0, decreasePercent: 0, multiplier: 1,
  flatReduction: 0, isIncoming: true, damageCategory: 'skill_attack' } as any);

// ── (2) 竭擇期武裝 → 2 次轉化後魂珠消失 ─────────────────────────────────
state.teamMogosOrb = { phase: PHASE_EXHAUST, fatalUsed: true, remaining: 2 };
assert.equal(ops.orb_convert_arm(ctx, { orbPhase: PHASE_EXHAUST }, st()), true, '竭擇期可武裝');
assert.equal(state.teamMogosOrbConvertArmed, true, '武裝標記寫入陣營共用鍵');

for (let i = 0; i < 2; i++) {
  const comp = mkComp(300);
  ctx.damageComp = comp;
  assert.equal(ops.orb_attack_convert(ctx, { orbPhase: PHASE_EXHAUST, body: [{ acts: [{ op: 'orb_draw', p: {} }] }] }, st()), true,
    `第 ${i + 1} 次武裝轉化應生效`);
  assert.equal(state.teamMogosOrbConvertArmed, false, '轉化後武裝即消耗');
  // 觸發傷害公式尾段 hook（引擎 finalizeDamageReductions 會執行）。
  for (const hook of comp.beforeFinalDamage || []) hook();
  assert.equal(comp.multiplier, 0, '技能攻擊傷害須歸零');
  assert.equal(comp.incomingDamageCancellation, 'conversion', '標記為轉化而非免疫');
  // 上一次 damage 的 afterDamage 回呼（結算完成）。
  comp.afterDamage({});
  assert.equal(healed[i], 300, `第 ${i + 1} 次須回復等同傷害的體力`);
  assert.ok(seenOps.includes('orb_draw'), '轉化後執行摩哥斯出戰效果（吸取魂珠）');
  if (i === 0) {
    assert.equal(state.teamMogosOrb.remaining, 1, '第一次轉化扣 1 次，剩 1');
    // 下一次受擊前重新武裝（隊友出戰／新一輪）。
    ops.orb_convert_arm(ctx, { orbPhase: PHASE_EXHAUST }, st());
  }
}
assert.equal(state.teamMogosOrb, undefined, '2 次用完後魂珠消失');
// 魂珠消失後不再武裝／轉化。
assert.equal(ops.orb_convert_arm(ctx, { orbPhase: PHASE_EXHAUST }, st()), false, '無珠時不可武裝');

// ── (3) 新魂珠 remaining/fatalUsed 重置 ──────────────────────────────────
state.teamMogosOrb = { phase: PHASE_EXHAUST, fatalUsed: true, remaining: 1 };
ops.orb_draw(ctx, { initialPhase: '豐腴期', remaining: 2, heal: false, restorePp: false, clearStatuses: false }, st());
assert.deepEqual(state.teamMogosOrb, { phase: PHASE_EXHAUST, fatalUsed: true, remaining: 1 },
  'orb_draw 對既有魂珠不重置（總結算由 Kit 控制）');
// 武魂珠消失後新建，應重置 fatalUsed/remaining。
state.teamMogosOrb = undefined;
ops.orb_draw(ctx, { initialPhase: '豐腴期', remaining: 2, heal: false, restorePp: false, clearStatuses: false }, st());
assert.deepEqual(state.teamMogosOrb, { phase: '豐腴期', fatalUsed: false, remaining: 2 }, '新魂珠重置 fatalUsed/remaining');

// ── (4) 圖示 ────────────────────────────────────────────────────────────
const iconPath = signIconFor('魂珠');
assert.ok(iconPath, 'effectIcons 須註冊魂珠');
assert.ok(iconPath!.includes('custom/'));
const rel = String(iconPath).replace(/^\//, '');
const file = rel.startsWith('public/') ? rel : `public/${rel}`;
assert.ok(fs.existsSync(file), `圖示檔案存在：${file}`);
const buf = fs.readFileSync(file);
assert.equal(buf.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', '圖示為 PNG');
assert.equal(buf.readUInt32BE(16), 128, '寬 128');
assert.equal(buf.readUInt32BE(20), 128, '高 128');

console.log('摩哥斯魂珠語義：Kit 條款、2 次轉化消失、新珠重置、128×128 圖示皆通過');
