import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {JSDOM} from 'jsdom';
import {HATHAWAY_SEED} from '../src/data/hathaway';
import {ElfAvatar} from '../src/components/SeerImages';
import {EffectDescription} from '../src/components/EffectDescription';
import {StatusBadgePanel} from '../src/components/StatusBadgePanel';
import {availableElfSkins,selectedElfSkin} from '../src/data/elfSkins';
import {loadSeerIndex,resolveSpriteFacing} from '../src/battle/seerAssets';
import {startIllusion,endIllusion} from '../src/battle/illusion';
import {readFileSync} from 'node:fs';
await loadSeerIndex();
const elf={...structuredClone(HATHAWAY_SEED),currentHp:1000,maxHp:1000,calculatedStats:{hp:1000,atk:300,def:300,spatk:400,spdef:300,speed:300}} as any;
let checks=0;
for(const skin of availableElfSkins(elf).filter(s=>s.id.startsWith('hathaway-'))){
 const saved=JSON.parse(JSON.stringify({...elf,skinId:skin.id}));
 assert.equal(selectedElfSkin(saved)?.body,skin.body);checks++;
 assert.deepEqual(saved.skills,elf.skills);assert.deepEqual(saved.soulMark,elf.soulMark);assert.equal(saved.name,elf.name);
 assert.equal(resolveSpriteFacing(elf.name,false,skin.body),'left');
 const id=skin.body.match(/\/(\d+)\.png$/)![1];
 for(const kind of ['body','head'])assert.equal(readFileSync(`public/seer/${kind}/${id}.png`).subarray(0,8).toString('hex'),'89504e470d0a1a0a');
 for(const side of ['p1','p2'] as const){
  const dom=new JSDOM(renderToStaticMarkup(<ElfAvatar elf={saved} kind="body" battleSide={side}/>));
  const img=dom.window.document.querySelector('img')!;
  assert.equal(img.getAttribute('src'),skin.body);
  assert.equal(img.style.transform,side==='p1'?'scaleX(-1)':'');
  const head=new JSDOM(renderToStaticMarkup(<ElfAvatar elf={saved} kind="head" battleSide={side}/>)).window.document.querySelector('img')!;
  assert.equal(head.style.transform,'');checks++;
  const owner:any={...structuredClone(elf),id:'original',battleId:'original',name:'原精靈',skinId:undefined,path:'/custom/owner.png'};
  const ctx:any={actor:side,get self(){return owner;},updateElf:(_side:string,patch:any)=>Object.assign(owner,patch),addLog:()=>{}};
  assert.equal(startIllusion(ctx,saved,'外觀測試'),true);
  const copied=new JSDOM(renderToStaticMarkup(<ElfAvatar elf={owner} kind="body" battleSide={side}/>)).window.document;
  assert.equal(copied.querySelector('img')?.getAttribute('src'),skin.body);
  assert.equal(copied.querySelectorAll('[style*="scaleX"]').length,side==='p1'?1:0);
  assert.equal(endIllusion(ctx),true);
  assert.equal(new JSDOM(renderToStaticMarkup(<ElfAvatar elf={owner} kind="body" battleSide={side}/>)).window.document.querySelector('img')?.getAttribute('src'),'/custom/owner.png');checks++;
 }
}
assert.equal(selectedElfSkin({...elf,skinId:''})?.body,'');
for(const side of ['p1','p2'] as const){const custom={...elf,path:'/custom/hathaway-unknown.png',skinId:''};const doc=new JSDOM(renderToStaticMarkup(<ElfAvatar elf={custom} kind="body" battleSide={side}/>)).window.document;assert.equal(doc.querySelector('img')?.style.transform,'','未核對自訂URL不得繼承原圖方向');checks++;}
for(const skill of elf.skills){const dom=new JSDOM(renderToStaticMarkup(<EffectDescription skill={skill}/>));assert.equal(dom.window.document.querySelector('[data-description-policy="verbatim"]')!.textContent,skill.description.replace(/\r\n/g,'\n'));assert.ok(dom.window.document.querySelector('aside')?.textContent?.includes('不包括第五技能'));checks++;}
const soulDoc=new JSDOM(renderToStaticMarkup(<EffectDescription definition={elf.soulMark} description={elf.soulMark.description}/>));assert.equal(soulDoc.window.document.querySelector('[data-description-policy="verbatim"]')!.textContent,elf.soulMark.description.replace(/\r\n/g,'\n'));checks++;
const statusDoc=new JSDOM(renderToStaticMarkup(<StatusBadgePanel elf={{...elf,battleStatuses:{噩夢:3}}}/>)).window.document;
assert.equal(statusDoc.querySelector('img')?.getAttribute('src'),'/status-icons/噩夢.webp');checks++;
assert.ok(statusDoc.querySelector('[title]')?.getAttribute('title')?.includes('噩夢｜弱化類異常／衍化類異常'));checks++;
assert.ok(statusDoc.body.textContent?.includes('噩夢3回合'));checks++;
console.log(`✓ 海瑟薇外觀與原文 ${checks} 項：三皮保存、P1/P2、頭像不翻、逐字描述、獨立提示`);
