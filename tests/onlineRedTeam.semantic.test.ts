/**
 * 雙人連線紅藍隊測試（2026-11-28）：模擬「改過客戶端的對手」能做的事，確認每一條都被擋下。
 * 只在本機啟動測試服務、只送惡意格式資料，不寫檔、不碰存檔、不連外。
 *
 * 一、信令服務：tests/redteam/signalAttack.mjs 對本機中繼模式服務跑完整攻擊清單（必須全部守住）。
 * 二、房間訊息：validRoomMessage 對畸形／超量／控制字元訊息。
 * 三、隊伍作弊：竄改培養後「重算摘要」──摘要只證明雙方解出同一份資料，合法性要另外擋。
 * 四、對戰輸入：冒充本機、錯回合、越界、無 PP／封印技能、不存在的道具、灌訊息。
 */
import assert from 'node:assert/strict';
import express from 'express';
import { createServer } from 'vite';
import { createP2PSignalRouter } from '../server/p2pSignal';
import { P2P_RULES_VERSION, validRoomMessage } from '../src/online/protocol';

let checks = 0;
const ok = (cond: unknown, msg: string) => { assert.ok(cond, msg); checks++; };

// ── 一、信令服務 ──
{
  const app = express();
  app.use('/api/p2p', createP2PSignalRouter({ SEER_P2P_TURN_URLS: 'turn:relay.example:3478', SEER_P2P_TURN_SECRET: 'red-team-secret' }, req => `http://${req.get('host')}`));
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>(done => server.once('listening', done));
  const url = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  // 子程序不能同步跑（會卡住本程序的服務），用非同步 spawn 等結束。
  const { spawn } = await import('node:child_process');
  const out = await new Promise<{ code: number | null; text: string }>(done => {
    const child = spawn(process.execPath, ['tests/redteam/signalAttack.mjs', url, `--version=${P2P_RULES_VERSION}`]);
    let text = ''; child.stdout.on('data', d => text += d); child.stderr.on('data', d => text += d);
    child.on('close', code => done({ code, text }));
  });
  server.closeAllConnections(); await new Promise<void>(done => server.close(() => done()));
  const vulns = out.text.split('\n').filter(l => l.startsWith('✗'));
  ok(out.code === 0 && vulns.length === 0, `信令攻擊全部守住：\n${vulns.join('\n') || out.text.slice(-600)}`);
  console.log('  ✓ 信令服務：' + (out.text.match(/共 \d+ 項.*/)?.[0] ?? ''));
}

// ── 二、房間訊息 ──
{
  const bad: unknown[] = [
    null, [], 'ready', { kind: '__proto__' }, { kind: 'ready', elfId: '../../etc' }, { kind: 'ready', elfId: 'a'.repeat(33) },
    { kind: 'ready', elfId: '5000', extra: 1 }, { kind: 'player-info', name: '‮管理員' }, { kind: 'player-info', name: 'a\u0000b' },
    { kind: 'player-info', name: 'x'.repeat(25) }, { kind: 'player-info', name: '   ' }, { kind: 'start', seed: 0 }, { kind: 'start', seed: -5 },
    { kind: 'start', seed: 1.5 }, { kind: 'start', seed: 2 ** 31 }, { kind: 'sync', turn: 1, hash: 'ZZZZZZZZZZZZZZZZ' }, { kind: 'sync', turn: -1, hash: '0123456789abcdef' },
    { kind: 'loadout-part', i: 41, n: 41, data: '' }, { kind: 'loadout-part', i: 3, n: 3, data: '' }, { kind: 'loadout-part', i: 0, n: 1, data: 'x'.repeat(24_001) },
    { kind: 'action', sel: [] }, { kind: 'action', sel: { pad: 'x'.repeat(400) } }, { kind: 'resign', why: 'x' }, { kind: 'ping', id: -1 },
    { kind: 'hello', version: 'v', proof: 'short' },
  ];
  for (const m of bad) ok(!validRoomMessage(m), `畸形房間訊息被拒：${JSON.stringify(m).slice(0, 60)}`);
  ok(validRoomMessage({ kind: 'player-info', name: '賽爾一號' }) && validRoomMessage({ kind: 'start', seed: 12345 }), '正常訊息仍可通過');
  console.log(`  ✓ 房間訊息：${bad.length} 種畸形訊息全部拒絕`);
}

const mkServer = () => createServer({ optimizeDeps: { noDiscovery: true, include: [] }, resolve: { preserveSymlinks: true }, server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'silent' });
const vite = await mkServer();
const quiet = console.error; console.error = (...a: any[]) => { if (String(a[0]).includes('[onNode]')) quiet(...a); };
try {
  const { DEFAULT_ELVES } = await vite.ssrLoadModule('/src/data/defaultElvesLoaded.ts');
  const L = await vite.ssrLoadModule('/src/online/lockstep.ts');
  const { NUMBER_GUARD } = await vite.ssrLoadModule('/src/online/loadoutRules.ts');
  const catalog = DEFAULT_ELVES.filter((e: any) => !e.isExtra && !e.isCustom);
  const byId = (id: string) => structuredClone(catalog.find((e: any) => String(e.id) === id));
  const EQUIP = { suit: '', eyewear: '', title: '', flame: '' };

  // ── 三、隊伍資料 ──
  // 培養數值不設上限（測試用的極端配置照樣能帶）；擋的是「資料變成本機的程式／外部連線／壞掉的數值」。
  {
    const withPool = catalog.find((e: any) => (e.skillPool || []).some((s: any) => !(e.skills || []).some((k: any) => k.name === s.name)));
    assert.ok(withPool, '需要一隻技能庫有替換技能的精靈');
    const legit = structuredClone(withPool);
    const swap = legit.skillPool.find((s: any) => !legit.skills.some((k: any) => k.name === s.name));
    const foreign = catalog.flatMap((e: any) => e.skills || []).find((s: any) => !(withPool.skills || []).concat(withPool.skillPool || []).some((k: any) => k.name === s.name));
    Object.assign(legit, {
      level: 999, evs: { hp: 9999, atk: 9999, def: 0, spatk: 0, spdef: 0, speed: 9999 }, ivs: { hp: 99, atk: 99, def: 31, spatk: 31, spdef: 31, speed: 31 },
      natureModifiers: { atk: 3, spatk: 0.9 }, critValue: 99, guildBonuses: { hp: 999, atk: 999, def: 15, spatk: 15, spdef: 15, speed: 10 },
      inscriptions: [1, 2, 3, 4].map(i => ({ id: 'test' + i, name: '測試', stats: { hp: 99999, atk: 9999, def: 60, spatk: 75, spdef: 60, speed: 999 } })),
      resistances: { damageResist: { crit: 100, fixed: 100, percent: 100 }, statusResist: { allImmune: true, selectedStatuses: [] } },
      skills: [swap, foreign, ...legit.skills.slice(2)],
    });
    const team = [legit, byId('5000'), byId('5029')];
    const loadout = L.encodeLoadout(team, legit.id, EQUIP, catalog);
    const back = L.decodeLoadout(JSON.parse(JSON.stringify(loadout)), catalog, 3);
    // 等級由遊戲本身的 normalizeElfStats 換算到 120（與單機相同），不是連線限制。
    ok(loadout.team[0].level === 999 && back.team[0].level === 120 && back.team[0].inscriptions.length === 4 && back.team[0].inscriptions[0].stats.hp === 99999 && back.team[0].evs.atk === 9999, '極端培養數值照樣可以帶（不設上限）');
    ok(back.team[0].skills[0].name === swap.name && back.team[0].skills[1].name === foreign.name, '可以帶別隻精靈的技能（定義取本機）');
    console.log('  ✓ 極端培養（等級 999、刻印 99999、4 顆刻印、別隻精靈的技能）照樣可以帶');

    /** 模擬改過的客戶端：直接改送出的資料，並用同一套公開算法重算摘要。 */
    const attack = (label: string, mutate: (patch: any, full: any) => void, expect: RegExp = /格式不符|本機沒有|重複|首發|數量/) => {
      const forged = JSON.parse(JSON.stringify(loadout));
      mutate(forged.team[0], forged);
      try { forged.digest = L.fnv1a(L.canonical(L.hydrateTeam(forged.team, catalog))); } catch { /* 連還原都失敗 → 也算擋下 */ }
      assert.throws(() => L.decodeLoadout(forged, catalog, forged.team.length), expect, `被擋：${label}`);
      checks++;
    };
    attack('數值是字串 "Infinity"', p => { p.level = 'Infinity'; });
    attack('數值是物件（型別混淆）', p => { p.evs = { atk: { valueOf: 1 } }; });
    attack(`溢位數值（> ${NUMBER_GUARD}）`, p => { p.inscriptions[0].stats.hp = 1e300; });
    attack('負數', p => { p.critValue = -5; });
    attack('本機沒有的技能名稱（夾帶自訂技能定義）', p => { p.skills = [{ name: '自訂神技', power: 99999, kit: [{ op: 'instant_kill' }] }]; });
    attack('技能名稱是物件', p => { p.skills = [{ name: { toString: 'x' } }]; });
    attack('超大陣列（17 顆刻印）', p => { p.inscriptions = Array.from({ length: 17 }, () => p.inscriptions[0]); });
    attack('超大陣列（17 招）', p => { p.skills = Array.from({ length: 17 }, () => p.skills[0]); });
    attack('字串夾帶控制字元（RTL 覆寫）', p => { p.inscriptions[0].name = '\u202e惡意'; });
    attack('超長字串', p => { p.skinId = 'x'.repeat(65); });
    attack('刻印外觀編號夾帶網址', p => { p.inscriptions[0].skinId = 'https://evil.example/x'; });
    {
      // 刻印外觀（幻化）：只交換編號，圖片路徑由本機產生
      const withSkin = JSON.parse(JSON.stringify(loadout));
      withSkin.team[0].inscriptions[0] = { ...withSkin.team[0].inscriptions[0], skinId: '40001', skinIcon: 'https://evil.example/track.png' };
      withSkin.digest = L.fnv1a(L.canonical(L.hydrateTeam(L.sanitizeTeam(withSkin.team, catalog, '測試'), catalog)));
      const ins = L.decodeLoadout(withSkin, catalog, 3).team[0].inscriptions[0];
      ok(ins.skinId === '40001' && ins.skinIcon === '/seer/countermark/40001.png', '刻印外觀編號保留，圖片路徑由本機產生（不用對手給的網址）');
    }
    attack('本機沒有的寶石編號', p => { p.inscriptions[0].gem = { id: '__proto__', skillName: 'x' }; });
    attack('自製精靈（本機沒有）', p => { p.id = 'custom_god_' + Date.now(); });
    attack('精靈編號是原型鍵', p => { p.id = '__proto__'; });
    attack('首發不在隊伍', (_p, full) => { full.starterId = '99999'; });
    attack('同一隻精靈帶兩隻', (_p, full) => { full.team[1] = structuredClone(full.team[0]); });
    attack('隊伍塞 7 隻', (_p, full) => { while (full.team.length < 7) full.team.push(structuredClone(full.team[0])); }, /格式不符|重複/);
    attack('配裝字串超長', (_p, full) => { full.equipment.suit = 'x'.repeat(65); });
    {
      // 深層巢狀資料（想讓解析或序列化爆堆疊）：要被拒絕或丟出可接住的錯誤，不能卡死
      const deep = '['.repeat(200_000) + ']'.repeat(200_000);
      const t0 = Date.now();
      let caught = false;
      try { L.decodeLoadout({ team: [{ id: '300', skills: JSON.parse(deep) }], starterId: '300', digest: 'x', equipment: EQUIP }, catalog, 1); } catch { caught = true; }
      ok(caught && Date.now() - t0 < 5000, '深層巢狀資料被拒絕且不會卡住');
    }

    // 以下欄位不會被拒絕，但一律以本機內建資料為準（改了也沒用）
    const forged = JSON.parse(JSON.stringify(loadout));
    const p = forged.team[0];
    Object.assign(p, {
      baseStats: { hp: 9999, atk: 9999, def: 9999, spatk: 9999, spdef: 9999, speed: 9999 }, calculatedStats: { hp: 1, atk: 1, def: 1, spatk: 1, spdef: 1, speed: 1 },
      maxHp: 999999, type: '神', soulMark: { name: '無敵', kit: [{ op: 'immune_all' }] }, kit: [{ op: 'kill' }], isAlienElf: true,
      imageUrl: 'https://evil.example/track.png', path: 'javascript:alert(1)',
    });
    p.skills = p.skills.map((s: any) => ({ ...s, power: 99999, pp: 999, priority: 9, effects: [{ op: 'instant_kill' }] }));
    p.__proto__ = { polluted: true };
    const parsed = JSON.parse(JSON.stringify(forged).replace('"level":999', '"__proto__":{"polluted":true},"level":999'));
    parsed.digest = L.fnv1a(L.canonical(L.hydrateTeam(L.sanitizeTeam(parsed.team, catalog, '測試'), catalog)));
    const got = L.decodeLoadout(parsed, catalog, 3).team[0];
    const real = withPool;
    ok(JSON.stringify(got.baseStats) === JSON.stringify(real.baseStats), '種族值以本機為準');
    ok(got.type === real.type && JSON.stringify(got.soulMark) === JSON.stringify(real.soulMark) && JSON.stringify(got.kit) === JSON.stringify(real.kit) && !!got.isAlienElf === !!real.isAlienElf, '屬性／魂印／積木以本機為準');
    ok(got.imageUrl === real.imageUrl && got.path === real.path, '圖片網址以本機為準（不載入對手指定的外部網址）');
    const realSwap = real.skillPool.find((s: any) => s.name === swap.name);
    ok(got.skills[0].power === realSwap.power && got.skills[0].pp === realSwap.pp && got.skills[0].priority === realSwap.priority && JSON.stringify(got.skills[0].kit) === JSON.stringify(realSwap.kit), '技能威力／PP／先制／效果以本機定義為準（對手塞的效果不會執行）');
    ok(got.calculatedStats.hp > 1 && Number.isFinite(got.maxHp), '面板由本機重算');
    ok(({} as any).polluted === undefined, '沒有原型污染');
    console.log(`  ✓ 隊伍資料：17 種格式攻擊被擋；種族值、魂印、積木、技能效果、圖片網址一律以本機為準`);
  }

  // ── 四、對戰輸入 ──
  {
    const { createBattleEngine } = await vite.ssrLoadModule('/src/engine/battleEngine.ts');
    ok(!L.validSelection({ kind: 'skill', side: 'p1', slot: 0, turn: 1, phase: 'p1_select' }, 'p2'), '冒充本機那一側的選擇被拒');
    for (const sel of [
      { kind: 'skill', side: 'p2', slot: 16, turn: 1, phase: 'p2_select' }, { kind: 'skill', side: 'p2', slot: -1, turn: 1, phase: 'p2_select' },
      { kind: 'skill', side: 'p2', slot: 0.5, turn: 1, phase: 'p2_select' }, { kind: 'skill', side: 'p2', slot: '0', turn: 1, phase: 'p2_select' },
      { kind: 'switch', side: 'p2', index: 12, turn: 1, phase: 'p2_select' }, { kind: 'item', side: 'p2', id: 'x'.repeat(65), turn: 1, phase: 'p2_select' },
      { kind: 'item', side: 'p2', id: 'hp', picked: { side: 'p3', battleId: 'x' }, turn: 1, phase: 'p2_select' }, { kind: 'skill', side: 'p2', slot: 0, phase: 'p2_select' },
      { kind: 'win', side: 'p2', turn: 1, phase: 'p2_select' }, { kind: 'skill', side: 'p2', slot: 0, turn: 1, phase: 'x'.repeat(33) },
    ]) ok(!L.validSelection(sel, 'p2'), `越界／畸形選擇被拒：${JSON.stringify(sel).slice(0, 70)}`);

    // 兩隊：對手（p2）首發的第一招 PP 歸零，用來測試「改客戶端選無 PP 技能」
    const team = (ids: string[], tag: string) => ids.map((id, i) => { const e = byId(id); e.battleId = `${tag}${i}_${id}`; return e; });
    const p1 = team(['5000', '5041'], 'a'), p2 = team(['5029', '5000'], 'b');
    // 部分技能有「不受PP值限制」，所以把前三招都歸零，再挑引擎判定不能選的那一招。
    for (const k of p2[0].skills.slice(0, 3)) k.pp = 0;
    const sent: any[] = [];
    const engine = createBattleEngine({
      initialP1Team: p1, initialP2Team: p2, p1StarterId: p1[0].battleId, p2StarterId: p2[0].battleId,
      battleMode: 'PVP', randomSeed: 4242, isFast: () => true, preparedTeams: true,
      lockstep: { localSide: 'p1', onLocalSelection: (s: any) => sent.push(s) },
    });
    engine.mount(); engine.start();
    for (let i = 0; i < 6; i++) await engine.idle();
    let st = engine.getState();
    assert.equal(st.phase, 'p1_select');
    ok(!engine.applyRemoteSelection({ kind: 'skill', side: 'p1', slot: 0, turn: st.turnNumber, phase: 'p1_select' }), '對手不能替本機出招');
    ok(!engine.applyRemoteSelection({ kind: 'skill', side: 'p2', slot: 1, turn: st.turnNumber, phase: 'p1_select' }), '對手不能搶在本機前面（錯階段）');
    engine.onSkillSelect('p1', st.p1.skills.find((s: any) => (s.pp ?? 1) > 0));
    for (let i = 0; i < 4; i++) await engine.idle();
    st = engine.getState();
    assert.equal(st.phase, 'p2_select', '本機選完輪到對手');
    ok(sent.length === 1 && sent[0].side === 'p1', '本機只送出自己那一步');
    const turn = st.turnNumber, phase = st.phase;
    const { skillSelectionBlock } = await vite.ssrLoadModule('/src/battle/ai/legalActions.ts');
    const noPp = st.p2.skills.findIndex((_: any, i: number) => /PP/.test(skillSelectionBlock(st, 'p2', st.p2, i)));
    assert.ok(noPp >= 0, '需要一個因 PP 耗盡而不能選的技能槽');
    const usable = st.p2.skills.findIndex((_: any, i: number) => !skillSelectionBlock(st, 'p2', st.p2, i));
    const reject = (sel: any, why: string) => { ok(!engine.applyRemoteSelection({ side: 'p2', turn, phase, ...sel }) && engine.getState().phase === phase, why); };
    reject({ kind: 'skill', slot: noPp }, '無 PP 的技能不能用（改客戶端也一樣）');
    reject({ kind: 'skill', slot: 9 }, '不存在的技能槽');
    reject({ kind: 'switch', index: 0 }, '換成場上同一隻');
    reject({ kind: 'switch', index: 7 }, '換成不存在的背包位置');
    reject({ kind: 'item', id: 'not_a_real_item' }, '不存在的道具');
    reject({ kind: 'skill', slot: usable, turn: turn + 5 }, '未來回合的選擇不會提前生效');
    reject({ kind: 'skill', slot: usable, turn: turn - 1 }, '舊回合的重送不會再生效');
    ok(engine.applyRemoteSelection({ kind: 'skill', side: 'p2', slot: usable, turn, phase }), '合法選擇可以生效');
    ok(!engine.applyRemoteSelection({ kind: 'skill', side: 'p2', slot: usable, turn, phase }), '同一步重送（重放）不會生效兩次');
    engine.unmount();

    // 佇列：灌訊息會滿，由對戰畫面判定對手送來過多操作
    const q = L.createRemoteQueue(() => false);
    let accepted = 0;
    for (let i = 0; i < 50; i++) if (q.push({ kind: 'pass', side: 'p2', turn: 999, phase: 'p2_select' })) accepted++;
    ok(accepted === L.REMOTE_QUEUE_LIMIT && q.pending === L.REMOTE_QUEUE_LIMIT, `灌 50 筆只收 ${L.REMOTE_QUEUE_LIMIT} 筆`);
    console.log('  ✓ 對戰輸入：冒充、錯回合、越界、無 PP、重放、灌訊息全部擋下');
  }
  // ── 五、先鎖定、後公開 ──
  {
    const C = await vite.ssrLoadModule('/src/online/commitReveal.ts');
    const { createHash } = await import('node:crypto');
    for (const text of ['', 'abc', '賽爾號'.repeat(40), 'x'.repeat(55), 'x'.repeat(56), 'x'.repeat(64)])
      ok(C.sha256Hex(text) === createHash('sha256').update(text).digest('hex'), `SHA-256 與 Node 結果一致（長度 ${text.length}）`);
    const sel = (turn: number, slot = 0, side = 'p1', phase = 'p1_select') => ({ kind: 'skill', side, slot, turn, phase });
    const rig = () => {
      const out: any[] = [], got: any[] = [], fails: string[] = [];
      const ex = C.createSelectionExchange({ send: (m: any) => { out.push(JSON.parse(JSON.stringify(m))); return true; }, deliver: (s: any) => got.push(s), fail: (r: string) => fails.push(r) });
      return { ex, out, got, fails };
    };
    {
      const a = rig();
      a.ex.local(sel(1, 2), true);
      ok(a.out.length === 1 && a.out[0].kind === 'commit' && !JSON.stringify(a.out[0]).includes('"slot"'), '先只送鎖定，看不出選了哪一招');
      a.ex.receive({ kind: 'commit', key: '1:S:1', hash: 'a'.repeat(64) });
      ok(a.out.length === 2 && a.out[1].kind === 'action' && a.out[1].sel.slot === 2, '收到對手鎖定後才公開');
      ok(C.commitHash(a.out[1].sel, a.out[1].nonce) === a.out[0].hash, '公開內容與鎖定對得上');
    }
    {
      // 對手（改過的客戶端）公開時偷換招式
      const b = rig(), nonce = 'f'.repeat(32), honest = sel(1, 0, 'p2', 'p2_select');
      b.ex.local(sel(1), true);
      b.ex.receive({ kind: 'commit', key: '1:S:1', hash: C.commitHash(honest, nonce) });
      b.ex.receive({ kind: 'action', sel: { ...honest, slot: 3 }, key: '1:S:1', nonce });
      ok(b.fails.some(f => /不同/.test(f)) && b.got.length === 0, '公開時偷換招式被抓到，不會套用');
    }
    {
      const c = rig();
      c.ex.local(sel(1), true);
      c.ex.receive({ kind: 'commit', key: '1:S:1', hash: 'b'.repeat(64) });
      c.ex.receive({ kind: 'commit', key: '1:S:1', hash: 'c'.repeat(64) });
      ok(c.fails.some(f => /改了已鎖定/.test(f)), '鎖定後改鎖定被抓到');
    }
    {
      const d = rig();
      d.ex.receive({ kind: 'action', sel: sel(1, 0, 'p2', 'p2_select'), key: '2:S:1', nonce: 'a'.repeat(32) });
      ok(d.fails.length === 1, '公開的 key 與選擇的回合不符被抓到');
      const e = rig();
      e.ex.receive({ kind: 'action', sel: sel(1, 0, 'p2', 'p2_select'), key: '1:S:1', nonce: 'zz' });
      ok(e.fails.length === 1, '隨機碼格式不符被抓到');
      const f = rig();
      for (let i = 0; i < 500; i++) f.ex.receive({ kind: 'commit', key: `${900 + i}:S:1`, hash: 'd'.repeat(64) });
      f.ex.local(sel(1), true);
      ok(f.out.filter(m => m.kind === 'action').length === 0, '遠超前回合的鎖定被忽略（不能拿來提早換到公開，也不佔記憶體）');
    }
    {
      // 對手不鎖定、直接公開（等同鎖定＋公開）：本機才公開自己的選擇
      const g = rig();
      g.ex.local(sel(3), true);
      g.ex.receive({ kind: 'action', sel: sel(3, 1, 'p2', 'p2_select') });
      ok(g.got.length === 1 && g.out.some(m => m.kind === 'action'), '對手直接公開時本機才公開');
    }
    console.log('  ✓ 先鎖定後公開：SHA-256 正確、鎖定不洩漏招式、偷換／改鎖定／偽造 key 全部抓到');

    // P2 預選（引擎層）：P1 選擇時 P2 先鎖定，引擎進到 P2 階段才套用
    const { createBattleEngine } = await vite.ssrLoadModule('/src/engine/battleEngine.ts');
    const team = (ids: string[], tag: string) => ids.map((id, i) => { const e = byId(id); e.battleId = `${tag}${i}_${id}`; return e; });
    const p1 = team(['5000', '5041'], 'a'), p2 = team(['5029', '5000'], 'b');
    for (const k of p2[0].skills.slice(0, 3)) k.pp = 0;
    const sent: any[] = [];
    const engine = createBattleEngine({
      initialP1Team: p1, initialP2Team: p2, p1StarterId: p1[0].battleId, p2StarterId: p2[0].battleId,
      battleMode: 'PVP', randomSeed: 777, isFast: () => true, preparedTeams: true,
      lockstep: { localSide: 'p2', onLocalSelection: (s: any, meta: any) => sent.push({ s, meta }) },
    });
    engine.mount(); engine.start();
    for (let i = 0; i < 6; i++) await engine.idle();
    let st = engine.getState();
    assert.equal(st.phase, 'p1_select');
    const choice = engine.lockstepChoice();
    ok(choice?.side === 'p2' && choice.phase === 'p2_select', 'P1 選擇時 P2 已可以預選');
    engine.onSkillSelect('p2', st.p2.skills[0]);
    ok(sent.length === 0 && !engine.lockstepPending(), 'PP 耗盡的招不能預選');
    const usable = st.p2.skills.findIndex((k: any) => (k.pp ?? 1) > 0);
    engine.onSkillSelect('p2', st.p2.skills[usable]);
    ok(sent.length === 1 && sent[0].meta.paired && sent[0].s.phase === 'p2_select' && engine.lockstepPending(), '預選鎖定並標記為需要先鎖定');
    ok(engine.getState().phase === 'p1_select' && !engine.getState().p2SelectedSkill, '預選不會提前改變戰況');
    engine.onSkillSelect('p2', st.p2.skills[usable]);
    ok(sent.length === 1 && engine.lockstepChoice() === undefined, '已鎖定後不能再選第二次');
    const p1Slot = st.p1.skills.findIndex((k: any) => (k.pp ?? 1) > 0);
    ok(engine.applyRemoteSelection({ kind: 'skill', side: 'p1', slot: p1Slot, turn: st.turnNumber, phase: 'p1_select' }), '對手（P1）的公開選擇套用');
    for (let i = 0; i < 6; i++) await engine.idle();
    st = engine.getState();
    ok(!engine.lockstepPending() && (st.turnNumber > 1 || st.phase !== 'p2_select'), 'P2 的預選在引擎進到 P2 階段時自動套用，回合繼續');
    engine.unmount();
    console.log('  ✓ P2 預選：P1 選擇時先鎖定、不改戰況、不能重選、輪到時自動套用');
  }
  console.log(`onlineRedTeam: ${checks} checks passed`);
} finally { console.error = quiet; await vite.close(); }
