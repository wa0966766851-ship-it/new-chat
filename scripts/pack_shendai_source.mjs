import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const source = new URL('../elf_source_files/elf_files/神代三主寵.txt', import.meta.url);
const target = new URL('../src/data/shendai/source.json', import.meta.url);
const bytes = readFileSync(source);
const sha256 = createHash('sha256').update(bytes).digest('hex');
assert.equal(sha256, '870d1703689673762b56313618ed4e1cd6a5a6805530a3cfaa3a2a86f9acfe87', '原文版本變動：請重新核對技能欄位、魂印與行號');
const lines = bytes.toString('utf8').replace(/^\uFEFF/,'').split(/\r?\n/);
const line = (n) => lines[n - 1];
const span = (a, b) => lines.slice(a - 1, b).join('\n');
const statKeys = { 攻擊:'atk', 特攻:'spatk', 防禦:'def', 特防:'spdef', 速度:'speed', 體力:'hp' };

// 以核對後的行界限拆欄：只移除技能名稱、面板行與技能組標題，不重寫效果原文。
const ranges = [
  { start:4, soulEnd:30, badge:'魯', skills:[[34,35,42],[43,43,51],[53,53,59],[61,61,66],[68,69,77],[78,79,86],[87,88,92],[93,94,97]] },
  { start:98, soulEnd:132, badge:'焰', skills:[[136,137,146],[147,148,155],[156,157,165],[167,168,176],[178,179,186],[188,189,194]] },
  { start:196, soulEnd:229, badge:'莎', skills:[[233,234,242],[244,245,251],[252,253,261],[262,263,268],[269,270,275],[276,277,284],[285,286,293]] },
];

const elves = ranges.map(({start,soulEnd,badge,skills}) => {
  assert.equal(line(start + 9),'魂印:');
  const id = Number(line(start + 1).split(':')[1]);
  const [,type,typeId] = line(start + 2).match(/^屬性:(.+)（type ID:(\d+)）$/);
  const [,seerId,soulmarkId] = line(start + 6).match(/pet\/(\d+)、soulmark\/(\d+)/);
  assert.equal(Number(seerId), id);
  const baseStats = Object.fromEntries([...line(start + 8).matchAll(/(攻擊|特攻|防禦|特防|速度|體力):(\d+)/g)].map(([,key,num])=>[statKeys[key], Number(num)]));
  assert.equal(Object.keys(baseStats).length,6);
  assert.equal(Object.values(baseStats).reduce((a,b)=>a+b,0),750);
  return {
    id:String(id), seerId:id, soulmarkId:Number(soulmarkId), name:line(start), badge, type, typeId:Number(typeId),
    weight:Number(line(start + 3).match(/[0-9.]+/)[0]),
    height:Number(line(start + 4).match(/[0-9.]+/)[0]), gender:line(start + 5).split(':')[1], baseStats,
    soulText:span(start + 10,soulEnd),
    skills:skills.map(([header, panel, end],index)=>{
      const meta = line(panel);
      const name = line(header).match(/^(\S+?)(?=（|\s|$)/)[1];
      const sourceId = Number(line(header).match(/ID:(\d+)/)?.[1]) || null;
      const category = meta.includes('物理攻擊') ? '物理' : meta.includes('特殊攻擊') ? '特殊' : '屬性';
      const description = span(panel + 1,end);
      const pp = Number(meta.match(/PP:(\d+)/)[1]);
      const innate = description.split('\n').includes('必中');
      return {
        name, sourceId, category, type: category === '屬性' ? '無屬性' : meta.match(/遠古\.[水火草]/)[0],
        power:Number(meta.match(/威力:(\d+)/)?.[1] ?? 0), pp,
        priority:Number(meta.match(/先制:([+-]?\d+)/)?.[1] ?? 0),
        accuracy:Number(meta.match(/命中率:(?:必中（)?(\d+)%/)?.[1] ?? 100), isSureHit:innate || meta.includes('必中'),
        baseCritChance:meta.includes('爆擊率:1/16') ? 1 / 16 : null,
        isFifthSkill:index===0, description,
      };
    }),
  };
});
const output=JSON.stringify({sha256,elves},null,2)+'\n';
if(process.argv.includes('--check')) assert.equal(readFileSync(target,'utf8'),output,'神代三主寵封裝來源需更新');
else writeFileSync(target,output,'utf8');
console.log('神代三主寵：原文雜湊、三隻種族值、21 招及效果逐字切分完成');
