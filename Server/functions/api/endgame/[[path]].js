import {raidRewards} from "../../_lib/weekly-raids.mjs";
import {groupAction} from "../../_lib/groups.mjs";
import * as Social from "../../_lib/social-api.mjs";
import * as Pain from "../../_lib/pain-api.mjs";
import { getNutrition, putNutrition } from "../../_lib/nutrition-api.mjs";
import { packState, splitState, rowStatements, knownRows, joinRows } from "../../_lib/state-store.mjs";
import {ensureSchema} from "../../_lib/migrate.mjs";
import BUILD from "../../_lib/build-info.mjs";
// Copyright (c) 2026 Daniel Bates / Bates LLC. All rights reserved.
// BatesAI Membership is the sole identity system. Endgame accepts its shared
// Google/Apple session and never receives provider tokens.
import { validateState, byId } from "../../_lib/endgame-engine.mjs";
import { coachSummary } from "../../_lib/coach-summary.mjs";
import { publicName, accountName, chosenName } from "../../_lib/names.mjs";
import { BadRequest, TooMany } from "../../_lib/errors.mjs";
import { limit, SAVES_PER_HOUR } from "../../_lib/limits.mjs";
import { loadPlayer } from "../../_lib/summaries.mjs";
// Every address the app is served from. A save from an address missing here is refused, so a new domain must be added
// before the app moves to it.
export const ORIGINS = new Set(["https://endgamefitness.app", "https://www.endgamefitness.app", "https://batesai.org"]);
const now = () => Math.floor(Date.now() / 1000);
const random = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(32)), (x) =>
    x.toString(16).padStart(2, "0"),
  ).join("");
export const hash = async (s) =>
  Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)),
    ),
    (x) => x.toString(16).padStart(2, "0"),
  ).join("");
const cookie = (r, k) =>
  (r.headers.get("Cookie") || "")
    .split(";")
    .map((x) => x.trim())
    .find((x) => x.startsWith(k + "="))
    ?.slice(k.length + 1) || "";
const authToken = (request) => {
  const authorization = request.headers.get("Authorization") || "";
  return authorization.startsWith("Bearer ")
    ? authorization.slice(7).trim()
    : cookie(request, "batesai_session");
};
const clearSessionCookie =
  "batesai_session=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax";
function reply(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      ...headers,
    },
  });
}
async function session(request, env) {
  const token = authToken(request);
  if (!token) return null;
  const identity = await env.DB.prepare(
    "SELECT u.id AS membership_user_id, u.name AS name,s.expires_at FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>?",
  )
    .bind(await hash(token), now())
    .first();
  if (!identity) return null;

  const LINK = "SELECT a.id,a.display_name,a.friend_code,a.public_name,a.replaced_at FROM ef_membership_links l JOIN ef_accounts a ON a.id=l.user_id WHERE l.membership_user_id=?";
  let link = await env.DB.prepare(LINK)
    .bind(identity.membership_user_id)
    .first();
  if (!link) {
    const id = crypto.randomUUID();
    const displayName = accountName(identity.name, id);
    const memberKey = `batesai:${identity.membership_user_id}`;
    await env.DB.prepare(
      "INSERT INTO ef_accounts(id,facebook_id,display_name,friend_code,created_at) VALUES(?,?,?,?,?) ON CONFLICT(facebook_id) DO NOTHING",
    )
      .bind(id, memberKey, displayName, random().slice(0, 16).toUpperCase(), now())
      .run();
    const account = await env.DB.prepare(
      "SELECT id FROM ef_accounts WHERE facebook_id=?",
    )
      .bind(memberKey)
      .first();
    await env.DB.prepare(
      "INSERT INTO ef_membership_links(membership_user_id,user_id) VALUES(?,?) ON CONFLICT(membership_user_id) DO NOTHING",
    )
      .bind(identity.membership_user_id, account.id)
      .run();
    await carryOver(env.DB, await memberHash(identity.membership_user_id), account.id);
    link = await env.DB.prepare(LINK)
      .bind(identity.membership_user_id)
      .first();
  }
  const displayName = accountName(identity.name || link.display_name, link.id);
  if (link.display_name !== displayName) {
    await env.DB.prepare("UPDATE ef_accounts SET display_name=? WHERE id=?")
      .bind(displayName, link.id)
      .run();
  }
  return {
    id: link.id,
    membership_user_id: identity.membership_user_id,
    display_name: displayName,
    // what other players see (never the full account name), and the name this player chose for that, if any
    public_name: publicName(displayName, link.id, link.public_name),
    public_name_custom: link.public_name || null,
    // an earlier account of this member was deleted at this time: a device's copy from before it is not uploaded again
    replaced_at: link.replaced_at || null,
    friend_code: link.friend_code,
    expires_at: identity.expires_at,
  };
}
/** A member of batesai.org as Endgame remembers them after their account is deleted: a one-way hash, no name or email. */
export const memberHash = (membershipUserId) => hash("ef-member:" + membershipUserId);
/**
 * A deleted account is never restored: signing in again makes a new, empty one. What other players did to protect
 * themselves is not the deleted player's to erase, so their blocks and their reports move to the new account.
 */
async function carryOver(db, member, accountId) {
  const gone = await db.prepare("SELECT deleted_at FROM ef_deleted_members WHERE member_hash=?").bind(member).first();
  if (!gone) return;
  await db.batch([
    db.prepare("UPDATE ef_accounts SET replaced_at=? WHERE id=? AND replaced_at IS NULL").bind(gone.deleted_at, accountId),
    db.prepare("INSERT OR IGNORE INTO ef_blocks(blocker,blocked,created_at) SELECT blocker,?,created_at FROM ef_carried_blocks WHERE member_hash=? AND blocker<>?").bind(accountId, member, accountId),
    db.prepare("DELETE FROM ef_carried_blocks WHERE member_hash=?").bind(member),
    db.prepare("UPDATE ef_reports SET target_id=?,target_member=NULL WHERE target_member=?").bind(accountId, member),
    db.prepare("UPDATE ef_moderation SET user_id=?,member=NULL WHERE member=?").bind(accountId, member),
  ]);
}
/** The signed-in member's own Google profile picture (2026-12-17), for /me only. BatesAI sign-in already saves it on
 *  users.avatar_url. Only a Google-hosted https address is passed on, it goes back to that same member only, and it is
 *  never copied into ef_ tables, saves or social profiles. Any problem reading it just means "no picture". */
export const GOOGLE_PICTURE = /^https:\/\/[a-z0-9-]+\.googleusercontent\.com\/[^\s"'<>\\]{1,1900}$/;
export async function accountPicture(db, membershipUserId) {
  try {
    const row = await db.prepare("SELECT avatar_url FROM users WHERE id=?").bind(membershipUserId).first();
    const url = typeof row?.avatar_url === "string" ? row.avatar_url.trim() : "";
    return GOOGLE_PICTURE.test(url) ? url : null;
  } catch {
    return null;
  }
}
export function validMutation(request) {
  return (
    ORIGINS.has(request.headers.get("Origin")) &&
    request.headers.get("Content-Type")?.startsWith("application/json")
  );
}
// Raid bosses were removed in 7.60.0: no new raid hits are written, but rewards already earned still load so nobody loses XP.
// Raid rewards are a side feature: a missing/broken raid table must never stop a returning player's save from loading
// (2026-12-02: migrations 0003/0004 were never applied, every signed-in GET/PUT state 500'd and phones re-onboarded).
// Nothing has been added to the rewards table since then, so which accounts hold a reward is read once per server
// instance and every other account's saves and loads skip the table altogether.
const raidOwners = new WeakMap();
async function stateRewards(db, id) {
  try {
    let owners = raidOwners.get(db);
    if (!owners) { owners = new Set((await db.prepare("SELECT DISTINCT user_id FROM ef_raid_rewards").all()).results.map(r => r.user_id)); raidOwners.set(db, owners); }
    return owners.has(id) ? await raidRewards(db, id) : [];
  } catch (e) { console.error("raidRewards failed", e?.message || e); return []; }
}
/** A copy made this long before its account was deleted and started again is taken for the old account's (seconds). */
export const STALE_COPY_SLACK = 3600;
/** The request body as a plain JSON object. Anything else (null, a list, a number) is a bad request, not a crash later on. */
async function boundedJSON(request, max = 3000000) {
  // A body that says up front it is too big is refused before it is read into memory.
  if (Number(request.headers.get("Content-Length")) > max * 4) throw new BadRequest("Payload too large");
  const text = await request.text();
  if (text.length > max) throw new BadRequest("Payload too large");
  let body;
  try { body = JSON.parse(text); } catch { throw new BadRequest("Invalid request body"); }
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new BadRequest("Invalid request body");
  return body;
}

// ---------- Chat-only AI coach (POST /api/endgame/coach) ----------
// Read-only by construction: this handler reads the account's saved training and asks the model about it.
// It never writes, never calls the program generator, and never touches users/sessions.
// The model is IBM Granite 4.0 H Micro on Cloudflare Workers AI (@cf/ibm-granite/granite-4.0-h-micro, 3.2B),
// the cheapest Workers AI chat model. The `AI` binding is added in the Cloudflare dashboard for the
// endgame-fitness-app Pages project (there is no Wrangler config in this repo to add it to); when it is
// absent the endpoint answers 503 and the tab falls back to SmartCoach notes — never a fake answer.
const COACH_MODEL = "@cf/ibm-granite/granite-4.0-h-micro";
const COACH_SYSTEM = "You are Endgame Fitness Coach, a chat-only training coach. Recommend only — you cannot change the user's program, and never claim you did. If asked to change the program, explain how to do it on the Program tab. General fitness guidance only: no medical diagnosis, and if the user mentions pain or an injury, advise seeing a clinician and avoiding loading that area. Base every claim on the training summary; if the summary does not support it, say so. Keep answers short and specific, in plain words.";
// AI calls are counted in D1 (ef_ai_usage), so every isolate sees the same numbers: each account has an hourly limit, and
// all accounts together have a daily ceiling that keeps the shared model allowance from being spent by a few of them.
// A log import reads up to 12,000 characters, so it weighs five coach questions against the ceiling.
export const AI_HOURLY = { coach: 20, import: 10 }, AI_WEIGHT = { coach: 1, import: 5 }, AI_DAILY_CEILING = 1500;
const aiMemory = new Map(); // only used when the table cannot be reached: per isolate, best effort
/** null when the call may go ahead, "hour" when this account is over its hourly limit, "day" when all accounts are over the ceiling. */
export async function aiLimit(db, id, kind, t = now()) {
  const hour = Math.floor(t / 3600), day = Math.floor(t / 86400) * 24;
  try {
    const mine = await db.prepare("INSERT INTO ef_ai_usage(user_id,kind,bucket,n) VALUES(?,?,?,1) ON CONFLICT(user_id,kind,bucket) DO UPDATE SET n=n+1 RETURNING n").bind(id, kind, hour).first();
    if (mine.n > AI_HOURLY[kind]) return "hour";
    const all = await db.prepare("SELECT COALESCE(SUM(MIN(n,?) * CASE kind WHEN 'import' THEN ? ELSE ? END),0) AS n FROM ef_ai_usage WHERE bucket>=?").bind(Math.max(AI_HOURLY.coach, AI_HOURLY.import), AI_WEIGHT.import, AI_WEIGHT.coach, day).first();
    if (all.n > AI_DAILY_CEILING) return "day";
    if (mine.n === 1) await db.prepare("DELETE FROM ef_ai_usage WHERE user_id=? AND bucket<?").bind(id, hour - 48).run();
    return null;
  } catch (e) {
    console.error("ai usage count failed", e?.message || e);
    const key = id + ":" + kind, list = (aiMemory.get(key) || []).filter(x => t - x < 3600);
    if (list.length >= AI_HOURLY[kind]) { aiMemory.set(key, list); return "hour"; }
    list.push(t); aiMemory.set(key, list);
    return null;
  }
}
const AI_BUSY = "The coach has answered as many questions as it can for everyone today. It opens again at midnight UTC.";
// ---------- Log import (POST /api/endgame/log-import) ----------
// Pasted training logs become structured rows the player reviews before anything is saved: the endpoint never writes,
// never touches the account's state, and never trusts client-supplied summaries (there are none — the model only sees
// the pasted text). Same model and binding as the coach; the client maps exercise names to its own catalog on review.
const IMPORT_SYSTEM = `You are a workout-log parser. Reply with ONLY a JSON object, no other text, no fences, no commentary.
Shape: {"sessions":[{"date":"YYYY-MM-DD","name":"workout title or null","exercises":[{"name":"exercise name as written","sets":[{"reps":number,"weight":number or null,"unit":"lb" or "kg" or null,"rir":0 to 10 or null}]}]}]}
Rules: group entries by training day (merge repeats of the same date; resolve "today", "yesterday" and weekday names against Today). A range like 8-10 reps reads as 8. Skip cardio, timed holds, warm-ups, stretches and anything without countable reps. Drop sets with no reps. Weight is null when bodyweight or unstated; unit is null unless the text states lb, lbs, pounds, kg or kilos. rir is null unless the text states reps in reserve, RIR or RPE (RPE 8 reads as rir 2, RPE 9 as 1, RPE 10 as 0). Numbers only.`;
const IMPORT_MAX_CHARS = 12000;
function parseImportLog(text) {
  const t = String(text || "").trim().replace(/\0/g, "");
  if (!t) return { error: "Paste a training log first.", status: 400 };
  if (t.length > IMPORT_MAX_CHARS) return { error: `That paste is too long — keep it under ${IMPORT_MAX_CHARS.toLocaleString("en-US")} characters (about 40 workouts).`, status: 400 };
  return { text: t };
}
/** The model's JSON, validated and bounded: bad rows are dropped, never repaired into something the log didn't say. */
/** The player's own date when it is within a day of ours (they may be ahead of or behind UTC), else the UTC date. */
export function localToday(sent, epoch) {
  const utc = new Date(epoch * 1000).toISOString().slice(0, 10);
  return realDate(sent) && Math.abs(Date.parse(sent) - Date.parse(utc)) <= 86400000 ? sent : utc;
}
/** "2026-02-31" and "2026-00-10" are not dates. */
const realDate = d => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d)) && new Date(Date.parse(d)).toISOString().slice(0, 10) === d;
export function validateImportRows(out, today) {
  let parsed = null;
  try { parsed = JSON.parse(String(out || "").trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/i, "")); } catch { return []; }
  const sessions = Array.isArray(parsed?.sessions) ? parsed.sessions.slice(0, 120) : [];
  const rows = [];
  for (const s of sessions) {
    if (!s || typeof s !== "object") continue;
    const date = realDate(s.date) && s.date >= "1990-01-01" && s.date <= today ? s.date : null;
    if (!date) continue;
    const exercises = [];
    for (const e of (Array.isArray(s.exercises) ? s.exercises.slice(0, 50) : [])) {
      if (!e || typeof e !== "object") continue;
      const name = String(e.name || "").trim().slice(0, 120);
      if (!name) continue;
      const sets = [];
      for (const st of (Array.isArray(e.sets) ? e.sets.slice(0, 30) : [])) {
        if (!st || typeof st !== "object") continue;
        const reps = Math.floor(Number(st.reps));
        if (!Number.isFinite(reps) || reps < 1 || reps > 1000) continue;
        const w = st.weight == null ? null : Math.round(Number(st.weight) * 10) / 10;
        if (w !== null && (!Number.isFinite(w) || w < 0 || w > 5000)) continue;
        const unit = st.unit === "kg" ? "kg" : st.unit === "lb" ? "lb" : null;
        const rir = st.rir == null ? null : Math.floor(Number(st.rir));
        sets.push({ reps, weight: w, unit, rir: rir !== null && Number.isFinite(rir) && rir >= 0 && rir <= 10 ? rir : null });
      }
      if (sets.length) exercises.push({ name, sets });
    }
    if (exercises.length) rows.push({ date, name: String(s.name || "").trim().slice(0, 80) || null, exercises });
  }
  return rows;
}
const PATTERN_GROUP = { squat: "Quads", hinge: "Hamstrings", push: "Chest", pull: "Back", vertical: "Shoulders", calf: "Calves", core: "Core" };
const GOAL_LABEL = { strength: "Get Stronger", muscle: "Build Muscle", balanced: "General Fitness" };
const EQUIP_LABEL = { gym: "Full Gym", dumbbells: "Home Gym", bodyweight: "Bodyweight" };
/** Normalized coach-summary input from the account's saved state (engine player + its `port` answers). */
function enginePlayerToCoachInput(player) {
  const port = player?.port || {}, prof = port.profile || {}, prog = port.programming || {};
  const toLb = w => (player?.unit === "kg" ? w * 2.20462 : w);
  const sessions = (player?.sessions || []).map(s => ({
    date: Math.floor((s.started || 0) / 1000),
    exercises: (s.exercises || []).map(e => {
      const entry = byId(e.id) || {};
      const group = PATTERN_GROUP[entry.pattern || ""];
      return { key: e.id, name: entry.name || "Exercise", muscles: group ? [group] : [],
        sets: (e.sets || []).filter(x => x.done !== false && x.reps > 0)
          .map(x => ({ weightLb: Math.round(toLb(Number(x.weight) || 0) * 10) / 10, reps: Number(x.reps) || 0, rir: Number.isInteger(x.rir) ? x.rir : null })) };
    }).filter(e => e.sets.length),
  })).filter(s => s.date > 0 && s.exercises.length);
  return {
    goals: Array.isArray(prof.primaryGoals) && prof.primaryGoals.some(g => typeof g === "string") ? prof.primaryGoals.filter(g => typeof g === "string").slice(0, 7) : (player?.goal ? [GOAL_LABEL[player.goal] || "General Fitness"] : []),
    priorities: Array.isArray(prog.priorities) ? prog.priorities : [],
    age: Number(prof.age) || Number(prog.age) || null,
    sex: prog.sex || "unspecified",
    equipment: prog.equipment || EQUIP_LABEL[player?.equipment] || "Full Gym",
    daysPerWeek: Number(prog.daysPerWeek) || Number(player?.days) || 4,
    sessionLength: Number(prog.sessionLength) || Number(player?.minutes) || 60,
    dailyMinutes: Number(prog.dailyMinutes) || 0,
    sessionsPerDay: Number(prog.sessionsPerDay) || 1,
    injuries: Array.isArray(prog.injuries) ? prog.injuries : [],
    fiveRMs: { bench: Number(prof.benchPress5RM) || 0, squat: Number(prof.squat5RM) || 0, deadlift: Number(prof.deadlift5RM) || 0 },
    sessions, now: now(),
  };
}
function coachReplyText(out) {
  if (typeof out === "string") return out.trim();
  if (out && typeof out.response === "string") return out.response.trim();
  return "";
}
export async function onRequest({ request, env, params }) {
  const path = (params.path || []).join("/");
  try {
    if (path === "config" && request.method === "GET")
      return reply({ providers: ["google", "apple"], provider: "batesai-membership" });
    if (path === "version" && request.method === "GET") {
      const schema = env.DB ? await ensureSchema(env.DB) : "unavailable";
      return reply({ app: "endgame-fitness", version: BUILD.version, commit: BUILD.commit, schema });
    }
    if (path.startsWith("auth/"))
      return reply({ error: "Use BatesAI Membership to sign in" }, 404);
    if (
      !["GET", "HEAD"].includes(request.method) &&
      !request.headers.get("Authorization")?.startsWith("Bearer ") &&
      !validMutation(request)
    )
      return reply({ error: "Invalid request origin or content type" }, 403);
    if (!env.DB) return reply({ error: "Storage is unavailable" }, 503);
    await ensureSchema(env.DB);
    // Cross-domain sign-in handoff (7.86.0): the Google dance stays on batesai.org (already registered
    // there), whose callback mints a single-use code and sends the browser here with it. Redeeming the
    // code creates this domain's own batesai_session cookie. No provider secrets involved.
    if (path === "handoff" && request.method === "GET") {
      const hurl = new URL(request.url);
      const code = hurl.searchParams.get("code") || "";
      const toRaw = hurl.searchParams.get("to") || "/";
      const to = /^\/[A-Za-z0-9/_.-]*$/.test(toRaw) ? toRaw : "/";
      const fail = (reason) => Response.redirect(`${hurl.origin}${to}${to.includes("?") ? "&" : "?"}signin=${reason}`, 302);
      if (!/^[a-f0-9]{64}$/.test(code)) return fail("bad");
      const handoff = await env.DB.prepare(
        "DELETE FROM auth_handoff_codes WHERE code_hash=? AND expires_at>? RETURNING user_id"
      ).bind(await hash(code), now()).first().catch(() => null);
      const user = handoff && await env.DB.prepare("SELECT id FROM users WHERE id=?").bind(handoff.user_id).first().catch(() => null);
      if (!user) return fail("expired");
      const tokenBytes = crypto.getRandomValues(new Uint8Array(32));
      const token = [...tokenBytes].map((x) => x.toString(16).padStart(2, "0")).join("");
      await env.DB.prepare("INSERT INTO sessions (id, user_id, token_hash, expires_at) VALUES (?,?,?,?)")
        .bind(crypto.randomUUID(), user.id, await hash(token), now() + 30 * 24 * 60 * 60).run();
      return new Response(null, { status: 302, headers: {
        Location: `${hurl.origin}${to}${to.includes("?") ? "&" : "?"}signin=ok`,
        "Set-Cookie": `batesai_session=${token}; Path=/; Max-Age=${30 * 24 * 60 * 60}; HttpOnly; Secure; SameSite=Lax`,
        "Cache-Control": "no-store",
      } });
    }
    const user = await session(request, env);
    if (!user)
      return reply({ error: "Sign in with your BatesAI account to continue" }, 401);
    if (path === "me" && request.method === "GET") return reply({ user: { ...user, avatar_url: await accountPicture(env.DB, user.membership_user_id) } });
    if (path === "logout" && request.method === "POST") {
      const token = authToken(request);
      await env.DB.prepare("DELETE FROM sessions WHERE token_hash=?")
        .bind(await hash(token))
        .run();
      return reply({ ok: true }, 200, {
        "Set-Cookie": clearSessionCookie,
      });
    }
    if (path === "talents/community" && request.method === "GET") {
      const context = await env.DB.prepare(`SELECT
        (SELECT count(*) FROM ef_friendships WHERE accepted=1 AND (requester=? OR recipient=?)) AS friends,
        EXISTS(SELECT 1 FROM ef_group_members WHERE user_id=?) AS inGroup`)
        .bind(user.id,user.id,user.id).first();
      return reply({friends:context.friends,inGroup:Boolean(context.inGroup)});
    }
    if (path === "state" && request.method === "GET") {
      const row = await env.DB.prepare(
        "SELECT user_id,data,revision,write_id,rows_write FROM ef_state WHERE user_id=?",
      )
        .bind(user.id)
        .first();
      // Workouts kept as rows (8.13.0) are put back into the save here, so the app gets the same save as before.
      const state = row ? (await joinRows(env.DB, [row])).get(user.id).state : null;
      if (state?.players?.[0]) state.players[0].raidRewards = await stateRewards(env.DB,user.id);
      return reply({
        state,
        revision: row?.revision || 0,
      });
    }
    if (path === "state" && request.method === "PUT") {
      const b = await boundedJSON(request, 10000000);
      if (!Number.isSafeInteger(b.revision) || b.revision < 0)
        return reply({ error: "Invalid revision" }, 400);
      let v;
      // A save with the wrong shape inside (a null where a workout belongs) is a bad request, whatever error it trips.
      try { v = validateState(b.state); } catch (e) { throw new BadRequest(e?.constructor === Error ? e.message : "Invalid state"); }
      if (
        v.players.length !== 1 ||
        v.players[0].id !== user.id ||
        v.selected !== user.id ||
        v.rivals.length
      )
        return reply(
          { error: "State must belong to your BatesAI account" },
          400,
        );
      // A deleted account is never restored. The app drops a device's old copy itself and says so by sending back the
      // deletion time it was told (`replaced`). A copy of the app from before it knew to do that is held to the date on
      // its answers: answers last edited before the old account was deleted belong to that account, and are refused.
      if (user.replaced_at && b.replaced !== user.replaced_at && (Number(v.players[0].port?.updatedAt) || 0) < (user.replaced_at - STALE_COPY_SLACK) * 1000)
        return reply({ error: "This account was deleted and started again, so the copy on this device was not saved to it. Reload the app to update it.", code: "replaced" }, 400);
      const rewards = await stateRewards(env.DB,user.id);
      v.players[0].raidRewards = rewards;
      // Finished workouts go in ef_workouts, one row each, and the rest of the save in ef_state.data (8.13.0).
      const { blob, rows } = await splitState(v);
      const writeId = crypto.randomUUID(), epoch = now(), hour = Math.floor(epoch / 3600), data = await packState(blob);
      // The save and its count for this hour go in as one statement: a full hour changes nothing, like a stale revision.
      const save = b.revision === 0
        ? env.DB.prepare("INSERT INTO ef_state(user_id,data,revision,updated_at,write_id,rows_write,rate_hour,rate_n) VALUES(?,?,1,?,?,?,?,1) ON CONFLICT(user_id) DO NOTHING").bind(user.id,data,epoch,writeId,writeId,hour)
        : env.DB.prepare("UPDATE ef_state SET data=?,revision=revision+1,updated_at=?,write_id=?,rows_write=?,rate_hour=?,rate_n=CASE WHEN rate_hour=? THEN COALESCE(rate_n,0)+1 ELSE 1 END WHERE user_id=? AND revision=? AND NOT (COALESCE(rate_hour,-1)=? AND COALESCE(rate_n,0)>=?)").bind(data,epoch,writeId,writeId,hour,hour,user.id,b.revision,hour,SAVES_PER_HOUR);
      // The rows are written in the same batch and only if this save landed (its write_id), so a refused save changes none.
      const [result] = await env.DB.batch([save, ...rowStatements(env.DB, user.id, writeId, rows, await knownRows(env.DB, user.id))]);
      if (!result.meta.changes) {
        const held = await env.DB.prepare("SELECT revision,rate_hour,rate_n FROM ef_state WHERE user_id=?").bind(user.id).first();
        if (held && held.revision === b.revision && held.rate_hour === hour && held.rate_n >= SAVES_PER_HOUR)
          throw new TooMany("This account is saving too often. Your changes are kept on this device and will be saved within the hour.");
        return reply(
          {
            error:
              "Another device saved changes. Reload cloud data before saving again.",
          },
          409,
        );
      }
      return reply({ revision: b.revision + 1, raidRewards: rewards });
    }
    if (path === "coach" && request.method === "POST") {
      const b = await boundedJSON(request);
      const message = typeof b.message === "string" ? b.message.trim() : "";
      if (!message || message.length > 1000)
        return reply({ error: "Ask one question, up to 1,000 characters." }, 400);
      const history = Array.isArray(b.history) ? b.history.slice(-4)
        .filter(h => h && (h.role === "user" || h.role === "assistant") && typeof h.text === "string" && h.text.length <= 2000)
        .map(h => ({ role: h.role, content: h.text.slice(0, 2000) })) : [];
      const over = await aiLimit(env.DB, user.id, "coach");
      if (over) return reply({ error: over === "hour" ? "The coach allows 20 questions an hour. Try again later." : AI_BUSY }, 429);
      // The summary is built server-side from this account's saved state; a client-supplied summary is never trusted.
      const player = await loadPlayer(env.DB, user.id);
      const summary = coachSummary(enginePlayerToCoachInput(player));
      if (!env.AI?.run) return reply({ error: "AI coach is not configured", summary }, 503);
      const messages = [{ role: "system", content: COACH_SYSTEM + "\n\nTraining summary:\n" + summary }, ...history, { role: "user", content: message }];
      let out;
      try { out = await env.AI.run(COACH_MODEL, { messages }); }
      catch (e) { console.error("coach AI failed", e?.message || e); return reply({ error: "The coach could not answer right now. Try again.", summary }, 502); }
      const text = coachReplyText(out);
      if (!text) return reply({ error: "The coach answered with nothing. Try again.", summary }, 502);
      return reply({ reply: text, summary });
    }
    if (path === "log-import" && request.method === "POST") {
      const raw = await boundedJSON(request);
      const parsed = parseImportLog(typeof raw.text === "string" ? raw.text : "");
      if (parsed.error) return reply({ error: parsed.error }, parsed.status);
      const over = await aiLimit(env.DB, user.id, "import");
      if (over) return reply({ error: over === "hour" ? "Log imports allow 10 an hour. Try again later." : "Log imports are used up for everyone today. They open again at midnight UTC." }, 429);
      if (!env.AI?.run) return reply({ error: "AI log import is not configured" }, 503);
      const today = localToday(raw.today, now());
      let out;
      try { out = await env.AI.run(COACH_MODEL, { messages: [{ role: "system", content: IMPORT_SYSTEM + "\n\nToday is " + today + "." }, { role: "user", content: parsed.text }] }); }
      catch (e) { console.error("log-import AI failed", e?.message || e); return reply({ error: "The import could not be read right now. Try again." }, 502); }
      const rows = validateImportRows(coachReplyText(out), today);
      if (!rows.length) return reply({ error: "No countable strength sets found in that text. Paste sets with reps (and weights where they apply)." }, 422);
      return reply({ sessions: rows });
    }
    if (path === "social/profile" && request.method === "GET") return reply(await Social.getProfile(env.DB,user.id,now()));
    if (path === "social/profile" && request.method === "PUT") {
      const b = await boundedJSON(request);
      await limit(env.DB, user.id, "profile");
      return reply(await Social.setProfile(env.DB,user.id,b,now()));
    }
    if (path === "social/name" && request.method === "PUT") {
      const chosen = chosenName((await boundedJSON(request)).name);
      if (await Social.nameHeld(env.DB, user.id, now())) throw new BadRequest("Invalid name: name changes are paused on this account while reports are reviewed.");
      await limit(env.DB, user.id, "name");
      await env.DB.prepare("UPDATE ef_accounts SET public_name=? WHERE id=?").bind(chosen, user.id).run();
      return reply({ ok: true, public_name: publicName(user.display_name, user.id, chosen), public_name_custom: chosen });
    }
    if (path === "social/feed" && request.method === "GET") return reply(await Social.feed(env.DB,user.id,now()));
    if (path === "social/kudos" && request.method === "POST") return reply(await Social.kudos(env.DB,user.id,await boundedJSON(request),now()));
    if (path === "social/leaderboard" && request.method === "GET") {
      const u = new URL(request.url);
      return reply(await Social.leaderboard(env.DB,user.id,u.searchParams.get("scope") || "friends",u.searchParams.get("metric") || "relVolume",now()));
    }
    if (path === "social/achievements" && request.method === "GET") return reply(await Social.achievements(env.DB,user.id,now()));
    if (path === "social/xp" && request.method === "GET") return reply(await Social.socialXp(env.DB,user.id,now()));
    if (path === "pain" && request.method === "GET") return reply(await Pain.listPain(env.DB,user.id,now()));
    if (path === "pain" && request.method === "POST") return reply(await Pain.logPain(env.DB,user.id,await boundedJSON(request),now()));
    if (path === "pain/delete" && request.method === "POST") return reply(await Pain.deletePain(env.DB,user.id,await boundedJSON(request),now()));
    if (path === "nutrition" && request.method === "GET") return reply(await getNutrition(env.DB,user.id,Number(new URL(request.url).searchParams.get("since")),Date.now()));
    if (path === "nutrition" && request.method === "PUT") {
      const b = await boundedJSON(request);
      await limit(env.DB, user.id, "food");
      return reply(await putNutrition(env.DB,user.id,b,Date.now()));
    }
    if (path === "social/block" && request.method === "POST") {
      const b = await boundedJSON(request);
      await limit(env.DB, user.id, "block");
      return reply(await Social.setBlock(env.DB,user.id,b,now()));
    }
    if (path === "social/blocks" && request.method === "GET") return reply(await Social.listBlocks(env.DB,user.id));
    if (path === "social/report" && request.method === "POST") return reply(await Social.reportUser(env.DB,user.id,await boundedJSON(request),now()));
    if (path === "group/status" && request.method === "GET")
      return reply(await groupAction(env.DB,user.id,"status",{},now()));
    if (["group/create","group/join","group/leave","group/kick","group/rotate"].includes(path) && request.method === "POST") {
      const b = await boundedJSON(request), action = path.split("/")[1];
      await limit(env.DB, user.id, action === "create" ? "groupCreate" : "group");
      return reply(await groupAction(env.DB,user.id,action,b,now()));
    }
    if (path === "friends" && request.method === "POST") {
      const b = await boundedJSON(request),
        code = String(b.code || "")
          .trim()
          .toUpperCase();
      if (!/^[A-F0-9]{16}$/.test(code))
        return reply({ error: "Enter a valid 16-character friend code" }, 400);
      await limit(env.DB, user.id, "friend");
      const target = await env.DB.prepare(
        "SELECT id FROM ef_accounts WHERE friend_code=?",
      )
        .bind(code)
        .first();
      if (!target || target.id === user.id)
        return reply({ error: "Friend code not found" }, 404);
      if (await Social.blockedPair(env.DB, user.id, target.id)) return reply({ error: "Friend code not found" }, 404);
      const reverse = await env.DB.prepare(
        "SELECT requester FROM ef_friendships WHERE requester=? AND recipient=?",
      )
        .bind(target.id, user.id)
        .first();
      if (reverse)
        await env.DB.prepare(
          "UPDATE ef_friendships SET accepted=1 WHERE requester=? AND recipient=?",
        )
          .bind(target.id, user.id)
          .run();
      else
        await env.DB.prepare(
          "INSERT INTO ef_friendships(requester,recipient,accepted,created_at) VALUES(?,?,0,?) ON CONFLICT DO NOTHING",
        )
          .bind(user.id, target.id, now())
          .run();
      return reply({ ok: true });
    }
    if (path === "friends/respond" && request.method === "POST") {
      const b = await boundedJSON(request);
      if (typeof b.id !== "string" || typeof b.accept !== "boolean")
        return reply({ error: "Invalid response" }, 400);
      await limit(env.DB, user.id, "friendship");
      await env.DB.prepare(
        b.accept
          ? "UPDATE ef_friendships SET accepted=1 WHERE requester=? AND recipient=?"
          : "DELETE FROM ef_friendships WHERE requester=? AND recipient=?",
      )
        .bind(b.id, user.id)
        .run();
      return reply({ ok: true });
    }
    if (path === "friends/remove" && request.method === "POST") {
      const b = await boundedJSON(request);
      if (typeof b.id !== "string")
        return reply({ error: "Invalid friend" }, 400);
      await limit(env.DB, user.id, "friendship");
      await env.DB.prepare(
        "DELETE FROM ef_friendships WHERE (requester=? AND recipient=?) OR (requester=? AND recipient=?)",
      )
        .bind(user.id, b.id, b.id, user.id)
        .run();
      return reply({ ok: true });
    }
    if (path === "social" && request.method === "GET") return reply(await Social.friendList(env.DB, user.id, now()));
    if (path === "account" && request.method === "DELETE") {
      const b = await boundedJSON(request);
      if (b.confirm !== "DELETE")
        return reply({ error: "Confirmation required" }, 400);
      const token = authToken(request), member = await memberHash(user.membership_user_id);
      await env.DB.batch([
        env.DB.prepare("INSERT INTO ef_deleted_members(member_hash,deleted_at) VALUES(?,?) ON CONFLICT(member_hash) DO UPDATE SET deleted_at=excluded.deleted_at").bind(member, now()),
        env.DB.prepare("INSERT OR IGNORE INTO ef_carried_blocks(member_hash,blocker,created_at) SELECT ?,blocker,created_at FROM ef_blocks WHERE blocked=?").bind(member, user.id),
        // The name a reporter saw goes with the account; the report itself still counts if this member comes back.
        env.DB.prepare("UPDATE ef_reports SET target_member=?,seen=NULL WHERE target_id=?").bind(member, user.id),
        // A pause a person put on the account follows the member too. Every other decision about it is dropped.
        env.DB.prepare("UPDATE ef_moderation SET member=? WHERE user_id=? AND action='pause'").bind(member, user.id),
        env.DB.prepare("DELETE FROM ef_moderation WHERE user_id=? AND action<>'pause'").bind(user.id),
        env.DB.prepare("DELETE FROM sessions WHERE token_hash=?").bind(await hash(token)),
        env.DB.prepare(
          "DELETE FROM ef_friendships WHERE requester=? OR recipient=?",
        ).bind(user.id, user.id),
        env.DB.prepare("DELETE FROM ef_state WHERE user_id=?").bind(user.id),
        env.DB.prepare("DELETE FROM ef_workouts WHERE user_id=?").bind(user.id),
        env.DB.prepare("DELETE FROM ef_kudos WHERE user_id=? OR owner=?").bind(user.id, user.id),
        env.DB.prepare("DELETE FROM ef_challenges WHERE challenger=? OR opponent=?").bind(user.id, user.id),
        env.DB.prepare("DELETE FROM ef_achievements WHERE user_id=?").bind(user.id),
        env.DB.prepare("DELETE FROM ef_pain_events WHERE user_id=?").bind(user.id),
        env.DB.prepare("DELETE FROM ef_nutrition_items WHERE user_id=?").bind(user.id),
        env.DB.prepare("DELETE FROM ef_social_profiles WHERE user_id=?").bind(user.id),
        env.DB.prepare("DELETE FROM ef_summaries WHERE user_id=?").bind(user.id),
        env.DB.prepare("DELETE FROM ef_nutrition_usage WHERE user_id=?").bind(user.id),
        env.DB.prepare("DELETE FROM ef_rate WHERE user_id=?").bind(user.id),
        env.DB.prepare("DELETE FROM ef_ai_usage WHERE user_id=?").bind(user.id),
        env.DB.prepare("DELETE FROM ef_group_members WHERE user_id=?").bind(user.id),
        env.DB.prepare("DELETE FROM ef_blocks WHERE blocker=? OR blocked=?").bind(user.id, user.id),
        env.DB.prepare("DELETE FROM ef_membership_links WHERE user_id=?").bind(user.id),
        env.DB.prepare("DELETE FROM ef_native_codes WHERE user_id=?").bind(
          user.id,
        ),
        env.DB.prepare("DELETE FROM ef_sessions WHERE user_id=?").bind(user.id),
        env.DB.prepare("DELETE FROM ef_accounts WHERE id=?").bind(user.id),
      ]);
      return reply({ ok: true }, 200, {
        "Set-Cookie": clearSessionCookie,
      });
    }
    return reply({ error: "Unknown endpoint" }, 404);
  } catch (e) {
    // What the caller got wrong is told to them in its own words. Anything else is ours: it is written to the log with
    // a reference the player can quote, and never with account data (the path, the method and the fault only).
    if (e instanceof BadRequest || e instanceof TooMany) return reply({ error: e.message }, e.status);
    const ref = crypto.randomUUID().slice(0, 8);
    console.error("endgame api failed", JSON.stringify({ ref, method: request.method, path, error: String(e?.message || e).slice(0, 300), at: String(e?.stack || "").split("\n")[1]?.trim().slice(0, 200) || "" }));
    return reply(
      {
        error:
          "Endgame Fitness could not complete this request. Please try again.",
        ref,
      },
      500,
    );
  }
}
