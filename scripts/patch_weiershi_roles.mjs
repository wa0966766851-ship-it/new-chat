// 修正薇爾詩技能描述中三個被誤標為「附加效果(🎯)」的固有效果(■)。
// 1. 白皚紛爭：無視技能傷害限制效果
// 2. 向未來祈願：以自然、光、冰、超能、輪迴系中的最優系別計算克制倍數
// 3. 天輝聖印：若自身體力小於最大體力的1/2，則每次攻擊不消耗PP值
import fs from 'node:fs';
const p = 'src/data/weiershi.ts';
let t = fs.readFileSync(p, 'utf8');

const reps = [
  ['🎯 無視技能傷害限制效果', '■ 無視技能傷害限制效果'],
  ['🎯 此技能以自然、光、冰、超能、輪迴系中的最優系別計算克制倍數', '■ 此技能以自然、光、冰、超能、輪迴系中的最優系別計算克制倍數'],
  ['🎯 若自身體力小於最大體力的1/2，則每次攻擊不消耗PP值', '■ 若自身體力小於最大體力的1/2，則每次攻擊不消耗PP值'],
];
const failed = [];
for (const [a, b] of reps) {
  if (!t.includes(a)) { failed.push(a); continue; }
  t = t.replace(a, b);
}
if (failed.length) {
  console.error('未找到:', JSON.stringify(failed));
  process.exit(1);
}
fs.writeFileSync(p, t, 'utf8');

for (const [name, text] of [
  ['無視技能傷害限制', '■ 無視技能傷害限制效果'],
  ['最優系別', '■ 此技能以自然、光、冰、超能、輪迴系中的最優系別計算克制倍數'],
  ['不消耗PP值', '■ 若自身體力小於最大體力的1/2，則每次攻擊不消耗PP值'],
]) console.log(name, '->', t.includes(text) ? 'OK(■)' : 'MISSING');
