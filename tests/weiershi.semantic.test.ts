import assert from 'node:assert/strict';
import {createHarness} from './helpers/migrationHarness';
/** 薇爾詩（5061）：P1／P2 雙側驗證魂印位置規則、黃金萬象、孤立標記與技能主要效果（2026-12-05）。 */
const h=await createHarness();
let checks=0;
const ok=(cond:any,msg:string)=>{assert.ok(cond,msg);checks++;};
try{
 const {DEFAULT_ELVES}=await h.server.ssrLoadModule('/src/data/defaultElvesLoaded.ts');
 const {availableElfSkins}=await h.server.ssrLoadModule('/src/data/elfSkins.ts');
 const {isolationBlocks}=await h.server.ssrLoadModule('/src/battle/isolation.ts');
 const e=DEFAULT_ELVES.find((x:any)=>x.id==='5061');ok(e,'有薇爾詩');
 ok(e.type==='輪迴'&&Object.values(e.baseStats).reduce((a:number,b:any)=>a+b,0)===810,'輪迴系、種族值 810');
 ok(e.baseStats.spatk===155&&e.baseStats.hp===191&&e.baseStats.speed===140&&e.baseStats.atk===70,'種族值逐項');
 ok(e.gender==='雌性'&&e.height===170&&e.weight===47,'身高體重');
 ok(availableElfSkins(e).map((s:any)=>s.name).join('、')==='薇爾詩、於生命中得見·薇爾詩','兩款外觀');
 ok(e.skills.map((s:any)=>s.name).join('、')==='沙海萌芽、白皚紛爭、樂園初誕、自由榮光、向未來祈願','五個技能');
 ok(e.skillPool.some((s:any)=>s.name==='天輝聖印'&&s.power===140&&s.type==='聖靈'),'備選技能天輝聖印');
 ok(e.skills[0].priority===3&&e.skills[4].isFifthSkill&&e.skills[4].power===160&&e.skills[4].type==='輪迴','先制與第五技能');
 ok(!String(e.soulMark.description).includes('B型'),'孤立標記B型不寫進描述');
 const wei=(skills:any[],o:any={})=>h.unit('w',o.hp??5000,skills,{maxHp:o.maxHp??5000,speed:o.speed??300,type:'輪迴',extra:{id:'5061',name:'薇爾詩',gender:'雌性',soulMark:e.soulMark,...(o.extra||{})}});
 const bench=(n:number,hp=3000)=>Array.from({length:n},(_,i)=>h.unit('b'+i,hp,[h.wait()]));
 const big={...h.wait(),name:'重擊',category:'特殊',power:400,type:'普通'};
 for(const side of ['p1','p2'] as const){
  const other=side==='p1'?'p2':'p1';
  // 相鄰存活：受到技能傷害不超過 260；受擊後恢復 1/3 並附加溢出 26% 真實傷害
  const [r1]=await h.play(side,{self:wei([h.wait()],{hp:4900}),selfBench:bench(5),opp:h.unit('t',30000,[big],{speed:50,extra:{calculatedStats:{hp:30000,atk:3000,def:300,spatk:3000,spdef:300,speed:50}}}),turns:()=>['pass',0]});
  ok(r1.self.currentHp===5000,`${side} 相鄰存活：上限 260 後恢復 1/3（滿血）${r1.self.currentHp}`);
  ok(30000-r1.opp.currentHp===Math.floor((1666-(5000-(4900-260)))*.26),`${side} 260 上限後溢出 26% 真實傷害（${30000-r1.opp.currentHp}）`);
  // 相鄰死亡：上限 250；恢復 1/3 並附加等量真實傷害；本場免疫能力下降
  const dead=bench(5);dead[0]={...dead[0],currentHp:0,isDead:true};
  const drop=h.kitSkill('降',[{op:'stat',p:{chance:100,side:'opp',stats:['全屬性'],v:-1}}]);
  const [r2,r2b]=await h.play(side,{self:wei([h.wait()],{hp:3000}),selfBench:dead,opp:h.unit('t',30000,[big,drop],{speed:50,extra:{calculatedStats:{hp:30000,atk:3000,def:300,spatk:3000,spdef:300,speed:50}}}),turns:(_e:any,t:number)=>['pass',t===1?0:1]},2);
  ok(r2.opp.currentHp===30000-1666,`${side} 相鄰死亡：等量真實傷害 1666（${30000-r2.opp.currentHp}）`);
  ok(r2.self.currentHp>=3000+1666-250-1&&r2.self.currentHp<=3000+1666,`${side} 上限 250（${r2.self.currentHp}）`);
  ok(Object.values(r2b.self.statStages||{}).every((v:any)=>!(v<0)),`${side} 相鄰陣亡後本場免疫能力下降`);
  // 隔位存活：登場時雙方在場精靈免疫下 1 次異常，免疫成功則所有技能 PP 歸 1
  const burn=h.kitSkill('燒',[{op:'status',p:{side:'opp',status:'燒傷',chance:100}}],{pp:10,maxPp:10});
  const [r3]=await h.play(side,{self:wei([{...burn,name:'燒2'}]),selfBench:bench(5),opp:h.unit('t',30000,[burn,{...h.wait(),pp:8,maxPp:8}],{speed:50}),turns:()=>[0,0]});
  ok(!h.statuses(r3.self).includes('燒傷'),`${side} 薇爾詩免疫下 1 次異常`);
  ok(r3.self.skills.every((s:any)=>s.pp===2),`${side} 免疫成功：薇爾詩 PP 歸 1，末位存活於對手出手後再恢復 1（${r3.self.skills.map((s:any)=>s.pp)}）`);
  ok(!h.statuses(r3.opp).includes('燒傷')&&r3.opp.skills.every((s:any)=>s.pp<=1),`${side} 對手同樣免疫並 PP 歸 1（${r3.opp.skills.map((s:any)=>s.pp)}）`);
  // 末位死亡：本場免疫固定傷害
  const lastDead=bench(5);lastDead[4]={...lastDead[4],currentHp:0,isDead:true};
  const fixed=h.kitSkill('固',[{op:'dmg',p:{type:'固定',flat:1000}}]);
  const [r4]=await h.play(side,{self:wei([h.wait()]),selfBench:lastDead,opp:h.unit('t',30000,[fixed],{speed:50}),turns:()=>['pass',0]});
  ok(r4.self.currentHp===5000,`${side} 末位陣亡：免疫固定傷害（${r4.self.currentHp}）`);
  // 末位存活：對手使用技能後恢復所有技能 1 點 PP
  const [r5]=await h.play(side,{self:wei([{...h.wait(),pp:10,maxPp:20}]),selfBench:bench(5),opp:h.unit('t',30000,[h.wait()],{speed:50}),turns:()=>[0,0]});
  ok(r5.self.skills[0].pp>=10,`${side} 末位存活：對手出手後恢復 PP（${r5.self.skills[0].pp}）`);
  // 首位存活（自身首位）：己方損失體力 → 攻擊傷害提升 1%/點
  const atk={...h.wait(),name:'擊',category:'特殊',power:80,type:'普通'};
  const hurt=bench(5,3000).map((b:any)=>({...b,currentHp:2900}));
  const [r6]=await h.play(side,{self:wei([atk]),selfBench:hurt,opp:h.unit('t',300000,[h.wait()],{speed:50}),turns:()=>[0,'pass']});
  const [r6b]=await h.play(side,{self:wei([atk]),selfBench:bench(5),opp:h.unit('t',300000,[h.wait()],{speed:50}),turns:()=>[0,'pass']});
  ok((300000-r6.opp.currentHp)>(300000-r6b.opp.currentHp)*3,`${side} 損失 500 體力：攻擊傷害提升（${300000-r6.opp.currentHp} vs ${300000-r6b.opp.currentHp}）`);
  // 黃金萬象：首次陣亡 → 己方存活精靈附加；持有者登場消耗 → 薇爾詩於末位重生
  const kill=h.kitSkill('斬',[{op:'dmg',p:{type:'真實',flat:99999}}]);
  const gb=bench(3);
  const hist=await h.play(side,{self:wei([h.wait()],{hp:100}),selfBench:gb,opp:h.unit('t',300000,[kill,h.wait()],{speed:500}),turns:(_e:any,t:number)=>t===1?['pass',0]:t===2?[{switch:1},1]:['pass',1]},3);
  const after=hist[hist.length-1].state,team=after[`${side}Team`];
  const marks=(after[`${side}Marks`]||[]).filter((m:any)=>m.id==='weiershi_golden');
  ok(after[`${side}RegistryState`]?.teamWeiGolden?.granted,`${side} 首次陣亡附加黃金萬象`);
  const w2=team.find((x:any)=>x.name==='薇爾詩');
  ok(w2&&w2.currentHp>0&&team[team.length-1].name==='薇爾詩',`${side} 持有者登場消耗 → 薇爾詩重生於末位（hp ${w2?.currentHp}，末位 ${team[team.length-1]?.name}）`);
  ok(marks.length<gb.length,`${side} 消耗的黃金萬象被移除（剩 ${marks.length}）`);
  // 孤立標記：薇爾詩存活時，在場來源不能指定場下精靈
  const st={[`${side}Team`]:[{battleId:'w',id:'5061',name:'薇爾詩',soulMark:e.soulMark,currentHp:10,maxHp:10},{battleId:'x',currentHp:10,maxHp:10}],[side]:{battleId:'w'},[`${other}Team`]:[{battleId:'o',currentHp:10,maxHp:10},{battleId:'ob',currentHp:10,maxHp:10}],[other]:{battleId:'o'}};
  ok(isolationBlocks(st,other,{battleId:'o'},side,'x','true'),`${side} 場上不能指定場下（含真實傷害）`);
  ok(!isolationBlocks(st,other,{battleId:'o'},side,'w','nontrue'),`${side} 場上對場上不受影響`);
  ok(isolationBlocks(st,other,{battleId:'ob'},side,'w','heal'),`${side} 場下不能指定場上`);
  const markB={...st,[`${other}Team`]:st[`${other}Team`],[`${side}Team`]:[{battleId:'w',id:'1',name:'x',currentHp:10,maxHp:10},{battleId:'x',currentHp:10,maxHp:10}],[`${other}Marks`]:[{id:'iso',count:1,effects:{isolation:'B'}}]};
  ok(isolationBlocks(markB,other,{battleId:'o'},side,'x','nontrue')&&!isolationBlocks(markB,other,{battleId:'o'},side,'x','true'),`${side} B型只擋非真實傷害`);
  // 向未來祈願：未擊敗 → 對手全屬性-1
  const skills=e.skills.map((s:any)=>({...s}));
  const [r7]=await h.play(side,{self:wei([skills[4]],{extra:{calculatedStats:{hp:5000,atk:300,def:300,spatk:600,spdef:300,speed:300}}}),opp:h.unit('t',300000,[h.wait()],{speed:50}),turns:()=>[0,'pass']});
  ok(r7.opp.currentHp<300000&&Object.values(r7.opp.statStages||{}).some((v:any)=>v<0),`${side} 向未來祈願：造成傷害並令對手全屬性-1`);
  // 白皚紛爭：上回合未受攻擊 → 26% 護盾與護罩；對手下 2 回合先制-3
  const [r8]=await h.play(side,{self:wei([skills[1]]),opp:h.unit('t',30000,[h.wait()],{speed:50}),turns:()=>[0,'pass']});
  ok(r8.self.shield===1300&&r8.self.barrier===1300,`${side} 白皚紛爭：26% 護盾、護罩（${r8.self.shield}/${r8.self.barrier}）`);
 }
 console.log(`薇爾詩：${checks} 項通過`);
}finally{await h.close();}
process.exit(0);
