/** 2026-12-12：璨靈聖光「下2回合攻擊必定先出手」實際影響出手順序（不只是顯示）。 */
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const server = await createServer({ server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'silent', root });
const quiet = console.error; console.error = () => {};
try {
  const { createBattleEngine } = await server.ssrLoadModule('/src/engine/battleEngine.ts');
  const { MIGRATED_DURATION_SKILL_KITS } = await server.ssrLoadModule('/src/data/migratedDurationSkillKits.ts');
  const def = MIGRATED_DURATION_SKILL_KITS.find((k: any) => k.name === '璨靈聖光');
  const canling = { name: '璨靈聖光', type: '神靈', category: '屬性', power: 0, pp: 5, maxPp: 5, accuracy: 100, effectMode: 'kit', description: def.description, kit: def.kit };
  const hit = (name: string, priority = 0) => ({ name, type: '普通', category: '物理', power: 40, pp: 30, maxPp: 30, accuracy: 100, priority, description: '' });
  const mk = (id: string, speed: number, skills: any[]): any => ({ id, battleId: id, name: id, type: '普通', level: 100, currentHp: 1e6, maxHp: 1e6,
    baseStats: { hp: 100, atk: 100, def: 100, spatk: 100, spdef: 100, speed }, calculatedStats: { hp: 1e6, atk: 100, def: 100, spatk: 100, spdef: 100, speed }, statStages: {}, skills, effects: [], battleStatuses: {} });
  const order: string[][] = [];
  const engine = createBattleEngine({ initialP1Team: [mk('譜', 10, [canling, hit('打')])], initialP2Team: [mk('快', 500, [hit('先制打', 3)])], p1StarterId: '譜', p2StarterId: '快', battleMode: 'PVP', preparedTeams: true, isFast: () => true, randomSeed: 5 });
  engine.mount(); engine.start(); await engine.idle();
  const round = async (p1i: number) => { const st = engine.getState(); const before = st.logs.length; engine.onSkillSelect('p1', st.p1.skills[p1i]); engine.onSkillSelect('p2', st.p2.skills[0]); await engine.idle();
    const used = engine.getState().logs.slice(before).map((l: any) => String(l.text)).filter((t: string) => /使用了|使出|【打】|【先制打】/.test(t));
    order.push(used); return engine.getState().logs.slice(before).map((l: any) => String(l.text)); };
  const firstActor = (logs: string[]) => { const i = logs.findIndex(t => t.includes('打')); const t = logs[i] || ''; return t.includes('先制打') ? 'p2' : 'p1'; };
  await round(0); // 使用璨靈聖光（本回合不生效）
  const r2 = await round(1); assert.equal(firstActor(r2), 'p1', '第 1 個「下回合」：對手先制 +3、速度 50 倍仍由譜尼先攻');
  const r3 = await round(1); assert.equal(firstActor(r3), 'p1', '第 2 個「下回合」仍先攻');
  const r4 = await round(1); assert.equal(firstActor(r4), 'p2', '效果結束後回到正常順序');
  engine.unmount();
  console.log('璨靈聖光必定先手：實際出手順序通過');

  // 舊版（未套 Kit、走註冊表）的璨靈聖光放在非譜尼精靈上：免傷、回血、先手都要真的生效。
  const legacy = { name: '璨靈聖光', type: '神靈', category: '屬性', power: 0, pp: 5, maxPp: 5, accuracy: 100, description: '舊存檔文字（不符 Kit）' };
  const mk2 = (id: string, speed: number, hp: number, skills: any[]): any => ({ ...mk(id, speed, skills), currentHp: hp, maxHp: 3000, calculatedStats: { hp: 3000, atk: 100, def: 100, spatk: 100, spdef: 100, speed } });
  const e2 = createBattleEngine({ initialP1Team: [mk2('聖靈譜尼', 10, 600, [legacy, hit('打')])], initialP2Team: [mk2('快', 500, 3000, [hit('先制打', 3)])], p1StarterId: '聖靈譜尼', p2StarterId: '快', battleMode: 'PVP', preparedTeams: true, isFast: () => true, randomSeed: 5 });
  e2.mount(); e2.start(); await e2.idle();
  const step = async (i: number) => { const st = e2.getState(); const n = st.logs.length; const hp = st.p1.currentHp; e2.onSkillSelect('p1', st.p1.skills[i]); e2.onSkillSelect('p2', st.p2.skills[0]); await e2.idle(); return { logs: e2.getState().logs.slice(n).map((l: any) => String(l.text)), hp, after: e2.getState().p1.currentHp }; };
  const s1 = await step(0);
  assert.ok(s1.logs.some(t => t.includes('璨靈聖光')), '舊版技能有執行');
  assert.ok(s1.after >= s1.hp + 900, `回合結束回血 1/3（${s1.hp}→${s1.after}）`);
  const s2 = await step(1);
  assert.equal(firstActor(s2.logs), 'p1', '舊版下回合必定先手（非譜尼）');
  assert.ok(s2.logs.some(t => t.includes('免疫攻擊傷害')), '舊版 2 回合免疫攻擊傷害');
  e2.unmount();
  console.log('舊版璨靈聖光（非譜尼）：先手／免傷／回血通過');

  // 舊版聖影流光破：未擊敗對手 → 特攻、速度 +1；舊版神靈救世光：未擊敗 → 下 1 次自身技能追加最大體力 1/3 傷害。
  const legacyAtk = (name: string) => ({ name, type: '聖靈', category: '特殊', power: 160, pp: 5, maxPp: 5, accuracy: 100, isSureHit: true, description: '舊存檔文字' });
  const e3 = createBattleEngine({ initialP1Team: [mk2('聖靈譜尼', 10, 3000, [legacyAtk('聖影流光破'), legacyAtk('神靈救世光'), hit('打')])], initialP2Team: [mk2('木', 10, 3000, [hit('先制打')])], p1StarterId: '聖靈譜尼', p2StarterId: '木', battleMode: 'PVP', preparedTeams: true, isFast: () => true, randomSeed: 7 });
  e3.mount(); e3.start(); await e3.idle();
  e3.getState().p2.maxHp = 1e7; e3.getState().p2.currentHp = 1e7;
  const step3 = async (i: number) => { const st = e3.getState(); const n = st.logs.length; e3.onSkillSelect('p1', st.p1.skills[i]); e3.onSkillSelect('p2', st.p2.skills[0]); await e3.idle(); return e3.getState().logs.slice(n).map((l: any) => String(l.text)); };
  const a = await step3(0);
  assert.ok(a.some(t => t.includes('特攻、速度 +1')), '舊版聖影流光破未擊敗 → 強化');
  assert.equal(e3.getState().p1.statStages?.spatk, 1);
  await step3(1);
  const c = await step3(2);
  assert.ok(c.some(t => t.includes('追加自身最大體力 1/3')), '舊版神靈救世光 → 下一次技能追加傷害');
  const d = await step3(2);
  assert.ok(!d.some(t => t.includes('追加自身最大體力 1/3')), '只追加 1 次');
  e3.unmount();
  console.log('舊版聖影流光破／神靈救世光：未擊敗分支通過');
} finally { console.error = quiet; await server.close(); }
process.exit(0);
