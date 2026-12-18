import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
const folder = resolve(process.argv[2] || 'dist', 'assets');
const files = readdirSync(folder).filter(f => f.endsWith('.js'));
const known = new Set(files), done = new Set<string>(), stack: string[] = [];
const deps = new Map(files.map(file => [file, [...readFileSync(resolve(folder, file), 'utf8')
  .matchAll(/(?:from|import)\s*["']\.\/([^"']+\.js)["']/g)].map(m => m[1]).filter(f => known.has(f))]));
function visit(file: string) {
  if (stack.includes(file)) throw new Error(`靜態分塊循環：${[...stack.slice(stack.indexOf(file)), file].join(' -> ')}`);
  if (done.has(file)) return;
  stack.push(file); for (const dep of deps.get(file) || []) visit(dep);
  stack.pop(); done.add(file);
}
for (const file of files) visit(file);
console.log(`${files.length} 個 JS／Worker 區塊無靜態引入循環。`);
