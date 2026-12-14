import fs from 'node:fs';
import path from 'node:path';

// 僅盤點已知路徑。略過 junction，不把其他工作樹或相連目錄算進來。
export function storageInventory(root) {
  const categories = new Map([
    ['.local-archives','本機封存'], ['.seer-cache','含工作樹，須逐項查核'],
    ['.desktop-releases','桌面執行版本'], ['dist-electron','EXE 與安裝包'],
    ['release','發行檔'], ['build','建置與離線工具'],
    ['dist','前端輸出'], ['dist-online','連線輸出'],
    ['.tmp-esbuild','編譯暫存'], ['.tmp-testlogs','測試紀錄'],
    ['node_modules','安裝依賴'],
  ]);
  const rows=[];
  for (const name of fs.readdirSync(root)) {
    const kind = categories.get(name) ?? (/備份|backup|\.(tgz|zip|bak|7z)$/i.test(name) ? '待核備份' : null);
    if (!kind) continue;
    const row={name,kind,bytes:0,files:0,links:0,errors:0};
    const pending=[path.join(root,name)];
    while (pending.length) {
      const file=pending.pop();
      try {
        const stat=fs.lstatSync(file);
        if (stat.isSymbolicLink()) row.links++;
        else if (stat.isDirectory()) {
          for(const child of fs.readdirSync(file)) pending.push(path.join(file,child));
        } else if (stat.isFile()) {
          row.bytes+=stat.size;
          row.files++;
        }
      } catch (error) {
        row.errors++;
        console.warn(error.code,path.relative(root,file));
      }
    }
    rows.push(row);
  }
  return rows.sort((a,b)=>b.bytes-a.bytes);
}
