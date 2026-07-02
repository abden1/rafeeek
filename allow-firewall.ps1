# Run this ONCE as Administrator if your phone cannot connect to the app.
# Right-click PowerShell -> Run as administrator, then:
#   powershell -ExecutionPolicy Bypass -File .\allow-firewall.ps1
New-NetFirewallRule -DisplayName "Rafeek Dev Ports" -Direction Inbound -Action Allow -Protocol TCP -LocalPort 4000,8081,8888 -Profile Any
Write-Host "Firewall opened for ports 4000 (API), 8081 (Expo), 8888 (web)." -ForegroundColor Green