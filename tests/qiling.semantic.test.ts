import assert from 'node:assert/strict';
import {createHarness} from './helpers/migrationHarness';
/** 啟靈元神（5060）：P1／P2 雙側驗證魂印與技能主要效果（2026-12-05）。 */
const h=await createHarness();
let checks=0;
const ok=(cond:any,msg:string)=>{assert.ok(cond,msg);checks++;};
try{
 const {DEFAULT_ELVES}=await h.server.ssrLoadModule('/src/data/defaultElvesLoaded.ts');
 const {availableElfSkins}=await h.server.ssrLoadModule('/src/data/elfSkins.ts');
 const e=DEFAULT_ELVES.find((x:any)=>x.id==='5060');ok(e,'有啟靈元神');
 ok(e.type==='神靈'&&Object.values(e.baseStats).reduce((a:number,b:any)=>a+b,0)===810,'神靈系、種族值 810');
 ok(e.baseStats.spatk===160&&e.baseStats.hp===180&&e.baseStats.speed===140,'特攻160 體力180 速度140');
 ok(e.gender==='雌性'&&e.height===180&&e.weight===55,'身高體重');
 ok(availableElfSkins(e).map((s:any)=>s.name).join('、')==='夏日风情·启灵元神、冬雪感召·启灵元神','只有兩款指定皮膚，沒有原皮');
 ok(e.skills.map((s:any)=>s.name).join('、')==='滌罪、神之束縛、神話歸來、真神信仰、神遊·眾生歸渺','五個技能');
 ok(e.skills[0].priority===4&&e.skills[3].priority===1&&e.skills[4].isFifthSkill&&e.skills[4].power===160,'先制與第五技能');
 const qi=(skills:any[],o:any={})=>h.unit('q',o.hp??5000,skills,{maxHp:o.maxHp??5000,speed:o.speed??300,type:'神靈',extra:{id:'5060',name:'啟靈元神',gender:'雌性',soulMark:e.soulMark,...(o.extra||{})}});
 for(const side of ['p1','p2'] as const){
  // 神殤：神秘結界是「自身位於出戰背包內時」的效果（team_round_start 僅場下持有者派發），
  // 故元神必須放 selfBench；2026-12-11 修正：先前放在 self 導致 teamRound=false、條目不執行。
  const bench=[1,2,3,4,5].map(i=>h.unit('b'+i,3000,[h.wait()]));
  const r1=await h.play(side,{self:h.unit('ally',5000,[h.wait()]),selfBench:[qi([h.wait()])],opp:h.unit('t',30000,[h.wait()]),oppBench:bench,turns:()=>['pass','pass']});
  const other=side==='p1'?'p2':'p1';
  // 2026-12-11：放逐是暫時性，回合末由 clear_roster_banish 解除，故不讀取已清除的
  // banishedElves（與 sourceMarkBanish.headless 一致），改由「被放逐者身上的神印 mark」驗證。
  const marks=r1[0].state[`${other}Marks`].filter((m:any)=>m.id==='qiling_divine_seal');
  ok(marks.length>=1&&marks.length<=4,`${side} 神秘結界放逐並附神印給 ${marks.length} 隻場下精靈`);
  const activeMark=marks.find((m:any)=>m.ownerBattleId===r1[0].opp?.battleId||m.ownerBattleId===r1[0].state[other].battleId);
  ok(!!activeMark,`${side} 對方在場精靈本次在場不足 2 回合 → 神印`);
  // 放逐期間不能主動換上：以正式 actionRestrictions 讀取（回合末解除後此限制自然消失）。
  const {switchTargetRestriction}=await h.server.ssrLoadModule('/src/battle/actionRestrictions.ts');
  const banishedId=marks[0]?.ownerBattleId;
  const banishedElf=r1[0].state[`${other}Team`].find((x:any)=>x.battleId===banishedId);
  ok(banishedElf&&!switchTargetRestriction(r1[0].state,other,banishedElf),`${side} 回合末解除後被放逐精靈可再次換上`);
  // 神印：持有者在場時回合結束被汲取體力與 PP
  const pp0=20;
  const r2=await h.play(side,{self:qi([h.wait()],{hp:2000}),opp:h.unit('t',30000,[{...h.wait(),pp:pp0,maxPp:pp0}]),turns:()=>['pass','pass']},2);
  ok(r2[1].opp.currentHp<30000,`${side} 神印汲取對手體力（${r2[1].opp.currentHp}）`);
  ok(r2[1].opp.skills[0].pp<pp0,`${side} 神印吸取 PP（${r2[1].opp.skills[0].pp}）`);
  // 神啟：免疫異常；非真實傷害減半 (1+n) 次
  const burn=h.kitSkill('燒',[{op:'status',p:{side:'opp',status:'燒傷',chance:100}}]);
  const [r3]=await h.play(side,{self:qi([h.wait()]),opp:h.unit('t',30000,[burn],{speed:50}),turns:()=>['pass',0]});
  ok(!h.statuses(r3.self).includes('燒傷'),`${side} 神啟免疫異常：${h.statuses(r3.self)}`);
  const hit=h.kitSkill('打',[{op:'dmg',p:{type:'固定',flat:1000}}],{category:'特殊',power:0});
  const [r4]=await h.play(side,{self:qi([h.wait()]),opp:h.unit('t',30000,[hit],{speed:50}),turns:()=>['pass',0]});
  // 神照護盾、護罩各 3000 先吸收；n＝對手在場持有神印 1 層 → 1000×½² ＝ 250
  const taken=3000-(Number(r4.self.shield)||0)+3000-(Number(r4.self.barrier)||0)+(5000-r4.self.currentHp);
  ok(taken>0&&taken<=250,`${side} 非真實傷害減半 1+n 次（1000→${taken}）`);
  // 神照：登場時護盾與護罩（自身）
  const [r5]=await h.play(side,{self:qi([h.wait()]),opp:h.unit('t',30000,[h.wait()]),turns:()=>['pass','pass']});
  ok((Number(r5.self.shield)||0)>0||(Number(r5.self.barrier)||0)>0,`${side} 神照登場護盾／護罩（${r5.self.shield}／${r5.self.barrier}）`);
  // 神諭：在背包時，己方不在場精靈 ≤½ → 60%
  const ally=h.unit('ally',4000,[h.wait()]);
  const holder=h.unit('host',8000,[h.wait()]);
  const r6=await h.play(side,{self:holder,opp:h.unit('t',30000,[h.wait()]),selfBench:[qi([h.wait()]),{...h.unit('low',3000,[h.wait()]),currentHp:1000}],turns:()=>['pass','pass']});
  const low=r6[0].state[`${side}Team`].find((x:any)=>x.battleId==='low');
  ok(low.currentHp===1800,`${side} 神諭重置不在場精靈體力至 60%（${low.currentHp}）`);
  // 滌罪：消除回合類效果成功 → 對手隨機 2 技能 PP 歸零；對手 PP 消耗 ×20
  const di=h.find('5060','滌罪');
  const [r7]=await h.play(side,{self:qi([di]),opp:h.unit('t',90000,[h.turnEffectSkill(),{...h.wait(),name:'二',pp:10,maxPp:10},{...h.wait(),name:'三',pp:10,maxPp:10}],{speed:50}),turns:()=>[0,0]});
  ok(r7.opp.currentHp<90000,`${side} 滌罪造成傷害（${90000-r7.opp.currentHp}）`);
  ok(r7.logs.some((l:string)=>l.includes('連擊')),`${side} 滌罪連擊`);
  // 真神信仰：對手非雄性 → 疲憊
  const zs=h.find('5060','真神信仰');
  const [r8]=await h.play(side,{self:qi([zs]),opp:h.unit('t',90000,[h.wait()],{speed:50,extra:{gender:'雌性'}}),turns:()=>[0,'pass']});
  ok(h.statuses(r8.opp).includes('疲憊'),`${side} 真神信仰：對手非雄性 → 疲憊（${h.statuses(r8.opp)}）`);
 }
 console.log(`啟靈元神：${checks} 項通過（P1／P2）`);
}finally{await h.close();}
process.exit(0);
