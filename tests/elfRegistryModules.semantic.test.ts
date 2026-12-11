import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'vite';

const root = new URL('../', import.meta.url);
const manifest: Record<string, string> = JSON.parse(readFileSync(new URL('src/effects/elves/modules.json', root), 'utf8'));
const baseline = JSON.parse(readFileSync(new URL('tests/fixtures/elfRegistryBeforeMove.json', root), 'utf8'));
assert.equal(Object.keys(manifest).length, 34);
assert.equal(new Set(Object.values(manifest)).size, 34, '一個生產模組只列一次');
for (const [old, canonical] of Object.entries(manifest)) {
  assert.ok(!existsSync(new URL('src/effects/' + old, root)), '不能留下新舊兩份實裝');
  assert.ok(existsSync(new URL('src/effects/elves/' + canonical, root)), canonical);
}
const server = await createServer({ appType: 'custom', server: { middlewareMode: true, hmr: false, watch: null },
  plugins: [{ name: 'headless-registry-contract', configResolved(config) { config.server.hmr = false; config.server.watch = null; } }] });
try {
  const registry = await server.ssrLoadModule('/src/effects/battleEventRegistry.ts');
  const { ELF_REGISTRY_MODULES } = await server.ssrLoadModule('/src/effects/elves/index.ts');
  assert.deepEqual(Object.keys(ELF_REGISTRY_MODULES).sort(), Object.keys(manifest).map(f => './' + f).sort());
  const actual = {
    skills: Object.keys(registry.getBattleSkillRegistry()).sort(),
    souls: Object.keys(registry.getSoulMarkRegistry()).sort(),
    afterHit: Object.keys(registry.getBattleSkillAfterHitRegistry()).sort(),
    invalid: Object.keys(registry.getBattleSkillOnInvalidRegistry()).sort(),
  };
  // 原搬移指紋保留；只允許確實轉成Kit的指定技能退出handler，不能掩蓋其他遺失。
  const migrations:Record<string,string[]>={'聖光氣':['300','5000'],'神聖復甦':['5000'],'神聖啟示歌':['5000'],'鎖魂曲':['5008'],'黯·萬魂歸寂':['5001'],'光榮之夢':['5000'],'劫盡歸塵':['5009'],
    // 5029 異境神霆·雷伊 四技（GPT 完成 Kit 遷移；handler 已除名，於此登記避免基準誤報）
    '同塵祭':['5029'],'天雷誅殺':['5029'],'異境神霆':['5029'],'空墟赫星':['5029'],
    // 未接通73項（Claude 雲端）：A/B/C 組已轉真 Kit 並移除 handler
    '不淨者之約':['5007'],'懼噬.虛實逆寫':['5025'],'星垂穹儀':['5027'],'王·肅正協議':['5016'],'蟲后之冠':['5018'],
    // legacyWrapped 拆解（DSH 20261017）：arena_16 剛莖棍壓、5023 械律·置換、5009 辟冥·鎮獄斷、5018 王·鏽腑喰心已轉真 Kit
    '剛莖棍壓':['arena_16'],'械律·置換':['5023'],'辟冥·鎮獄斷':['5009'],'王·鏽腑喰心':['5018'],'王·夜予寒吟':['5013'],
    // 組C3（額外精靅／無序）：終焉·六花斬已轉真 Kit
    '終焉·六花斬':['5022'],
    // 哈莫三技（skills/afterHit/invalid 入口）已轉真 Kit；登記避免基準誤報
    '逐波':['5035'],'燼世':['5035'],'纏根':['5035'],
    '王·墮落絕語':['5034']};
  const {DEFAULT_ELVES}=await server.ssrLoadModule('/src/data/defaultElvesLoaded.ts');
  const {kitEntryIssue}=await server.ssrLoadModule('/src/effects/effectConnection.ts');
  for(const [name,ids] of Object.entries(migrations)) {
    assert.ok(baseline.skills.includes(name)||baseline.afterHit.includes(name)||baseline.invalid.includes(name),`遷移必須對應原基準：${name}`);
    const elf=DEFAULT_ELVES.find((e:any)=>String(e.id)===ids[0]);
    const skill=[...elf.skills,...(elf.skillPool||[])].find((s:any)=>s.name===name);
    // skills 段鍵若仍保留（以 kit 閘門而非除名收尾），該技能必須已是真 Kit——不得殘留 registry 效果。
    if (actual.skills.includes(name)) { assert.equal(skill?.effectMode,'kit',`${ids[0]}/${name} 殘留入口必須已是真 Kit`); assert.ok((skill?.kit||[]).length>0); }
    for(const id of ids) {
      const elf2=DEFAULT_ELVES.find((e:any)=>String(e.id)===id);
      const skill2=[...elf2.skills,...(elf2.skillPool||[])].find((s:any)=>s.name===name);
      assert.equal(skill2?.effectMode,'kit',`${id}/${name}不能刪 handler後沒有新入口`);
      assert.ok((skill2?.kit||[]).length);for(const entry of skill2!.kit)assert.equal(kitEntryIssue(entry),null);
    }
  }
  // 魂印 handler → 真 Kit 遷移（5016 魂印「械」，DSH 20261019；migrated5016MechSoulKit.ts）。handler 與 SOUL_MARK_MAPPING 別名已除名，
  // 此處登記避免基準誤報；仍要求原基準有這些入口、該精靈魂印已是真 Kit、且註冊表不得殘留。
  const soulMigrations:Record<string,string[]>={'5016':['1013','5016','mars_reform','變革·馬爾修斯','馬爾修斯']};
  for(const [id,keys] of Object.entries(soulMigrations)) {
    const elf=DEFAULT_ELVES.find((e:any)=>String(e.id)===id);
    assert.equal(elf?.soulMark?.effectMode,'kit',`${id} 魂印必須已是真 Kit`); assert.ok((elf.soulMark.kit||[]).length);
    for(const entry of elf.soulMark.kit)assert.equal(kitEntryIssue(entry),null);
    for(const key of keys){assert.ok(baseline.souls.includes(key),`魂印遷移必須對應原基準：${key}`);assert.ok(!actual.souls.includes(key),`${key} 魂印 handler 已遷 Kit，不應殘留入口`);}
  }
  const migratedSouls=new Set(Object.values(soulMigrations).flat());
  // 無作用橋接（2026-10-30 電腦端刻意保留）：魂印本文已遷真 Kit，註冊表仍留一個「無作用」handler 供技能支援讀取端派發（規則3.4）。
  // 只允許指定名單新增；要求原基準沒有該入口、精靈魂印已是真 Kit，且 handler 對任何計時點都不得碰 ctx（碰到即失敗）。
  const soulBridges:Record<string,string>={'龍錄天鋒':'arena_13'};
  for(const [name,id] of Object.entries(soulBridges)) {
    const elf=DEFAULT_ELVES.find((e:any)=>String(e.id)===id);
    assert.equal(elf?.name,name,`${id} 必須對應 ${name}`); assert.equal(elf.soulMark?.effectMode,'kit',`${id} 魂印必須已是真 Kit`); assert.ok((elf.soulMark.kit||[]).length);
    for(const entry of elf.soulMark.kit)assert.equal(kitEntryIssue(entry),null);
    assert.ok(!baseline.souls.includes(name),`魂印橋接不得覆蓋原基準入口：${name}`);
    const handler=registry.getSoulMarkRegistry()[name]; assert.equal(typeof handler,'function',`${name} 應保留無作用 handler`);
    const trap:any=new Proxy({},{get(){throw new Error(`${name} 魂印 handler 不得讀取 ctx`)},set(){throw new Error(`${name} 魂印 handler 不得寫入 ctx`)}});
    for(const ev of ['ROUND_START','ROUND_END','ON_ENTRANCE','BATTLE_START'])assert.equal(handler(trap,ev),undefined,`${name} 無作用 handler：${ev}`);
  }
  // 過渡橋接：legacy_handler 包裝需要可解析的原 handler；原本走通用文字路徑、沒有專屬程式的技能，以「行為相同的轉呼叫通用路徑」登記一個橋接 handler。
  // 只允許指定名單新增，且拆成通用積木後必須連同包裝一起移除；任何其他新增入口一律視為錯誤。
  const bridges:Record<string,string>={}; // 王·夜予寒吟已轉真 Kit（DSH 20261017），橋接清空。
  for(const [name,id] of Object.entries(bridges)) {
    const elf0=DEFAULT_ELVES.find((e:any)=>String(e.id)===id);
    assert.ok(baseline.skills.includes(name),`橋接不得覆蓋原基準入口：${name}`);
    assert.ok([...elf0.skills,...(elf0.skillPool||[])].some((s:any)=>s.name===name),`${id}/${name}橋接必須對應真實技能`);
  }
  // 遷移登記同時作用於 skills/afterHit/invalid 全部段（同一技能的各入口一併除名）。
  // skills 段：遷移項若仍保留入口（以 kit 閘門收尾），需兩邊一致——expected 保留它。
  const dropMigratedSkills = (list: string[]) => list.filter((name: string) => !migrations[name] || actual.skills.includes(name));
  const dropMigrated = (list: string[]) => list.filter((name: string) => !migrations[name]);
  // 改名別名（2026-11-06）：5021 正式名稱改為「治癒·龍魂再臨」（不再含屬性系「次元龍」）；舊名稱鍵保留為別名，
  // 新名稱鍵必須對應原基準的舊鍵且掛到同一個 handler。
  const soulRenames:Record<string,string>={'治癒·龍魂再臨':'治癒.龍魂再臨 次元龍'};
  for(const [name,legacy] of Object.entries(soulRenames)){
    assert.ok(baseline.souls.includes(legacy),`改名必須對應原基準舊鍵：${legacy}`);assert.ok(!baseline.souls.includes(name));
    assert.equal(registry.getSoulMarkRegistry()[name],registry.getSoulMarkRegistry()[legacy],`${name} 必須與舊名稱別名掛同一handler`);
    assert.equal(DEFAULT_ELVES.find((e:any)=>String(e.id)==='5021').name,name);
  }
  // 搬移指紋之後才加入的精靈（2026-12-10～11）：5058 幻世·海瑟薇、5059 夢境之神.赫爾墨斯、
  // 5060 啟靈元神、5061 薇爾詩。它們的入口不可能出現在 baseline（baseline 是搬移當時的快照），
  // 也不能用 migrations 假裝「已遷 Kit」——所以另立名單，並逐項要求精靈存在、魂印與技能都是真 Kit。
  // 新增任何入口到這裡之前，先確認它是真的新精靈，而不是舊 handler 遺失。
  const newElfSkills: Record<string, string> = {
    '仙元返照':'5058', '幻世夢獄':'5058', '歸魂天裁':'5058', '王.夢蝕神律':'5058', '王·天幻神光':'5058',
    '創世殘卷':'5059', '夢隱天幕':'5059', '夢隱見花枯':'5059', '滅跡':'5059', '神殞.無終奇談':'5059', '神殞.碎夢無疆':'5059',
    '滌罪':'5060', '真神信仰':'5060', '神之束縛':'5060', '神話歸來':'5060', '神遊·眾生歸渺':'5060',
    '向未來祈願':'5061', '天輝聖印':'5061', '樂園初誕':'5061', '沙海萌芽':'5061', '白皚紛爭':'5061', '自由榮光':'5061',
  };
  for (const [name, id] of Object.entries(newElfSkills)) {
    assert.ok(!baseline.skills.includes(name), `新精靈技能不得覆蓋原基準入口：${name}`);
    assert.ok(actual.skills.includes(name), `${id}/${name} 應有新精靈自己的入口`);
    const elf = DEFAULT_ELVES.find((e: any) => String(e.id) === id);
    assert.ok(elf, `找不到精靈 ${id}`);
    assert.equal(elf.soulMark?.effectMode, 'kit', `${id} 魂印必須是真 Kit`);
    const skill = [...elf.skills, ...(elf.skillPool || [])].find((s: any) => s.name === name);
    assert.equal(skill?.effectMode, 'kit', `${id}/${name} 必須是真 Kit`);
    assert.ok((skill?.kit || []).length, `${id}/${name} 要有 Kit 條目`);
  }
  const newElfSouls: Record<string, string> = { '5058':'5058', '5059':'5059', '5060':'5060', '5061':'5061', '幻世·海瑟薇':'5058', '夢境之神.赫爾墨斯':'5059', '啟靈元神':'5060', '薇爾詩':'5061' };
  for (const [key, id] of Object.entries(newElfSouls)) {
    assert.ok(!baseline.souls.includes(key), `新精靈魂印別名不得覆蓋原基準入口：${key}`);
    assert.ok(actual.souls.includes(key), `新精靈魂印別名應存在：${key}`);
    assert.equal(DEFAULT_ELVES.find((e: any) => String(e.id) === id)?.soulMark?.effectMode, 'kit', `${id} 魂印必須是真 Kit`);
  }
  const newElfAfterHit = ['向未來祈願','滅跡','真神信仰','神遊·眾生歸渺'];
  const newElfInvalid = ['創世殘卷','樂園初誕','滌罪','王.夢蝕神律'];
  for (const name of newElfAfterHit) assert.ok(!baseline.afterHit.includes(name) && actual.afterHit.includes(name), `新精靈命中後入口：${name}`);
  for (const name of newElfInvalid) assert.ok(!baseline.invalid.includes(name) && actual.invalid.includes(name), `新精靈無效入口：${name}`);
  assert.deepEqual(actual,{
    ...baseline,
    skills:[...dropMigratedSkills(baseline.skills),...Object.keys(bridges),...Object.keys(newElfSkills)].sort(),
    afterHit:[...dropMigrated(baseline.afterHit),...newElfAfterHit].sort(),
    invalid:[...dropMigrated(baseline.invalid),...newElfInvalid].sort(),
    souls:[...baseline.souls.filter((k:string)=>!migratedSouls.has(k)),...Object.keys(soulBridges),...Object.keys(soulRenames),...Object.keys(newElfSouls)].sort(),
  },'除指定Kit遷移、指定橋接與搬移後新增的精靈外，原註冊表所有入口必須保持');
  const expected: Record<string, any> = {};
  for (const [, mod] of Object.entries(ELF_REGISTRY_MODULES).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)) {
    for (const [name, value] of Object.entries(mod as object)) if (name.endsWith('_SKILLS')) Object.assign(expected, value);
  }
  const skills = registry.getBattleSkillRegistry();
  for (const [name, handler] of Object.entries(expected)) assert.equal(skills[name], handler, '同名歷史匯出維持原勝出者：' + name);
  for (const [elfName, handlerName] of Object.entries(registry.SOUL_MARK_MAPPING)) {
    let handler: unknown;
    for (const [, mod] of Object.entries(ELF_REGISTRY_MODULES).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)) {
      if (typeof (mod as any)[handlerName as string] === 'function') handler = (mod as any)[handlerName as string];
    }
    if (handler) assert.equal(registry.getSoulMarkRegistry()[elfName], handler, elfName + '必須仍掛到同一handler');
  }
  console.log(`精靈模組搬移契約：34個模組、${actual.skills.length}技能鍵、${actual.souls.length}魂印別名完整；不代表逐句語意通過。`);
} finally { await server.close(); }
