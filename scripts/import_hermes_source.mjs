import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
const name='夢境之神.赫爾墨斯.txt',archive=path.join('elf_source_files','elf_files',name),provided=path.join('..','elf_source_files','elf_files',name);
const bytes=fs.readFileSync(fs.existsSync(provided)?provided:archive);
fs.mkdirSync(path.dirname(archive),{recursive:true});
if(fs.existsSync(archive)&&!fs.readFileSync(archive).equals(bytes))throw Error('原文封存已有不同版本，請先核對變更');
if(!fs.existsSync(archive))fs.writeFileSync(archive,bytes);
const text=bytes.toString('utf8'),names=['滅跡','夢隱天幕','創世殘卷','夢隱見花枯','神殞.無終奇談','神殞.碎夢無疆'];
const skills={};
for(let i=0;i<names.length;i++){
 const start=text.indexOf(names[i]+'\n')>=0?text.indexOf(names[i]+'\n'):text.indexOf(names[i]+'\r\n');
 if(start<0)throw Error('缺少技能 '+names[i]);
 const headerEnd=text.indexOf('\n',text.indexOf('\n',start)+1)+1;
 let end=i+1<names.length?text.indexOf(names[i+1],headerEnd):text.length;
 let raw=text.slice(headerEnd,end).replace(/^\r?\n/,'').replace(/(?:\r?\n)+$/,'');
 raw=raw.replace(/(?:\r?\n)+(?:第五技能|備選[12]:)[\s\S]*$/,'');
 skills[names[i]]=raw;
}
const statusNames=['噩夢','驚醒','夢囈'];
const statuses=Object.fromEntries(statusNames.map(n=>[n,text.split(/\r?\n/).find(l=>l.startsWith(n+':')||l.startsWith(n+'：'))]));
const source={sourceSha256:crypto.createHash('sha256').update(bytes).digest('hex'),soul:text.slice(text.indexOf('戰鬥開始時：'),text.indexOf('技能組:')).replace(/(?:\r?\n)+$/,''),statuses,skills};
fs.writeFileSync('src/data/hermesSource.json',JSON.stringify(source,null,2)+'\n');
fs.writeFileSync('src/data/hermesStatusDescriptions.json',JSON.stringify({驚醒:statuses['驚醒'],夢囈:statuses['夢囈']},null,2)+'\n');
console.log('赫爾墨斯原文封存與6招逐字匯入：'+source.sourceSha256);
