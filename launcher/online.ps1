param([switch]$Rebuild)
# 雙人連線捷徑（2026-11-29 起）：連線做在主程式的新版背包頁，與單機共用同一個背包。
# 這裡改用主啟動器開啟同一個遊戲視窗（同一份存檔），並直接到背包頁打開雙人連線。
# 舊的獨立連線大廳（dist-online／signal.cjs）不再從捷徑開啟；npm run build:online 仍可單獨建置。
& (Join-Path $PSScriptRoot 'launcher.ps1') -Online
exit $LASTEXITCODE
