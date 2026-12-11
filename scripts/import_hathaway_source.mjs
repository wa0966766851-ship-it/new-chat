import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const original='../elf_source_files/elf_files/幻世·海瑟薇.txt';
const archived='elf_source_files/elf_files/幻世·海瑟薇.txt';
const input=fs.existsSync(original)?original:archived;
if(!fs.existsSync(archived)){fs.mkdirSync('elf_source_files/elf_files',{recursive:true});fs.copyFileSync(input,archived);}
const bytes=fs.readFileSync(archived);
assert.deepEqual(bytes,fs.readFileSync(input),'來源檔必須逐位元相同');
const raw=bytes.toString('utf8');
const slice=(start,end)=>{const a=raw.indexOf(start);assert.ok(a>=0,start);const b=end?raw.indexOf(end,a+start.length):raw.length;assert.ok(b>a,end);return raw.slice(a,b).replace(/(?:\r?\n)+$/u,'');};
const fifth=slice('必中 ','先手1:');
const first=slice('消除對手回合類效果，消除成功則吸取','先手2:');
const second=slice('消除對手能力提升，消除成功2回合','              屬性攻擊');
const attr1=slice('必中\r\n\r\n特攻+2','              屬性攻擊 威力:0 命中: 100% PP');
const attr2=slice('必中\r\n\r\n 5回合內免疫','你可以看懂嗎?');
const data={sourceSha256:createHash('sha256').update(bytes).digest('hex'),soul:slice('常駐效果:','第五:'),blood:slice('歸魂血光:','幻世套裝:'),suit:slice('幻世套裝:','沉睡:'),statuses:{沉睡:slice('沉睡:控制類','睡眠:控制類'),睡眠:slice('睡眠:控制類','噩夢：'),噩夢:slice('噩夢：','第五:')},skills:{'歸魂天裁':first,'王.夢蝕神律':second,'仙元返照':attr1,'幻世夢獄':attr2,'王·天幻神光':fifth}};
fs.writeFileSync('src/data/hathawaySource.json',JSON.stringify(data,null,2)+'\n');
console.log('海瑟薇原文已封存並逐位元核對：'+data.sourceSha256);
