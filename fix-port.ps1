# Скрипт для освобождения порта 3000 (Windows PowerShell)

Write-Host "Поиск процессов на порту 3000..." -ForegroundColor Yellow

$connections = Get-NetTCPConnection -LocalPort 3000 -ErrorAction SilentlyContinue

if ($connections) {
    $processes = $connections | Select-Object -ExpandProperty OwningProcess -Unique
    
    foreach ($pid in $processes) {
        $process = Get-Process -Id $pid -ErrorAction SilentlyContinue
        if ($process) {
            Write-Host "Найден процесс: $($process.ProcessName) (PID: $pid)" -ForegroundColor Red
            $response = Read-Host "Остановить этот процесс? (y/n)"
            if ($response -eq 'y' -or $response -eq 'Y') {
                Stop-Process -Id $pid -Force
                Write-Host "Процесс остановлен!" -ForegroundColor Green
            }
        }
    }
} else {
    Write-Host "Порт 3000 свободен!" -ForegroundColor Green
}

Write-Host "`nАльтернатива: Используйте другой порт, создав client/.env с содержимым:" -ForegroundColor Cyan
Write-Host "PORT=3001" -ForegroundColor White

