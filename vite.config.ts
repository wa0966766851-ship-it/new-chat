import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import {defineConfig} from 'vite';

export default defineConfig(({ command }) => {
  // 測試加速（DSH_TEST_FAST=1）：SSR 載入測試不預掃描/預打包瀏覽器依賴。
  // 正規 build 不設此變數，行為完全不變；不需要改動任何測試檔。
  if (command === 'serve' && process.env.DSH_TEST_FAST === '1') {
    return { optimizeDeps: { noDiscovery: true, include: [] }, server: { watch: null, hmr: false, ws: false } };
  }
  // Keep the release marker tied to the exact GitHub revision used for this build.
  // A missing Git checkout (for example an exported source archive) simply omits
  // the update prompt instead of marking a release with an invented version.
  let commit = '';
  try {
    commit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: __dirname, encoding: 'utf8' }).trim();
  } catch { /* exported source without Git metadata */ }
  const version = JSON.parse(readFileSync(path.join(__dirname, 'package.json'), 'utf8')).version;
  const builtAt = new Date().toISOString();
  const buildId = createHash('sha256').update(`${commit}:${version}:${builtAt}:${process.pid}`).digest('hex');
  return {
    plugins: [
      react(), tailwindcss(),
      {
        name: 'release-version',
        generateBundle() {
          this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ schemaVersion: 1, version, commit, buildId, builtAt }) });
        },
      },
    ],
    define: { __APP_COMMIT__: JSON.stringify(commit), __APP_BUILD_ID__: JSON.stringify(buildId), __APP_VERSION__: JSON.stringify(version) },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
        'buffer': 'buffer/',
      },
    },
    // 僅掃描正式入口，避免驗證伺服器把備份、報告與舊建置 HTML 當成應用入口。
    optimizeDeps: { entries: ['index.html'], exclude:['@seer-pet-anim/swf-bundle'],include:['buffer','pixi.js','eventemitter3','@arkntools/unity-js','@arkntools/unity-js-tools'],esbuildOptions:{define:{global:'globalThis'}} },
    // 背景推演獨立載入正式引擎；ES worker 支援動態模組分塊。
    worker: {
      format: 'es',
      rollupOptions: { output: {
        onlyExplicitManualChunks: true,
        manualChunks(id) {
          const file = id.replace(/\\/g, '/');
          // 依轉譯後相依圖驗證為獨立模組；避免驗證器把執行器整包併入同一個 Worker 區塊。
          const operation = file.match(/\/src\/blocks\/ops\/(stageShieldRules|finalOdinDeluBeliente|keldSoul)\.ts$/);
          if (operation) return `ai-ops-${operation[1]}`;
          const savedData = file.match(/\/src\/data\/((?:legacy[^/]+|reviewedKits\.(?:homepage|compressed|deferred)))\.json$/);
          if (savedData) return `ai-data-${savedData[1].replaceAll('.', '-')}`;
          // 資料／精靈註冊模組／通用引擎依既有模組邊界分塊。
          // 初始化順序與跨塊相容性由正式Worker測試鎖定，不改寫任何handler。
          if (/\/src\/engine\/battleEngine\.ts$/.test(file)) return 'ai-battle-engine';
          if (file.includes('/src/effects/elves/')) return 'ai-elf-effects';
          if (/\/src\/effects\/(sequenceContract|sequenceClosureContract|astralContract)\.ts$/.test(file)) return 'ai-kit-contracts';
          // 赫爾墨斯註冊表群組（2026-12-04）：Worker 內亦獨立成塊，避免 battle-engine 區塊超過500 kB 上限。
          if (/\/src\/effects\/hermes(?:Aura|Field|Fifths|Pp|Registry|Skills|StatusLifecycle)?\.ts$/.test(file)) return 'ai-elf-hermes';
          if (/\/src\/blocks\/runtime\.ts$/.test(file)) return 'ai-block-runtime';
          if (/\/src\/data\/(blockLibraryData\.ts|blockLibrary\.packed\.json|packedJson\.ts)$/.test(file)) return 'ai-data-blocks';
          if (file.includes('/src/data/elfProfiles/')) return 'ai-data-profiles';
          if (/\/src\/data\/(reviewedSkillKits|reviewedSequenceSkillKits|migratedSequenceSkillKits)\.ts$/.test(file)) return 'ai-data-kits';
          if (/\/src\/data\/(descriptions\.compressed\.json|descriptionSources\.ts)$/.test(file)) return 'ai-data-descriptions';
          if (/\/src\/data\/defaultElves\.ts$/.test(file)) return 'ai-data-elves';
          if (/\/src\/data\/codex\.(?:packed|compressed)\.json$/.test(file)) return 'ai-data-codex';
          if (/\/src\/blocks\/parse\.ts$/.test(file)) return 'ai-description-parser';
          if (/\/src\/battle\/petAnimationAssets\.ts$/.test(file)) return 'ai-animation-metadata';
          // Worker 的第三方依賴原本全併進入口區塊（617 kB）。依套件邊界拆成獨立區塊，
          // 入口只留協調程式；ES worker 支援動態模組分塊，載入順序不變。
          if (file.includes('node_modules')) {
            // 同上：buffer-setup 必須與 buffer 同塊（ai-vendor），先於 @jimp 等讀取全域 Buffer 的模組求值。
            if (/node_modules\/@seer-pet-anim\/swf-bundle\/dist\/buffer-setup\.js$/.test(file)) return 'ai-vendor';
            if (/node_modules\/(?:pixi\.js|@pixi|@arkntools|@seer-pet-anim)\//.test(file)) return 'ai-vendor-pet';
            if (/node_modules\/(?:@jimp|@jsquash|pngjs|gifenc|gifuct-js|jszip|pako|wasm-webp)\//.test(file)) return 'ai-vendor-image';
            return 'ai-vendor';
          }
        },
      } },
    },
    build: {
      manifest: true,
      // 不使用 unsafe/property mangling：Blockly 公開 API 與工作區存檔格式需保持相容。
      minify: 'terser',
      terserOptions: { maxWorkers: 2, compress: { passes: 2 }, mangle: true, format: { comments: 'some' } },
      rollupOptions: {
        output: {
          // Keep chart-only dependencies with the lazy battle UI. Rollup's
          // implicit grouping would otherwise pull a 1 MB chart bundle into
          // the start screen even before a battle is opened.
          onlyExplicitManualChunks: true,
          manualChunks(id) {
            // 不可變的純資料獨立快取；不將含執行邏輯的模組強行拆入，以免循環初始化。
            const normalized = id.replace(/\\/g, '/');
            // 唯讀編輯頁不再引入戰鬥實作後，Rollup會將其合回單一大塊。
            // 以下入口已按轉譯後相依圖核對為獨立群組；正式建置仍檢查區塊循環及原有500kB上限。
            if(normalized.endsWith('/src/engine/battleEngine.ts'))return 'battle-engine';
            if(normalized.endsWith('/src/battle/contextBuilders.ts'))return 'battle-context';
            if(normalized.endsWith('/src/blocks/runtime.ts'))return 'battle-operations';
            if(normalized.endsWith('/src/effects/battleEventRegistry.ts'))return 'battle-registry';
            // 2026-12-12：動畫圖集共用池（同場快取）被 BattleScreen 與兩種播放器共用；獨立成小塊，
            // 避免 Rollup 把它併進 BattleScreen，讓延後載入的 Spine 播放器靜態依賴整個戰鬥畫面。
            if(normalized.endsWith('/src/battle/petClipPool.ts'))return 'pet-clip-pool';
            if(normalized.endsWith('/src/battle/spinePetAssets.ts'))return 'spine-pet-assets';
            // 赫爾墨斯獨立註冊表群組（2026-12-04）：模組較大且被 global lifecycles 共用，
            // 不讓它自動併入 turnTimer 等入口造成的 500kB 超標；與 battle-registry 分塊避免循環。
            if (/\/src\/effects\/hermes(?:Aura|Field|Fifths|Pp|Registry|Skills|StatusLifecycle)?\.ts$/.test(normalized)) return 'elf-hermes';
            // 純 JSON 葉節點獨立快取；資料內容與存檔相容流程保持完整。
            const savedData = normalized.match(/\/src\/data\/((?:legacy[^/]+|reviewedKits\.(?:homepage|compressed|deferred)))\.json$/);
            if (savedData) return `data-${savedData[1].replaceAll('.', '-')}`;
            const operation = normalized.match(/\/src\/blocks\/ops\/(stageShieldRules|finalOdinDeluBeliente|keldSoul)\.ts$/);
            if (operation) return `ops-${operation[1]}`;
            if (/\/src\/effects\/sequenceContract\.ts$/.test(normalized)) return 'effect-sequence-contract';
            // 官方原始碼已依循環依賴群組／拓樸順序生成 ESM，不重新合回單體。
            const blocklyModule = normalized.match(/\/src\/vendor\/blockly\/(core-\d+)\.js$/);
            if (blocklyModule) return `blockly-${blocklyModule[1]}`;
            // 描述解析為純函式；獨立快取，不強拆帶狀態的精靈 handler。
            if (/\/src\/blocks\/parse\.ts$/.test(normalized)) return 'effect-description-parser';
            // defaultElves.ts 會在頂層解壓並正規化，不能與初始化所需函式強拆。
            // 僅切分沒有執行依賴的封裝 JSON，保留資料快取與正確求值順序。
            if (/\/src\/data\/defaultElfSeeds\.packed\.json$/.test(normalized)) return 'data-elf-seeds';
            // 百科壓縮資料（約350 kB）為純資料；獨立成塊，codexRegistry 邏輯塊才不會超過500 kB預算。
              if (/\/src\/data\/codex\.(?:packed|compressed)\.json$/.test(normalized)) return 'data-codex';
            // 跨首頁／百科／特殊模式共用的純函數，沒有 React 或狀態初始化相依。
            if (/\/src\/utils\/(elfSearch|controlSettings|safeStorage|elfDisplayRank)\.ts$/.test(normalized)) return 'ui-foundation';
            // 唯讀狀態／效果身分與共用樣式：OpCodePanel／官方效果查詢與百科都需要，
            // 不讓它們被自動合併進 Encyclopedia 大塊，讓百科與查詢頁各自只拉必要模組。
            if (/\/src\/(design\/tacticalPageCss|components\/destiny\/injectStyle)\.ts$/.test(normalized)) return 'ui-foundation';
            // 這些清單在頂層讀取特權與亂舞定義；依賴亦須留在同一純資料塊，
            // 否則自動分塊可能把依賴放回入口，形成 data-reference → index → data-reference 的初始化循環。
            if (/\/src\/modes\/interstellar\/v2\/suitPerks\.ts$/.test(normalized)) return 'data-reference';
            if (/\/src\/data\/(descriptions\.compressed\.json|descriptionSources\.ts|alienTraits\.ts|generalTraits\.ts|generalTraitKits\.ts|titles\.ts)$/.test(normalized)) {
              return 'data-reference';
            }
            if (id.includes('node_modules')) {
              // 精靈動作是選用功能；不可被通用 vendor-core 拉進首頁。
              // 精靈動作的依賴按「渲染引擎／Unity 解碼／圖像編解碼／其餘」分開，
              // 單一區塊不再超過 500 kB；分組只看套件邊界，不改任何執行順序。
              if (/node_modules\/(?:pixi\.js|@pixi)\//.test(normalized)) return 'vendor-pet-pixi';
              if (/node_modules\/@arkntools\//.test(normalized)) return 'vendor-pet-unity';
              if (/node_modules\/(?:@jimp|@jsquash|@tokenizer|@borewit|pngjs|exif-parser|file-type|gifenc|gifuct-js|strtok3|token-types|uint8array-extras|wasm-webp|wasm-feature-detect|jszip|pako|immediate|lie|js-binary-schema-parser)\//.test(normalized)) return 'vendor-pet-image';
              // 葉節點函式庫（不依賴其他精靈動作套件）獨立成 shared：若與 @seer-pet-anim 同塊，
              // 其他塊 ↔ actions 會互相靜態引入形成循環，載入時 zod／Buffer 在初始化前被使用（Cannot access before initialization），
              // 精靈動作永遠載入失敗。audit_bundle 以「區塊間不得有靜態引入循環」鎖定。
              if (/node_modules\/(?:es-toolkit|debug|ms|base64-js|earcut|eventemitter3|ismobilejs|aes-js|await-to-js|buffer|ieee754|parse-svg-path|setimmediate|tiny-lru|tinycolor2|zod)\//.test(normalized)) return 'vendor-pet-shared';
              // buffer-setup 把 Buffer 設到 globalThis；@jimp 等在模組求值時就讀全域 Buffer。必須與 buffer 同在最先求值的 shared 塊，
              // 否則 image 塊先於 actions 塊求值，載入時 ReferenceError: Buffer is not defined。
              if (/node_modules\/@seer-pet-anim\/swf-bundle\/dist\/buffer-setup\.js$/.test(normalized)) return 'vendor-pet-shared';
              if (/node_modules\/@seer-pet-anim\/spine-bundle\/dist\/buffer-setup\.js$/.test(normalized)) return 'vendor-pet-shared';
              // 新時代 Spine 動作（薇爾詩等）：只在該外觀上場時載入。
              if (/node_modules\/@esotericsoftware\//.test(normalized)) return 'vendor-pet-spine';
              if (/node_modules\/@seer-pet-anim\//.test(normalized)) return 'vendor-pet-actions';
              if (id.includes('lucide-react')) {
                return 'vendor-lucide';
              }
              if (id.includes('blockly')) {
                return 'vendor-blockly';
              }
              // Public React context used at startup. The animation renderer stays with lazy pages.
              if (normalized.endsWith('/framer-motion/dist/es/context/MotionConfigContext.mjs')) return 'vendor-core';
              if (id.includes('motion') || id.includes('framer-motion')) {
                return 'vendor-motion';
              }
              return 'vendor-core';
            }
            // 應用程式頁面依 React.lazy 動態載入自動切分
          },
        },
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâfile watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {
        // 驗收報告、截圖與封裝產物不應造成正在編輯的頁面被整頁重載。
        // 編輯器（含 AI 代理）存檔時會在來源目錄留下暫存目錄，被 watcher 抓到會 EBUSY 直接讓 dev server 崩潰，
        // 因此一併忽略所有以點開頭的暫存檔／暫存目錄。
        ignored: [
          '**/docs/**', '**/release/**', '**/releases/**', '**/dist/**', '**/build/**',
          '**/dist-electron/**', '**/.seer-cache/**', '**/_備份*/**',
          '**/.*.tmpdir/**', '**/*.tmpdir/**', '**/.*.tmp', '**/*.tmp', '**/.~*',
          // public 下的靜態圖只在啟動時掃描；大量／大檔寫入時被 watcher 抓到會 EBUSY 打死 dev server。
          '**/public/aegis/**', '**/public/elf-art/**', '**/public/elf-skins/**',
          '**/public/seer/**', '**/public/bg-thumbs/**', '**/public/eclipse/**',
        ],
      },
    },
  };
});

