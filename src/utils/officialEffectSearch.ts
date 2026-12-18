import type {OfficialEffectRow} from '../data/officialEffectCatalog';
import {normalizeOpSearch,operationSearchTerms} from './opSearch';
export const OFFICIAL_EFFECT_PAGE_SIZE=36;
const documents=new WeakMap<OfficialEffectRow,string>();
export function officialEffectSearchText(row:OfficialEffectRow):string {
 const cached=documents.get(row);if(cached!==undefined)return cached;
 const text=normalizeOpSearch([row.id,row.info,row.sample,row.reason,row.status,...row.tags,...row.ops,...row.suggest,
  ...row.damageKinds,...row.rest,...(row.contractIssues||[]),
  ...[...row.ops,...row.suggest].map(operationSearchTerms)].join(' '));
 documents.set(row,text);return text;
}
export function filterOfficialEffects(rows:OfficialEffectRow[],query:string,status='all',damageKind='all',pendingOnly=false){
 const normalized=normalizeOpSearch(query).trim(),idQuery=normalized.match(/^#?(\d+)$/);
 const words=normalized.split(/\s+/).filter(Boolean);
 return rows.filter(row=>(status==='all'||row.status===status)&&(damageKind==='all'||row.damageKinds.includes(damageKind))
  &&(!pendingOnly||row.status!=='已有積木')&&(idQuery?row.id===Number(idQuery[1]):words.every(word=>officialEffectSearchText(row).includes(word))));
}
