// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
// 7.86.0: Endgame Fitness lives at endgamefitness.app now. batesai.org/endgamefitness*
// 301-redirects there (same path tail); /api/endgame/* still proxies to the Pages
// project so old installs keep syncing. It has no database and no secrets.
// Undo the 2026-12-04 switch (restores the old standalone Worker, which also served the app):
//   wrangler rollback 9e6bd648-477e-4bc3-9d3b-89c67be1ebc5 --name endgame-fitness
export const NEW_HOME = "https://endgamefitness.app";
export const UPSTREAM = "endgame-fitness-app.pages.dev";
export const isOurs = (path) => path === "/endgamefitness" || path.startsWith("/endgamefitness/") || path.startsWith("/api/endgame/");

export default {
  async fetch(request) {
    const url = new URL(request.url);
    // The route pattern also matches names like /endgamefitness-other: leave those to the website.
    if (!isOurs(url.pathname)) return fetch(request);
    if (url.pathname === "/endgamefitness" || url.pathname.startsWith("/endgamefitness/")) {
      const rest = url.pathname.slice("/endgamefitness".length) || "/";
      return Response.redirect(NEW_HOME + rest + url.search, 301);
    }
    url.protocol = "https:";
    url.hostname = UPSTREAM;
    url.port = "";
    const response = await fetch(new Request(url, request), { redirect: "manual" });
    const location = response.headers.get("Location");
    if (!location?.startsWith("https://" + UPSTREAM)) return response;
    const headers = new Headers(response.headers);
    headers.set("Location", location.slice(("https://" + UPSTREAM).length) || "/");
    return new Response(response.body, { status: response.status, headers });
  },
};
