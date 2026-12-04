// 以「赛尔豆(1)」「泰坦之灵」為已知錨點，找出 item 圖示的實際路徑規則，再套到 1715328-1715331
const anchors = ['赛尔豆', '泰坦之灵', '泰坦之靈'];
const found = [];
for (let off = 0; off < 12809; off += 100) {
  const r = await fetch(`https://api.seerapi.com/v1/item?limit=100&offset=${off}&expand=true`);
  if (!r.ok) continue;
  const j = await r.json();
  for (const it of j.results || []) {
    const n = it.name || '';
    if (anchors.some(a => n.includes(a)) || ['仙冠', '仙衣', '仙履', '仙杖', '仙仗'].some(a => n.includes(a))) {
      found.push([it.id, n, it.icon ?? it.Icon ?? null]);
    }
  }
}
console.log('錨點與套裝命中:');
for (const f of found) console.log(' ', JSON.stringify(f));
