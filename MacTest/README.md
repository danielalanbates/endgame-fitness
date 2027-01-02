# Endgame Fitness: Mac test app

A small macOS window that shows the live web app (https://endgamefitness.app/) in WebKit. It is a test build for Daniel's own Mac. It is not the App Store build, not notarized, and it needs a network connection. The web app still stores everything as it does in a browser.

Not covered here: `App/Sources/EndgameFitness` (the older native companion), which is left alone.

## Build and run (on the Mac)

Needs Xcode 15 or later (for Swift 5.9).

```sh
cd MacTest
./build-app.sh
open "build/Endgame Fitness (Test).app"
```

The first time, macOS may block it because it is not notarized. Right-click the app, choose **Open**, then **Open** again.

## What it does

- One window, 420 × 760 minimum, loading the live site.
- Links that open a new window (Terms, Privacy) go to the default browser.
- Sign-in and cached data persist between launches (default WebKit data store).

## Known limits

- Google sign-in may refuse to run inside an embedded web view. Apple sign-in should work. Check this yourself.
- It shows whatever is live on the site, so it does not test unreleased code. For a branch, use `npm run dev` or the Cloudflare preview.
- Nothing here has been compiled or run yet. It was written without a Mac.
