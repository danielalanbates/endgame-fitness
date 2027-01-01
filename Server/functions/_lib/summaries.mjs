// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
// What one save adds up to for other players: the week's score, lifetime totals and recent workouts (ef_summaries).
// A board, a feed and a friends list read these rows. A row is worked out from the whole save the first time it is
// asked for after that save changed, so a save is unpacked once per change instead of once per reader.
import { joinRows } from "./state-store.mjs";
import { byId, stats, completedSets, level as heroLevelForXp } from "./endgame-engine.mjs";
import { publicName } from "./names.mjs";
import { weekStart, weeklyScores, feedEvents } from "./social.mjs";

export const patternOf = (id) => byId(id)?.pattern || "";
export const FEED_DAYS = 14;
const q = (db, sql, ...args) => db.prepare(sql).bind(...args);
const inList = (ids) => JSON.stringify([...new Set(ids)]);

/** The level the player sees on their own screen, from the save (bounded: it is their own number). */
const heroLevel = (p) => { const x = p?.port?.progress?.xp; return Number.isSafeInteger(x) && x >= 0 && x <= 1e8 ? { xp: x, level: heroLevelForXp(x) } : {}; };
/** Listed to strangers only when the save says so or says nothing; any other value (false, "false", 0) keeps the player off. */
const isPublic = (player) => { const v = player?.port?.game?.isPublic; return v === undefined || v === null || v === true; };
const noScores = (epoch, bodyweightKg) => ({ week: weekStart(epoch), normalized: Boolean(Number(bodyweightKg)), dots: 0, relVolume: 0, days: 0, volumeKg: 0, sets: 0, prs: 0, flagged: 0 });
const NO_LIFE = { xp: 0, level: 1, sessions: 0, sets: 0 };

/** Each account's saved player ({ player, revision }), for the ids that have a save. An unreadable save reads as no player. */
export async function loadPlayers(db, ids) {
  const out = new Map();
  if (!ids.length) return out;
  const { results } = await q(db, "SELECT user_id,data,revision,write_id,rows_write FROM ef_state WHERE user_id IN (SELECT value FROM json_each(?))", inList(ids)).all();
  // Workouts kept as rows (8.13.0) come back with the save, so every total below reads the same history as before.
  for (const [id, { state, revision }] of await joinRows(db, results)) out.set(id, { player: state?.players?.[0] || null, revision });
  return out;
}
export const loadPlayer = async (db, id) => (await loadPlayers(db, [id])).get(id)?.player || null;

/**
 * The summary of one saved player at one moment. `pendingAt` is when a workout dated ahead of our clock comes due:
 * it was left out, so the summary is worked out again once that time has passed.
 */
export function summarize(id, player, profile, epoch) {
  const nowMs = epoch * 1000, start = weekStart(epoch) * 1000;
  if (!player) return { week: weekStart(epoch), pendingAt: null, v: { scores: noScores(epoch, profile.bodyweightKg), life: NO_LIFE, wd: 0, ws: 0, la: null, pub: true, feed: [] } };
  const sessions = Array.isArray(player.sessions) ? player.sessions : [];
  const week = sessions.filter((s) => s.finished >= start && s.finished <= nowMs);
  const ahead = sessions.map((s) => s.finished).filter((f) => Number.isFinite(f) && f > nowMs);
  const life = { ...stats(player), ...heroLevel(player) };
  // The number a friend sees is bounded whichever way it was worked out.
  life.xp = Math.min(1e8, Math.max(0, Number(life.xp) || 0));
  return {
    week: weekStart(epoch),
    pendingAt: ahead.length ? Math.min(...ahead) : null,
    v: {
      scores: weeklyScores(player, profile, epoch, patternOf),
      life,
      wd: Math.min(7, new Set(week.map((s) => s.day)).size),
      ws: week.reduce((n, s) => n + completedSets(s).length, 0),
      // When they last finished a workout (not one dated ahead of our clock): a friend's row says "Trained 2 h ago".
      la: sessions.reduce((m, s) => (Number.isFinite(s.finished) && s.finished <= nowMs && s.finished > m ? s.finished : m), 0) || null,
      pub: isPublic(player),
      feed: feedEvents(id, "", player, { sinceMs: (epoch - FEED_DAYS * 86400) * 1000, patternOf, bodyweightKg: profile.bodyweightKg, nowMs }),
    },
  };
}

/**
 * id -> { id, name, saved, profile, scores, life, weeklyDays, weeklySets, lastAt, isPublic, feed } for every account in `ids`.
 * `saved` is false for an account with no save. The week's numbers are this week's: a row from an earlier week counts
 * nothing for this one, and its recent workouts are still its recent workouts.
 */
export async function loadSummaries(db, ids, epoch) {
  const out = new Map();
  if (!ids.length) return out;
  const { results } = await q(db, `SELECT a.id,a.display_name,a.public_name,s.revision AS rev,p.bodyweight_kg,p.sex,COALESCE(p.updated_at,0) AS profile_at,
      c.revision AS c_rev,c.profile_at AS c_profile_at,c.week AS c_week,c.pending_at AS c_pending,c.v AS c_v
    FROM ef_accounts a LEFT JOIN ef_state s ON s.user_id=a.id LEFT JOIN ef_social_profiles p ON p.user_id=a.id
    LEFT JOIN ef_summaries c ON c.user_id=a.id WHERE a.id IN (SELECT value FROM json_each(?))`, inList(ids)).all();
  const week = weekStart(epoch), nowMs = epoch * 1000, since = (epoch - FEED_DAYS * 86400) * 1000;
  const place = (r, sum, saved) => {
    const v = sum.v, thisWeek = sum.week === week;
    out.set(r.id, {
      id: r.id, name: publicName(r.display_name, r.id, r.public_name), saved,
      profile: { bodyweightKg: r.bodyweight_kg, sex: r.sex || "m" },
      scores: thisWeek ? v.scores : noScores(epoch, r.bodyweight_kg),
      life: v.life, weeklyDays: thisWeek ? v.wd : 0, weeklySets: thisWeek ? v.ws : 0, lastAt: Number.isFinite(v.la) ? v.la : null, isPublic: v.pub !== false,
      feed: (v.feed || []).filter((e) => e.at >= since),
    });
  };
  const stale = [];
  for (const r of results) {
    const profile = { bodyweightKg: r.bodyweight_kg, sex: r.sex || "m" };
    if (r.rev == null) { place(r, summarize(r.id, null, profile, epoch), false); continue; }
    let v = null;
    if (r.c_rev === r.rev && r.c_profile_at === r.profile_at && !(r.c_pending && nowMs >= r.c_pending)) { try { v = JSON.parse(r.c_v); } catch {} }
    if (v) place(r, { week: r.c_week, v }, true);
    else stale.push(r);
  }
  if (!stale.length) return out;
  const players = await loadPlayers(db, stale.map((r) => r.id)), rows = [];
  for (const r of stale) {
    const got = players.get(r.id), profile = { bodyweightKg: r.bodyweight_kg, sex: r.sex || "m" };
    let sum;
    // One save that cannot be added up must not take the board down for everyone else: it counts as nothing.
    try { sum = summarize(r.id, got?.player || null, profile, epoch); }
    catch (e) { console.error("summary failed", e?.message || e); sum = summarize(r.id, null, profile, epoch); }
    place(r, sum, Boolean(got));
    // Filed under the save it was read from: if another save landed meanwhile, the row is simply worked out again next time.
    if (got) rows.push({ id: r.id, rev: got.revision, at: r.profile_at, week: sum.week, pending: sum.pendingAt, v: JSON.stringify(sum.v) });
  }
  try {
    const batches = [];
    for (let i = 0; i < rows.length; i += 40) batches.push(q(db, `INSERT INTO ef_summaries(user_id,revision,profile_at,week,pending_at,v)
      SELECT json_extract(value,'$.id'),json_extract(value,'$.rev'),json_extract(value,'$.at'),json_extract(value,'$.week'),json_extract(value,'$.pending'),json_extract(value,'$.v')
      FROM json_each(?) WHERE true ON CONFLICT(user_id) DO UPDATE SET revision=excluded.revision,profile_at=excluded.profile_at,week=excluded.week,pending_at=excluded.pending_at,v=excluded.v`,
      JSON.stringify(rows.slice(i, i + 40))));
    if (batches.length) await db.batch(batches);
  } catch (e) { console.error("summary rows not saved", e?.message || e); } // the reader still gets its answer
  return out;
}
