#!/usr/bin/env pwsh
# Wreck-it testing pipeline for the browser website
# Run this script when classifier recovers

$rootPath = $PSScriptRoot
$websitePath = Join-Path $rootPath 'website'
Set-Location $websitePath
$env:DB_PATH = Join-Path $websitePath 'stats.db'
$env:IP_HASH_SALT="00000000000000000000000000000000"

# Start the server in background
$server = Start-Process -FilePath "node" -ArgumentList "server.js" -WorkingDirectory $websitePath -WindowStyle Hidden -PassThru
Write-Host "Server started with PID: $($server.Id)"

# Wait for server to be ready
Start-Sleep -Seconds 5

# Verify server is running
try {
    $response = Invoke-WebRequest -Uri "http://localhost:3000" -Method Head -UseBasicParsing -TimeoutSec 10
    Write-Host "Server responding: $($response.StatusCode)"
} catch {
    Write-Error "Server not responding: $_"
    exit 1
}

Set-Location $rootPath

# Initialize wreck-it run (already done manually)
# npx @miyanishar/wreck-it run init --fresh

# Run discover
Write-Host "Running discover..."
npx @miyanishar/wreck-it discover

# Run preflight
Write-Host "Running preflight..."
npx @miyanishar/wreck-it preflight --wait 5

# Run setup --dry-run
Write-Host "Running setup --dry-run..."
npx @miyanishar/wreck-it setup --dry-run

# If setup shows missing dependencies, ask user before running setup
# npx @miyanishar/wreck-it setup

# The full pipeline would continue with:
# npx @miyanishar/wreck-it run stage personas running
# npx @miyanishar/wreck-it run stage normal running
# etc.

# Kill server at end
Stop-Process -Id $server.Id -Force
Write-Host "Server stopped"