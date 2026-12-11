// 從 4399 幻世海瑟薇攻略頁抓圖，找出「幻能逆仙」四件套的圖示
import fs from 'node:fs';
import path from 'node:path';

const pages = [
  'https://news.4399.com/gonglue/seer/saiergonglue/201712-06-812038.html',
  'https://news.4399.com/gonglue/seer/saiergonglue/201712-06-812038_2.html',
];
const outDir = '.seer-cache/hathaway-suit';
fs.mkdirSync(outDir, { recursive: true });

const found = new Set();
for (const u of pages) {
  const r = await fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0' } });
  const buf = Buffer.from(await r.arrayBuffer());
  const t = buf.toString('latin1');
  const imgs = [...t.matchAll(/\/\/newsimg\.5054399\.com\/uploads\/userup\/(?:1712|1711|1710)\/[A-Za-z0-9]+\.(?:jpg|png)/g)].map(m => m[0]);
  console.log(u, '->', imgs.length, 'candidate images');
  imgs.forEach(i => found.add('https:' + i));
}

let n = 0;
const saved = [];
for (const url of found) {
  try {
    const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0', Referer: 'https://news.4399.com/' } });
    if (!r.ok) { console.log('skip', r.status, url); continue; }
    const b = Buffer.from(await r.arrayBuffer());
    if (b.length < 8000) { console.log('tiny skip', b.length, url); continue; }
    const name = `p${String(++n).padStart(2, '0')}_${url.split('/').pop()}`;
    fs.writeFileSync(path.join(outDir, name), b);
    saved.push([name, b.length, url]);
    console.log('saved', name, b.length);
  } catch (e) { console.log('ERR', url, e.message); }
}
console.log('\nTOTAL saved:', saved.length, 'in', outDir);
