// 探測 SeerAPI / 官方 CDN 的道具圖示路徑（id 1715328-1715331 = 仙冠/仙衣/仙履/仙杖碎片）
const id = 1715328;
const candidates = [
  `https://api.seerapi.com/v1/item/${id}`,
  `https://api.seerapi.com/v1/item/${id}/icon`,
  `https://seerapi.com/item/${id}`,
  `https://newseer.61.com/Assets/StandaloneWindows64/ItemIcon/${id}.png`,
  `https://newseer.61.com/Assets/StandaloneWindows64/Item/${id}.png`,
  `https://patchwiki.biligame.com/images/seer/${id}.png`,
  `https://patchwiki.biligame.com/images/seer/thumb/${id}.png`,
  `https://newsimg.5054399.com/uploads/item/${id}.png`,
];
for (const u of candidates) {
  try {
    const r = await fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0' }, redirect: 'follow' });
    const ct = r.headers.get('content-type') || '';
    console.log(r.status, ct.slice(0, 30).padEnd(30), u);
    if (r.ok && ct.includes('json')) {
      const j = await r.json();
      console.log('   json keys:', Object.keys(j).join(','));
      console.log('   sample:', JSON.stringify(j).slice(0, 300));
    }
  } catch (e) { console.log('ERR', u, e.message); }
}
