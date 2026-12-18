/**
 * 實驗（2026-12-09）：把 4 隻 registry 精靈的 effectMode 臨時改為 kit（關掉 handler），
 * 用真實引擎跑對戰，觀察 kit-only 是否能結算、與 handler 模式的行業差異。
 * 此檔只用 ssrLoadModule 取得定義，於測試內複製技能物件改 effectMode，不改任何正式檔。
 */
import { createHarness } from './helpers/migrationHarness';
const h = await createHarness();
const targets = [
  { id: '5059', name: '赫爾墨斯', skill: '夢隱天幕' },
  { id: '5060', name: '啟靈元神', skill: '神話歸來' },
  { id: '5061', name: '薇爾詩', skill: '樂園初誕' },
  { id: '5058', name: '海瑟薇', skill: '仙元返照' },
];
try {
  const { DEFAULT_ELVES } = await h.server.ssrLoadModule('/src/data/defaultElvesLoaded.ts');
  const { effectRoute } = await h.server.ssrLoadModule('/src/effects/effectConnection.ts');
  const { hasSkillHandler } = await h.server.ssrLoadModule('/src/effects/battleEventRegistry.ts');
  for (const t of targets) {
    const elf: any = DEFAULT_ELVES.find((e: any) => String(e.id) === t.id);
    if (!elf) { console.log(`${t.name}: 找不到精靈`); continue; }
    const baseSkill = [...elf.skills, ...(elf.skillPool || [])].find((s: any) => s.name === t.skill);
    if (!baseSkill) { console.log(`${t.name}/${t.skill}: 找不到技能`); continue; }
    const kitCount = (baseSkill.kit || []).length;
    const soulKit = (elf.soulMark?.kit || []).length;
    // 複製技能，effectMode 改 kit（關掉 handler）
    const kitSkill = { ...structuredClone(baseSkill), effectMode: 'kit' };
    const route = effectRoute(kitSkill as any, false);
    const handler = hasSkillHandler(t.skill);
    console.log(`\n=== ${t.id} ${t.name} / ${t.skill} ===`);
    console.log(`  魂印kit=${soulKit} 技能kit=${kitCount} hasHandler=${handler}`);
    console.log(`  effectMode='kit' → effectRoute=${route}`);
    // 跑一回合 kit-only
    const self = h.unit(t.id, 10000, [kitSkill]);
    const opp = h.unit('foe', 20000, [h.wait()], { speed: 100 });
    try {
      const r = await h.play('p1', { self, opp, turns: () => [0, 0] }, 2);
      const logs = r.flatMap((x: any) => x.logs);
      const effectLogs = logs.filter((l: string) => /魂珠|護盾|護罩|吸取|汲取|免疫|反彈|神印|黃金|萬象|轉化|魔法| Crystall|界主/.test(l));
      console.log(`  kit-only 效果日誌(${effectLogs.length}): ${effectLogs.slice(0, 5).join(' | ').slice(0, 300) || '(無)'}`);
    } catch (e: any) {
      console.log(`  kit-only 執行錯誤: ${String(e.message).slice(0, 150)}`);
    }
  }
} finally { await h.close(); }
process.exit(0);
