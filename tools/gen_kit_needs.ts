import { writeFileSync } from 'node:fs';
import { HATHAWAY_NEEDS_NEW_BLOCKS } from '../src/data/hathawayKits';
import { HERMES_NEEDS_NEW_BLOCKS } from '../src/data/hermesKits';
import { QILING_NEEDS_NEW_BLOCKS } from '../src/data/qilingKits';
import { WEIERSHI_NEEDS_NEW_BLOCKS } from '../src/data/weiershiKits';
import { MONIKA_NEEDS_NEW_BLOCKS } from '../src/data/monikaKits';
const sets = [
  ['5058 幻世·海瑟薇',HATHAWAY_NEEDS_NEW_BLOCKS],
  ['5059 夢境之神·赫爾墨斯',HERMES_NEEDS_NEW_BLOCKS],
  ['5060 啟靈元神',QILING_NEEDS_NEW_BLOCKS],
  ['5061 薇爾詩',WEIERSHI_NEEDS_NEW_BLOCKS],
  ['5062 聖光·莫妮卡',MONIKA_NEEDS_NEW_BLOCKS],
] as const;
const classify = (e:unknown) => typeof e==='string' && /^\[(合約移除|整組移除)\]/.test(e) ? '合約過濾' :
  typeof e==='string' && e.startsWith('（已解決）') ? '源碼標記已解決（尚需證據）' : '其他／待分類';
const ts=new Date().toISOString();
const lines=['# Kit NEEDS 即時清單（5058–5062）','',
  '> 自動產生：'+ts+'；執行 node --import tsx tools/gen_kit_needs.ts。',
  '> 直接載入實際 Kit 模組，包含初始化時由合約過濾器動態追加的項目。',
  '> 這是待核字串清單，不是一條字串等於一條機制。已解決標記不是驗收，空陣列也不代表完整。不得手改本檔。',
  '', '| 對象 | 全部字串／項目 | 合約過濾 | 源碼標記已解決 | 其他／待分類 |','|---|---:|---:|---:|---:|'];
for(const [name,items] of sets) {
  const filtered=items.filter(e=>classify(e)==='合約過濾').length;
  const resolved=items.filter(e=>classify(e)==='源碼標記已解決（尚需證據）').length;
  lines.push('| '+name+' | '+items.length+' | '+filtered+' | '+resolved+' | '+(items.length-filtered-resolved)+' |');
}
for(const [name,items] of sets){
  lines.push('','## '+name,'');
  if(!items.length)lines.push('無登記項目；仍需逐句驗收。');
  for(const e of items)lines.push('- **'+classify(e)+'**：'+(typeof e==='string'?e:JSON.stringify(e)).replace(/\r?\n/g,' '));
}
writeFileSync(new URL('../docs/Kit缺口_即時清單.md',import.meta.url),lines.join('\n')+'\n','utf8');
console.log('Kit NEEDS 即時清單已產生');
