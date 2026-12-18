/**
 * SeerAPI 技能效果詞條（skill_effect_type）對照積木（2026-12-01）。
 * 用法：node --import tsx scripts/audit_seerapi_effect_catalog.ts <effects_tw.json> <輸出.json>
 * effects_tw.json：api-data 的 skill_effect_type 逐條資料簡轉繁後的陣列（含 tags／params）。
 */
import {existsSync,readFileSync,writeFileSync} from 'node:fs';
import {StatusRegistry} from '../src/effects/statusRegistry';
import {parseSkill} from '../src/blocks/parse';
import {OP_CATALOG} from '../src/data/opCatalog';
import {classifyDamageText} from './lib/damageClassification';
import {officialSkillProperties} from '../src/blocks/officialSkillProperties';
import {sequenceIssue} from '../src/effects/sequenceContract';
const d=JSON.parse(readFileSync(process.argv[2],'utf8'));
// 官方標籤 → 專案積木族（只列 opCatalog 已有的 op）
const TAG_OPS:Record<string,string[]>={
 '施加異常':['status'],'賦予異常':['status'],'解除異常':['cure_status'],'免疫異常':['immune_status_turns'],'免控':['immune_status_turns'],
 '強化':['stat'],'弱化':['stat'],'解除弱化':['stat_clear'],'消除強化':['stat_clear'],'吸強':['stat_steal'],'強化反轉':['stat_reverse'],'弱化反轉':['stat_reverse'],'免疫弱化':['immune_statdown_turns'],'彈弱':['immune_statdown_turns'],
 '先制':['prio_turns','prio_next','prio_bonus'],'致命一擊':['crit'],'秒殺':['instant_kill'],'免死':['survive'],
 '消除回合':['clear_turn'],'消除護盾':['clear_shield'],'消除護罩':['clear_shield'],'護盾':['shield'],'護罩':['shield'],
 '增傷':['dmg_mod','dmg_mod_turns','boost'],'減傷':['dmg_mod','dmg_mod_turns'],'免傷':['immune_attack_turns'],'傷害限制':['damage_cap_turns'],'反傷':['reflect_received_damage'],
 '吸血':['drain','heal'],'恢復':['heal'],'降療':['heal_reduce_turns'],'附加傷害':['dmg'],'減PP':['pp_op'],'吸PP':['pp_drain_slots'],
 '閃避':['evade'],'效果無效':['invalid_turns','add_invalid_turns'],'屬性賦予':[],'藥劑反噬':['potion_penalty'],
};
// 參數位樣本值：有參數表取第一個非空值（等級增減表 14 取 +1）；「等級{n}」無號時補 +；其餘數值取 2。
const fill=(e:any)=>{const map:Record<number,{id:number,tab:string[]}>={};for(const p of e.param||[])map[p.position]={id:p.param.id,tab:d.params[p.param.id]||[]};
 return e.info.replace(/(等級)?\{(\d+)\}/g,(_:string,lv:string,i:string)=>{const m=map[+i];if(m){if(m.id===14)return (lv||'')+'+1';const v=m.tab.find((x:string)=>x&&x.trim())||'2';return (lv||'')+v;}return lv?'等級+2':'2';});};
// 官方用語 → 專案用語（只做同義替換，不改語意）
const NORM:[RegExp,string][]=[[/對方/g,'對手'],[/自己/g,'自身'],[/使對手/g,'令對手'],[/MISS/g,'未命中'],[/的機率/g,'機率'],[/將對手/g,'令對手'],[/百分之/g,'']];
const norm=(t:string)=>NORM.reduce((s,[a,b])=>s.replace(a,b),t);
// 舊版官方文本的「傷害」幾乎都是技能傷害（使用者 2026-12-01）；只在未寫明類別時依上下文補「技能」，並標記推定。
const BARE_DAMAGE=/(造成|受到)(的)?(?<![固定百分比真實技能])傷害(?=提升|增加|減少|降低|減半|翻倍|加倍|不超過|上限|為|低於|高於|超過)/g;
const inferDamage=(t:string)=>{let hit=false;const out=t.replace(BARE_DAMAGE,(m,a,b)=>{hit=true;return `${a}${b||''}技能傷害`;});return {text:out,hit};};
const ops=(body:any[]):string[]=>body.flatMap((s:any)=>[...(s.acts||[]),...(s.elseActs||[])].flatMap((a:any)=>[a.op==='custom'?'custom':a.op,...(a.p?.body?ops(a.p.body):[])]));
// 專屬名詞：「X態／X形態／X之痕／層X／印記／支援／星盤…」或只出現在 1 個技能且含未登記名詞
const EXCLUSIVE=/印記|[一-鿿]{1,4}之(?:痕|鎖|炎|熠|印|契|因|根|花)|音符|裂痕|璽|\d+層[一-鿿]/;
const KNOWN=new Set([...Object.keys(StatusRegistry),'護盾','護罩','先制','致命一擊','能力提升','能力下降','回合類效果','異常狀態','體力','PP值','威力','傷害']);
const namedStatus=(t:string)=>[...t.matchAll(/(?:持有|擁有|存在|獲得)(?:\d+層)?([\u4e00-\u9fff]{2,4}?)(?=時|則|且|，|$)/g)].some(m=>!KNOWN.has(m[1])&&!/護盾|護罩|能力|狀態|異常|體力|效果|技能|PP|提升|下降/.test(m[1]))||[...t.matchAll(/附加(?:\d+回合(?:的)?)?([一-鿿]{2,6}?)(?=[，。；、]|$|並|且)/g)].some(m=>!KNOWN.has(m[1])&&!/傷害|體力|效果|狀態|護盾|護罩|能力|PP|點|異常/.test(m[1]));
const rows=d.effects.map((e:any)=>{
 const base=norm(fill(e)),inf=inferDamage(base);
 const tryParse=(t:string)=>{try{return parseSkill('x',t).clauses||[];}catch{return [];}};
 const score=(c:any[])=>c.length&&c.every((x:any)=>x.parsed&&x.body?.length&&!(x.rest&&x.rest.length))?2:c.some((x:any)=>x.body?.length)?1:0;
 const a=tryParse(base),b=inf.hit?tryParse(inf.text):a;
 // 推定「技能傷害」後解析更完整才採用；否則保留原句（判定仍標記推定）。
 const useInf=inf.hit&&score(b)>score(a);const cl:any[]=useInf?b:a;const text=useInf?inf.text:base;
 const full=cl.length>0&&cl.every((c:any)=>c.parsed&&c.body?.length&&!(c.rest&&c.rest.length));
 const part=cl.some((c:any)=>c.body?.length);
 const propertyPreset=officialSkillProperties(base);
 const contractIssues=propertyPreset.length?[]:[...new Set(cl.map((c:any)=>{
  const {raw,trig,body,parsed,cond,marker}=c;return sequenceIssue({raw,trig,body,parsed,cond,marker});
 }).filter(Boolean))];
 const contractValid=propertyPreset.length>0||(full&&contractIssues.length===0);
 const slots=[...e.info.matchAll(/\{(\d+)\}/g)].map((m:any)=>Number(m[1]));
 const parameterReview=slots.length>0 && e.args>Math.max(...slots)+1 && !e.fmt;
 const o=[...new Set(cl.flatMap((c:any)=>ops(c.body||[])))].filter(x=>x!=='custom'&&x!=='noop');
 if(propertyPreset.length)o.push('skill_property');
 const tagOps=[...new Set(e.tags.flatMap((t:string)=>TAG_OPS[t]||[]))].filter(x=>(OP_CATALOG as any)[x]);
 const exclusive=EXCLUSIVE.test(e.info)||namedStatus(e.info);
 let status:string,reason:string;
 if(exclusive){status='需專屬積木';reason='附加或使用專屬印記（其他精靈用不到），本輪不做';}
 else if(propertyPreset.length){status='已有積木';reason='已生成通過契約的技能屬性積木';}
 else if(full&&o.length&&contractValid){status='已有積木';reason='原文解析且通過既有積木契約';}
 else if(full&&o.length&&!contractValid){status='部分已有';reason='可解析但積木契約未通過，不能當作完整實裝';}
 else if(part&&o.length){status='部分已有';reason='主要動作已有積木，條件或附帶句型待補';}
 else if(tagOps.length){status='可預做積木';reason='官方分類已有對應積木族，需補官方句型';}
 else {status='待歸類';reason=e.skills<=1?'僅 1 個技能使用、無官方分類':'無官方分類，需逐條判讀';}
 return {...classifyDamageText(base),damageInferred:inf.hit,id:e.id,args:e.args,info:e.info,sample:text,boss:e.boss,pve:e.pve,skills:e.skills,tags:e.tags,status,reason,ops:o,suggest:status==='已有積木'?[]:tagOps,rest:[...new Set(cl.flatMap((c:any)=>c.rest||[]))].slice(0,3),
  parameterReview,contractValid,contractIssues,...(propertyPreset.length?{propertyPreset}:{})};
});
writeFileSync(process.argv[3],JSON.stringify(rows));
const c:Record<string,number>={};for(const r of rows)c[r.status]=(c[r.status]||0)+1;console.log(c);
const w:Record<string,number>={};for(const r of rows)w[r.status]=(w[r.status]||0)+r.skills;console.log('依技能使用次數加權',w);
// Refresh companion indexes together; stale counts must not contradict searchable rows.
if (/_catalog\.json$/.test(process.argv[3])) {
 const summaryFile=process.argv[3].replace(/\.json$/,'_summary.json');
 const byTag:Record<string,Record<string,number>>={};
 const kinds:Record<string,number>={};
 for(const r of rows){
  for(const tag of r.tags.length?r.tags:['（無分類）']){
   const counts=byTag[tag]??={};counts[r.status]=(counts[r.status]||0)+1;
  }
  for(const kind of r.damageKinds)kinds[kind]=(kinds[kind]||0)+1;
 }
 writeFileSync(summaryFile,JSON.stringify({status:c,byTag,weightedStatus:w,damage:{kinds,
  inferred:rows.filter(r=>r.damageKindInferred).length,needsReview:rows.filter(r=>r.damageNeedsReview).length}},null,2)+'\n');
 const groupFile=process.argv[3].replace(/\.json$/,'_groups.json');
 if(existsSync(groupFile)){
  const groups=JSON.parse(readFileSync(groupFile,'utf8'));
  const indexed=new Map(rows.map(r=>[r.id,r]));
  for(const list of Object.values(groups) as any[][])for(const group of list){
   const matched=(group.ids||[]).map((id:number)=>indexed.get(id)).filter(Boolean);
   if(!matched.length)continue;
   group.status={};for(const r of matched)group.status[r.status]=(group.status[r.status]||0)+1;
   group.ops=[...new Set(matched.flatMap((r:any)=>r.ops))];
   group.suggest=[...new Set(matched.flatMap((r:any)=>r.suggest))];
  }
  writeFileSync(groupFile,JSON.stringify(groups)+'\n');
 }
}
