param([switch]$StartInfrastructure)
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot)
$python = (Resolve-Path '.\.venv\Scripts\python.exe').Path
if ($StartInfrastructure) {
    docker compose --project-directory . -f infrastructure/docker-compose.yml up -d
    if ($LASTEXITCODE) { throw 'Start Docker Desktop in Linux container mode.' }
}
& $python infrastructure/init-local.py
if ($LASTEXITCODE) { throw 'Unable to initialize Floci.' }
$api = Start-Process -FilePath $python -ArgumentList '-m uvicorn app.main:app --app-dir backend --port 8000' -PassThru -NoNewWindow
try {
    npm.cmd --prefix frontend run dev -- --strictPort
} finally {
    if (!$api.HasExited) { taskkill.exe /PID $api.Id /T /F | Out-Null }
}
