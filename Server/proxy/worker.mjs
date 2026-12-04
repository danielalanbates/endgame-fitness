// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
// Sends batesai.org/endgamefitness* and /api/endgame/* to the Git-built Pages project. It was deployed
// once and never needs redeploying for an app release: releases happen in that project.
export const UPSTREAM = "endgame-fitness-app.pages.dev";
export const isOurs = (path) => path === "/endgamefitness" || path.startsWith("/endgamefitness/") || path.startsWith("/api/endgame/");

export default {
  async fetch(request) {
    const url = new URL(request.url);
    // The route pattern also matches names like /endgamefitness-other: leave those to the website.
    if (!isOurs(url.pathname)) return fetch(request);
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
