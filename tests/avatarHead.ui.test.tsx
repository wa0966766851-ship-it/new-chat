import assert from 'node:assert/strict';
import React,{act} from 'react';
import {JSDOM} from 'jsdom';
import {ElfAvatar} from '../src/components/SeerImages';
import {loadSeerIndex} from '../src/battle/seerAssets';
const dom=new JSDOM('<div id="root"></div>',{url:'http://localhost/'});
Object.assign(globalThis,{window:dom.window,document:dom.window.document,localStorage:dom.window.localStorage,IS_REACT_ACT_ENVIRONMENT:true});
const {createRoot}=await import('react-dom/client');const root=createRoot(document.getElementById('root')!);
await loadSeerIndex();
const elf:any={id:'test',seerId:70,name:'雷伊',path:'/seer/body/70.png',skills:[]};
const render=async(value:any,kind:'head'|'body'='head',side?:'p1'|'p2')=>{await act(async()=>root.render(<ElfAvatar elf={value} kind={kind} battleSide={side}/>));return document.querySelector('img')!;};
try{
 for(const side of ['p1','p2'] as const){const img=await render(elf,'head',side);assert.equal(img.getAttribute('src'),'/seer/head/70.png');assert.equal(img.style.transform,'','head never mirrors');}
 assert.equal((await render(elf,'body')).getAttribute('src'),elf.path,'body art remains unchanged');
 assert.equal((await render({...elf,path:'/elf-art/custom_head.png'})).getAttribute('src'),'/elf-art/custom_head.png','explicit custom portrait preserved');
 const illusion={...elf,name:'其他持有者',illusion:{target:elf}};
 assert.equal((await render(illusion)).getAttribute('src'),'/seer/head/70.png');
 let img=await render(elf);await act(async()=>img.dispatchEvent(new dom.window.Event('error')));
 img=document.querySelector('img')!;assert.ok(img);assert.ok(!img.getAttribute('src')?.includes('/body/'),'missing head cannot fall back to full body');
 console.log('Avatar head: body path excluded, explicit portrait and illusion preserved, P1/P2 heads unmirrored, missing-head fallback stays a portrait');
}finally{await act(async()=>root.unmount());dom.window.close();}
