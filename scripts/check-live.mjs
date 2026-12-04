// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
// Answers "is my commit live, and does it work from outside?" from any machine with Node. Read-only.
//
//   node scripts/check-live.mjs [commit]     commit defaults to the current git HEAD
//   BASE=https://<preview>.website-8lz.pages.dev node scripts/check-live.mjs <commit>
//
// It cannot complete a real Google or Apple sign-in; a person has to do that once on a phone.
import { execFileSync } from "node:child_process";

const BASE = (process.env.BASE || "https://batesai.org").replace(/\/$/, "");
const production = BASE === "https://batesai.org";
let commit = process.argv[2];
if (!commit) {
  try { commit = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(); } catch { commit = null; }
}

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
async function check(name, run) {
  try { await run(); } catch (e) { report(false, name, e.message); }
}

await check("app page", async () => {
  const response = await get("/endgamefitness/");
  report(response.status === 200 && (await response.text()).includes("app.mjs"), "app page loads", "HTTP " + response.status);
});
await check("app version", async () => {
  const { status, body } = await json("/endgamefitness/version.json");
  report(status === 200 && (!commit || body?.commit === commit), "app files are the expected commit", `live ${body?.commit?.slice(0, 10) ?? status}`);
});
await check("api version", async () => {
  const { status, body } = await json("/api/endgame/version");
  report(status === 200 && (!commit || body?.commit === commit), "API is the expected commit", `live ${body?.commit?.slice(0, 10) ?? status}`);
  // Preview deployments are deliberately given no database.
  if (production) report(body?.schema?.ok === true, "database migrations applied", JSON.stringify(body?.schema));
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
  for (const [provider, host] of [["google", "accounts.google.com"], ["apple", "appleid.apple.com"]]) {
    await check(provider, async () => {
      const response = await get(`/api/auth/oauth/${provider}?return_to=%2Fendgamefitness%2F`);
      const location = response.headers.get("location") || "";
      report(response.status === 302 && new URL(location).host === host, `${provider} sign-in starts`, "HTTP " + response.status);
    });
  }
}
console.log(failed ? `\n${failed} check(s) failed` : "\nAll checks passed");
process.exitCode = failed ? 1 : 0;
