#!/usr/bin/env bash
# Portable verification script for Endgame Fitness (cloud containers, CI-free Linux, and macOS).
# Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
set -euo pipefail

cd "$(dirname "$0")/.."
ROOT="$PWD"

echo "==> 1. Build web artifact & check client/server module parity"
node scripts/build-web.mjs

echo "==> 2. Run web + server unit tests (Node 22+ built-in test runner & node:sqlite)"
node --test Web/local-app/tests/*.test.mjs Server/tests/*.test.mjs

if command -v wrangler >/dev/null 2>&1; then
  echo "==> 3. Wrangler dry-run bundle check"
  wrangler deploy --config Server/wrangler.toml --dry-run
else
  echo "==> 3. Skipping wrangler dry-run (wrangler CLI not installed)"
fi

if [ -n "${PLAYWRIGHT_DIR:-}" ] || node -e "require.resolve('playwright')" >/dev/null 2>&1; then
  echo "==> 4. Playwright E2E suite"
  node Web/local-app/tests/e2e/serve.mjs Web/local-app >/tmp/ef-verify-serve.log 2>&1 &
  SRV_PID=$!
  trap 'kill "$SRV_PID" 2>/dev/null || true' EXIT
  sleep 1
  node --test Web/local-app/tests/e2e/port.e2e.mjs
  kill "$SRV_PID" 2>/dev/null || true
  trap - EXIT
else
  echo "==> 4. Skipping Playwright E2E (set PLAYWRIGHT_DIR to run headless browser suite)"
fi

if [ "$(uname -s)" = "Darwin" ] && command -v xcodebuild >/dev/null 2>&1 && command -v xcodegen >/dev/null 2>&1; then
  echo "==> 5. macOS SwiftUI build + native engine selftest"
  xcodegen generate --spec App/project.yml
  xcodebuild -project App/EndgameFitness.xcodeproj -scheme EndgameFitness-macOS \
    -configuration Release -derivedDataPath "$ROOT/.local/DerivedData" \
    SYMROOT="$ROOT/build" CODE_SIGNING_ALLOWED=NO build >/dev/null
  "$ROOT/build/Release/Endgame Fitness.app/Contents/MacOS/Endgame Fitness" -ef.selftest
else
  echo "==> 5. Skipping macOS Xcode build (not running on macOS with Xcode)"
fi

echo "==> ALL VERIFICATION CHECKS PASSED"
