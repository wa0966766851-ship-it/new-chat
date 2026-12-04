/** 只分析轉譯後的靜態相依，排除 type-only 與動態 import；供拆包前檢查循環。 */
import ts from 'typescript';
import { readFileSync, existsSync, mkdirSync, writeFileSync,readdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
const root = resolve('.');
const graph = new Map<string, string[]>();
const sizes = new Map<string, number>();
function visit(file: string) {
  if (graph.has(file)) return;
  graph.set(file, []);
  if (file.endsWith('.json')) { sizes.set(file, 0); return; }
  const code = ts.transpileModule(readFileSync(file, 'utf8'), { fileName: file,
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.Preserve } }).outputText;
  sizes.set(file, code.length);
  const source = ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true);
  for (const node of source.statements) {
    if ((!ts.isImportDeclaration(node) && !ts.isExportDeclaration(node)) || !node.moduleSpecifier || !ts.isStringLiteral(node.moduleSpecifier)) continue;
    const spec = node.moduleSpecifier.text;
    if (!spec.startsWith('.')) continue;
    const base = resolve(dirname(file), spec);
    const found = [base, ...['.ts', '.tsx', '.json', '/index.ts', '/index.tsx'].map(e => base + e)].find(f => /\.(?:tsx?|json)$/.test(f) && existsSync(f));
    if (found) { graph.get(file)!.push(found); visit(found); }
  }
  if(file.replaceAll('\\','/').endsWith('/src/effects/battleEventRegistry.ts'))for(const name of readdirSync(dirname(file)).filter(n=>n.endsWith('Registry.ts')&&n!=='battleEventRegistry.ts')){const found=resolve(dirname(file),name);graph.get(file)!.push(found);visit(found);}
}
visit(resolve(process.argv[2]||'src/effects/kitValidation.ts'));
const indices = new Map<string, number>(), lows = new Map<string, number>(), onStack = new Set<string>(), stack: string[] = [], groups: string[][] = [];
let index = 0;
function connect(v: string) {
  indices.set(v, index); lows.set(v, index++); stack.push(v); onStack.add(v);
  for (const w of graph.get(v) || []) {
    if (!indices.has(w)) { connect(w); lows.set(v, Math.min(lows.get(v)!, lows.get(w)!)); }
    else if (onStack.has(w)) lows.set(v, Math.min(lows.get(v)!, indices.get(w)!));
  }
  if (lows.get(v) === indices.get(v)) {
    const group: string[] = []; let w: string;
    do { w = stack.pop()!; onStack.delete(w); group.push(w); } while (w !== v);
    groups.push(group);
  }
}
for (const file of graph.keys()) if (!indices.has(file)) connect(file);
const report = groups.map(files => ({ bytes: files.reduce((n, f) => n + (sizes.get(f) || 0), 0),
  files: files.map(f => f.slice(root.length + 1).replaceAll('\\', '/')) })).sort((a, b) => b.bytes - a.bytes);
mkdirSync('build/diagnostics', { recursive: true });
writeFileSync('build/diagnostics/module-cycles.json', JSON.stringify(report, null, 2));
console.log(JSON.stringify(report.filter(g => g.files.some(f => /stageShieldRules|finalOdinDelu|kitValidation|sequenceContract|keldSoul|groupCContract/.test(f))), null, 2));
