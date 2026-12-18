import {createHiddenElfHarness} from './helpers/hiddenElfScreen';
const h=await createHiddenElfHarness();
const {assert,act,document}=h;
await h.check('異常詳情在打開精靈詳情後才掛載，仍可切換分頁',async()=>{
 await h.html('PVE',false,false,'p1_select',false,true);
 assert.equal(document.querySelector('[data-testid="status-badge-panel"]'),null);
 const detail=[...document.querySelectorAll<HTMLButtonElement>('button')].find(b=>b.title.startsWith(h.A.name));
 assert.ok(detail,'可打開精靈詳情');
 await act(async()=>detail.click());
 const findBattle=()=>[...document.querySelectorAll<HTMLButtonElement>('button')].find(b=>b.textContent==='戰鬥狀態');
 for(let i=0;i<500&&!findBattle();i++)await act(async()=>{await new Promise(resolve=>setTimeout(resolve,20));});
 assert.ok(findBattle(),'在場精靈具有戰鬥狀態詳情');await act(async()=>findBattle()!.click());
 const tab=document.querySelector<HTMLButtonElement>('[data-battle-detail-tab="STATUSES"]');
 assert.ok(tab,'詳情內的異常分頁仍可選取');await act(async()=>tab.click());
 const shown=()=>document.querySelector('[data-testid="status-badge-panel"]')||document.body.textContent?.includes('無異常狀態');
 for(let i=0;i<500&&!shown();i++)
  await act(async()=>{await new Promise(resolve=>setTimeout(resolve,20));});
 assert.ok(shown(),'延後模組完成渲染，包含正常的空狀態提示');
 assert.ok(document.body.textContent?.includes('異常狀態與免疫'));
});
await h.finish('戰鬥異常詳情延後載入');
