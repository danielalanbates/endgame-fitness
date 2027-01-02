// swift-tools-version:5.9
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
// Mac test app: a native window around the live Endgame Fitness web app. Not the App Store build.

import PackageDescription

let package = Package(
    name: "EndgameFitnessTest",
    platforms: [.macOS(.v13)],
    targets: [
        .executableTarget(name: "EndgameFitnessTest", path: "Sources")
    ]
)
