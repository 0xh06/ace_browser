# Build script for Rust/WASM module (PowerShell version for Windows)
# Run this after installing wasm-pack: cargo install wasm-pack

Write-Host "Building Rust/WASM module for browser website..." -ForegroundColor Cyan

# Build with wasm-pack for web target
wasm-pack build --target web --out-dir pkg --release

# Verify the build
if (Test-Path "pkg\browser_wasm.js" -and Test-Path "pkg\browser_wasm_bg.wasm") {
    Write-Host "✓ WASM build successful!" -ForegroundColor Green
    Write-Host "  - pkg/browser_wasm.js"
    Write-Host "  - pkg/browser_wasm_bg.wasm"
    Write-Host ""
    Write-Host "To use in the website, import from './pkg/browser_wasm.js' or use wasm-loader.js"
} else {
    Write-Host "✗ WASM build failed - output files not found" -ForegroundColor Red
    exit 1
}

# Show file sizes
Write-Host ""
Write-Host "Build artifacts:" -ForegroundColor Cyan
Get-ChildItem pkg/ | Format-Table Name, Length, LastWriteTime -AutoSize