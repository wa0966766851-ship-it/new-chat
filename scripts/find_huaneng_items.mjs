const url = 'https://raw.githubusercontent.com/SeerAPI/config-sources/main/html5/xml/items.json';
const raw = await (await fetch(url)).text();
function deepParse(v, d = 0) {
  if (d > 6) return v;
  if (typeof v === 'string') {
    const s = v.trim();
    if ((s.startsWith('{') || s.startsWith('[')) && s.length > 2) { try { return deepParse(JSON.parse(s), d + 1); } catch { return v; } }
  }
  return v;
}
const all = [];
(function walk(n, d = 0) {
  if (d > 8 || !n) return;
  if (Array.isArray(n)) return n.forEach(x => walk(x, d + 1));
  if (typeof n === 'object') { if (n.Name) all.push(n); Object.values(n).forEach(v => walk(v, d + 1)); }
})(deepParse(JSON.parse(raw)));

// 有圖示欄位的道具長什麼樣（找一個完整物件）
const withIcon = all.filter(o => o.Icon || o.icon || o.IconID || o.Pic);
console.log('with icon field:', withIcon.length);
if (withIcon[0]) console.log('sample:', JSON.stringify(withIcon[0]));

// 超能晶髓 1715334 完整物件
const crystal = all.find(o => Number(o.ID) === 1715334);
console.log('\n超能晶髓:', JSON.stringify(crystal));

// 附近碎片購買項的完整物件
const frag = all.find(o => Number(o.ID) === 1715328);
console.log('\n購買仙冠碎片:', JSON.stringify(frag));
