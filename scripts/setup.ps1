$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot)
if (Get-Command py -ErrorAction SilentlyContinue) {
    py -3 -m venv .venv
} else {
    python -m venv .venv
}
if ($LASTEXITCODE) { throw 'Install Python 3.11 or newer with venv support.' }
& .\.venv\Scripts\python.exe -m pip install -r backend\dev.txt
if ($LASTEXITCODE) { throw 'Python dependency installation failed.' }
npm.cmd ci --prefix frontend
if ($LASTEXITCODE) { throw 'Install Node 22.12+ with npm and check network access.' }
