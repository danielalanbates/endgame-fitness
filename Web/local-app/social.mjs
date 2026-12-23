// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
// Endgame Fitness social-game layer: shared rules (fair scoring, anti-cheat,
// achievements, weekly quests, past-duel settling) plus a client API wrapper that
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
// What one workout, one day and one week can add to a score. Each sits well above what a full-time lifter logs, so an
// honest log is never trimmed; a made-up one stops here instead of at the size of the save.
export const MAX_SCORED_SETS = 80; // per workout
export const MAX_SCORED_KG = 60000; // per workout, tonnage
export const MAX_SCORED_WORKOUTS_PER_DAY = 3;
export const CLOCK_SLACK_MS = 600000; // a workout may finish this far ahead of our clock (a phone running fast)
/** The estimate the limits are checked against: reps count up to 30, so a heavy weight for 100 reps does not pass as a 12-rep set. */
const limitEstimate = (weight, reps) => weight * (1 + Math.min(30, Math.max(0, Math.floor(reps))) / 30);

/** Check one set. weightKg already converted. Returns null or a reason string. */
export function sanityCheckSet({ pattern = "", weightKg, reps }, bodyweightKg = null, priorBestKg = 0) {
  if (!Number.isFinite(weightKg) || weightKg < 0 || !Number.isInteger(reps) || reps < 0) return "invalid";
  if (reps > MAX_REPS_PER_SET) return "reps";
  const lim = SANITY[pattern] || SANITY[""];
  const est = e1rm(weightKg, reps), top = limitEstimate(weightKg, reps);
  if (top > lim.abs) return "absolute";
  if (bodyweightKg && top > lim.ratio * Math.max(40, bodyweightKg)) return "relative";
  if (priorBestKg >= JUMP_FLOOR_KG && est > priorBestKg * MAX_JUMP) return "jump";
  return null;
}

/**
 * Walk a player's sessions chronologically and split sets into clean and
 * flagged. Flagged sets never reach leaderboards or scores.
 * A flagged set does not raise the lifter's prior best.
 * With `nowMs`, a workout that finishes later than our clock allows is left out altogether: it has not happened yet.
 * A workout scores its first MAX_SCORED_SETS clean sets up to MAX_SCORED_KG, and a UTC day its first
 * MAX_SCORED_WORKOUTS_PER_DAY workouts with clean sets.
 */
export function auditSessions(player, { bodyweightKg = null, patternOf = () => "", nowMs = null } = {}) {
  const toKg = player?.unit === "lb" ? LB_TO_KG : 1;
  const best = new Map(), out = [], flags = [], perDay = new Map();
  const sessions = [...(player?.sessions || [])].filter((s) => s && Number.isFinite(s.finished) && (nowMs == null || s.finished <= nowMs + CLOCK_SLACK_MS)).sort((a, b) => a.finished - b.finished);
  for (const s of sessions) {
    const sets = [], prs = [];
    const date = new Date(s.finished).toISOString().slice(0, 10);
    const valid = s.finished >= s.started && s.finished - s.started <= 6 * 3600 * 1000;
    let kg = 0;
    for (const e of s.exercises || []) {
      const pattern = patternOf(e?.id) || "";
      for (const t of e?.sets || []) {
        if (!t?.done || !(t.reps > 0)) continue;
        const weightKg = t.weight * toKg, prior = best.get(e.id) || 0;
        const load = (weightKg > 0 ? weightKg : (bodyweightKg || DEFAULT_BODYWEIGHT_KG) * 0.65) * t.reps;
        const reason = !valid ? "duration" : (perDay.get(date) || 0) >= MAX_SCORED_WORKOUTS_PER_DAY ? "day"
          : sets.length >= MAX_SCORED_SETS || kg + load > MAX_SCORED_KG ? "volume"
          : sanityCheckSet({ pattern, weightKg, reps: t.reps }, bodyweightKg, prior);
        if (reason) { flags.push({ session: s.id, exercise: e.id, weightKg, reps: t.reps, reason }); continue; }
        kg += load;
        const est = e1rm(weightKg, t.reps);
        if (est > prior) { if (prior > 0) prs.push({ exercise: e.id, e1rm: est }); best.set(e.id, est); }
        sets.push({ exercise: e.id, pattern, weightKg, reps: t.reps, e1rm: est });
      }
    }
    if (sets.length) perDay.set(date, (perDay.get(date) || 0) + 1);
    out.push({ id: s.id, name: s.name, day: s.day, date, finished: s.finished, sets, prs });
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
 *  - days: distinct training days, by the UTC date each workout finished (the week is a UTC week, so at most 7)
 */
export function weeklyScores(player, profile = {}, epochSec = Date.now() / 1000, patternOf) {
  const bw = Number(profile.bodyweightKg) || null;
  const audit = auditSessions(player, { bodyweightKg: bw, patternOf, nowMs: epochSec * 1000 });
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
  const days = Math.min(7, new Set(week.map((s) => s.date)).size);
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

// ---------------------------------------------------------------- challenges (retired in 7.60.0; kept so duels
// that were running settle and their XP still counts)
export const CHALLENGE_REWARD_XP = { win: 150, tie: 75, loss: 25 };
export function resolveChallenge(challengerScores, opponentScores, metric) {
  if (!CHALLENGE_METRICS.includes(metric)) throw Error("Invalid challenge metric.");
  const a = challengerScores[metric] || 0, b = opponentScores[metric] || 0;
  return a === b ? "tie" : a > b ? "challenger" : "opponent";
}

// ---------------------------------------------------------------- feed
/**
 * Feed events for one player's recent clean sessions, newest first. Ids are stable so kudos stick.
 * `max` keeps one player from filling everyone's feed; `nowMs` leaves out workouts dated ahead of our clock.
 */
export const FEED_PER_PERSON = 20;
export function feedEvents(userId, name, player, { sinceMs, patternOf, bodyweightKg = null, nowMs = null, max = FEED_PER_PERSON } = {}) {
  const audit = auditSessions(player, { bodyweightKg, patternOf, nowMs });
  return audit.sessions.filter((s) => s.finished >= (sinceMs || 0) && s.sets.length).sort((a, b) => b.finished - a.finished).slice(0, max).map((s) => ({
    id: `${userId}:${s.id}`, user: userId, name, kind: s.prs.length ? "pr" : "workout",
    title: s.name, at: s.finished, sets: s.sets.length,
    volumeKg: Math.round(s.sets.reduce((n, t) => n + loadOf(t, bodyweightKg) * t.reps, 0)),
    prs: s.prs.slice(0, 5).map((p) => ({ exercise: p.exercise, e1rm: round1(p.e1rm) })),
  })).sort((a, b) => b.at - a.at);
}

// ---------------------------------------------------------------- achievements & quests
// Retired achievements (duels and raid bosses, removed in 7.60.0) stay in the list so players who earned them keep the
// badge and its XP; the app shows them only once unlocked.
// facts: {sessions, volumeKg, bestDots, friends, inGroup, kudosGiven, kudosReceived,
//         challengesWon, raidKills, weeksTrained, prs}
const A = (id, name, desc, xp, key, goal, retired = false) => ({ id, name, desc, xp, key, goal, retired });
/** Tiered family: [id, goal, name, desc, xp]. Legacy ids are kept so earners carry over. */
const T = (key, tiers, retired = false) => tiers.map(([id, goal, name, desc, xp]) => ({ id, name, desc, xp, key, goal, retired }));
/** Ten-year tops: 2,500 sessions is five a week for a decade; 520 weeks trained is every week for ten years. */
export const ACHIEVEMENTS = Object.freeze([
  ...T("sessions", [["first-blood", 1, "First Blood", "Finish your first workout.", 50], ["regular", 25, "Regular", "Finish 25 workouts.", 150], ["centurion", 100, "Centurion", "Finish 100 workouts.", 500], ["sessions-250", 250, "Workhorse", "Finish 250 workouts.", 750], ["sessions-500", 500, "Iron Habit", "Finish 500 workouts.", 1000], ["sessions-1000", 1000, "Millennium", "Finish 1,000 workouts.", 1500], ["sessions-1500", 1500, "Lifer", "Finish 1,500 workouts.", 2000], ["sessions-2000", 2000, "Everlasting", "Finish 2,000 workouts.", 3000], ["sessions-2500", 2500, "Decade", "Finish 2,500 workouts: ten years of showing up.", 5000]]),
  ...T("volumeKg", [["ton", 10000, "The Ton", "Move 10,000 kg of clean volume.", 100], ["mountain", 250000, "Mountain Mover", "Move 250,000 kg of clean volume.", 400], ["volumeKg-500000", 500000, "Half Million", "Move 500,000 kg of clean volume.", 800], ["volumeKg-1000000", 1000000, "Million-Kilo Club", "Move 1,000,000 kg of clean volume.", 1500], ["volumeKg-2000000", 2000000, "Two Million", "Move 2,000,000 kg of clean volume.", 2500], ["volumeKg-3500000", 3500000, "Titan", "Move 3,500,000 kg of clean volume.", 3500], ["volumeKg-5000000", 5000000, "Atlas", "Move 5,000,000 kg of clean volume.", 5000]]),
  ...T("prs", [["record-breaker", 10, "Record Breaker", "Set 10 personal records.", 150], ["prs-50", 50, "Record Setter", "Set 50 personal records.", 400], ["prs-100", 100, "Record Maker", "Set 100 personal records.", 800], ["prs-250", 250, "Record Holder", "Set 250 personal records.", 1500], ["prs-500", 500, "Record Legend", "Set 500 personal records.", 3000]]),
  A("dots-200", "Contender", "Reach a weekly DOTS score of 200.", 200, "bestDots", 200, true),
  A("dots-350", "Elite", "Reach a weekly DOTS score of 350.", 500, "bestDots", 350, true),
  ...T("friends", [["party", 1, "Party Up", "Add your first friend.", 50], ["crew", 5, "Crew", "Have 5 friends.", 100], ["friends-15", 15, "Posse", "Have 15 friends.", 200], ["friends-30", 30, "Alliance", "Have 30 friends.", 400], ["friends-50", 50, "Legion", "Have 50 friends.", 800]]),
  A("grouped", "Grouped", "Join a group.", 75, "inGroup", 1),
  ...T("kudosGiven", [["hype", 25, "Hype Machine", "Give 25 kudos.", 75], ["kudosGiven-100", 100, "Hype Squad", "Give 100 kudos.", 200], ["kudosGiven-250", 250, "Hype Leader", "Give 250 kudos.", 400], ["kudosGiven-500", 500, "Hype Legend", "Give 500 kudos.", 800], ["kudosGiven-1000", 1000, "Hype Icon", "Give 1,000 kudos.", 1500], ["kudosGiven-2500", 2500, "Hype Immortal", "Give 2,500 kudos.", 3000]]),
  ...T("kudosReceived", [["crowd-favorite", 25, "Crowd Favorite", "Receive 25 kudos.", 100], ["kudosReceived-100", 100, "Crowd Pleaser", "Receive 100 kudos.", 250], ["kudosReceived-250", 250, "Crowd Star", "Receive 250 kudos.", 500], ["kudosReceived-500", 500, "Crowd Icon", "Receive 500 kudos.", 1000], ["kudosReceived-1000", 1000, "Crowd Legend", "Receive 1,000 kudos.", 2000]]),
  A("duelist", "Duelist", "Win a rival challenge.", 100, "challengesWon", 1, true),
  A("nemesis", "Nemesis", "Win 10 rival challenges.", 300, "challengesWon", 10, true),
  A("slayer", "Boss Slayer", "Help defeat a raid boss.", 150, "raidKills", 1, true),
  ...T("weeksTrained", [["seasoned", 8, "Seasoned", "Train in 8 different weeks.", 200], ["weeksTrained-26", 26, "Half-Year Hero", "Train in 26 different weeks.", 400], ["weeksTrained-52", 52, "Yearling", "Train in 52 different weeks.", 800], ["weeksTrained-104", 104, "Two-Year Strong", "Train in 104 different weeks.", 1200], ["weeksTrained-156", 156, "Three-Year Rock", "Train in 156 different weeks.", 1600], ["weeksTrained-260", 260, "Five-Year Pillar", "Train in 260 different weeks.", 2500], ["weeksTrained-365", 365, "Year of Weeks", "Train in 365 different weeks.", 3000], ["weeksTrained-520", 520, "Decade of Weeks", "Train in 520 different weeks: every week for ten years.", 5000]]),
]);
export function achievementProgress(facts) {
  return ACHIEVEMENTS.map((a) => {
    const have = Number(facts?.[a.key]) || 0;
    return { id: a.id, name: a.name, desc: a.desc, xp: a.xp, goal: a.goal, progress: Math.min(have, a.goal), unlocked: have >= a.goal, retired: a.retired };
  });
}

const QUEST_POOL = Object.freeze([
  { id: "q-days3", name: "Show Up", desc: "Train on 3 days this week.", xp: 100, key: "days", goal: 3 },
  { id: "q-days5", name: "Five Alive", desc: "Train on 5 days this week.", xp: 200, key: "days", goal: 5 },
  { id: "q-kudos5", name: "Spotter", desc: "Give 5 kudos this week.", xp: 50, key: "kudosGiven", goal: 5 },
  { id: "q-pr", name: "New Heights", desc: "Set a personal record this week.", xp: 100, key: "prs", goal: 1 },
  { id: "q-rel", name: "Pull Your Weight", desc: "Move 100x your bodyweight this week.", xp: 150, key: "relVolume", goal: 100 },
]);
/** Three quests per week, chosen deterministically so every player sees the same set. */
export function weeklyQuests(epochSec, weekFacts = {}) {
  const w = weekIndex(epochSec), picks = [];
  for (let i = 0; picks.length < 3; i++) {
    const q = QUEST_POOL[(w * 2 + i * 3) % QUEST_POOL.length]; // 7.60.0: 5 quests (raid and duel quests retired)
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
    achievements: () => call("social/achievements"),
  };
}
function safeStorage() {
  try { return globalThis.localStorage || null; } catch { return null; }
}
