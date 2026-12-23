// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
// D1 handlers for /api/endgame/social/*.
// Scores are always recomputed from stored workout logs, never trusted from clients.
import { unpackState } from "./state-store.mjs";
import { byId } from "./endgame-engine.mjs";
import { publicName } from "./names.mjs";
import {
  KUDOS, BOARD_METRICS, CHALLENGE_REWARD_XP, WEEK_SECS,
  weekStart, weeklyScores, rankBoard, resolveChallenge, feedEvents,
  auditSessions, dotsCoefficient, achievementProgress, weeklyQuests, DEFAULT_BODYWEIGHT_KG, ACHIEVEMENTS,
} from "./social.mjs";

export const patternOf = (id) => byId(id)?.pattern || "";
const q = (db, sql, ...args) => db.prepare(sql).bind(...args);
const fail = (msg) => { throw Error("Invalid " + msg); };
const FEED_DAYS = 14, KUDOS_PER_DAY = 200;
export const REPORT_REASONS = ["Harassment or bullying", "Hate or abuse", "Spam", "Inappropriate name or content", "Cheating or fake workouts", "Other"];
const REPORTS_PER_DAY = 20;
export const FLAG_REPORTERS = 3, FLAG_DAYS = 30;
// A report only counts toward quarantine from an account at least this old, so a handful of
// throwaway sign-ins cannot hide someone from feeds and boards.
export const MIN_REPORTER_AGE_DAYS = 7;

export async function friendIds(db, user) {
  const { results } = await q(db, "SELECT CASE WHEN requester=? THEN recipient ELSE requester END AS id FROM ef_friendships WHERE accepted=1 AND (requester=? OR recipient=?)", user, user, user).all();
  return results.map((r) => r.id);
}
/**
 * The pool for the public board: accounts that saved since the week began. A score this week needs a save this week, so
 * nobody with a score is left out, and the board reads this week's active accounts instead of every account there is.
 */
async function publicIds(db, epoch) {
  const { results } = await q(db, "SELECT user_id AS id FROM ef_state WHERE updated_at>=?", weekStart(epoch)).all();
  return results.map((r) => r.id);
}
/** Accounts this user blocked. */
export async function blockedIds(db, user) {
  const { results } = await q(db, "SELECT blocked AS id FROM ef_blocks WHERE blocker=?", user).all();
  return new Set(results.map((r) => r.id));
}
/** Accounts that blocked this user. */
async function blockedByIds(db, user) {
  const { results } = await q(db, "SELECT blocker AS id FROM ef_blocks WHERE blocked=?", user).all();
  return new Set(results.map((r) => r.id));
}
export async function blockedPair(db, a, b) {
  return !!(await q(db, "SELECT 1 AS x FROM ef_blocks WHERE (blocker=? AND blocked=?) OR (blocker=? AND blocked=?)", a, b, b, a).first());
}
/** Abuse-flagged accounts: reported by 3+ distinct players (accounts at least MIN_REPORTER_AGE_DAYS old) in the last 30 days. Quarantined from feeds and boards. */
export async function flaggedIds(db, epoch) {
  const { results } = await q(db, "SELECT r.target_id AS id FROM ef_reports r JOIN ef_accounts a ON a.id=r.reporter WHERE r.target_id IS NOT NULL AND r.created_at>? AND a.created_at<=? GROUP BY r.target_id HAVING COUNT(DISTINCT r.reporter)>=?", epoch - FLAG_DAYS * 86400, epoch - MIN_REPORTER_AGE_DAYS * 86400, FLAG_REPORTERS).all();
  return new Set(results.map((r) => r.id));
}
async function accountExists(db, id) {
  return !!(await q(db, "SELECT 1 AS x FROM ef_accounts WHERE id=?", id).first());
}
export async function setBlock(db, user, body, epoch) {
  const target = String(body.targetId || ""), block = body.block !== false;
  if (!target || target === user || !(await accountExists(db, target))) fail("block: unknown player.");
  if (block) await q(db, "INSERT OR IGNORE INTO ef_blocks(blocker,blocked,created_at) VALUES(?,?,?)", user, target, epoch).run();
  else await q(db, "DELETE FROM ef_blocks WHERE blocker=? AND blocked=?", user, target).run();
  return { ok: true, blocked: block };
}
export async function listBlocks(db, user) {
  const { results } = await q(db, "SELECT b.blocked AS id,a.display_name AS name,a.public_name AS chosen FROM ef_blocks b JOIN ef_accounts a ON a.id=b.blocked WHERE b.blocker=?", user).all();
  return { blocked: results.map((r) => ({ id: r.id, name: publicName(r.name, r.id, r.chosen) })).sort((a, b) => a.name.localeCompare(b.name)) };
}
export async function reportUser(db, user, body, epoch) {
  const reason = String(body.reason || "");
  if (!REPORT_REASONS.includes(reason)) fail("report: pick a reason.");
  const target = String(body.targetId || "") || null, eventId = String(body.eventId || "") || null;
  if (!target && !eventId) fail("report: nothing to report.");
  if (eventId && (eventId.length > 200 || !/^[^:]+:.+$/.test(eventId))) fail("report: unknown post.");
  if (target && (target === user || !(await accountExists(db, target)))) fail("report: unknown player.");
  const detail = String(body.detail || "").slice(0, 500);
  const day = await q(db, "SELECT count(*) AS n FROM ef_reports WHERE reporter=? AND created_at>?", user, epoch - 86400).first();
  if (day.n >= REPORTS_PER_DAY) fail("report: daily report limit reached.");
  const id = crypto.randomUUID();
  await q(db, "INSERT INTO ef_reports(id,reporter,target_id,event_id,reason,detail,created_at) VALUES(?,?,?,?,?,?,?)", id, user, target, eventId, reason, detail, epoch).run();
  return { ok: true, id };
}
export async function groupIds(db, user) {
  const { results } = await q(db, "SELECT m.user_id AS id FROM ef_group_members m WHERE m.group_id=(SELECT group_id FROM ef_group_members WHERE user_id=?)", user).all();
  return results.map((r) => r.id);
}
/** id -> {id,name,player,profile}; missing state yields player null. */
async function loadPeople(db, ids) {
  const out = new Map();
  if (!ids.length) return out;
  const { results } = await q(db, `SELECT a.id,a.display_name,a.public_name,s.data,p.bodyweight_kg,p.sex FROM ef_accounts a
    LEFT JOIN ef_state s ON s.user_id=a.id LEFT JOIN ef_social_profiles p ON p.user_id=a.id
    WHERE a.id IN (SELECT value FROM json_each(?))`, JSON.stringify([...new Set(ids)])).all();
  for (const r of results) {
    let player = null;
    try { player = (await unpackState(r.data))?.players?.[0] || null; } catch {}
    out.set(r.id, { id: r.id, name: publicName(r.display_name, r.id, r.public_name), player, profile: { bodyweightKg: r.bodyweight_kg, sex: r.sex || "m" } });
  }
  return out;
}
const scoresFor = (person, epoch) => person.player
  ? weeklyScores(person.player, person.profile, epoch, patternOf)
  : { week: weekStart(epoch), normalized: false, dots: 0, relVolume: 0, days: 0, volumeKg: 0, sets: 0, prs: 0, flagged: 0 };

// ------------------------------------------------------------ profile
export async function getProfile(db, user, epoch) {
  const row = await q(db, "SELECT bodyweight_kg,sex FROM ef_social_profiles WHERE user_id=?", user).first();
  // Only the account holder sees this flag; other players never learn it.
  return { bodyweightKg: row?.bodyweight_kg ?? null, sex: row?.sex || "m", quarantined: (await flaggedIds(db, epoch)).has(user) };
}
export async function setProfile(db, user, body, epoch) {
  const bw = body.bodyweightKg == null ? null : Number(body.bodyweightKg);
  if (bw !== null && !(bw >= 30 && bw <= 300)) fail("bodyweight: use 30–300 kg.");
  const sex = body.sex === "f" ? "f" : body.sex === "m" || body.sex == null ? "m" : fail("sex.");
  await q(db, "INSERT INTO ef_social_profiles(user_id,bodyweight_kg,sex,updated_at) VALUES(?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET bodyweight_kg=excluded.bodyweight_kg,sex=excluded.sex,updated_at=excluded.updated_at",
    user, bw === null ? null : Math.round(bw * 10) / 10, sex, epoch).run();
  return { ok: true, profile: { bodyweightKg: bw === null ? null : Math.round(bw * 10) / 10, sex } };
}

// ------------------------------------------------------------ feed + kudos
export async function feed(db, user, epoch) {
  const ids = [user, ...(await friendIds(db, user)), ...(await groupIds(db, user))];
  const people = await loadPeople(db, ids);
  const blocked = await blockedIds(db, user), blockers = await blockedByIds(db, user), flagged = await flaggedIds(db, epoch);
  const since = (epoch - FEED_DAYS * 86400) * 1000;
  const events = [];
  for (const p of people.values()) {
    if (!p.player) continue;
    // Your own posts always show; blocked (either direction) and quarantined accounts never do.
    if (p.id !== user && (blocked.has(p.id) || blockers.has(p.id) || flagged.has(p.id))) continue;
    const mine = feedEvents(p.id, p.name, p.player, { sinceMs: since, patternOf, bodyweightKg: p.profile.bodyweightKg, nowMs: epoch * 1000 });
    // Only your own posts carry their weight moved: a board value is that weight divided by bodyweight, so the two
    // together would hand a friend's or groupmate's bodyweight to anyone who can see both.
    if (p.id !== user) for (const e of mine) delete e.volumeKg;
    events.push(...mine);
  }
  events.sort((a, b) => b.at - a.at);
  const top = events.slice(0, 100);
  const { results } = await q(db, "SELECT event_id,user_id,emoji FROM ef_kudos WHERE event_id IN (SELECT value FROM json_each(?))", JSON.stringify(top.map((e) => e.id))).all();
  for (const e of top) {
    const mine = results.filter((k) => k.event_id === e.id);
    e.kudos = Object.fromEntries(KUDOS.map((k) => [k, mine.filter((m) => m.emoji === k).length]).filter(([, n]) => n));
    e.myKudos = mine.find((k) => k.user_id === user)?.emoji || null;
    e.mine = e.user === user;
  }
  return { events: top };
}
export async function kudos(db, user, body, epoch) {
  const eventId = String(body.eventId || ""), emoji = String(body.emoji || "");
  if (!KUDOS.includes(emoji)) fail("reaction.");
  const sep = eventId.indexOf(":");
  if (sep < 1 || eventId.length > 200) fail("event.");
  const owner = eventId.slice(0, sep), sessionId = eventId.slice(sep + 1);
  if (owner === user) fail("event: you cannot react to your own workout.");
  const flagged = await flaggedIds(db, epoch);
  if (flagged.has(user)) fail("reaction: social actions are paused on your account while reports are reviewed.");
  // A quarantined owner reads exactly like a block or a stranger: nobody learns which it is.
  if (flagged.has(owner)) fail("event: only friends and groupmates can react.");
  const allowed = new Set([...(await friendIds(db, user)), ...(await groupIds(db, user))]);
  if (!allowed.has(owner)) fail("event: only friends and groupmates can react.");
  if (await blockedPair(db, user, owner)) fail("event: only friends and groupmates can react.");
  // Only a workout the feed shows can be reacted to: recent, already finished, with sets that passed the checks.
  const person = (await loadPeople(db, [owner])).get(owner);
  const shown = person?.player ? feedEvents(owner, person.name, person.player, { sinceMs: (epoch - FEED_DAYS * 86400) * 1000, patternOf, bodyweightKg: person.profile.bodyweightKg, nowMs: epoch * 1000 }) : [];
  if (!shown.some((e) => e.id === `${owner}:${sessionId}`)) fail("event: workout not found.");
  const existing = await q(db, "SELECT emoji FROM ef_kudos WHERE event_id=? AND user_id=?", eventId, user).first();
  if (existing?.emoji === emoji) {
    await q(db, "DELETE FROM ef_kudos WHERE event_id=? AND user_id=?", eventId, user).run();
    return { ok: true, removed: true };
  }
  if (!existing) {
    const today = await q(db, "SELECT count(*) AS n FROM ef_kudos WHERE user_id=? AND created_at>?", user, epoch - 86400).first();
    if (today.n >= KUDOS_PER_DAY) fail("reaction: daily kudos limit reached.");
  }
  await q(db, "INSERT INTO ef_kudos(event_id,owner,user_id,emoji,created_at) VALUES(?,?,?,?,?) ON CONFLICT(event_id,user_id) DO UPDATE SET emoji=excluded.emoji",
    eventId, owner, user, emoji, epoch).run();
  return { ok: true };
}

// ------------------------------------------------------------ leaderboards
/** Listed to strangers only when the save says so or says nothing; any other value (false, "false", 0) keeps the player off. */
const isPublic = (player) => { const v = player?.port?.game?.isPublic; return v === undefined || v === null || v === true; };
/** The public board shows the week's top 50 accounts, plus the viewer wherever they rank. */
export const PUBLIC_BOARD_SIZE = 50;
export async function leaderboard(db, user, scope, metric, epoch) {
  if (!["friends", "group", "public"].includes(scope)) fail("leaderboard scope.");
  if (!BOARD_METRICS.includes(metric)) fail("leaderboard metric.");
  const ids = scope === "friends" ? [user, ...(await friendIds(db, user))] : scope === "group" ? await groupIds(db, user) : [user, ...(await publicIds(db, epoch))];
  if (scope === "group" && !ids.length) return { scope, metric, week: weekStart(epoch), entries: [], inGroup: false };
  const people = await loadPeople(db, ids);
  const blocked = await blockedIds(db, user), blockers = await blockedByIds(db, user), flagged = await flaggedIds(db, epoch);
  const entries = [...people.values()]
    .filter((p) => p.id === user || (!blocked.has(p.id) && !blockers.has(p.id) && !flagged.has(p.id)))
    // "Public profile" off: friends and groupmates still see you, strangers don't.
    .filter((p) => scope !== "public" || p.id === user || isPublic(p.player))
    .map((p) => ({ id: p.id, name: p.name, me: p.id === user, scores: scoresFor(p, epoch) }));
  // Others get the ranked number and the record count only. Volume next to volume per bodyweight would give away a bodyweight.
  let board = rankBoard(entries, metric).map((e) => (e.me ? e : { ...e, scores: { prs: e.scores.prs } }));
  if (scope === "public") {
    const me = board.find((e) => e.me);
    board = board.slice(0, PUBLIC_BOARD_SIZE);
    if (me && !board.some((e) => e.me)) board.push(me);
  }
  return { scope, metric, week: weekStart(epoch), resetsAt: weekStart(epoch) + WEEK_SECS, entries: board, quarantined: flagged.has(user) };
}

// ------------------------------------------------------------ past rival challenges
// Friend duels were removed in 7.60.0: nobody can start or accept one now. Duels that were already running still
// settle once their week ends (and stale pending ones close), so the XP they earned reaches socialXp below.
async function settleChallenges(db, user, epoch) {
  const current = weekStart(epoch);
  await q(db, "UPDATE ef_challenges SET status='declined' WHERE status='pending' AND week<?", current).run();
  const { results } = await q(db, "SELECT * FROM ef_challenges WHERE status='active' AND week<? AND (challenger=? OR opponent=?)", current, user, user).all();
  if (!results.length) return;
  const people = await loadPeople(db, results.flatMap((c) => [c.challenger, c.opponent]));
  for (const c of results) {
    const a = people.get(c.challenger), b = people.get(c.opponent);
    if (!a || !b) continue;
    const at = c.week + WEEK_SECS - 1, sa = scoresFor(a, at)[c.metric], sb = scoresFor(b, at)[c.metric];
    const result = resolveChallenge({ [c.metric]: sa }, { [c.metric]: sb }, c.metric);
    const winner = result === "tie" ? "tie" : result === "challenger" ? c.challenger : c.opponent;
    await q(db, "UPDATE ef_challenges SET status='done',winner=?,challenger_score=?,opponent_score=? WHERE id=? AND status='active'", winner, sa, sb, c.id).run();
  }
}

// ------------------------------------------------------------ achievements + quests
const CLOSED_TO_NEW = new Set(ACHIEVEMENTS.filter((a) => a.retired && a.key === "bestDots").map((a) => a.id));
export function lifetimeFacts(player, profile, nowMs = null) {
  const audit = auditSessions(player, { bodyweightKg: profile.bodyweightKg || null, patternOf, nowMs });
  const coeff = dotsCoefficient(profile.bodyweightKg || DEFAULT_BODYWEIGHT_KG, profile.sex);
  const weeks = new Map();
  let volumeKg = 0, prs = 0, sessions = 0;
  for (const s of audit.sessions) {
    if (!s.sets.length) continue;
    sessions++; prs += s.prs.length;
    const wk = weekStart(s.finished / 1000), best = weeks.get(wk) || new Map();
    for (const t of s.sets) {
      volumeKg += (t.weightKg > 0 ? t.weightKg : (profile.bodyweightKg || DEFAULT_BODYWEIGHT_KG) * 0.65) * t.reps;
      if (t.weightKg > 0) best.set(t.exercise, Math.max(best.get(t.exercise) || 0, t.e1rm));
    }
    weeks.set(wk, best);
  }
  let bestDots = 0;
  for (const best of weeks.values())
    bestDots = Math.max(bestDots, [...best.values()].sort((a, b) => b - a).slice(0, 3).reduce((x, y) => x + y, 0) * coeff);
  return { sessions, volumeKg: Math.round(volumeKg), prs, bestDots: Math.round(bestDots), weeksTrained: weeks.size };
}
export async function achievements(db, user, epoch) {
  const person = (await loadPeople(db, [user])).get(user);
  const base = person?.player ? lifetimeFacts(person.player, person.profile, epoch * 1000) : { sessions: 0, volumeKg: 0, prs: 0, bestDots: 0, weeksTrained: 0 };
  const week = weekStart(epoch);
  const c = await q(db, `SELECT
    (SELECT count(*) FROM ef_kudos WHERE user_id=?) AS kudosGiven,
    (SELECT count(*) FROM ef_kudos WHERE owner=?) AS kudosReceived,
    (SELECT count(*) FROM ef_challenges WHERE winner=?) AS challengesWon,
    (SELECT count(*) FROM ef_raid_rewards WHERE user_id=? AND won=1) AS raidKills,
    EXISTS(SELECT 1 FROM ef_group_members WHERE user_id=?) AS inGroup,
    (SELECT count(*) FROM ef_kudos WHERE user_id=? AND created_at>=?) AS weekKudos`,
    user, user, user, user, user, user, week).first();
  const facts = { ...base, friends: (await friendIds(db, user)).length, inGroup: c.inGroup ? 1 : 0,
    kudosGiven: c.kudosGiven, kudosReceived: c.kudosReceived, challengesWon: c.challengesWon, raidKills: c.raidKills };
  const list = achievementProgress(facts);
  // A retired achievement is not handed out afresh from a number that can still grow (the DOTS ones); duel and raid
  // records are closed, so whoever earned those before they were retired still gets the badge.
  const newly = list.filter((a) => a.unlocked && !CLOSED_TO_NEW.has(a.id)).map((a) => a.id);
  if (newly.length) await db.batch(newly.map((id) => q(db, "INSERT OR IGNORE INTO ef_achievements(user_id,achievement,unlocked_at) VALUES(?,?,?)", user, id, epoch)));
  const { results } = await q(db, "SELECT achievement,unlocked_at FROM ef_achievements WHERE user_id=?", user).all();
  const at = new Map(results.map((r) => [(r.achievement === "guilded" ? "grouped" : r.achievement), r.unlocked_at]));
  // Once unlocked, always unlocked (even if a friend is later removed).
  for (const a of list) { if (at.has(a.id)) { a.unlocked = true; a.progress = a.goal; a.unlockedAt = at.get(a.id); } else if (CLOSED_TO_NEW.has(a.id)) a.unlocked = false; }
  // Duel and raid achievements were retired in 7.60.0: they stay (and keep their XP) for players who earned them.
  const shown = list.filter((a) => !a.retired || a.unlocked);
  const ws = person ? scoresFor(person, epoch) : { days: 0, prs: 0, relVolume: 0 };
  const quests = weeklyQuests(epoch, { days: ws.days, prs: ws.prs, relVolume: ws.relVolume, kudosGiven: c.weekKudos });
  return { achievements: shown, quests, facts, xp: list.filter((a) => a.unlocked).reduce((n, a) => n + a.xp, 0) };
}

// Duel and social-achievement XP for the hero (client: local-game.mjs creditSocialXp). Both sources are persisted
// once settled, so the total only grows. Duels left over from before 7.60.0 are settled first.
export async function socialXp(db, user, epoch) {
  await settleChallenges(db, user, epoch);
  const { results: duels } = await q(db, "SELECT winner FROM ef_challenges WHERE status='done' AND (challenger=? OR opponent=?)", user, user).all();
  const challengeXp = duels.reduce((n, c) => n + CHALLENGE_REWARD_XP[c.winner === "tie" ? "tie" : c.winner === user ? "win" : "loss"], 0);
  const xpById = new Map(ACHIEVEMENTS.map((a) => [a.id, a.xp]));
  const { results: unlocked } = await q(db, "SELECT achievement FROM ef_achievements WHERE user_id=?", user).all();
  const achievementXp = unlocked.reduce((n, r) => n + (xpById.get(r.achievement === "guilded" ? "grouped" : r.achievement) || 0), 0);
  return { xp: challengeXp + achievementXp, challengeXp, achievementXp };
}

