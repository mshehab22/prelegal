# Builds the Prelegal image and runs it at http://localhost:8000.
$ErrorActionPreference = "Stop"
Set-Location (Split-Path $PSScriptRoot -Parent)

docker build -t prelegal .
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

if (docker ps -aq --filter "name=^prelegal$") {
    docker rm -f prelegal | Out-Null
}

$envArgs = @()
if (Test-Path .env) {
    $envArgs = @("--env-file", ".env")
} else {
    Write-Warning "No .env file, so OPENROUTER_API_KEY is not set"
}

docker run -d --name prelegal -p 8000:8000 @envArgs prelegal | Out-Null
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
Write-Host "Prelegal is running at http://localhost:8000"
