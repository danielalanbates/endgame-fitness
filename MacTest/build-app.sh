#!/bin/bash
# Builds "Endgame Fitness (Test).app" in MacTest/build. Run on a Mac with Xcode 15 or later installed.
# Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
set -euo pipefail

cd "$(dirname "$0")"

swift build -c release

APP="build/Endgame Fitness (Test).app"
rm -rf "$APP"
mkdir -p "$APP/Contents/MacOS"
cp ".build/release/EndgameFitnessTest" "$APP/Contents/MacOS/EndgameFitnessTest"

cat > "$APP/Contents/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>CFBundleName</key><string>Endgame Fitness (Test)</string>
    <key>CFBundleDisplayName</key><string>Endgame Fitness (Test)</string>
    <key>CFBundleExecutable</key><string>EndgameFitnessTest</string>
    <key>CFBundleIdentifier</key><string>org.batesai.endgamefitness.mactest</string>
    <key>CFBundlePackageType</key><string>APPL</string>
    <key>CFBundleShortVersionString</key><string>0.1</string>
    <key>CFBundleVersion</key><string>1</string>
    <key>LSMinimumSystemVersion</key><string>13.0</string>
    <key>NSPrincipalClass</key><string>NSApplication</string>
    <key>NSHighResolutionCapable</key><true/>
</dict>
</plist>
PLIST

# Ad-hoc signature so macOS accepts the bundle locally. Not notarized, so first launch needs right-click > Open.
codesign --force --sign - "$APP"

echo "Built: $(pwd)/$APP"
