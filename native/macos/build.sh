#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/../.." && pwd)"
SRC="$ROOT_DIR/native/macos/GeminiPetOverlay.swift"
OUT_DIR="$ROOT_DIR/plugin/sidecars/pet_host/bin"
OUT="$OUT_DIR/GeminiPetOverlay"

mkdir -p "$OUT_DIR"
echo "[build] Compiling GeminiPetOverlay.swift -> $OUT"
swiftc -O "$SRC" -o "$OUT" -framework Cocoa -framework WebKit
chmod +x "$OUT"
echo "[build] Done: $OUT ($(du -h "$OUT" | awk '{print $1}'))"
