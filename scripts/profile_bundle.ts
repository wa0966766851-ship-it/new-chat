/** 無壓縮診斷建置；不覆蓋 dist 或桌面版本。只量測模組歸屬，不冒充壓縮後預算驗收。 */
import { build } from 'vite';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const output = resolve('build/diagnostics/bundle-profile');
mkdirSync(output, { recursive: true });
await build({ logLevel: 'warn', build: { outDir: output, minify: false, reportCompressedSize: false }, plugins: [{
  name: 'profile-module-sizes',
  generateBundle(_options, bundle) {
    const chunks = Object.values(bundle).filter(item => item.type === 'chunk').map(item => ({
      file: item.fileName, entry: item.isEntry, bytes: item.code.length,
      modules: Object.entries(item.modules).map(([id, meta]) => ({ id: id.replaceAll('\\', '/'), bytes: meta.renderedLength }))
        .sort((a, b) => b.bytes - a.bytes),
    })).sort((a, b) => b.bytes - a.bytes);
    writeFileSync(resolve(output, 'modules.json'), JSON.stringify(chunks, null, 2));
    for (const chunk of chunks.slice(0, 6)) console.log(JSON.stringify({ file: chunk.file, modules: chunk.modules.slice(0, 8) }));
  },
}] });
