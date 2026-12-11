// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
// D1 handlers for /api/endgame/social/* and raid/contributors.
// Scores are always recomputed from stored workout logs, never trusted from clients.
import { byId } from "./endgame-engine.mjs";
import {
  KUDOS, CHALLENGE_METRICS, BOARD_METRICS, CHALLENGE_REWARD_XP, WEEK_SECS,
  weekStart, weeklyScores, rankBoard, resolveChallenge, feedEvents,
  auditSessions, dotsCoefficient, achievementProgress, weeklyQuests, DEFAULT_BODYWEIGHT_KG, ACHIEVEMENTS,
} from "./social.mjs";
import { weekStart as raidWeek } from "./raid-rules.mjs";

export const patternOf = (id) => byId(id)?.pattern || "";
const q = (db, sql, ...args) => db.prepare(sql).bind(...args);
const fail = (msg) => { throw Error("Invalid " + msg); };
const FEED_DAYS = 14, KUDOS_PER_DAY = 200;
export const REPORT_REASONS = ["Harassment or bullying", "Hate or abuse", "Spam", "Inappropriate name or content", "Cheating or fake workouts", "Other"];
const REPORTS_PER_DAY = 20, CHALLENGES_PER_WEEK = 10;
export const FLAG_REPORTERS = 3, FLAG_DAYS = 30;
// A report only counts toward quarantine from an account at least this old, so a handful of
// throwaway sign-ins cannot hide someone from feeds and boards.
export const MIN_REPORTER_AGE_DAYS = 7;

export async function friendIds(db, user) {
  const { results } = await q(db, "SELECT CASE WHEN requester=? THEN recipient ELSE requester END AS id FROM ef_friendships WHERE accepted=1 AND (requester=? OR recipient=?)", user, user, user).all();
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
async function blockedPair(db, a, b) {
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
  const { results } = await q(db, "SELECT b.blocked AS id,a.display_name AS name FROM ef_blocks b JOIN ef_accounts a ON a.id=b.blocked WHERE b.blocker=? ORDER BY a.display_name", user).all();
  return { blocked: results };
}
export async function reportUser(db, user, body, epoch) {
  const reason = String(body.reason || "");
  if (!REPORT_REASONS.includes(reason)) fail("report: pick a reason.");
  const target = String(body.targetId || "") || null, eventId = String(body.eventId || "") || null;
  if (!target && !eventId) fail("report: nothing to report.");
  if (target && (target === user || !(await accountExists(db, target)))) fail("report: unknown player.");
  const detail = String(body.detail || "").slice(0, 500);
  const day = await q(db, "SELECT count(*) AS n FROM ef_reports WHERE reporter=? AND created_at>?", user, epoch - 86400).first();
  if (day.n >= REPORTS_PER_DAY) fail("report: daily report limit reached.");
  const id = crypto.randomUUID();
  await q(db, "INSERT INTO ef_reports(id,reporter,target_id,event_id,reason,detail,created_at) VALUES(?,?,?,?,?,?,?)", id, user, target, eventId, reason, detail, epoch).run();
  return { ok: true, id };
}
export async function guildIds(db, user) {
  const { results } = await q(db, "SELECT m.user_id AS id FROM ef_guild_members m WHERE m.guild_id=(SELECT guild_id FROM ef_guild_members WHERE user_id=?)", user).all();
  return results.map((r) => r.id);
}
/** id -> {id,name,player,profile}; missing state yields player null. */
async function loadPeople(db, ids) {
  const out = new Map();
  if (!ids.length) return out;
  const { results } = await q(db, `SELECT a.id,a.display_name,s.data,p.bodyweight_kg,p.sex FROM ef_accounts a
    LEFT JOIN ef_state s ON s.user_id=a.id LEFT JOIN ef_social_profiles p ON p.user_id=a.id
    WHERE a.id IN (SELECT value FROM json_each(?))`, JSON.stringify([...new Set(ids)])).all();
  for (const r of results) {
    let player = null;
    try { player = JSON.parse(r.data || "null")?.players?.[0] || null; } catch {}
    out.set(r.id, { id: r.id, name: r.display_name, player, profile: { bodyweightKg: r.bodyweight_kg, sex: r.sex || "m" } });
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
  const ids = [user, ...(await friendIds(db, user)), ...(await guildIds(db, user))];
  const people = await loadPeople(db, ids);
  const blocked = await blockedIds(db, user), blockers = await blockedByIds(db, user), flagged = await flaggedIds(db, epoch);
  const since = (epoch - FEED_DAYS * 86400) * 1000;
  const events = [];
  for (const p of people.values()) {
    if (!p.player) continue;
    // Your own posts always show; blocked (either direction) and quarantined accounts never do.
    if (p.id !== user && (blocked.has(p.id) || blockers.has(p.id) || flagged.has(p.id))) continue;
    events.push(...feedEvents(p.id, p.name, p.player, { sinceMs: since, patternOf, bodyweightKg: p.profile.bodyweightKg }));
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
  if (flagged.has(owner)) fail("event: this workout is no longer available.");
  const allowed = new Set([...(await friendIds(db, user)), ...(await guildIds(db, user))]);
  if (!allowed.has(owner)) fail("event: only friends and guildmates can react.");
  if (await blockedPair(db, user, owner)) fail("event: only friends and guildmates can react.");
  const person = (await loadPeople(db, [owner])).get(owner);
  if (!person?.player?.sessions?.some((s) => s.id === sessionId)) fail("event: workout not found.");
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
export async function leaderboard(db, user, scope, metric, epoch) {
  if (!["friends", "guild"].includes(scope)) fail("leaderboard scope.");
  if (!BOARD_METRICS.includes(metric)) fail("leaderboard metric.");
  const ids = scope === "friends" ? [user, ...(await friendIds(db, user))] : await guildIds(db, user);
  if (scope === "guild" && !ids.length) return { scope, metric, week: weekStart(epoch), entries: [], inGuild: false };
  const people = await loadPeople(db, ids);
  const blocked = await blockedIds(db, user), blockers = await blockedByIds(db, user), flagged = await flaggedIds(db, epoch);
  const entries = [...people.values()]
    .filter((p) => p.id === user || (!blocked.has(p.id) && !blockers.has(p.id) && !flagged.has(p.id)))
    .map((p) => ({ id: p.id, name: p.name, me: p.id === user, scores: scoresFor(p, epoch) }));
  return { scope, metric, week: weekStart(epoch), resetsAt: weekStart(epoch) + WEEK_SECS, entries: rankBoard(entries, metric), quarantined: flagged.has(user) };
}

// ------------------------------------------------------------ rival challenges
export async function createChallenge(db, user, body, epoch) {
  const opponent = String(body.opponentId || ""), metric = String(body.metric || "relVolume");
  if (!CHALLENGE_METRICS.includes(metric)) fail("challenge metric.");
  if (!(await friendIds(db, user)).includes(opponent)) fail("challenge: you can only challenge accepted friends.");
  if (await blockedPair(db, user, opponent)) fail("challenge: you cannot challenge this player right now.");
  const flagged = await flaggedIds(db, epoch);
  if (flagged.has(user)) fail("challenge: social actions are paused on your account while reports are reviewed.");
  if (flagged.has(opponent)) fail("challenge: you cannot challenge this player right now.");
  const week = await q(db, "SELECT count(*) AS n FROM ef_challenges WHERE challenger=? AND week=?", user, weekStart(epoch)).first();
  if (week.n >= CHALLENGES_PER_WEEK) fail("challenge: too many duels this week (10 max).");
  const id = crypto.randomUUID();
  const r = await q(db, "INSERT OR IGNORE INTO ef_challenges(id,challenger,opponent,metric,week,status,created_at) VALUES(?,?,?,?,?,'pending',?)",
    id, user, opponent, metric, weekStart(epoch), epoch).run();
  if (!r.meta.changes) fail("challenge: you already have a challenge with this friend this week.");
  return { ok: true, id };
}
export async function respondChallenge(db, user, body, epoch) {
  if (typeof body.id !== "string" || typeof body.accept !== "boolean") fail("challenge response.");
  const pair = await q(db, "SELECT challenger,opponent FROM ef_challenges WHERE id=?", body.id).first();
  if (pair) {
    const flagged = await flaggedIds(db, epoch);
    if (flagged.has(pair.challenger) || flagged.has(pair.opponent)) fail("challenge: not found or no longer pending.");
  }
  const r = await q(db, "UPDATE ef_challenges SET status=? WHERE id=? AND opponent=? AND status='pending' AND week=?",
    body.accept ? "active" : "declined", body.id, user, weekStart(epoch)).run();
  if (!r.meta.changes) fail("challenge: not found or no longer pending.");
  return { ok: true };
}
export async function listChallenges(db, user, epoch) {
  const current = weekStart(epoch);
  await q(db, "UPDATE ef_challenges SET status='declined' WHERE status='pending' AND week<?", current).run();
  const { results } = await q(db, "SELECT * FROM ef_challenges WHERE challenger=? OR opponent=? ORDER BY week DESC,created_at DESC LIMIT 50", user, user).all();
  const people = await loadPeople(db, results.flatMap((c) => [c.challenger, c.opponent]));
  const out = [];
  for (const c of results) {
    const a = people.get(c.challenger), b = people.get(c.opponent);
    if (c.status === "active" && c.week < current && a && b) {
      const at = c.week + WEEK_SECS - 1, sa = scoresFor(a, at)[c.metric], sb = scoresFor(b, at)[c.metric];
      const result = resolveChallenge({ [c.metric]: sa }, { [c.metric]: sb }, c.metric);
      c.winner = result === "tie" ? "tie" : result === "challenger" ? c.challenger : c.opponent;
      c.challenger_score = sa; c.opponent_score = sb; c.status = "done";
      await q(db, "UPDATE ef_challenges SET status='done',winner=?,challenger_score=?,opponent_score=? WHERE id=? AND status='active'", c.winner, sa, sb, c.id).run();
    }
    const live = c.status === "active" && a && b;
    const myScore = live ? scoresFor(c.challenger === user ? a : b, epoch)[c.metric] : (c.challenger === user ? c.challenger_score : c.opponent_score);
    const theirScore = live ? scoresFor(c.challenger === user ? b : a, epoch)[c.metric] : (c.challenger === user ? c.opponent_score : c.challenger_score);
    const outcome = c.status !== "done" ? null : c.winner === "tie" ? "tie" : c.winner === user ? "win" : "loss";
    out.push({
      id: c.id, metric: c.metric, week: c.week, status: c.status, incoming: c.opponent === user && c.status === "pending",
      rival: { id: c.challenger === user ? c.opponent : c.challenger, name: (c.challenger === user ? b : a)?.name || "Former friend" },
      myScore: myScore ?? null, theirScore: theirScore ?? null, outcome,
      rewardXp: outcome ? CHALLENGE_REWARD_XP[outcome] : 0, endsAt: c.week + WEEK_SECS,
    });
  }
  return { challenges: out };
}

// ------------------------------------------------------------ achievements + quests
export function lifetimeFacts(player, profile) {
  const audit = auditSessions(player, { bodyweightKg: profile.bodyweightKg || null, patternOf });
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
  const base = person?.player ? lifetimeFacts(person.player, person.profile) : { sessions: 0, volumeKg: 0, prs: 0, bestDots: 0, weeksTrained: 0 };
  const week = weekStart(epoch);
  const c = await q(db, `SELECT
    (SELECT count(*) FROM ef_kudos WHERE user_id=?) AS kudosGiven,
    (SELECT count(*) FROM ef_kudos WHERE owner=?) AS kudosReceived,
    (SELECT count(*) FROM ef_challenges WHERE winner=?) AS challengesWon,
    (SELECT count(*) FROM ef_raid_rewards WHERE user_id=? AND won=1) AS raidKills,
    EXISTS(SELECT 1 FROM ef_guild_members WHERE user_id=?) AS inGuild,
    (SELECT count(*) FROM ef_kudos WHERE user_id=? AND created_at>=?) AS weekKudos,
    (SELECT coalesce(sum(damage),0) FROM ef_raid_hits WHERE user_id=? AND week=?) AS weekRaid,
    (SELECT count(*) FROM ef_challenges WHERE (challenger=? OR opponent=?) AND week=? AND status IN ('active','done')) AS weekChallenges`,
    user, user, user, user, user, user, week, user, raidWeek(epoch), user, user, week).first();
  const facts = { ...base, friends: (await friendIds(db, user)).length, inGuild: c.inGuild ? 1 : 0,
    kudosGiven: c.kudosGiven, kudosReceived: c.kudosReceived, challengesWon: c.challengesWon, raidKills: c.raidKills };
  const list = achievementProgress(facts);
  const newly = list.filter((a) => a.unlocked).map((a) => a.id);
  if (newly.length) await db.batch(newly.map((id) => q(db, "INSERT OR IGNORE INTO ef_achievements(user_id,achievement,unlocked_at) VALUES(?,?,?)", user, id, epoch)));
  const { results } = await q(db, "SELECT achievement,unlocked_at FROM ef_achievements WHERE user_id=?", user).all();
  const at = new Map(results.map((r) => [r.achievement, r.unlocked_at]));
  // Once unlocked, always unlocked (even if a friend is later removed).
  for (const a of list) if (at.has(a.id)) { a.unlocked = true; a.progress = a.goal; a.unlockedAt = at.get(a.id); }
  const ws = person ? scoresFor(person, epoch) : { days: 0, prs: 0, relVolume: 0 };
  const quests = weeklyQuests(epoch, { days: ws.days, prs: ws.prs, relVolume: ws.relVolume, kudosGiven: c.weekKudos, raidDamage: c.weekRaid, challenges: c.weekChallenges });
  return { achievements: list, quests, facts, xp: list.filter((a) => a.unlocked).reduce((n, a) => n + a.xp, 0) };
}

// Duel and social-achievement XP for the hero (client: local-game.mjs creditSocialXp). Both sources are persisted
// once settled, so the total only grows. Finished duels are settled first, as listChallenges does.
export async function socialXp(db, user, epoch) {
  await listChallenges(db, user, epoch);
  const { results: duels } = await q(db, "SELECT winner FROM ef_challenges WHERE status='done' AND (challenger=? OR opponent=?)", user, user).all();
  const challengeXp = duels.reduce((n, c) => n + CHALLENGE_REWARD_XP[c.winner === "tie" ? "tie" : c.winner === user ? "win" : "loss"], 0);
  const xpById = new Map(ACHIEVEMENTS.map((a) => [a.id, a.xp]));
  const { results: unlocked } = await q(db, "SELECT achievement FROM ef_achievements WHERE user_id=?", user).all();
  const achievementXp = unlocked.reduce((n, r) => n + (xpById.get(r.achievement) || 0), 0);
  return { xp: challengeXp + achievementXp, challengeXp, achievementXp };
}

// ------------------------------------------------------------ guild raid breakdown
export async function raidContributors(db, user, epoch) {
  const owner = (await q(db, "SELECT guild_id FROM ef_guild_members WHERE user_id=?", user).first())?.guild_id || "solo:" + user;
  const week = raidWeek(epoch);
  const raid = await q(db, "SELECT boss,hp,damage,defeated FROM ef_raids WHERE owner=? AND week=?", owner, week).first();
  const { results } = await q(db, "SELECT h.user_id AS id,a.display_name AS name,sum(h.damage) AS damage,count(*) AS hits FROM ef_raid_hits h JOIN ef_accounts a ON a.id=h.user_id WHERE h.owner=? AND h.week=? GROUP BY h.user_id ORDER BY damage DESC", owner, week).all();
  return { week, raid: raid || null, contributors: results.map((r) => ({ ...r, me: r.id === user, share: raid?.damage ? Math.round((r.damage / raid.damage) * 1000) / 10 : 0 })) };
}
