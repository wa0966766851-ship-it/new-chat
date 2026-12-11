/**
 * 3994 暴亂·格勞瑞：Kit 詞條逐字稽核。
 *
 * 用法：
 *   node --import tsx tools/audit_glaurui_verbatim.ts           # 報告（有問題時 exit 1）
 *   node --import tsx tools/audit_glaurui_verbatim.ts --list    # 逐條列出對應來源行號
 *
 * 判定規則見 src/data/glauruiVerbatimAudit.ts：詞條必須是 docs/sources/3994-glaurui.txt 的直接引用；
 * 真的必須改寫的要列進 docs/sources/3994-verbatim-paraphrase.json 並寫明理由與依據行。
 */
import fs from 'node:fs';
import {DEFAULT_ELVES} from '../src/data/defaultElvesLoaded';
import {auditGlauruiVerbatim, normalizeVerbatim, whitelistIssue, type VerbatimEntry, type VerbatimWhitelistItem} from '../src/data/glauruiVerbatimAudit';

const SOURCE = 'docs/sources/3994-glaurui.txt';
const WHITELIST = 'docs/sources/3994-verbatim-paraphrase.json';
const source = fs.readFileSync(SOURCE, 'utf8');
const sourceLines = source.split('\n');

const elf = (DEFAULT_ELVES as any[]).find((e) => String(e.id) === '3994');
if (!elf) {
  console.error('找不到 3994 暴亂·格勞瑞');
  process.exit(1);
}

const entries: VerbatimEntry[] = [];
const collect = (label: string, kit: any[]) => {
  for (const entry of kit || []) {
    const text = entry?.params?.clause?.raw || entry?.customText || '';
    if (text) entries.push({label, text});
  }
};
collect('魂印', elf.soulMark?.kit || []);
for (const skill of elf.skills || []) collect(`技能｜${skill.name}`, skill.kit || []);
for (const skill of elf.skillPool || []) {
  if ((elf.skills || []).some((s: any) => s.name === skill.name)) continue;
  collect(`技能庫｜${skill.name}`, skill.kit || []);
}

const whitelistFile = JSON.parse(fs.readFileSync(WHITELIST, 'utf8')) as {paraphrases?: VerbatimWhitelistItem[]};
const whitelist = whitelistFile.paraphrases || [];

const listMode = process.argv.includes('--list');
if (listMode) {
  const normalizedSource = normalizeVerbatim(source);
  for (const entry of entries) {
    const key = normalizeVerbatim(entry.text);
    const line = sourceLines.findIndex((l) => normalizeVerbatim(l).includes(key.slice(0, Math.min(key.length, 24))));
    console.log(`${line >= 0 ? String(line + 1).padStart(3) : '  ?'}｜${entry.label}｜${entry.text.replace(/\n/g, ' ⏎ ').slice(0, 120)}`);
  }
}

const whitelistProblem = whitelistIssue(whitelist);
if (whitelistProblem) {
  console.error(`白名單格式錯誤：${whitelistProblem}`);
  process.exit(1);
}
for (const item of whitelist) {
  for (const line of item.sourceLines || []) {
    if (line < 1 || line > sourceLines.length) {
      console.error(`白名單「${item.text.slice(0, 24)}」指向不存在的來源行 ${line}（共 ${sourceLines.length} 行）`);
      process.exit(1);
    }
  }
}

const report = auditGlauruiVerbatim(source, entries, whitelist);
if (!listMode) {
  console.log(`3994 詞條逐字稽核：${report.checked} 條，逐字 ${report.verbatim}，列白改寫 ${report.whitelisted}，問題 ${report.issues.length}`);
  for (const issue of report.issues) console.error(`✗ ${issue.label}｜未逐字且未列白：${issue.text.replace(/\n/g, ' ⏎ ')}`);
  for (const stale of report.stale) console.error(`! 白名單過期（${stale.why}）：${stale.text.replace(/\n/g, ' ⏎ ')}`);
}
if (report.issues.length || report.stale.length) process.exit(1);
