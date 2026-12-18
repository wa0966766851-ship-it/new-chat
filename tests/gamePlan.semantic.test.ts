import assert from 'node:assert/strict';

/**
 * 暫存驗證：AI 大局觀策略原型 + 失誤學習 + 弱點針對。
 * 執行：node --import tsx tests/gamePlan.semantic.test.ts
 */
const { deriveGamePlan, gamePlanFor, targetWeaknessPlan, mistakePenalty, gamePlanBonus, installGamePlanHooks, GAME_PLAN_HOOK_ID } =
  await import('../src/battle/ai/gamePlan.ts');
const { registerAIHook, strategyAdjustment } = await import('../src/battle/ai/hooks.ts');

const skill = (name: string, category: '物理' | '特殊' | '屬性' = '物理', power = 80, extra: Record<string, any> = {}): any => ({
  name, category, type: '普通', power, pp: 10, maxPp: 10, description: '', isSureHit: true, ...extra,
});
const elf = (id: string, patch: Record<string, any> = {}): any => ({
  id, battleId: id, name: `測試精靈${id}`, type: '普通', level: 100,
  currentHp: 500, maxHp: 500,
  baseStats: { hp: 100, atk: 100, def: 100, spatk: 100, spdef: 100, speed: 100 },
  calculatedStats: { hp: 500, atk: 250, def: 200, spatk: 250, spdef: 200, speed: 150 },
  statStages: {}, skills: [skill('測試攻擊')],
  ...patch,
});
const state = (p1: any, p2: any, logs: any[] = [], turnNumber = 5): any => ({
  p1, p2, p1Team: [p1], p2Team: [p2], p1ActiveIndex: 0, p2ActiveIndex: 0,
  p1StartHp: p1.maxHp, p2StartHp: p2.maxHp, turnNumber, phase: 'action',
  logs, winner: null,
  p1SelectedSkill: null, p2SelectedSkill: null, p1SelectedItem: null, p2SelectedItem: null,
  p1SwitchIndex: null, p2SwitchIndex: null, isAutoBattle: false,
});

let checks = 0;
async function check(label: string, fn: () => void | Promise<void>) {
  await fn();
  checks++;
  console.log('✓ ' + label);
}

try {
  await check('新精靈零配置：從 type/技能/種族值自動推導，非空 focus 與合法 archetype', () => {
    const fresh = elf('99999', {
      type: '火',
      skills: [skill('烈焰擊', '物理', 160), skill('燃烧冲击', '特殊', 120)],
      calculatedStats: { hp: 500, atk: 400, def: 150, spatk: 120, spdef: 120, speed: 200 },
    });
    const plan = deriveGamePlan(fresh);
    assert.ok(['balanced', 'aggressive', 'defensive', 'disruptive', 'sustain', 'attrition'].includes(plan.archetype));
    assert.ok(plan.focus.length > 0, 'focus 不可為空');
    assert.ok(plan.reason.length > 0, 'reason 不可為空');
    assert.equal(plan.archetype, 'aggressive', '高威力物攻偏向應推導強攻');
    assert.ok(plan.focus.includes('physical'));
  });

  await check('控制技多的精靈推導 disruptive，低特防留 avoid 弱點', () => {
    const ctrl = elf('99998', {
      type: '超能',
      skills: [
        skill('催眠', '屬性', 0, { description: '使對手睡眠' }),
        skill('麻痺', '屬性', 0, { description: '使對手麻痺' }),
        skill('乾擾波', '特殊', 70),
      ],
      calculatedStats: { hp: 500, atk: 120, def: 300, spatk: 250, spdef: 90, speed: 180 },
    });
    const plan = deriveGamePlan(ctrl);
    assert.equal(plan.archetype, 'disruptive');
    assert.ok(plan.focus.includes('control'));
    assert.ok(plan.avoid.includes('special-exchange'), '低特防應記錄特殊弱點');
  });

  await check('5062 莫妮卡特例覆寫優先生效，但不影響新精靈', () => {
    const monika = elf('5062', { name: '聖光·莫妮卡', type: '聖靈' });
    const plan = gamePlanFor(monika);
    assert.equal(plan.archetype, 'disruptive');
    assert.ok(plan.focus.includes('blessing'));
    // 新精靈走通用推導，不吃特例
    const fresh = gamePlanFor(elf('77777', { type: '火', skills: [skill('大招', '物理', 160)] }));
    assert.ok(!fresh.focus.includes('blessing'));
  });

  await check('弱點針對：低特防對手 → special；低物防對手 → physical', () => {
    const lowSpd = elf('O1', { calculatedStats: { hp: 500, atk: 250, def: 350, spatk: 200, spdef: 90, speed: 150 } });
    const lowDef = elf('O2', { calculatedStats: { hp: 500, atk: 250, def: 90, spatk: 200, spdef: 350, speed: 150 } });
    const self = elf('S');
    assert.ok(targetWeaknessPlan(lowSpd, self).prefer.includes('special'));
    assert.ok(targetWeaknessPlan(lowDef, self).prefer.includes('physical'));
  });

  await check('失誤學習：假造 logs 連續同招＋自身陣亡 → 降權；超出窗口 → 0', () => {
    const self = elf('A', { name: '自方', skills: [skill('重複招', '物理', 100)] });
    const opp = elf('B', { name: '對方' });
    const badLogs = [
      { turn: 3, text: '【自方】使用了【重複招】' },
      { turn: 4, text: '【自方】使用了【重複招】' },
      { turn: 4, text: '【自方】陣亡了！' },
    ];
    const bad = mistakePenalty(state(self, opp, badLogs, 5), 'p1', { kind: 'skill', slot: 0 });
    assert.ok(bad.penalty < 0, '應給予負數 penalty');
    assert.ok(bad.penalty >= -20, 'penalty 不應超過 -20');
    assert.ok(bad.reason.length > 0);

    const oldLogs = [
      { turn: 1, text: '【自方】使用了【重複招】' },
      { turn: 2, text: '【自方】使用了【重複招】' },
    ];
    const old = mistakePenalty(state(self, opp, oldLogs, 12), 'p1', { kind: 'skill', slot: 0 });
    assert.equal(old.penalty, 0, '超出窗口應衰減為 0');
  });

  await check('gamePlanBonus 加分合理且 clamp；不修改 state', () => {
    const self = elf('A', { name: '自方', skills: [skill('特殊招', '特殊', 120)] });
    const opp = elf('B', { name: '對方', calculatedStats: { hp: 500, atk: 250, def: 350, spatk: 200, spdef: 90, speed: 150 } });
    const st = state(self, opp, [], 5);
    const before = structuredClone(st);
    const bonus = gamePlanBonus(st, 'p1', { kind: 'skill', slot: 0 });
    assert.ok(bonus.bonus >= -100 && bonus.bonus <= 100);
    assert.ok(bonus.bonus > 0, '針對低特防特殊招應加分');
    assert.ok(bonus.reason.length > 0);
    assert.deepEqual(st, before, '不得修改 state');
  });

  await check('接線：strategyAdjustment 對新精靈非 0；显式 id hook 優先；clamp', () => {
    const self = elf('88888', { name: '新精靈', skills: [skill('特殊招', '特殊', 120)] });
    const opp = elf('B', { name: '對方', calculatedStats: { hp: 500, atk: 250, def: 350, spatk: 200, spdef: 90, speed: 150 } });
    const st = state(self, opp, [], 5);
    const before = structuredClone(st);
    const adjusted = strategyAdjustment(st, 'p1', { kind: 'skill', slot: 0 });
    assert.ok(adjusted.bonus > 0, '未註冊 hook 的新精靈也應得到 gamePlan 加分');
    assert.deepEqual(st, before, 'strategyAdjustment 不得修改 state');

    // 显式 id hook 優先
    registerAIHook('88888', { strategy: () => ({ bonus: 55, reason: '显式 hook' }) });
    const explicit = strategyAdjustment(st, 'p1', { kind: 'skill', slot: 0 });
    assert.equal(explicit.bonus, 55);
    assert.equal(explicit.reason, '显式 hook');
    registerAIHook('88888', {});

    // clamp
    registerAIHook('88888', { strategy: () => ({ bonus: 999, reason: '超大' }) });
    assert.equal(strategyAdjustment(st, 'p1', { kind: 'skill', slot: 0 }).bonus, 100);
    registerAIHook('88888', {});
  });

  await check('installGamePlanHooks 可選註冊 wildcard，不影響通用邏輯', () => {
    let registeredId = '', registeredHook: any;
    installGamePlanHooks((id, hook) => { registeredId = id; registeredHook = hook; });
    assert.equal(registeredId, GAME_PLAN_HOOK_ID);
    assert.equal(typeof registeredHook.strategy, 'function');
  });

  console.log(`\n全部 ${checks} 項檢查通過。`);
} catch (error) {
  console.error(error);
  process.exit(1);
}
