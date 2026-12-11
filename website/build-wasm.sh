#!/bin/bash
# Build script for Rust/WASM module
# Run this after installing wasm-pack: cargo install wasm-pack

set -e

echo "Building Rust/WASM module for browser website..."

# Build with wasm-pack for web target
wasm-pack build --target web --out-dir pkg --release

# Verify the build
if [ -f "pkg/browser_wasm.js" ] && [ -f "pkg/browser_wasm_bg.wasm" ]; then
    echo "✓ WASM build successful!"
    echo "  - pkg/browser_wasm.js"
    echo "  - pkg/browser_wasm_bg.wasm"
    echo ""
    echo "To use in the website, import from './pkg/browser_wasm.js' or use wasm-loader.js"
else
    echo "✗ WASM build failed - output files not found"
    exit 1
fi

# Show file sizes
echo ""
echo "Build artifacts:"
ls -lh pkg/