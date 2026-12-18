# Windows EXE 建置與驗收

## 本機單檔優先

雙擊 `Build_EXE.bat` 或執行 `npm run exe -- --offline` 產生 `dist-electron/portable/Seer.exe`。用 `Build_EXE.bat --versions` 或 `npm run exe -- --offline --versions` 保留各版的 `Seer-<版本>.exe`。這些指令沿用現有版本號，同名檔會更新。

離線封裝使用 Windows x64 的 .NET Framework 編譯器、已安裝的 npm 依賴、符合 Electron 校驗碼的 `build/electron-complete-v<版本>-win32-x64.zip` 和本機 electron-builder 快取中經校驗的 7za。其他版本的 7za 可透過 `ELECTRON_BUILDER_7ZIP_PATH` 指定可信的執行檔。electron-builder 僅產生 dir，接著編譯單檔啟動器，驗證內嵌 ZIP 的 SHA-256、解壓及必要檔案。可用 EXE 參數 `--verify-package` 重驗，不會進入遊戲。這個版本未簽章，執行時需要 .NET Framework 和暫存解壓空間，正常退出會清理該次目錄，強制中止可能殘留。

`npm run exe` 仍走 NSIS。已指定 `ELECTRON_BUILDER_NSIS_DIR` 時會先檢查 `Bin\makensis.exe /VERSION`。遇到 DLL 重新定位錯誤時可用上方離線方式。各流程都會檢查 PE 檔頭和大小才替換成品。執行中的 EXE 若被鎖住，先關閉舊版再試。

`npm run exe:versions` 以版本號命名，保留其他版本。同一版本重建會更新同名檔。兩種模式均以獨立工作目錄建置，在 finally 移除本次暫存和 electron-app。不生成分享專案副本、ZIP 或網路安裝包。標準 dist 仍供網頁測試使用。完整發布繼續用 package:electron。舊 EXE 與安裝器不會被自動刪除。

本機捷徑只保留已啟用的版本和前一版，失敗時清理本次未完成目錄。啟動器、EXE 和網頁發布是不同流程。沒有完成標記的舊目錄需先查證，禁止任意刪除。

## 桌面捷徑的本機自動更新

本機捷徑使用`desktop_update.mjs`建立獨立完成版本，全部驗收成功後才切換；失敗保留上一版，不會把玩家存檔回退。這與Electron安裝版的GitHub下載更新是不同入口。

2026-12-03修正：刻印外觀新增分類與分頁後，舊驗收以第一個`button[aria-pressed]`選外觀，實際點到「全部」分類，因而等不到圖片而拒絕更新。現改用`data-inscription-id="40001"`精確選取，核對實際選中與保存；原廠圖片離線可使用既有備援，不因外部圖片無法取得阻止版本啟用。

一般自動更新保留原生瀏覽器驗收。只允許後端操作時可執行`node scripts/desktop_update.mjs --quick --backend-only`：型別檢查、正式前後端HTTP身分、首頁DOM載入、刻印選取、培養資料一致性、正式產物大小／分塊循環全部通過後才啟用。完成紀錄明確標示`backend-and-dom`，不冒稱已做原生瀏覽器驗收。所有入口共用`data:kit-pack`，避免桌面資料封裝漏更。

若受限環境連本機TCP也回傳EACCES，後端模式可在實際listen後以父子程序IPC核對PID、根路徑、生產模式、版本及正式入口；完成紀錄另外標記`startupTransport: ipc`。其他HTTP／身分錯誤仍阻止更新，不以此模式掩蓋，原生瀏覽器驗收也不會被冒記為通過。

## 日常建置

只在本機反覆測試EXE且不需要交付ZIP時，可用`npm run package:electron -- --no-zip`，仍保留EXE與網路安裝payload。預設正式建置繼續生成ZIP。歷史版本封存與還原見[2026-10-29執行結果](../audits/2026-10-29_第三輪封存與瘦身執行.md)。

在內層`對戰模擬器`根目錄，使用Node.js 24和鎖定依賴：

```powershell
npm ci
npm run lint
npm run package:electron
```

`dist-electron`存放安裝版、`*-portable.exe`免安裝版、`*-web-setup.exe`網路安裝版；網路安裝所需`nsis-web`資源必須保留。流程不會自動上傳GitHub Release或發布網站。

預設自動遞增修訂號（例如1.0.1→1.0.2），同步三個版本來源；加`-- --keep-version`可關閉。失敗後保留遞增版本以供重試，重試時使用keep-version可避免再加一次。每次自動產生`seer-battle-simulator-<版本>-exe.zip`，只收該版本最後生成的EXE，不收來源副本與舊版本。

`build/electron-app`與`dist-electron/win-unpacked`成功或失敗都會清理，正式成品與下載快取保留。斷電留下的鎖不能直接略過，先確認原打包程序已停止。

## 成品驗收

```powershell
npm run package:electron:inspect
npm run test:electron-artifact
node tests/electronRenderer.smoke.test.mjs
node scripts/package_electron.mjs --clean-work
```

inspect保留中間副本；最後一行只清理兩個已界定中間目錄，不重建、不刪EXE。測試會啟動真正桌面版，使用獨立暫存存檔與連接埠；這是啟動及畫面測試，不是全精靈戰鬥驗收。

版本需同步`version.ts`、`package.json`與`package-lock.json`根版本。來源提交後再建置，`dist/version.json`才記錄可追溯的提交。

## 其他流程與檔案邊界

- `tools/build_exe.ts`：使用`build/.work`隔離副本，收集版本成品後移除副本。
- `scripts/package_portable.ps1`：保留舊ZIP／IExpress相容流程，日常桌面版優先使用Electron。
- EXE、`node_modules`、打包副本與個人存檔不提交Git。結束時需檢查自動清理，不能只確認EXE存在。
- 工作集中記錄於[開發日誌](<../archive/README.md>)，舊規劃從[歷史索引](../archive/README.md)查閱。
