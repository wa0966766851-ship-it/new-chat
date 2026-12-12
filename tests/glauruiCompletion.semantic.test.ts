import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHarness} from './helpers/migrationHarness';
const h=await createHarness();
try{
 const {DEFAULT_ELVES}=await h.server.ssrLoadModule('/src/data/defaultElvesLoaded.ts');
 const {kitEntryIssue}=await h.server.ssrLoadModule('/src/effects/effectConnection.ts');
 const {readSkillProperty}=await h.server.ssrLoadModule('/src/effects/skillProperty.ts');
 const {GLAURUI_SOURCE}=await h.server.ssrLoadModule('/src/data/glauruiSource.ts');
 const {auditGlauruiVerbatim,whitelistIssue,normalizeVerbatim}=await h.server.ssrLoadModule('/src/data/glauruiVerbatimAudit.ts');
 const source=fs.readFileSync('docs/sources/3994-glaurui.txt','utf8');
 assert.equal(GLAURUI_SOURCE,source,'原文逐字流入展示來源');
 // 原文本身：177 行、保留「魂印:」「暴：」「種族值:790」與 >> 階層，且三處待裁定怪句原樣保留（不得擅自修字）。
 assert.equal(source.split('\n').length,177,'原文 177 行');
 for(const must of ['魂印:\n','暴：','種族值:790','>>','王·天極九隕'])assert.ok(source.includes(must),`原文保留 ${must}`);
 for(const [line,text] of [[30,'>觸發若時當回合自身為先手方或自身當回合攻擊技能打出致命一擊'],[89,'>自身體力體力低於最大體力½時效果翻倍'],[58,'(達到6層時直到本場戰鬥結束自身與自身技能系別永久保持變為電系且自身屬性與狂怒之雷始終無法再被任何形式剝離、變化；狂怒之雷不再需要被消耗與剝離電系變為戰鬥系即可觸發所有效果)']] as const){
   assert.equal(source.split('\n')[line-1],text,`原文第 ${line} 行必須原樣保留（未經裁定的怪句不擅自修字）`);
 }
 const g=DEFAULT_ELVES.find((e:any)=>e.id==='3994');assert.ok(g);
 // 描述與 Kit 文字都必須來自原文；未逐字且未列白即失敗（避免移交時改寫濃縮）。
 const entries:{label:string;text:string}[]=[];
 const collect=(label:string,kit:any[])=>{for(const entry of kit||[]){const text=entry?.params?.clause?.raw||entry?.customText||'';if(text)entries.push({label,text});}};
 collect('魂印',g.soulMark.kit||[]);
 for(const s of g.skills||[])collect(`技能｜${s.name}`,s.kit||[]);
 for(const s of g.skillPool||[]){if(g.skills.some((x:any)=>x.name===s.name))continue;collect(`技能庫｜${s.name}`,s.kit||[]);}
 const whitelist=JSON.parse(fs.readFileSync('docs/sources/3994-verbatim-paraphrase.json','utf8')).paraphrases||[];
 assert.equal(whitelistIssue(whitelist),null,'白名單每筆都要有理由與存在的依據行');
 const report=auditGlauruiVerbatim(source,entries,whitelist);
 assert.deepEqual(report.issues,[],'Kit 詞條必須逐字引用原文（未逐字者列進 docs/sources/3994-verbatim-paraphrase.json 並寫明理由）');
 assert.deepEqual(report.stale,[],'白名單不得留下已逐字或已不存在的項目');
 assert.ok(report.verbatim>=55,`逐字條款 ${report.verbatim} 條`);
 // 魂印描述本身也必須是原文片段（不是改寫摘要）。
 assert.ok(normalizeVerbatim(g.soulMark.description).length>200,'魂印描述不是摘要');
 assert.ok(normalizeVerbatim(source).includes(normalizeVerbatim(g.soulMark.description)),'魂印描述逐字出自原文');
 const original=g.skills.find((s:any)=>s.name==='斥空奔雷');
 const speedProperty=original.kit.find((e:any)=>e.params?.property==='ignore_opponent_speed_up');
 assert.ok(speedProperty);assert.equal(kitEntryIssue(speedProperty),null);
 assert.equal(readSkillProperty(original,'ignore_opponent_speed_up',{self:{isInherentInvalid:true},getPlayerState:()=>undefined}),undefined,'固有效果失效時不忽略速度');
 assert.ok(fs.statSync('public/seer/body/3994.png').size>100);
 const {signIconFor}=await h.server.ssrLoadModule('/src/battle/effectIcons.ts');
 for(const [name,id] of [['狂怒之雷',234],['鳴鑾之罰',235],['鸣銮之罚',235]] as const){
  const url=signIconFor(name);
  assert.equal(url,'/seer/signbuff/'+id+'.png',name);
  assert.ok(fs.statSync('public'+url).size>100,name);
 }
 for(const side of ['p1','p2'] as const)for(const bench of [false,true])for(const stage of [6,-6]){
  const observed:string[]=[];
  // 留下排序屬性，去除傷害、吸取及麻痺，確保對手能完整出手；兩方先制同為0。
  const selected={...structuredClone(original),priority:0,power:1,kit:[structuredClone(speedProperty)],name:'速度忽略探針'};
  const own=h.unit('speed-holder',50000,[selected],{speed:stage>0?400:100,extra:{name:'速度持有者'}});
  const front=h.unit('front',50000,[h.wait()]);
  const enemy=h.unit('enemy',50000,[{...h.wait(),name:'速度對照探針',category:'物理',power:1}],{speed:300,statStages:{speed:stage}});
  const result=await h.play(side,{self:bench?front:own,selfBench:bench?[own]:[],opp:enemy,
   onNode:(id,detail)=>{if(id==='3.1')observed.push(String(detail?.side));},
   turns:(_e,t)=>bench&&t===1?[{switch:1},'pass']:[0,0]},bench?2:1);
  assert.equal(observed[0],side,`${side}/bench=${bench}/stage=${stage} 正速度忽略、負速度保留`);
  assert.equal(result.at(-1).opp.statStages.speed,stage,'只改計算視圖，不改對手實際等級');
 }
 // Generic snapshot side: resolve relative side before creating the timer.
 const {OPS}=await h.server.ssrLoadModule('/src/blocks/runtime.ts');
 for(const side of ['p1','p2'] as const)for(const recipient of ['self','opp']){
  const timers:any[]=[];const reg:any={};
  const ctx:any={actor:side,targetSide:side==='p1'?'p2':'p1',self:{id:'snapshot',name:'快照'},roundNumber:3,
   getPlayerState:(k:string)=>reg[k],setPlayerState:(k:string,v:any)=>reg[k]=v,addTimerTo:(s:string,t:any)=>timers.push({s,t})};
  OPS.snapshot_delay(ctx,{side:recipient,trig:'round_start',kind:'dmg',amountFrom:'event'},{lastAmount:999,event:{data:{damage:123}}});
  assert.equal(timers[0].s,recipient==='self'?side:ctx.targetSide);
  assert.equal(timers[0].t.payload.block.body[0].acts[0].p.flat,123,'依使用者裁定保留事件傷害，非其他數值');
 }
 console.log(`暴亂收尾：原文 177 行逐字、${report.verbatim} 條詞條逐字、素材完整、P1/P2後備排序、負速度與固有失效、遞延事件傷害及相對陣營通過`);
}finally{await h.close();}
