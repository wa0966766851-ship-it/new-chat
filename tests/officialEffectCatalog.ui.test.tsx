import assert from 'node:assert/strict';
import React,{act} from 'react';
import {JSDOM} from 'jsdom';
import {OfficialEffectCatalogView} from '../src/components/OfficialEffectCatalogPanel';
import {loadOfficialEffectCatalog} from '../src/data/officialEffectCatalog';
const dom=new JSDOM('<div id="root"></div>',{url:'http://localhost/'});
Object.assign(globalThis,{window:dom.window,document:dom.window.document,HTMLElement:dom.window.HTMLElement,
 HTMLInputElement:dom.window.HTMLInputElement,Element:dom.window.Element,IS_REACT_ACT_ENVIRONMENT:true});
const {createRoot}=await import('react-dom/client');
const root=createRoot(document.getElementById('root')!);
const rows=await loadOfficialEffectCatalog();
const button=(label:string)=>[...document.querySelectorAll('button')].find(e=>e.textContent===label)!;
try{
 await act(async()=>root.render(<OfficialEffectCatalogView rows={rows} onSelectOperation={()=>{}}/>));
 assert.equal(document.querySelectorAll('[data-effect-id]').length,36);
 const first=document.querySelector('[data-effect-id]')!.getAttribute('data-effect-id');
 await act(async()=>button('下一頁').click());
 assert.notEqual(document.querySelector('[data-effect-id]')!.getAttribute('data-effect-id'),first);
 const input=document.querySelector<HTMLInputElement>('[aria-label="搜尋官方效果"]')!;
 await act(async()=>{Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype,'value')!.set!.call(input,'８８１');input.dispatchEvent(new dom.window.Event('input',{bubbles:true}));});
 assert.equal(document.querySelectorAll('[data-effect-id]').length,1);
 const row=document.querySelector<HTMLButtonElement>('[data-effect-id="881"]');assert.ok(row,'query searches other pages');
 await act(async()=>row.click());assert.ok(document.body.textContent!.includes('複製技能屬性積木'));
 const select=document.querySelector<HTMLSelectElement>('[aria-label="實裝分類"]')!;
 await act(async()=>{select.value='待歸類';select.dispatchEvent(new dom.window.Event('change',{bubbles:true}));});
 assert.equal(document.querySelectorAll('[data-effect-id]').length,0);
 assert.ok(document.body.textContent!.includes('查無符合效果'));
 console.log('官方效果UI：36筆掛載、跨頁搜尋、屬性積木詳情、篩選與空結果通過');
}finally{await act(async()=>root.unmount());dom.window.close();}
