/**
 * 共生循環（索蘭特＋布萊克）partner_revive 對「已消逝夥伴」的召回（2026-12-04）。
 * 原文：「一方被擊敗時…另一方將其重新召喚回己方背包末位、恢復所有能力值並重生」。
 * 回歸情境：夥伴死亡時被其他機制消逝（isVanished=true、maxHp=0，如詩章轉交），
 *           partner_revive 仍應能召回、清除 isVanished、用記錄能力值重生。
 */
import assert from 'node:assert/strict';
import { createServer } from 'vite';

const server = await createServer({ configFile: false, optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'silent' });
try {
  const { partner_link, partner_revive } = await server.ssrLoadModule('/src/blocks/ops/linkedTeam.ts').then((m: any) => {
    // operations 是工廠函式，需注入 liveElf／runStmts。
    return m.linkedTeamOperations({
      liveElf: (ctx: any, side: string) => side === ctx.actor ? ctx.self : ctx.activeP2,
      runStmts: () => {},
    });
  });

  const makeCtx = (vanished: boolean) => {
    const partner = { id: '5054', battleId: '援', name: '虯螭淵玄.索蘭特', currentHp: vanished ? 0 : 5000, maxHp: vanished ? 0 : 5000,
      isExtra: false, isVanished: vanished, calculatedStats: { hp: 5000, atk: 300, def: 300, spatk: 300, spdef: 300, speed: 300 },
      skills: [{ name: '等待', pp: 0, maxPp: 99 }], statStages: {}, battleStatuses: {} };
    const self = { id: '5053', battleId: '首', name: '晻藹夜靈.布萊克', currentHp: 5000, maxHp: 5000, isExtra: false, isVanished: false,
      calculatedStats: { hp: 5000, atk: 300, def: 300, spatk: 300, spdef: 300, speed: 300 }, skills: [], statStages: {} };
    const bank: Record<string, any> = {};
    const updates: any[] = [];
    const logs: string[] = [];
    const ctx: any = {
      actor: 'p1', targetSide: 'p2',
      getFullTeam: () => [self, partner],
      activeP1: self, activeP2: partner, self,
      getAllMarks: () => [], getMarks: () => [],
      getPlayerState: (k: string) => bank[k], setPlayerState: (k: string, v: any) => { bank[k] = v; },
      updateAnyElf: (_s: any, id: string, patch: any) => { updates.push({ id, patch }); Object.assign(partner, patch); },
      moveElfToEnd: () => {}, addLog: (t: string) => logs.push(t),
      applyStatChange: () => ({ applied: {} }),
    };
    return { ctx, partner, bank, updates, logs };
  };

  // 1. 建立共生紀錄（partner_link）。
  const linked = makeCtx(false);
  assert.equal(partner_link(linked.ctx, { names: ['索蘭特'], key: 'teamSymbiosis' }), true, '共生紀錄建立');
  assert.ok(linked.bank['teamSymbiosis:援'], '記錄含夥伴能力值');

  // 2. 夥伴死亡並被消逝（maxHp=0、isVanished=true）。
  const revived = makeCtx(true);
  revived.bank['teamSymbiosis:援'] = structuredClone(linked.bank['teamSymbiosis:援']);
  assert.equal(revived.partner.isVanished, true, '前置：夥伴已消逝');
  assert.equal(revived.partner.maxHp, 0, '前置：消逝使 maxHp=0');

  // 3. partner_revive 應召回已消逝的夥伴。
  const ok = partner_revive(revived.ctx, { names: ['索蘭特'], key: 'teamSymbiosis' });
  assert.equal(ok, true, '應召回已消逝的共生夥伴');
  assert.ok(revived.logs.some(l => l.includes('被召回己方背包末位並重生')), '有召回日誌');
  const patch = revived.updates.find(u => u.id === '援')?.patch;
  assert.ok(patch, '有更新補丁');
  assert.equal(patch.isVanished, false, '召回後清除 isVanished');
  assert.ok(patch.maxHp > 0 && patch.currentHp === patch.maxHp, '用記錄能力值滿血重生');

  console.log('共生循環：已消逝夥伴由 partner_revive 召回重生通過');
} finally { await server.close(); }
