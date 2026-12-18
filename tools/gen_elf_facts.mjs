/**
 * 重建 `docs/精靈清單_權威事實源.md`（精靈清單權威事實源）。
 *
 * 為什麼不直接用 arena-test/gen_elf_manifest.mts：
 *   那支腳本只統計「有 kit／沒有 kit」，看不出 `effectMode` 是 `kit` 還是 `registry`，
 *   而 2026-10 的歷史文件正是把「沒有 kit」誤讀成「還沒實裝」或「可以走 registry」。
 *   本檔把 `effectMode` 直接列進權威清單，讓「走回頭路寫 registry」在清單上立刻看得見。
 *
 * 兩個口徑（兩者都對，差別是載入時點）：
 *   - 基礎名冊 `DEFAULT_ELVES.length`：載入匯入精靈前。
 *   - 完整名冊：`loadImportedElves()` 之後。
 *   舊文件只有一個數字又不說明口徑，會造成誤判。
 *
 * 用法：
 *   node tools/gen_elf_facts.mjs
 *   （Vite SSR 需要 esbuild 子行程；沙箱擋 pipe 時改用 cmd 重導向，或提權執行）
 */
import { createServer } from 'vite';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import path from 'node:path';

const OUT_MD = './docs/精靈清單_權威事實源.md';
const OUT_JSON = './arena-test/out/elf-manifest.json';

const server = await createServer({
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, hmr: false, watch: null },
  appType: 'custom',
  logLevel: 'silent',
});
const runner = server.environments?.ssr?.runner;
if (runner?.transport) runner.transport.timeout = 300000;

// 靜音戰鬥引擎的節點／積木除錯輸出，避免污染產生結果。
const quiet = console.error;
console.error = (...a) => {
  const s = String(a[0]);
  if (s.includes('[onNode]') || s.includes('[blocks]')) return;
  quiet(...a);
};

const core = await server.ssrLoadModule('/src/data/defaultElves.ts');
const modeOf = (o) => o?.effectMode || '(unset)';
const kitLen = (o) => (o?.kit || []).length;

const snapshot = (list) =>
  list.map((e, i) => ({
    i: i + 1,
    id: String(e.id),
    name: e.name,
    soul: e.soulMark?.name || '',
    soulMode: modeOf(e.soulMark),
    soulKit: kitLen(e.soulMark),
    skillKit: (e.skills || []).reduce((n, s) => n + kitLen(s), 0),
    skillModes: [...new Set((e.skills || []).map(modeOf))].join('/') || '(none)',
    hp: e.calculatedStats?.hp || 0,
    speed: e.calculatedStats?.speed || 0,
    skills: (e.skills || []).length,
  }));

const coreRows = snapshot(core.DEFAULT_ELVES);
const coreCount = core.DEFAULT_ELVES.length;

await core.loadImportedElves();
const allRows = snapshot(core.DEFAULT_ELVES);
const allCount = core.DEFAULT_ELVES.length;

const tally = (rows, pick) => {
  const m = {};
  for (const r of rows) {
    const v = pick(r);
    m[v] = (m[v] || 0) + 1;
  }
  return m;
};
const fmt = (obj) =>
  Object.entries(obj)
    .sort((a, b) => b[1] - a[1])
    .map(([k, v]) => `${k}=${v}`)
    .join('、');

const soulModes = tally(allRows, (r) => r.soulMode);
const registrySouls = allRows.filter((r) => r.soulMode === 'registry');
const kitSoul = allRows.filter((r) => r.soulMode === 'kit').length;
const kitSkillElves = allRows.filter((r) => r.skillKit > 0).length;
const kitEntries = allRows.reduce((n, r) => n + r.soulKit + r.skillKit, 0);

// 交叉驗證來源：block-migration.json 是稽核腳本的產物，時點可能落後於名冊。
let crossNote = '（未找到 docs/audits/block-migration.json）';
let auditCount = null;
let auditMtime = '';
try {
  const auditPath = './docs/audits/block-migration.json';
  const j = JSON.parse(fs.readFileSync(auditPath, 'utf8'));
  auditCount = j?.summary?.elves ?? null;
  auditMtime = fs.statSync(auditPath).mtime.toISOString().slice(0, 10);
  const names = new Set((j.elves || []).map((e) => String(e.name)));
  const missing = allRows.filter((r) => !names.has(r.name)).map((r) => `${r.id} ${r.name}`);
  crossNote =
    `稽核檔統計 \`summary.elves\` = **${auditCount}**（檔案時間 ${auditMtime}）。` +
    (auditCount === allCount
      ? '與本清單一致。'
      : `與本清單的 ${allCount} 隻不一致，差 ${allCount - auditCount} 隻：` +
        (missing.length ? missing.join('、') : '（名冊有但稽核未收錄者未列出）') +
        '。**稽核檔是舊時點快照，不重新執行 `npm run audit:block-migration` 不會更新**；' +
        '本清單以執行期 `DEFAULT_ELVES` 為準。');
} catch (e) {
  crossNote += `讀取失敗：${e?.message || e}`;
}

const now = new Date().toISOString().slice(0, 19).replace('T', ' ');

const md = [];
md.push('# 精靈清單（權威事實源）');
md.push('');
md.push(`> 自動產生：${now}`);
md.push('> 產生指令：`node tools/gen_elf_facts.mjs`（**不要手動編輯本檔**）');
md.push('> 資料來源：`src/data/defaultElves.ts` → `DEFAULT_ELVES`（執行期實際載入的物件）');
md.push('> 交叉參照：`docs/audits/block-migration.json` 的 `summary.elves`（歷史快照，非權威來源）');
md.push('');
md.push('## 以本檔為準');
md.push('');
md.push(`**精靈總數、魂印／技能的 \`effectMode\` 分布，一律以本檔為準。**`);
md.push('');
md.push('其他文件的固定隻數只反映各自產生時點或不同載入口徑；');
md.push('`docs/audits/` 底下的稽核 JSON 也只是某個時點的快照。');
md.push('本檔是唯一由「現在的 `DEFAULT_ELVES`」直接量出來的清單。');
md.push('');
md.push('## 兩個口徑（基礎與完整名冊）');
md.push('');
md.push('| 口徑 | 隻數 | 說明 |');
md.push('|---|---:|---|');
md.push(
  '| **基礎名冊** `DEFAULT_ELVES.length`（載入匯入精靈前） | **' +
    coreCount +
    '** | 首頁初始 JS 只有這些；任何「只 import `defaultElves.ts` 就量」的腳本都會得到這個數 |',
);
md.push(
  '| **完整名冊**（`loadImportedElves()` 之後） | **' +
    allCount +
    '** | 追加階段競技場 5 隻（arena_12～arena_16）＋ wiki_4937 星光·雷納多；遊戲內可選清單是這個數 |',
);
md.push('');
md.push('> 引用時請連名冊口徑一起寫。');
md.push('> 舊命令 `arena-test/gen_elf_manifest.mts` 亦轉呼叫本產生器。');
md.push('');
md.push('## 總數與 effectMode 分布（完整名冊）');
md.push('');
md.push('| 項目 | 數量 |');
md.push('|---|---:|');
md.push(`| **精靈總數（完整名冊）** | **${allCount}** |`);
md.push(`| 精靈總數（基礎名冊） | ${coreCount} |`);
md.push(`| 魂印 \`effectMode='kit'\` 的精靈 | ${kitSoul} |`);
md.push(`| 魂印 \`effectMode='registry'\` 的精靈 | ${registrySouls.length} |`);
md.push(`| 有技能 kit 的精靈 | ${kitSkillElves} |`);
md.push(`| kit 條目總數（魂印＋技能） | ${kitEntries} |`);
md.push('');
md.push(`- 魂印 effectMode 分布：${fmt(soulModes)}`);
md.push('');
md.push('### 仍走 registry 的魂印（唯一正確做法是 kit）');
md.push('');
if (registrySouls.length) {
  md.push('| ID | 名稱 | 魂印 | 魂印 kit 條數 | 技能 effectMode | registry 檔 |');
  md.push('|---|---|---|---:|---|---|');
  const fileOf = { '5058': 'src/effects/hathawayRegistry.ts', '5059': 'src/effects/hermesRegistry.ts', '5060': 'src/effects/qilingRegistry.ts', '5061': 'src/effects/weiershiRegistry.ts' };
  for (const r of registrySouls) {
    md.push(`| ${r.id} | ${r.name} | ${r.soul} | ${r.soulKit} | ${r.skillModes} | \`${fileOf[r.id] || '（見 battleEventRegistry.ts 的 SOUL_MARK_MAPPING）'}\` |`);
  }
} else {
  md.push('（無）');
}
md.push('');
md.push('> 表格只反映宣告模式，不能證明所有原文效果已實裝或全局 lifecycle 沒有雙重結算。');
md.push('> 新精靈**不要**照這個模式做；正確做法是 `effectMode:\'kit\'` ＋ `src/data/*Kits.ts`（範例：5062 聖光·莫妮卡）。');
md.push('');
md.push('## 完整清單（完整名冊）');
md.push('');
md.push('| # | ID | 名稱 | 魂印 | 魂印effectMode | 魂印kit | 技能kit | 技能effectMode | HP | 速度 | 技能數 |');
md.push('|---:|---|---|---|---|---:|---:|---|---:|---:|---:|');
for (const r of allRows) {
  md.push(
    `| ${r.i} | ${r.id} | ${r.name} | ${r.soul} | ${r.soulMode} | ${r.soulKit} | ${r.skillKit} | ${r.skillModes} | ${r.hp} | ${r.speed} | ${r.skills} |`,
  );
}
md.push('');
md.push('## 交叉驗證：稽核檔的時點落差');
md.push('');
md.push(crossNote);
md.push('');
md.push('同一時點的其他稽核檔（同樣是快照，不是現況）：');
md.push('');
md.push('| 檔案 | 統計 | 時間 |');
md.push('|---|---|---|');
for (const f of [
  'docs/audits/block-migration.json',
  'docs/audits/全精靈效果實裝核對.json',
  'docs/全精靈效果實裝核對.json',
]) {
  try {
    const p = './' + f;
    if (!fs.existsSync(p)) continue;
    const j = JSON.parse(fs.readFileSync(p, 'utf8'));
    const s = j?.summary || {};
    const desc = Object.entries(s)
      .filter(([k]) => ['elves', 'effectDefinitions', 'clauses', 'parsed', 'pending', 'fullyAccepted', 'legacyWrapped'].includes(k))
      .map(([k, v]) => `${k}=${v}`)
      .join('、');
    md.push(`| \`${f}\` | ${desc || '（無 summary）'} | ${fs.statSync(p).mtime.toISOString().slice(0, 10)} |`);
  } catch {
    /* 讀不到就跳過 */
  }
}
md.push('');
md.push('## 維護方式');
md.push('');
md.push('新增／刪除精靈、或改動魂印／技能的 `effectMode` 之後執行：');
md.push('');
md.push('```powershell');
md.push('node tools/gen_elf_facts.mjs');
md.push('```');
md.push('');
md.push('若 `npx`／esbuild 在受限環境被擋（`spawn EPERM`），改用：');
md.push('');
md.push('```powershell');
md.push('cmd /c "node tools/gen_elf_facts.mjs > _tmp_gen.txt 2>&1"');
md.push('```');
md.push('');
md.push('本檔會自動重建。不要手動編輯。');

const manifest = JSON.stringify(
    {
      generatedAt: now,
      source: 'src/data/defaultElves.ts',
      total: allCount, // 舊 manifest JSON 消費者相容
      counts: { core: coreCount, loaded: allCount },
      soulModes,
      registrySouls: registrySouls.map((r) => ({ id: r.id, name: r.name, soul: r.soul })),
      auditSnapshot: { elves: auditCount, mtime: auditMtime },
      elves: allRows,
      coreElves: coreRows,
    },
    null,
    1,
  );
if (process.argv.includes('--check')) {
  // 產生時間與 checkout 時間不屬於名冊內容，其他欄位全部比對。
  const content = text => text.replace(/\r\n/g, '\n')
    .replace(/^> 自動產生：.*$/m, '> 自動產生：')
    .replace(/^(\| `docs\/.*\| )\d{4}-\d{2}-\d{2} \|$/gm, '$1|')
    .replace(/（檔案時間 [0-9-]+）/g, '（檔案時間）');
  const data = text => {
    const item = JSON.parse(text);
    delete item.generatedAt;
    delete item.auditSnapshot.mtime;
    return item;
  };
  assert.equal(content(fs.readFileSync(OUT_MD, 'utf8')), content(md.join('\n')), '權威名冊需要更新');
  assert.deepEqual(data(fs.readFileSync(OUT_JSON, 'utf8')), data(manifest), '名冊 JSON 需要更新');
  console.log('elf-facts: check OK');
} else {
  fs.mkdirSync(path.dirname(OUT_JSON), { recursive: true });
  fs.writeFileSync(OUT_MD, md.join('\n'), 'utf8');
  fs.writeFileSync(OUT_JSON, manifest, 'utf8');
  console.log('✅ 已產生 ' + OUT_MD);
}
console.log('   基礎名冊: ' + coreCount + '　完整名冊: ' + allCount);
console.log('   魂印 effectMode: ' + fmt(soulModes));
console.log('   仍走 registry 的魂印: ' + (registrySouls.map((r) => r.id + ' ' + r.name).join('、') || '無'));
await server.close();
