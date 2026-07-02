# Rafeek - stop the stack (frees ports 5433, 4000, 8888)
foreach ($port in 5433, 4000, 8888) {
  try {
    $procIds = (Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue).OwningProcess | Select-Object -Unique
    foreach ($procId in $procIds) { Stop-Process -Id $procId -Force -ErrorAction SilentlyContinue; Write-Host "stopped pid $procId on port $port" }
  } catch {}
}
Write-Host "Rafeek stack stopped." -ForegroundColor Green