$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot)
docker compose --project-directory . -f infrastructure/docker-compose.yml down
if ($LASTEXITCODE) { throw 'Failed to stop Docker Compose.' }
