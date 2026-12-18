import assert from 'node:assert/strict';
import React,{act} from 'react';
import {JSDOM} from 'jsdom';
import {ElfTraitCards} from '../src/components/ElfTraitCards';
const dom=new JSDOM('<div id="root"></div>',{url:'http://localhost'});
Object.assign(globalThis,{window:dom.window,document:dom.window.document,HTMLElement:dom.window.HTMLElement,Element:dom.window.Element,IS_REACT_ACT_ENVIRONMENT:true});
const {createRoot}=await import('react-dom/client');const root=createRoot(document.getElementById('root')!);
const elf:any={id:'5058',name:'幻世·海瑟薇',groupIds:['alien'],soulMark:{name:'薇',badgeChar:'薇',description:'完整魂印'},trait:{name:'亂舞',description:'完整通用特性'},alienTraits:{alienTrait:{name:'重傷',description:'完整通用特質'},gen2Trait:{name:'無我 / 戰士',description:'完整二代特質'},exclusiveTrait:{name:'無序星魂使徒',description:'完整專屬特質'}}};
try{
 await act(async()=>root.render(<ElfTraitCards elf={elf}/>));
 assert.equal(document.querySelectorAll('[data-trait-category]').length,5);
 assert.ok(document.querySelector('[data-trait-category="exclusive_ability"] summary')?.textContent?.endsWith('薇'));
 for(const text of ['亂舞','重傷','無我 / 戰士','無序星魂使徒'])assert.ok(document.body.textContent?.includes(text));
 // 分類說明必須把「判定用的資料欄位」攤出來，避免只靠「特性／特質」兩個字猜。
 const fields=[...document.querySelectorAll('[data-trait-source-field]')].map(e=>e.textContent);
 assert.deepEqual(fields,['soulMark','trait、alienTraits.generalTrait','alienTraits.alienTrait','alienTraits.exclusiveTrait、alienTraits.exclusiveTraits[]','alienTraits.gen2Trait'],'五類各自標出資料欄位');
 assert.equal(document.querySelectorAll('[data-trait-guide]').length,5,'說明卡五張');
 assert.ok(document.querySelector('[data-trait-mnemonic]')?.textContent?.includes('只有魂印'),'有一句話記法');
 const notes=[...document.querySelectorAll('[data-trait-source-note]')].map(e=>e.textContent).join(' ');
 assert.ok(notes.includes('generalTrait 是歷史欄位名'),'標明 generalTrait 實為通用特性');
 assert.ok(notes.includes('alienTrait 才是異能通用特質'),'標明 alienTrait 才是通用特質');
 const click=async(prefix:string)=>{const b=[...document.querySelectorAll<HTMLButtonElement>('button')].find(e=>e.textContent?.startsWith(prefix));assert.ok(b,prefix);await act(async()=>b.click());};
 await click('通用特性（');assert.equal(document.querySelectorAll('[data-trait-category]').length,1);assert.equal(document.querySelector('[data-trait-category]')?.getAttribute('data-trait-category'),'general_ability');assert.ok(document.body.textContent?.includes('亂舞'));assert.ok(!document.body.textContent?.includes('完整專屬特質'));
 await click('專屬特質（');assert.ok(document.querySelector('[data-trait-category="exclusive_trait"]')?.textContent?.includes('無序星魂使徒'));
 await click('二代特質（');assert.ok(document.querySelector('[data-trait-category="gen2_trait"]')?.textContent?.includes('無我 / 戰士'));
 await click('全部（');assert.equal(document.querySelectorAll('[data-trait-category]').length,5);
 console.log('五類彩色標籤與實際篩選、薇單字、全部特質完整名稱與描述、資料欄位對照通過');
}finally{await act(async()=>root.unmount());dom.window.close();}
