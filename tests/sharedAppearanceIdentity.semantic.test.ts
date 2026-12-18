import assert from 'node:assert/strict';
import { createHarness } from './helpers/migrationHarness';

const h = await createHarness();
try {
  const { DEFAULT_ELVES, loadImportedElves } = await h.server.ssrLoadModule('/src/data/defaultElvesLoaded.ts');
  await loadImportedElves?.();
  const { resetElfStateForBattle } = await h.server.ssrLoadModule('/src/utils/statCalculator.ts');
  const { hiddenFromViewer, maskElfIdentity } = await h.server.ssrLoadModule('/src/battle/viewerPerspective.ts');
  const dragon = DEFAULT_ELVES.find((e: any) => e.id === 'arena_16');
  const warrior = DEFAULT_ELVES.find((e: any) => e.name === '無序.六刃');
  assert.ok(dragon && warrior);
  const source = structuredClone(dragon);
  const fresh = resetElfStateForBattle({ ...source, stageViewRules: {selfDownAsUpMult:2}, fatalResistSeal:'spent' });
  assert.equal(fresh.stageViewRules, undefined, '逆災等本場視圖不能帶到下一場');
  assert.equal(fresh.fatalResistSeal, undefined, '幻滅消耗狀態不能帶到下一場');
  for (const path of ['/elf-art/unknown_myth_ghost_body.png', '/elf-art/unknown_myth_ghost_body.webp']) {
    const e = resetElfStateForBattle({ ...source, path, isConcealed: true });
    assert.equal(e.name, source.name);
    assert.deepEqual(e.skills, resetElfStateForBattle(source).skills);
    assert.deepEqual(e.soulMark, source.soulMark);
    assert.equal(hiddenFromViewer(e, 'p2', 'PVP'), false);
    assert.equal(maskElfIdentity(e, 'p2', 'PVP').name, source.name);
  }
  const misleading = resetElfStateForBattle(h.unit('共用外觀', 5000, [h.wait()], {
    extra: { path: '/elf-art/unknown_myth_ghost_body.webp', soulMark: { name: '無序', description: '', effectType: 'none' } },
  }));
  assert.ok(!misleading.isConcealed, '只有魂印同名不能自動啟用隱匿');
  for (const side of ['p1', 'p2'] as const) {
    const self = { ...structuredClone(source), battleId: 'dragon', path: '/elf-art/unknown_myth_ghost_body.webp', skills: [h.wait()] };
    const result = await h.play(side, { self, opp: h.unit('觀察者', 100000, [h.wait()]) }, 1);
    assert.ok(!result[0].self.isConcealed, `${side} 龍之治癒使用鬼影圖仍公開`);
    assert.equal(result[0].self.name, source.name);
    const real = await h.play(side, { self: { ...structuredClone(warrior), battleId: 'warrior', skills: [h.wait()] },
      opp: h.unit('觀察者', 100000, [h.wait()]) }, 1);
    assert.equal(real[0].self.isConcealed, true, `${side} 真正的戰士隱匿仍由登場機制生效`);
  }
  console.log('龍之治癒共用鬼影圖的身分、存檔殘留清理及六刃真隱匿 P1/P2 通過');
} finally { await h.server.close(); }
