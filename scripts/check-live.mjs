// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
// Answers "is my commit live, and does it work from outside?" from any machine with Node. Read-only.
//
//   node scripts/check-live.mjs [commit]     full SHA or at least 7 characters; defaults to git HEAD
//   BASE=https://<id>.endgame-fitness-app.pages.dev node scripts/check-live.mjs <commit>     a preview
//
// It compares every served file with the hashes the release build published. It does not run the app in a
// browser and cannot complete a real Google or Apple sign-in; a person has to do that once on a phone.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";

const BASE = (process.env.BASE || "https://endgamefitness.app").replace(/\/$/, "");
const production = BASE === "https://batesai.org" || BASE === "https://endgamefitness.app" || BASE === "https://www.endgamefitness.app";
// 7.86.0: the app lives at the domain root on endgamefitness.app, under /endgamefitness/ on batesai.org.
const APP_PATH = process.env.APP_PATH || (BASE.includes("endgamefitness.app") ? "" : "/endgamefitness");
let commit = process.argv[2];
if (!commit) {
  try { commit = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim(); } catch {}
}
if (!/^[0-9a-f]{7,40}$/i.test(commit || "")) {
  console.error("FAIL  give the commit to check: node scripts/check-live.mjs <sha>");
  process.exit(1);
}
const expected = (value) => typeof value === "string" && value.toLowerCase().startsWith(commit.toLowerCase());

let failed = 0;
const report = (ok, name, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  (" + detail + ")" : ""}`);
};
const get = (path, init = {}) => fetch(BASE + path, { cache: "no-store", redirect: "manual", signal: AbortSignal.timeout(20_000), ...init });
const json = async (path, init) => {
  const response = await get(path, init);
  let body = null;
  try { body = await response.json(); } catch {}
  return { status: response.status, body };
};
// A fresh release takes a little while to reach every Cloudflare location: ask again before failing.
async function settled(path) {
  let result;
  for (let attempt = 0; attempt < 12; attempt++) {
    result = await json(path);
    if (result.status === 200 && expected(result.body?.commit)) break;
    await new Promise((done) => setTimeout(done, 10_000));
  }
  return result;
}
async function check(name, run) {
  try { await run(); } catch (e) { report(false, name, e.message); }
}

const LEGACY = BASE === "https://batesai.org";
// The old home keeps no app files anymore: it redirects everything to the new home.
await check("app files", async () => {
  if (LEGACY) {
    const r = await get("/endgamefitness/version.json");
    const loc = r.headers.get("location") || "";
    report(r.status === 301 && loc === "https://endgamefitness.app/version.json", "old app URL redirects to the new home", "HTTP " + r.status);
    return;
  }
  const { status, body } = await settled(`${APP_PATH}/version.json`);
  report(status === 200 && expected(body?.commit), "app is the expected commit", `live ${body?.commit?.slice(0, 10) ?? "HTTP " + status}`);
  // Cloudflare Pages reads these as settings and never serves them; the app page check below proves _headers took effect.
  const SETTINGS = new Set(["_headers", "_redirects", "_routes.json"]);
  const files = Object.entries(body?.files ?? {}).filter(([name]) => !SETTINGS.has(name.split("/").pop()));
  const bad = [];
  for (let i = 0; i < files.length; i += 8) {
    await Promise.all(files.slice(i, i + 8).map(async ([name, hash]) => {
      // The query defeats name-keyed edge caching; pages may redirect to their extensionless URL.
      const response = await get(`${APP_PATH}/${name}?check=${commit.slice(0, 10)}`, { redirect: "follow" });
      if (response.status !== 200) return bad.push(`${name} HTTP ${response.status}`);
      if (/\.m?js$/.test(name) && !/javascript/.test(response.headers.get("content-type") || "")) bad.push(name + " wrong type");
      // Cloudflare may rewrite HTML on the way out, so only its status is checked.
      if (!name.endsWith(".html") && createHash("sha256").update(Buffer.from(await response.arrayBuffer())).digest("hex") !== hash) bad.push(name + " differs");
    }));
  }
  report(files.length > 30 && !bad.length, `every released file is served unchanged (${files.length})`, bad.slice(0, 5).join(", "));
});
await check("app page", async () => {
  const response = await get("/endgamefitness/");
  if (LEGACY) {
    const loc = response.headers.get("location") || "";
    report(response.status === 301 && loc === "https://endgamefitness.app/", "old app page redirects to the new home", "HTTP " + response.status);
    return;
  }
  report(response.status === 200 && (await response.text()).includes("app.mjs"), "app page loads", "HTTP " + response.status);
  const csp = response.headers.get("content-security-policy") || "";
  report(/script-src 'self'/.test(csp) && response.headers.get("x-content-type-options") === "nosniff", "app page carries its security headers", csp ? csp.slice(0, 60) : "no Content-Security-Policy");
});
await check("api version", async () => {
  const { status, body } = await settled("/api/endgame/version");
  report(status === 200 && expected(body?.commit), "API is the expected commit", `live ${body?.commit?.slice(0, 10) ?? "HTTP " + status}`);
  report(body?.schema?.ok === true, "database migrations applied", JSON.stringify(body?.schema));
});
await check("api config", async () => {
  const { status, body } = await json("/api/endgame/config");
  report(status === 200 && body?.provider === "batesai-membership", "API config", "HTTP " + status);
});
if (production) {
  await check("database", async () => {
    // A made-up token still runs the membership query: 401 means the database answered.
    const { status } = await json("/api/endgame/state", { headers: { Authorization: "Bearer check-live-not-a-token" } });
    report(status === 401, "API reaches the database and rejects a bad token", "HTTP " + status);
  });
  // Membership sign-in lives on the website project, not the app Pages project,
  // so these checks target the membership host (same flow the app buttons use).
  const AUTH_HOST = process.env.AUTH_HOST ?? "https://batesai.org";
  const authGet = path => fetch(new URL(path, AUTH_HOST), { redirect: "manual" });
  // The new domain redeems the cross-domain handoff code; a bad code must bounce to ?signin=.
  if (!APP_PATH) {
    await check("handoff", async () => {
      const r = await get("/api/endgame/handoff?code=bad");
      const loc = r.headers.get("location") || "";
      report(r.status === 302 && loc.includes("?signin="), "handoff rejects a bad code", "HTTP " + r.status);
    });
  }
  for (const [provider, host] of [["google", "accounts.google.com"], ["apple", "appleid.apple.com"]]) {
    await check(provider, async () => {
      const response = await authGet(`/api/auth/oauth/${provider}?return_to=%2Fendgamefitness%2F`);
      const location = response.headers.get("location") || "";
      report(response.status === 302 && new URL(location).host === host, `${provider} sign-in starts`, "HTTP " + response.status);
    });
  }
}
console.log(failed ? `\n${failed} check(s) failed` : "\nAll checks passed");
process.exitCode = failed ? 1 : 0;
