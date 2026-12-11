# Avvia il server di sviluppo (npm run dev) in background, in una finestra nascosta.
# Non usa mouse né tastiera: puoi continuare a usare il PC normalmente.
# Uso:  .\avvia-dev.ps1          -> avvia (se non è già attivo)
#       .\avvia-dev.ps1 -Stop    -> ferma il server
param([switch]$Stop)

$root = $PSScriptRoot
$pidFile = Join-Path $root 'dev-server.pid'
$log = Join-Path $root 'dev-server.log'

function Get-DevProcess {
    if (Test-Path $pidFile) {
        $p = Get-Process -Id (Get-Content $pidFile) -ErrorAction SilentlyContinue
        if ($p) { return $p }
    }
    return $null
}

if ($Stop) {
    $p = Get-DevProcess
    if ($p) { taskkill /PID $p.Id /T /F | Out-Null; Write-Output "Server fermato (PID $($p.Id))." }
    else { Write-Output 'Nessun server attivo.' }
    Remove-Item $pidFile -ErrorAction SilentlyContinue
    return
}

if (Get-DevProcess) { Write-Output 'Il server è già attivo: http://localhost:5173'; return }

$p = Start-Process -FilePath 'cmd.exe' -ArgumentList '/c', "npm run dev > `"$log`" 2>&1" `
    -WorkingDirectory $root -WindowStyle Hidden -PassThru
$p.Id | Set-Content $pidFile
Write-Output "Server avviato in background (PID $($p.Id)). Log: $log"
Write-Output 'Indirizzo: http://localhost:5173'
