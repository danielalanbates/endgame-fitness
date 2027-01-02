// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
// Mac test app (Endgame Fitness): one window that shows the live web app in WebKit.

import SwiftUI
import WebKit
import AppKit

let appURL = URL(string: "https://endgamefitness.app/")!

@main
struct EndgameFitnessTestApp: App {
    var body: some Scene {
        WindowGroup("Endgame Fitness (Test)") {
            WebView(url: appURL)
                .frame(minWidth: 420, minHeight: 760)
        }
        .windowResizability(.contentMinSize)
    }
}

struct WebView: NSViewRepresentable {
    let url: URL

    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeNSView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .default() // keeps sign-in and offline cache between launches
        let view = WKWebView(frame: .zero, configuration: config)
        view.uiDelegate = context.coordinator
        view.navigationDelegate = context.coordinator
        view.allowsBackForwardNavigationGestures = true
        view.load(URLRequest(url: url))
        return view
    }

    func updateNSView(_ nsView: WKWebView, context: Context) {}

    final class Coordinator: NSObject, WKUIDelegate, WKNavigationDelegate {
        // Links that ask for a new window (for example Terms or Privacy) open in the default browser.
        func webView(_ webView: WKWebView,
                     createWebViewWith configuration: WKWebViewConfiguration,
                     for navigationAction: WKNavigationAction,
                     windowFeatures: WKWindowFeatures) -> WKWebView? {
            if let url = navigationAction.request.url {
                NSWorkspace.shared.open(url)
            }
            return nil
        }
    }
}
