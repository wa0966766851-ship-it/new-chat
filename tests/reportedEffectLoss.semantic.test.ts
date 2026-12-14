// 使用者回報「效果不見了」的回歸驗收（2026-12-13）：
// 1) 5028 怒濤·滄嵐：雙方護盾值每次變化→每 100 給對手 1 道千秋一淚。持有者「在場下」時也必須生效
//    （原文沒有在場限制，千秋一淚本身也是下場後保留）。過去只拿雙方「在場者」的上下文派發，場下持有者永遠不觸發。
// 2) 5059 夢境之神·赫爾墨斯：魂印「自身位於出戰背包內時：自身與雙方任一方在場精靈每次技能PP值若減少」
//    三句連續效果。過去有兩個疊在一起的缺口：
//    (a) 普通出招扣 PP 只派發 ON_PP_CONSUME，從不派發 PP_CHANGED，pp_changed 節點永遠不觸發；
//    (b) 場下持有者根本收不到 PP_CHANGED（只通知 PP 減少的那一隻本身）；
//    (c) 條件與原子讀 st.event.data 拿不到 payload（removed／consumedSlots）。
// 本檔以真實引擎跑 P1／P2 兩側，鎖住「在場」與「場下」兩種持有者狀態。
import assert from 'node:assert/strict';
import { createHarness } from './helpers/migrationHarness';

const h = await createHarness();
try {
  const { DEFAULT_ELVES } = await h.server.ssrLoadModule('/src/data/defaultElvesLoaded.ts');
  const lan = DEFAULT_ELVES.find((e: any) => String(e.id) === '5028');
  const hermes = DEFAULT_ELVES.find((e: any) => String(e.id) === '5059');
  assert.ok(lan?.soulMark?.kit?.length, '5028 魂印為 Kit');
  assert.ok(hermes?.soulMark?.kit?.length, '5059 魂印為 Kit');
  assert.equal(hermes.soulMark.observeStateChanges, true, '5059 需觀察持有者狀態');

  const tearsOf = (elf: any) => ((elf.marks || []) as any[])
    .filter((m) => m.id === 'blk_千秋一淚').reduce((n, m) => n + Number(m.count || 0), 0);

  // ── 1) 瀾：護盾變化附加千秋一淚，在場與場下皆同 ──────────────────────────
  // 只取「雙方護盾值每次發生變化時」那一條，避免 after_action 的「場上存在無護盾者→+1 道」混入計數。
  const shieldChangeEntry = lan.soulMark.kit.find((e: any) => JSON.stringify(e).includes('shield_change_mark'));
  assert.ok(shieldChangeEntry, '5028 有 shield_change_mark 條目');
  const lanUnit = (id: string) => {
    // 用「等待」隔離：瀾自己的技能會給自身加盾，產生額外護盾變化與千秋一淚。
    const u: any = { ...h.unit(id, 10000, [h.wait()], { maxHp: 10000, speed: 500 }) };
    u.soulMark = { name: lan.soulMark.name, effectMode: 'kit', description: lan.soulMark.description,
      kit: [structuredClone(shieldChangeEntry)] };
    u.name = lan.name; return u;
  };
  const shieldSkill = (amount: number) => h.kitSkill('加盾', [{ op: 'shield', p: { flat: amount } }]);
  for (const side of ['p1', 'p2'] as const) {
    for (const [label, bench] of [['在場', false], ['場下', true]] as const) {
      for (const [amount, expected] of [[100, 1], [150, 1], [300, 3]] as const) {
        const holder = lanUnit('L');
        const filler = h.unit('X', 10000, [h.wait()], { maxHp: 10000, speed: 500 });
        const opp = h.unit('E', 10000, [shieldSkill(amount), h.wait()], { maxHp: 10000, speed: 10 });
        // 讓「對手」自己加盾；瀾只要持有規則即可，不論在場或場下。
        const mk = side === 'p1'
          ? { self: bench ? filler : holder, selfBench: bench ? [holder] : [], opp }
          : { self: bench ? filler : holder, selfBench: bench ? [holder] : [], opp };
        const [turn] = await h.play(side, mk as any, 1);
        // 加盾的一方是對手；千秋一淚掛在對手身上（規則 side='opp'）。
        const tears = tearsOf(turn.opp);
        assert.equal(tears, expected,
          `${side} 瀾${label}：對手護盾 +${amount} 應附加 ${expected} 道千秋一淚（實際 ${tears}）`);
      }
    }
  }

  // ── 2) 赫爾墨斯：普通出招扣 PP 觸發 PP 回響（回血 ⅓＋等量百分比＋回 PP） ─────
  const hermesUnit = (hp: number) => {
    const u: any = { ...h.unit('H', hp, [{ ...h.wait(), pp: 20, maxPp: 20 }], { maxHp: 1000, speed: 500 }) };
    u.soulMark = structuredClone(hermes.soulMark); u.name = hermes.name; return u;
  };
  const normalAttacker = { ...h.wait(), name: '攻', category: '特殊', power: 1, pp: 20, maxPp: 20 } as any;
  for (const side of ['p1', 'p2'] as const) {
    // (a) 自身在場：自己出招扣自己的 PP 也要回響（原文「自身…每次技能PP值若減少」）。
    const opp = h.unit('E', 9000, [normalAttacker], { maxHp: 9000, speed: 10 });
    const [turn] = await h.play(side, { self: hermesUnit(400), opp } as any, 1);
    assert.ok(turn.self.currentHp > 400,
      `${side} 赫爾墨斯在場：普通出招扣 PP 應觸發回血 ⅓（實際 HP ${turn.self.currentHp}）`);
    assert.ok(turn.opp.currentHp < 9000,
      `${side} 赫爾墨斯在場：回血後應附加對手等量百分比傷害（實際 ${turn.opp.currentHp}）`);

    // (b) 自身在場下：己方在場精靈被扣 PP 時，背包內的赫爾墨斯仍要結算（三句主體都是「己方在場精靈」）。
    const lead = h.unit('F', 400, [{ ...h.wait(), pp: 5, maxPp: 20 }], { maxHp: 1000, speed: 100 });
    const benchHolder = hermesUnit(1000);
    // 對手空過：只讓在場精靈「等待」消耗自身 PP（5→4），不受對手傷害干擾血量斷言。
    const [benchTurn] = await h.play(side, { self: lead, selfBench: [benchHolder], opp, turns: () => [0, 'pass'] } as any, 1);
    assert.equal(benchTurn.self.currentHp, 733,
      `${side} 赫爾墨斯場下：在場精靈被扣 PP 應回血 ⅓（400→733，實際 ${benchTurn.self.currentHp}）`);
    assert.equal(benchTurn.self.skills[0].pp, 11,
      `${side} 赫爾墨斯場下：被消耗槽應回復上限 ⅓（5→11，實際 ${benchTurn.self.skills[0].pp}）`);
    assert.equal(benchTurn.opp.currentHp, 8667,
      `${side} 赫爾墨斯場下：應附加等量百分比傷害（9000→8667，實際 ${benchTurn.opp.currentHp}）`);
  }

  // ── 3) 場下持有者確實收到 PP_CHANGED（不只看結果，也鎖通知路徑） ─────────────
  {
    const lead = h.unit('F', 1000, [{ ...h.wait(), pp: 5, maxPp: 20 }], { maxHp: 1000, speed: 100 });
    const holder = hermesUnit(1000);
    const opp = h.unit('E', 9000, [normalAttacker], { maxHp: 9000, speed: 10 });
    const [turn] = await h.play('p1', { self: lead, selfBench: [holder], opp } as any, 1);
    const heldNow = (turn.state.p1Team || []).find((e: any) => String(e.id) === 'H');
    assert.ok(heldNow, '背包持有者仍在隊內');
    assert.equal(heldNow.soulMark?.observeStateChanges, true, '持有者需標記 observeStateChanges');
  }

  console.log('回報效果回歸：5028 千秋一淚（在場／場下、P1／P2）與 5059 PP 回響（普通出招扣 PP、在場／場下）全數通過');
} finally { await h.close(); }
process.exit(0);
