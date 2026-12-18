import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import { DEFAULT_ELVES,loadImportedElves } from './data/defaultElves';
import {repairSavedBuiltinStorage} from './data/savedBuiltinStorage';
import './index.css';
import './components/ElfSpotlight.css';
import { registerServiceWorker } from './pwa/registerServiceWorker';
import {initializePlayerSave} from './utils/playerSaveBridge';
import {startPerfAutoDetect} from './shell/perfMode';
import {startMemoryGovernor} from './utils/memoryGovernor';
import {startUiFeedback} from './shell/feedback';

const spotlightExportId = new URLSearchParams(window.location.search).get('spotlightExport');
if (spotlightExportId) {
  void import('./components/SpotlightExportPage').then(({showSpotlightExport}) => showSpotlightExport(spotlightExportId));
} else {
  startSimulator();
}

function startSimulator() {
  startPerfAutoDetect();
  startMemoryGovernor();
  startUiFeedback();

  // 匯入精靈（延後載入的資料區塊）在第一次繪製前取得：精靈清單從第一幀就完整，
  // 不會在使用者保存的隊伍還原之後才改變清單（StartScreen 會依清單同步隊伍）。載入失敗時以不含匯入精靈的清單繼續。
  // 兩者獨立讀取。仍等存檔與完整目錄到位後，才修補舊資料並掛載操作介面。
  Promise.allSettled([initializePlayerSave(), loadImportedElves()
    .catch(error => console.warn('[匯入精靈] 載入失敗，以不含匯入精靈的清單繼續', error))])
    .then(([saveResult]) => {
      // 桌面存檔同步啟用時，磁碟 history/ 已保存完整前版，不需再在 5 MB localStorage 塞雙份修復備份。
      const hasDiskSave = saveResult.status === 'fulfilled' && !!saveResult.value;
      const repaired=repairSavedBuiltinStorage(localStorage,DEFAULT_ELVES,{skipBrowserBackup:hasDiskSave});
      if(repaired.length)console.info('[舊背包積木修復]',repaired);
      createRoot(document.getElementById('root')!).render(
        <StrictMode>
          <App />
        </StrictMode>,
      );
      // PWA：production 才註冊（dev 會干擾 HMR）
      void registerServiceWorker();
    });
}
