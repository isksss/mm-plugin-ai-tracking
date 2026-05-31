#!/usr/bin/env bash
set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$repo_root"

cargo build --release --target wasm32-unknown-unknown

mkdir -p dist/web
cp target/wasm32-unknown-unknown/release/mm_plugin_ai_tracking.wasm dist/ai-tracking.wasm
cp web/opencv-tracker-core.js dist/web/opencv-tracker-core.js
cp web/opencv-tracker-worker.js dist/web/opencv-tracker-worker.js
cp web/opencv-tracker-client.js dist/web/opencv-tracker-client.js
cp web/keyframe-export.js dist/web/keyframe-export.js
