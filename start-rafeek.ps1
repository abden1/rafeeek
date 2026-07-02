# Rafeek - start the whole stack for Expo Go (database + API + Expo dev server)
# Run in your own PowerShell:  powershell -ExecutionPolicy Bypass -File .\start-rafeek.ps1
$root = $PSScriptRoot
Write-Host "Starting Rafeek..." -ForegroundColor Green
# 1) Database (embedded PostgreSQL on 5433)
Start-Process powershell -ArgumentList "-NoExit","-Command","cd `"$root\backend`"; node scripts/start-db.mjs"
# 2) API (waits for DB)
Start-Process powershell -ArgumentList "-NoExit","-Command","cd `"$root\backend`"; Start-Sleep -Seconds 7; node dist/main"
# 3) Expo dev server for Expo Go (LAN). Phone must be on the same Wi-Fi.
Start-Process powershell -ArgumentList "-NoExit","-Command","`$env:REACT_NATIVE_PACKAGER_HOSTNAME='192.168.1.3'; cd `"$root\mobile`"; npx expo start --lan"
Write-Host "Scan the QR shown in the Expo window with Expo Go (Android) or Camera (iOS)." -ForegroundColor Cyan
Write-Host "URL: exp://192.168.1.3:8081  |  Login: customer@rafeek.app / Password123" -ForegroundColor Yellow