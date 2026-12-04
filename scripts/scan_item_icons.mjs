// 掃描 doodle/icon 在 1715000-1716000 的圖，下載並輸出清單（用於視覺辨識四件套）
import fs from 'node:fs';
const base = 'https://raw.githubusercontent.com/SeerAPI/seer-unity-assets/main/newseer/assets/art/ui/assets/item/doodle/icon/';
const outDir = '.seer-cache/hathaway-suit/scan';
fs.mkdirSync(outDir, { recursive: true });

const hits = [];
const ids = [];
for (let id = 1715000; id <= 1716000; id += 1) ids.push(id);
for (let i = 0; i < ids.length; i += 16) {
  await Promise.all(ids.slice(i, i + 16).map(async id => {
    try {
      const r = await fetch(base + id + '.png', { method: 'HEAD' });
      if (r.ok) hits.push(id);
    } catch { /* skip */ }
  }));
}
hits.sort((a, b) => a - b);
console.log('found', hits.length, ':', JSON.stringify(hits));

// 下載全部供視覺辨識
let n = 0;
for (const id of hits) {
  const r = await fetch(base + id + '.png');
  if (!r.ok) continue;
  fs.writeFileSync(`${outDir}/${id}.png`, Buffer.from(await r.arrayBuffer()));
  n++;
}
console.log('downloaded', n);
