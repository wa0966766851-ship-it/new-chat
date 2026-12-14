import {gzipSync} from 'node:zlib';
import {readFileSync,writeFileSync,existsSync} from 'node:fs';

// 固定輸入時只改壓縮參數。讀取端仍是標準 gzip，不給瀏覽器增加相依套件。
export function smallestGzip(raw:string|Buffer) {
  let best=gzipSync(raw,{level:9});
  for(const memLevel of [5,6,7,9]) {
    const next=gzipSync(raw,{level:9,memLevel});
    if(next.length<best.length) best=next;
  }
  return best;
}
export function writeChanged(file:string, data:string) {
  if(!existsSync(file)||readFileSync(file,'utf8')!==data) writeFileSync(file,data);
}
