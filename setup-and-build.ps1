# ACE Browser - Tauri 2 Build Script
# Run as Administrator

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "ACE Browser - Tauri 2 Build Setup" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan

# Check WebView2 Runtime
Write-Host "`n[1/4] Checking WebView2 Runtime..." -ForegroundColor Yellow
$webview2Path = "${env:ProgramFiles(x86)}\Microsoft\EdgeUpdate\webview2.exe"
if (Test-Path $webview2Path) {
    Write-Host "✓ WebView2 Runtime déjà installé" -ForegroundColor Green
} else {
    Write-Host "⚠ WebView2 Runtime non trouvé" -ForegroundColor Yellow
    Write-Host "Téléchargement depuis: https://go.microsoft.com/fwlink/p/?LinkId=2124703" -ForegroundColor Yellow

    $webview2Url = "https://go.microsoft.com/fwlink/p/?LinkId=2124703"
    $installerPath = "$env:TEMP\MicrosoftEdgeWebView2Setup.exe"

    Write-Host "Téléchargement WebView2 Runtime..." -ForegroundColor Yellow
    Invoke-WebRequest -Uri $webview2Url -OutFile $installerPath

    Write-Host "Installation (nécessite les droits admin)..." -ForegroundColor Yellow
    Start-Process -FilePath $installerPath -ArgumentList "/silent" -Wait

    Remove-Item $installerPath -Force
    Write-Host "✓ WebView2 Runtime installé" -ForegroundColor Green
}

# Check Rust Toolchain
Write-Host "`n[2/4] Checking Rust Toolchain..." -ForegroundColor Yellow
$rustc = rustc --version 2>$null
if ($rustc) {
    Write-Host "✓ Rust: $rustc" -ForegroundColor Green
} else {
    Write-Host "✗ Rust non installé. Installez depuis: https://rustup.rs" -ForegroundColor Red
    exit 1
}

# Check Cargo
Write-Host "`n[3/4] Checking Cargo..." -ForegroundColor Yellow
$cargo = cargo --version 2>$null
if ($cargo) {
    Write-Host "✓ Cargo: $cargo" -ForegroundColor Green
} else {
    Write-Host "✗ Cargo non installé." -ForegroundColor Red
    exit 1
}

# Navigate to project
Write-Host "`n[4/4] Building ACE Browser..." -ForegroundColor Yellow
Set-Location "C:\Users\an06s\OneDrive\Desktop\BROWSER\tauri\src-tauri"

Write-Host "Compiling (cela peut prendre plusieurs minutes)..." -ForegroundColor Yellow
cargo build --release

if ($LASTEXITCODE -eq 0) {
    Write-Host "`n========================================" -ForegroundColor Green
    Write-Host "✓ BUILD RÉUSSI!" -ForegroundColor Green
    Write-Host "========================================" -ForegroundColor Green
    Write-Host "Executable: C:\Users\an06s\OneDrive\Desktop\BROWSER\tauri\src-tauri\target\release\ace-browser.exe" -ForegroundColor Green
} else {
    Write-Host "`n✗ BUILD ÉCHOUÉ" -ForegroundColor Red
    exit 1
}