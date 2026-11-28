// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
// Endgame Fitness social-game layer: shared rules (fair scoring, anti-cheat,
// achievements, weekly quests, challenges) plus a client API wrapper that
// degrades gracefully when offline or signed out.
//
// This file is byte-identical to Server/functions/_lib/social.mjs (a test
// enforces it). It has NO imports so it runs in the browser, the Worker and
// node:test unchanged. Exercise patterns are injected via `patternOf`.

export const SOCIAL_VERSION = 1;
export const WEEK_SECS = 7 * 86400;
const MONDAY_EPOCH = 345600; // 1970-01-05 00:00 UTC, same anchor as raid-rules.mjs
export const LB_TO_KG = 0.45359237;
export const KUDOS = Object.freeze(["💪", "🔥", "👏", "🐉", "🏆"]);
export const CHALLENGE_METRICS = Object.freeze(["relVolume", "days", "dots"]);
export const BOARD_METRICS = CHALLENGE_METRICS;
export const DEFAULT_BODYWEIGHT_KG = 80;

export function weekStart(epochSec) {
  const e = Math.floor(Number(epochSec) || 0);
  return MONDAY_EPOCH + Math.floor((e - MONDAY_EPOCH) / WEEK_SECS) * WEEK_SECS;
}
export const weekIndex = (epochSec) => Math.floor((weekStart(epochSec) - MONDAY_EPOCH) / WEEK_SECS);

// ---------------------------------------------------------------- fairness
// DOTS coefficient (IPF-era replacement for Wilks). Score = total_kg * coeff.
// Bodyweight is clamped to the formula's published validity range.
const DOTS = {
  m: [-307.75076, 24.0900756, -0.1918759221, 0.0007391293, -0.000001093, 40, 210],
  f: [-57.96288, 13.6175032, -0.1126655495, 0.0005158568, -0.0000010706, 40, 150],
};
export function dotsCoefficient(bodyweightKg, sex = "m") {
  const [a, b, c, d, e, lo, hi] = DOTS[sex === "f" ? "f" : "m"];
  const x = Math.min(hi, Math.max(lo, Number(bodyweightKg) || DEFAULT_BODYWEIGHT_KG));
  return 500 / (a + b * x + c * x ** 2 + d * x ** 3 + e * x ** 4);
}
/** Epley estimate; reps above 12 are clamped because the estimate stops being meaningful. */
export function e1rm(weight, reps) {
  const r = Math.min(12, Math.max(0, Math.floor(reps)));
  return r ? weight * (1 + r / 30) : 0;
}

// ---------------------------------------------------------------- anti-cheat
// Limits sit just above all-time raw world records (relative and absolute), so
// any honest lifter passes and fat-finger typos (2250 for 225) do not.
export const SANITY = Object.freeze({
  squat: { ratio: 4.0, abs: 500 },
  hinge: { ratio: 4.5, abs: 510 },
  push: { ratio: 3.0, abs: 360 },
  pull: { ratio: 2.5, abs: 300 },
  vertical: { ratio: 2.2, abs: 230 },
  calf: { ratio: 5.0, abs: 600 },
  core: { ratio: 2.0, abs: 200 },
  "": { ratio: 4.5, abs: 510 },
});
export const MAX_REPS_PER_SET = 100;
export const MAX_JUMP = 1.25; // e1RM may not leap >25% over the lifter's prior best
export const JUMP_FLOOR_KG = 40; // ...once that best is meaningful

/** Check one set. weightKg already converted. Returns null or a reason string. */
export function sanityCheckSet({ pattern = "", weightKg, reps }, bodyweightKg = null, priorBestKg = 0) {
  if (!Number.isFinite(weightKg) || weightKg < 0 || !Number.isInteger(reps) || reps < 0) return "invalid";
  if (reps > MAX_REPS_PER_SET) return "reps";
  const lim = SANITY[pattern] || SANITY[""];
  const est = e1rm(weightKg, reps);
  if (est > lim.abs) return "absolute";
  if (bodyweightKg && est > lim.ratio * Math.max(40, bodyweightKg)) return "relative";
  if (priorBestKg >= JUMP_FLOOR_KG && est > priorBestKg * MAX_JUMP) return "jump";
  return null;
}

/**
 * Walk a player's sessions chronologically and split sets into clean and
 * flagged. Flagged sets never reach leaderboards, challenges or the raid.
 * A flagged set does not raise the lifter's prior best.
 */
export function auditSessions(player, { bodyweightKg = null, patternOf = () => "" } = {}) {
  const toKg = player?.unit === "lb" ? LB_TO_KG : 1;
  const best = new Map(), out = [], flags = [];
  const sessions = [...(player?.sessions || [])].filter((s) => Number.isFinite(s.finished)).sort((a, b) => a.finished - b.finished);
  for (const s of sessions) {
    const sets = [], prs = [];
    const valid = s.finished >= s.started && s.finished - s.started <= 6 * 3600 * 1000;
    for (const e of s.exercises || []) {
      const pattern = patternOf(e.id) || "";
      for (const t of e.sets || []) {
        if (!t.done || !(t.reps > 0)) continue;
        const weightKg = t.weight * toKg, prior = best.get(e.id) || 0;
        const reason = valid ? sanityCheckSet({ pattern, weightKg, reps: t.reps }, bodyweightKg, prior) : "duration";
        if (reason) { flags.push({ session: s.id, exercise: e.id, weightKg, reps: t.reps, reason }); continue; }
        const est = e1rm(weightKg, t.reps);
        if (est > prior) { if (prior > 0) prs.push({ exercise: e.id, e1rm: est }); best.set(e.id, est); }
        sets.push({ exercise: e.id, pattern, weightKg, reps: t.reps, e1rm: est });
      }
    }
    out.push({ id: s.id, name: s.name, day: s.day, finished: s.finished, sets, prs });
  }
  return { sessions: out, flags, best };
}

/** Effective load for a set; bodyweight movements count 65% of bodyweight. */
const loadOf = (set, bw) => set.weightKg > 0 ? set.weightKg : (bw || DEFAULT_BODYWEIGHT_KG) * 0.65;

/**
 * Weekly fair scores. `profile` = {bodyweightKg, sex}. Without a bodyweight
 * the default is used and `normalized` is false so the UI can say so.
 *  - dots: sum of the 3 best clean e1RMs from distinct exercises x DOTS coefficient
 *  - relVolume: clean tonnage (kg) / bodyweight
 *  - days: distinct training days
 */
export function weeklyScores(player, profile = {}, epochSec = Date.now() / 1000, patternOf) {
  const bw = Number(profile.bodyweightKg) || null;
  const audit = auditSessions(player, { bodyweightKg: bw, patternOf });
  const start = weekStart(epochSec) * 1000, end = start + WEEK_SECS * 1000;
  const inWeek = audit.sessions.filter((s) => s.finished >= start && s.finished < end);
  const week = inWeek.filter((s) => s.sets.length); // fully-flagged sessions earn nothing
  const bestByExercise = new Map();
  let volumeKg = 0, sets = 0, prs = 0;
  for (const s of week) {
    prs += s.prs.length;
    for (const t of s.sets) {
      sets++;
      volumeKg += loadOf(t, bw) * t.reps;
      if (t.weightKg > 0) bestByExercise.set(t.exercise, Math.max(bestByExercise.get(t.exercise) || 0, t.e1rm));
    }
  }
  const top3 = [...bestByExercise.values()].sort((a, b) => b - a).slice(0, 3).reduce((x, y) => x + y, 0);
  const bodyweight = bw || DEFAULT_BODYWEIGHT_KG;
  const days = new Set(week.map((s) => s.day || new Date(s.finished).toISOString().slice(0, 10))).size;
  const flagged = audit.flags.filter((f) => inWeek.some((s) => s.id === f.session)).length;
  return {
    week: weekStart(epochSec), normalized: Boolean(bw),
    dots: round1(top3 * dotsCoefficient(bodyweight, profile.sex)),
    relVolume: round1(volumeKg / bodyweight),
    days, volumeKg: Math.round(volumeKg), sets, prs, flagged,
  };
}
const round1 = (n) => Math.round(n * 10) / 10;

/** Sort entries [{id,name,scores}] by a metric; ties share a rank. */
export function rankBoard(entries, metric = "relVolume") {
  if (!BOARD_METRICS.includes(metric)) throw Error("Invalid leaderboard metric.");
  const sorted = [...entries].sort((a, b) => (b.scores[metric] - a.scores[metric]) || String(a.name).localeCompare(String(b.name)));
  let rank = 0, last = null;
  return sorted.map((e, i) => {
    if (e.scores[metric] !== last) { rank = i + 1; last = e.scores[metric]; }
    return { ...e, rank, value: e.scores[metric] };
  });
}

// ---------------------------------------------------------------- challenges
export const CHALLENGE_REWARD_XP = { win: 150, tie: 75, loss: 25 };
export function resolveChallenge(challengerScores, opponentScores, metric) {
  if (!CHALLENGE_METRICS.includes(metric)) throw Error("Invalid challenge metric.");
  const a = challengerScores[metric] || 0, b = opponentScores[metric] || 0;
  return a === b ? "tie" : a > b ? "challenger" : "opponent";
}

// ---------------------------------------------------------------- feed
/** Feed events for one player's recent clean sessions. Ids are stable so kudos stick. */
export function feedEvents(userId, name, player, { sinceMs, patternOf, bodyweightKg = null } = {}) {
  const audit = auditSessions(player, { bodyweightKg, patternOf });
  return audit.sessions.filter((s) => s.finished >= (sinceMs || 0) && s.sets.length).map((s) => ({
    id: `${userId}:${s.id}`, user: userId, name, kind: s.prs.length ? "pr" : "workout",
    title: s.name, at: s.finished, sets: s.sets.length,
    volumeKg: Math.round(s.sets.reduce((n, t) => n + loadOf(t, bodyweightKg) * t.reps, 0)),
    prs: s.prs.slice(0, 5).map((p) => ({ exercise: p.exercise, e1rm: round1(p.e1rm) })),
  })).sort((a, b) => b.at - a.at);
}

// ---------------------------------------------------------------- achievements & quests
// facts: {sessions, volumeKg, bestDots, friends, inGuild, kudosGiven, kudosReceived,
//         challengesWon, raidKills, weeksTrained, prs}
const A = (id, name, desc, xp, key, goal) => ({ id, name, desc, xp, key, goal });
export const ACHIEVEMENTS = Object.freeze([
  A("first-blood", "First Blood", "Finish your first workout.", 50, "sessions", 1),
  A("regular", "Regular", "Finish 25 workouts.", 150, "sessions", 25),
  A("centurion", "Centurion", "Finish 100 workouts.", 500, "sessions", 100),
  A("ton", "The Ton", "Move 10,000 kg of clean volume.", 100, "volumeKg", 10000),
  A("mountain", "Mountain Mover", "Move 250,000 kg of clean volume.", 400, "volumeKg", 250000),
  A("record-breaker", "Record Breaker", "Set 10 personal records.", 150, "prs", 10),
  A("dots-200", "Contender", "Reach a weekly DOTS score of 200.", 200, "bestDots", 200),
  A("dots-350", "Elite", "Reach a weekly DOTS score of 350.", 500, "bestDots", 350),
  A("party", "Party Up", "Add your first friend.", 50, "friends", 1),
  A("crew", "Crew", "Have 5 friends.", 100, "friends", 5),
  A("guilded", "Guilded", "Join a guild.", 75, "inGuild", 1),
  A("hype", "Hype Machine", "Give 25 kudos.", 75, "kudosGiven", 25),
  A("crowd-favorite", "Crowd Favorite", "Receive 25 kudos.", 100, "kudosReceived", 25),
  A("duelist", "Duelist", "Win a rival challenge.", 100, "challengesWon", 1),
  A("nemesis", "Nemesis", "Win 10 rival challenges.", 300, "challengesWon", 10),
  A("slayer", "Boss Slayer", "Help defeat a raid boss.", 150, "raidKills", 1),
  A("seasoned", "Seasoned", "Train in 8 different weeks.", 200, "weeksTrained", 8),
]);
export function achievementProgress(facts) {
  return ACHIEVEMENTS.map((a) => {
    const have = Number(facts?.[a.key]) || 0;
    return { id: a.id, name: a.name, desc: a.desc, xp: a.xp, goal: a.goal, progress: Math.min(have, a.goal), unlocked: have >= a.goal };
  });
}

const QUEST_POOL = Object.freeze([
  { id: "q-days3", name: "Show Up", desc: "Train on 3 days this week.", xp: 100, key: "days", goal: 3 },
  { id: "q-days5", name: "Five Alive", desc: "Train on 5 days this week.", xp: 200, key: "days", goal: 5 },
  { id: "q-kudos5", name: "Spotter", desc: "Give 5 kudos this week.", xp: 50, key: "kudosGiven", goal: 5 },
  { id: "q-pr", name: "New Heights", desc: "Set a personal record this week.", xp: 100, key: "prs", goal: 1 },
  { id: "q-raid", name: "Raider", desc: "Deal 5,000 damage to the weekly boss.", xp: 100, key: "raidDamage", goal: 5000 },
  { id: "q-rel", name: "Pull Your Weight", desc: "Move 100x your bodyweight this week.", xp: 150, key: "relVolume", goal: 100 },
  { id: "q-duel", name: "Throw Down", desc: "Start or accept a rival challenge.", xp: 50, key: "challenges", goal: 1 },
]);
/** Three quests per week, chosen deterministically so every player sees the same set. */
export function weeklyQuests(epochSec, weekFacts = {}) {
  const w = weekIndex(epochSec), picks = [];
  for (let i = 0; picks.length < 3; i++) {
    const q = QUEST_POOL[(w * 5 + i * 3) % QUEST_POOL.length];
    if (!picks.includes(q)) picks.push(q);
  }
  return picks.map((q) => {
    const have = Number(weekFacts[q.key]) || 0;
    return { id: `${q.id}@${w}`, name: q.name, desc: q.desc, xp: q.xp, goal: q.goal, progress: Math.min(have, q.goal), done: have >= q.goal };
  });
}

// ---------------------------------------------------------------- API client
/**
 * createSocialClient({fetch, base, storage}). Every method resolves (never
 * throws) to {ok, data?, error?, offline?, signedOut?, stale?}. GETs cache the
 * last good response in `storage` and return it with stale:true when the
 * network is down; mutations fail softly with offline:true.
 */
export function createSocialClient({ fetch: f = globalThis.fetch, base = "/api/endgame", storage = safeStorage() } = {}) {
  const cacheKey = (p) => "endgamefitness.social." + p;
  async function call(path, method = "GET", body) {
    if (typeof f !== "function") return { ok: false, offline: true, error: "Network unavailable" };
    if (method === "GET" && globalThis.navigator && globalThis.navigator.onLine === false) return cached(path);
    let res;
    try {
      res = await f(base + "/" + path, {
        method, credentials: "include",
        headers: body ? { "Content-Type": "application/json" } : {},
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch {
      return method === "GET" ? cached(path) : { ok: false, offline: true, error: "You are offline. Try again when connected." };
    }
    let data = null;
    try { data = await res.json(); } catch {}
    if (res.status === 401) return { ok: false, signedOut: true, error: "Sign in with BatesAI to use social features." };
    if (!res.ok) return { ok: false, status: res.status, error: data?.error || "Request failed" };
    if (method === "GET") try { storage?.setItem(cacheKey(path), JSON.stringify(data)); } catch {}
    return { ok: true, data };
  }
  function cached(path) {
    try {
      const raw = storage?.getItem(cacheKey(path));
      if (raw) return { ok: true, data: JSON.parse(raw), stale: true, offline: true };
    } catch {}
    return { ok: false, offline: true, error: "You are offline." };
  }
  return {
    profile: () => call("social/profile"),
    setProfile: (p) => call("social/profile", "PUT", p),
    feed: () => call("social/feed"),
    kudos: (eventId, emoji = KUDOS[0]) => call("social/kudos", "POST", { eventId, emoji }),
    leaderboard: (scope = "friends", metric = "relVolume") =>
      call(`social/leaderboard?scope=${encodeURIComponent(scope)}&metric=${encodeURIComponent(metric)}`),
    challenges: () => call("social/challenges"),
    challenge: (opponentId, metric = "relVolume") => call("social/challenges", "POST", { opponentId, metric }),
    respondChallenge: (id, accept) => call("social/challenges/respond", "POST", { id, accept }),
    achievements: () => call("social/achievements"),
    raidContributors: () => call("raid/contributors"),
  };
}
function safeStorage() {
  try { return globalThis.localStorage || null; } catch { return null; }
}
