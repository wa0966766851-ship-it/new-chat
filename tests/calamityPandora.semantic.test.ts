import assert from 'node:assert/strict';
import {createHarness} from './helpers/migrationHarness';
/** 起始災厄.潘朵拉（5056）：P1／P2 雙側驗證主要效果（2026-11-30）。 */
const h=await createHarness();
let checks=0;
const ok=(cond:any,msg:string)=>{assert.ok(cond,msg);checks++;};
try{
 const {DEFAULT_ELVES}=await h.server.ssrLoadModule('/src/data/defaultElvesLoaded.ts');
 const {kitEntryIssue}=await h.server.ssrLoadModule('/src/effects/effectConnection.ts');
 const {availableElfSkins}=await h.server.ssrLoadModule('/src/data/elfSkins.ts');
 const e=DEFAULT_ELVES.find((x:any)=>x.id==='5056');ok(e,'有起始災厄.潘朵拉');
 for(const d of [e.soulMark,...e.skillPool])for(const k of d.kit)assert.equal(kitEntryIssue(k),null,d.name+': '+k.customText);
 ok(e.baseStats.hp===182,'體力種族值182');
 ok(availableElfSkins(e).map((s:any)=>s.name).join('、')==='夜宴餘杯·潘多拉、災厄萌妃','只有最新皮膚與萌皮，沒有原始外觀');
 ok(e.skills.every((s:any)=>!/PP|命中率|暴擊率/.test(s.description.split('\n').filter((l:string)=>l.startsWith('■')).join(''))),'固有效果行不含外框數值');
 const soul={name:e.name,soulMark:e.soulMark};
 for(const side of ['p1','p2'] as const){
  const pd=(skills:any[],o:any={})=>h.unit('5056',o.hp??3000,skills,{maxHp:o.maxHp??3000,speed:o.speed??150,statStages:o.statStages,extra:{name:e.name,soulMark:e.soulMark,type:'邪靈.神秘'}});
  // 登場體力上限+200、回合開始雙方全屬性-1（至少-1）、視為2倍提升不影響真實等級
  const [r1]=await h.play(side,{self:pd([h.wait()]),opp:h.unit('t',20000,[h.wait()],{statStages:{atk:2}}),turns:()=>['pass','pass']});
  ok(r1.self.maxHp===3200,`${side} 體力上限+200（${r1.self.maxHp}）`);
  ok(r1.self.statStages.atk===-1&&r1.opp.statStages.atk===-1,`${side} 至少降至-1（對手原本+2：${r1.opp.statStages.atk}）`);
  // 戰鬥階段結束：恢復⅓並造成等量百分比傷害
  const [r2]=await h.play(side,{self:pd([h.wait()],{hp:1000,maxHp:3000}),opp:h.unit('t',20000,[h.wait()]),turns:()=>['pass','pass']});
  ok(r2.self.currentHp>1000,`${side} 戰鬥階段結束恢復（${r2.self.currentHp}）`);
  ok(r2.opp.currentHp<20000,`${side} 等量百分比傷害＋低於對手時額外吸取（${r2.opp.currentHp}）`);
  // 斷魂逆影：反轉對手能力提升，成功則遲鈍
  const sk=h.find('5056','斷魂逆影');
  const {authoredEntry:entry,actions:act,operation:op}=await h.server.ssrLoadModule('/src/data/authoredKitTools.ts');
  const guard={name:'測試下降免疫',effectMode:'kit',kit:[entry('免疫能力下降','entrance',[act(op('immune_statdown_turns',{turns:9}))],0,'soulmark')]};
  const [r3]=await h.play(side,{self:pd([sk]),opp:h.unit('t',20000,[h.wait()],{statStages:{spatk:3},extra:{soulMark:guard}}),turns:()=>[0,'pass']});
  ok(r3.opp.statStages.spatk===-3,`${side} 反轉對手能力提升（${r3.opp.statStages.spatk}）`);
  ok(h.statuses(r3.opp).includes('遲鈍'),`${side} 反轉成功令對手遲鈍：${h.statuses(r3.opp)}`);
  // 災·終焉黎明：自身處於能力下降時攻擊傷害提升；在場雙方能力下降逐項吸取
  const fin=h.find('5056','災·終焉黎明');
  const [r4]=await h.play(side,{self:pd([fin]),opp:h.unit('t',50000,[h.wait()]),turns:()=>[0,'pass']});
  ok(r4.opp.currentHp<50000-3000,`${side} 終焉黎明造成傷害（${50000-r4.opp.currentHp}）`);
  // 能力下降時選擇使用技能不受PP限制
  const zero={...h.find('5056','斷魂逆影'),pp:0};
  const [r5]=await h.play(side,{self:pd([zero],{statStages:{atk:-1}}),opp:h.unit('t',20000,[h.wait()]),turns:()=>[0,'pass']});
  ok(r5.logs.some((l:string)=>l.includes('斷魂逆影')),`${side} 能力下降時 PP 0 仍可使用`);
  // 魔盒反噬：護盾被打破 → 附加500固定傷害
  const box=h.find('5056','魔盒反噬');
  const hit=h.kitSkill('打盾',[{op:'dmg',p:{type:'技能',flat:600,elem:'普通'}}],{category:'特殊',power:0});
  const r6=await h.play(side,{self:pd([box,h.wait()]),opp:h.unit('t',20000,[hit,h.wait()],{speed:50}),turns:(_e,t)=>t===1?[0,1]:[1,0]},2);
  ok(r6[1].logs.some((l:string)=>l.includes('500'))&&r6[1].opp.currentHp<r6[0].opp.currentHp,`${side} 護盾消失時附加固定傷害（${r6[0].opp.currentHp}→${r6[1].opp.currentHp}）`);
  // 災厄沉淵：3回合內在場雙方能力下降無法被解除（對照：未使用時會被解除）
  const abyss=h.find('5056','災厄沉淵');
  const clr=h.kitSkill('解除下降',[{op:'stat_clear',p:{side:'opp',kind:'down'}}]);
  const [g1]=await h.play(side,{self:pd([abyss]),opp:h.unit('t',20000,[clr],{speed:50}),turns:()=>[0,0]});
  const [g0]=await h.play(side,{self:pd([h.wait()]),opp:h.unit('t',20000,[clr],{speed:50}),turns:()=>['pass',0]});
  ok(Object.values(g1.self.statStages).some((v:any)=>v<0)&&!Object.values(g0.self.statStages).some((v:any)=>v<0),`${side} 災厄沉淵保護能力下降不被解除（${JSON.stringify(g1.self.statStages)}／對照 ${JSON.stringify(g0.self.statStages)}）`);
  // 災臨長夜：對手異常回合數無法自然下降、回合結束100真實傷害
  const night=h.find('5056','災臨長夜');
  const r7=await h.play(side,{self:pd([night,h.wait()]),opp:h.unit('t',20000,[h.wait()]),turns:(_e,t)=>t===1?[0,'pass']:[1,'pass']},2);
  const st0=(await h.server.ssrLoadModule('/src/utils/battleHelpers.ts')).getStatuses;
  const d0=st0(r7[0].opp),d1=st0(r7[1].opp);
  ok(Object.keys(d0).length>0&&Object.entries(d0).every(([k,v])=>d1[k]===v),`${side} 異常回合數不下降（${JSON.stringify(d0)}→${JSON.stringify(d1)}）`);
  ok(r7[1].logs.some((l:string)=>/100/.test(l)&&/真實/.test(l))||r7[1].opp.currentHp<r7[0].opp.currentHp,`${side} 回合結束受到真實傷害`);
 }
 const {ownStageView}=await h.server.ssrLoadModule('/src/battle/stageViewRules.ts');
 ok(ownStageView({stageViewRules:{selfDownAsUpMult:2},statStages:{}},-1)===2&&ownStageView({stageViewRules:{selfDownAsUpMult:2}},-4)===6&&ownStageView({},-1)===-1,'能力下降視為2倍提升（上限+6）');
 // 最優屬性：只在技能自身系別組成中取（不取全部屬性）；己方造成取最高、己方受到取最低。
 const {bestTypeMultiplier}=await h.server.ssrLoadModule('/src/battle/skillTypeOverride.ts');
 const {getTypeMatchup}=await h.server.ssrLoadModule('/src/utils/statCalculator.ts');
 const rate=(t:string)=>getTypeMatchup(t,'草');
 ok(bestTypeMultiplier(['火','水'],rate,'max')===Math.max(rate('火'),rate('水'))&&bestTypeMultiplier(['火','水'],rate,'min')===Math.min(rate('火'),rate('水'))&&bestTypeMultiplier([],rate)===undefined,'最優屬性候選只限技能系別組成');
 console.log(`✓ 起始災厄.潘朵拉 ${checks} 項`);
}finally{await h.close();}
