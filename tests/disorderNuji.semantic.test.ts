import assert from 'node:assert/strict';
import {createHarness} from './helpers/migrationHarness';
/** 無序·怒殛（5057）：P1／P2 雙側驗證主要效果（2026-11-30）。 */
const h=await createHarness();
let checks=0;
const ok=(cond:any,msg:string)=>{assert.ok(cond,msg);checks++;};
try{
 const {DEFAULT_ELVES}=await h.server.ssrLoadModule('/src/data/defaultElvesLoaded.ts');
 const {kitEntryIssue}=await h.server.ssrLoadModule('/src/effects/effectConnection.ts');
 const e=DEFAULT_ELVES.find((x:any)=>x.id==='5057');ok(e,'有無序·怒殛');
 const defs=[e.soulMark,e.alienTraits.gen2Trait,...e.alienTraits.exclusiveTraits,...e.skillPool];
 for(const d of defs)for(const k of d.kit)assert.equal(kitEntryIssue(k),null,d.name+': '+k.customText);
 ok(e.skills.every((s:any)=>!/威力|PP值：|命中率/.test(s.description)),'描述不含外框數值');
 const extra={name:e.name,soulMark:e.soulMark,alienTraits:e.alienTraits,type:'地面'};
 for(const side of ['p1','p2'] as const){
  const nj=(skills:any[],o:any={})=>h.unit('5057',o.hp??3000,skills,{maxHp:o.maxHp??3000,speed:o.speed??150,statStages:o.statStages,extra});
  // 隔離回合開始條款，避免能力變化追加護盾混淆「觸發前」快照。
  for(const type of ['普通','飛行'])for(const slot of ['selfShield','selfBarrier','oppShield','oppBarrier','all']){
   const soul={...e.soulMark,kit:structuredClone(e.soulMark.kit.filter((k:any)=>[0,1,4].includes(k.order)))};
   const selfProtection={shield:slot==='all'||slot==='selfShield'?1000:0,barrier:slot==='all'||slot==='selfBarrier'?2000:0};
   const oppProtection={shield:slot==='all'||slot==='oppShield'?3000:0,barrier:slot==='all'||slot==='oppBarrier'?4000:0};
   const total=selfProtection.shield+selfProtection.barrier+oppProtection.shield+oppProtection.barrier;
   const attack={...h.wait(),name:'地面保底驗證',category:'物理',type:'地面',power:30};
   const [v]=await h.play(side,{self:h.unit('floor',100000,[attack],{extra:{type:'地面',soulMark:soul,...selfProtection}}),opp:h.unit('target',100000,[h.wait()],{extra:{type,...oppProtection}}),turns:()=>[0,'pass']});
   ok(v.state[side+'RegistryState'].njProtectionFloor===total,`${side}/${type}/${slot} 保存觸發前總和`);
   ok(Object.values(v.self.statStages).filter(x=>x===3).length===6,`${side}/${type}/${slot} 改為全屬性+3`);
   ok(100000-v.opp.currentHp===total,`${side}/${type}/${slot} 保底傷害不被克制倍率0歸零：${100000-v.opp.currentHp}/${total}`);
  }
  // 回合開始：隨機自身3項+3、對手3項-3；能力變化觸發恢復／護罩與百分比傷害／護盾
  const [r1]=await h.play(side,{self:nj([h.wait()],{hp:1500}),opp:h.unit('t',20000,[h.wait()]),turns:()=>['pass','pass']});
  const ups=Object.values(r1.self.statStages).filter((v:any)=>v>0).length,downs=Object.values(r1.opp.statStages).filter((v:any)=>v<0).length;
  ok(ups===3&&downs===3,`${side} 隨機3項+3／對手3項-3（${JSON.stringify(r1.self.statStages)} / ${JSON.stringify(r1.opp.statStages)}）`);
  ok(r1.self.currentHp>1500,`${side} 自身能力變化恢復體力（${r1.self.currentHp}）`);
  // 對手的護罩會吸收之後「對手能力變化」造成的百分比傷害，所以對手護罩可能已被打掉。
  ok((r1.self.barrier||0)>0,`${side} 自身護罩（${r1.self.barrier}/${r1.opp.barrier}）`);
  ok((r1.self.shield||0)>0&&(r1.opp.shield||0)>0,`${side} 對手能力變化：雙方護盾（${r1.self.shield}/${r1.opp.shield}）`);
  ok(r1.logs.some((l:string)=>/吸取對手所有技能各1點PP/.test(l)),`${side} 每次觸發吸取PP`);
  // 殛.天崩地裂
  const fin=h.find('5057','殛.天崩地裂');
  const [r2]=await h.play(side,{self:nj([fin]),opp:h.unit('t',50000,[h.wait()],{speed:50}),turns:()=>[0,'pass']});
  ok(r2.opp.currentHp<50000,`${side} 殛.天崩地裂造成傷害（${50000-r2.opp.currentHp}）`);
  // 萬物歸元：雙方PP等同此技能PP（含當回合不消耗→1）
  const all=h.find('5057','萬物歸元');
  const [r3]=await h.play(side,{self:nj([all,{...h.wait(),pp:20,maxPp:20}]),opp:h.unit('t',50000,[{...h.wait(),pp:30,maxPp:30}],{speed:50}),turns:()=>[0,'pass']});
  // 平均能力等級本身也是能力變化，會再觸發一次PP吸取（對手1→0、自身同位置恢復但上限1）。
  ok(r3.self.skills[0].pp===1&&r3.self.skills[1].pp===1&&r3.opp.skills[0].pp<=1,`${side} 雙方PP等同此技能（${r3.self.skills.map((s:any)=>s.pp)} / ${r3.opp.skills.map((s:any)=>s.pp)}）`);
  // 狂野重擊連擊與吸取
  const wild=h.find('5057','狂野重擊');
  const [r4]=await h.play(side,{self:nj([wild]),opp:h.unit('t',50000,[h.wait()],{speed:50}),turns:()=>[0,'pass']});
  ok(r4.logs.some((l:string)=>l.includes('連擊次數+')),`${side} 狂野重擊增加連擊`);
  // 無序星魂使徒：擊敗異能精靈後令其消逝
  const [r5]=await h.play(side,{self:nj([fin]),opp:h.unit('alien',300,[h.wait()],{speed:50,extra:{isAlienElf:true}}),oppBench:[h.unit('next',5000,[h.wait()])],turns:()=>[0,'pass']});
  const fallen=r5.state[side==='p1'?'p2Team':'p1Team'].find((x:any)=>x.id==='alien');
  ok(fallen?.isVanished,`${side} 擊敗異能精靈後消逝`);
  // 瘋狂：己方受到非衍化、非附屬異常 → 回合結束衍化為狂暴
  const para=h.kitSkill('麻痺',[{op:'status',p:{side:'opp',status:'麻痺',chance:100}}]);
  const r6=await h.play(side,{self:nj([h.wait()]),opp:h.unit('t',20000,[para],{speed:300}),turns:()=>['pass',0]});
  ok(h.statuses(r6[0].self).includes('狂暴'),`${side} 麻痺於回合結束衍化為狂暴：${h.statuses(r6[0].self)}`);
  // 瘋狂：持有者在背包內，在場隊友受到異常同樣衍化；雙方狂暴回合數不減少
  const bench=()=>h.unit('5057',3000,[h.wait()],{extra});
  const [r7]=await h.play(side,{self:h.unit('front',20000,[h.wait()]),selfBench:[bench()],opp:h.unit('t',20000,[para],{speed:300}),turns:()=>['pass',0]});
  ok(h.statuses(r7.self).includes('狂暴')&&!h.statuses(r7.self).includes('麻痺'),`${side} 背包持有者：隊友麻痺衍化為狂暴：${h.statuses(r7.self)}`);
  const rage=h.kitSkill('狂暴術',[{op:'status',p:{side:'opp',status:'狂暴',chance:100,turns:3}}]);
  const r8=await h.play(side,{self:h.unit('front',20000,[h.wait()]),selfBench:[bench()],opp:h.unit('t',20000,[rage,h.wait()],{speed:300}),turns:(_e,t)=>t===1?['pass',0]:['pass',1]},3);
  const {getStatuses}=await h.server.ssrLoadModule('/src/utils/battleHelpers.ts');
  ok(r8.every((x:any)=>getStatuses(x.self)['狂暴']===3),`${side} 背包持有者：狂暴回合數不減少（${r8.map((x:any)=>getStatuses(x.self)['狂暴']).join('→')}）`);
 }
 console.log(`✓ 無序·怒殛 ${checks} 項`);
}finally{await h.close();}
