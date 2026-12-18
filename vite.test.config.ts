import { defineConfig } from 'vite';
// 測試專用：關掉依賴掃描/預打包，只讓 SSR 按需載入。
// 正規 vite.config.ts 的 optimizeDeps.entries/include 是給瀏覽器 build 用，
// 測試每個檔都 createServer 時會重複預打包，造成 40 秒/檔的開銷。
export default defineConfig({
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { watch: null, hmr: false },
});
