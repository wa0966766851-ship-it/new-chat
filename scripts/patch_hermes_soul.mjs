// 赫爾墨斯魂印平衡調整：逐條精準替換（用不含行首 > 的片段比對）
import fs from 'node:fs';
const p = './src/data/hermesSource.json';
const j = JSON.parse(fs.readFileSync(p, 'utf8'));
let t = j.soul;

// [原文, 新文, 是否可選（已替換過則略過）]
const reps = [
  ['自身與雙方任一方在場精靈每次技能PP值若發生變化', '自身與雙方任一方在場精靈每次技能PP值若減少', false],
  ['恢復己方在場精靈最大體力½並附加對手等量百分比傷害', '恢復己方在場精靈最大體力1/3並附加對手在場精靈等量百分比傷害', false],
  ['恢復己方在場精靈該技能PP值上限½的技能PP值(向上取整)', '恢復己方在場精靈該技能PP值上限1/3的技能PP值(向上取整)', false],
  ['對方在場精靈下次使用技能時直接附加該精靈350點遠古.超能技能傷害', '對方在場精靈下次使用技能時直接附加該精靈150點遠古.超能技能傷害', false],
  ['令自身3回合內每次造成的技能傷害翻倍1次', '令自身3回合內每次造成的技能傷害提升6%', false],
  ['每合計變化666點則翻倍次數+1(若擁有更高的翻倍次數紀錄則重置回合數並以更高的翻倍次數造成技能傷害)',
   '每合計變化666點則每次造成的技能傷害提升6%次數+1(若擁有更高的翻倍次數紀錄則重置回合數並以更高的翻倍次數造成技能傷害)', false],
  ['削減對方所有不在場精靈、額外精靈自身當前體力上限5%', '削減對方所有不在場精靈、額外精靈自身當前體力上限1%', false],
  ['2回合內將每次受到的非真實傷害50%轉化為等量護盾、護罩', '1回合內將首次受到的非真實傷害35%轉化為等量護盾、護罩', true],
];

const failed = [];
for (const [a, b, optional] of reps) {
  if (!t.includes(a)) { if (!optional) failed.push(a); continue; }
  t = t.replace(a, b);
}
if (failed.length) {
  console.error('未找到:', JSON.stringify(failed));
  process.exit(1);
}
j.soul = t;
fs.writeFileSync(p, JSON.stringify(j, null, 2) + '\n', 'utf8');

const v = JSON.parse(fs.readFileSync(p, 'utf8')).soul;
const checks = ['PP值若減少', '最大體力1/3', '上限1/3', '150點遠古', '提升6%', '體力上限1%', '首次受到的非真實傷害35%'];
for (const c of checks) console.log(c, '->', v.includes(c) ? 'OK' : 'MISSING');
console.log('---');
const i = v.indexOf('自身位於出戰背包內時');
console.log(JSON.stringify(v.slice(i, i + 280)));
