import assert from 'node:assert/strict';
import {createHarness} from './helpers/migrationHarness';
const h=await createHarness();let engine:any;
const {registerExtraElfKit,CTHYAAT_SELF_KIT}=await h.server.ssrLoadModule('/src/blocks/ops/brinkk.ts');
try{
 const {createBattleEngine}=await h.server.ssrLoadModule('/src/engine/battleEngine.ts');
 const {DEFAULT_ELVES}=await h.server.ssrLoadModule('/src/data/defaultElves.ts');
 const {normalizeElfStats}=await h.server.ssrLoadModule('/src/utils/elfStats.ts');
 // 僅驗收死亡換人後的異常扣減：逐節點汲取會讓Y被漸凍的比例傷害擊倒，干擾時點斷言。
 // 完整克塔亞特另由生命週期專項驗證，不為此測試改動正式Kit。
 registerExtraElfKit('克塔亞特',CTHYAAT_SELF_KIT.filter((e:any)=>e.node==='ally_entered'));
 const wait=h.wait();
 // 固定傷害上限 1e6（sequenceContract 數值合約）；X 體力 1e6，一次擊倒即可，超出會被判為無效圖紙。
 const kill=h.kitSkill('必殺',[{op:'dmg',p:{type:'真實',flat:1000000}}]);
 const bk=normalizeElfStats(structuredClone(DEFAULT_ELVES.find((e:any)=>e.name==='混濁海妖.布林克克')));bk.battleId='BK';
 const a=h.unit('A',9e9,[wait,kill],{speed:200});
 const enemy=[h.unit('X',1e6,[wait]),h.unit('Y',9e9,[wait],{speed:50}),h.unit('Z',9e9,[wait],{speed:40})];
 engine=createBattleEngine({initialP1Team:[a,bk],initialP2Team:enemy,p1StarterId:'A',p2StarterId:'X',battleMode:'PVP',preparedTeams:true,isFast:()=>true});
 engine.mount();engine.start();await engine.idle();
 const fx=(name:string)=>(engine.getState().p2Team.find((e:any)=>e.name===name).effects||[]).map((e:any)=>e.id+e.duration).join(',');
 const turn=async(index:number)=>{const s=engine.getState();engine.onSkillSelect('p1',s.p1.skills[index]);engine.onSkillSelect('p2',s.p2.skills[0]);await engine.idle();
  const after=engine.getState();if(after.phase.startsWith('forced')){const idx=after.p2Team.findIndex((e:any,i:number)=>i!==after.p2ActiveIndex&&!e.isExtra&&e.currentHp>0);engine.onSwitchElf('p2',idx);await engine.idle();}};
 assert.equal(fx('X'),'漸凍1');
 await turn(1);assert.equal(engine.getState().p2.name,'Y');assert.equal(fx('Y'),'漸凍1','死切附加1回合，不在下回合開始補扣');
 await turn(0);assert.equal(fx('Y'),'冰封3','下一個回合結束才衍化冰封3');
 const logs=engine.getState().logs.map((l:any)=>l.text);
 const conversion=logs.findIndex((t:string)=>/漸凍】衍生轉化為【冰封/.test(t));
 const lastUse=logs.map((t:string,i:number)=>/使用了【等待】/.test(t)?i:-1).filter((i:number)=>i>=0).pop();
 assert.ok(conversion>lastUse,'轉化發生在本回合雙方出手之後');
 await turn(0);assert.equal(fx('Y'),'冰封2','新衍化冰封從後續回合開始扣減');
 console.log('死亡換人：正式無介面引擎驗證漸凍於下一個回合結束轉化，冰封後續扣減通過');
}finally{engine?.unmount();registerExtraElfKit('克塔亞特',CTHYAAT_SELF_KIT);await h.close();}
