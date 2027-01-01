// account-sync.mjs — returning users never redo onboarding, and workouts + progress sync across devices.
// Maps the previous web app's saves (endgamefitness.local.v1 + /api/endgame/state) into the port store,
// serializes web WorkoutSessions into validated /api/endgame/state payloads (so online leaderboards,
// social feed, challenges, achievements and group raids reflect web training), and merges sessions
// bidirectionally by id, clientRev, updatedAt and deletion tombstones.
// Pure: no DOM, no fetch. Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import { mergeProgress, progressAhead, progressOf } from "./progress-save.mjs";
import * as L from "./local-game.mjs";
import * as PG from "./program-generator.mjs";
import * as SP from "./smart-planner.mjs";
import * as CK from "./checkins.mjs";
import { cleanPartialDraft } from "./calendar.mjs";
import { normalizeFatigue } from "./fatigue-limiters.mjs";
import { byId, dayKey } from "./engine.mjs";
import { cleanSkips } from "./skip-reasons.mjs";
import { normalizeName, inferTracking } from "./plan-text.mjs";
import { cleanBodyweightMemory } from "./bodyweight.mjs";
/** Sets saved in the account's lifts table are counted in reps, so a restored one is never a timed block, even when its
 *  name reads like one ("Warm-up: Leg Swings (10 each leg)"). */
const repTracking = (name, entry) => { const t = inferTracking(name, entry); return t === "timed" ? "bodyweight" : t; };
const countedReps = e => (e?.sets || []).some(x => Number(x?.reps) > 0) && !(e?.sets || []).some(x => Number(x?.durationSecs) > 0);
const SESSION_ID = /^[\w-]{8,64}$/;
/** A saved workout's plan count ({ sets, done }) as whole numbers in range, or null. */
const planOf = p => {
  const sets = Math.round(Number(p?.sets)), done = Math.round(Number(p?.done) || 0);
  return sets > 0 && sets <= 999 ? { sets, done: Math.max(0, Math.min(sets, done)) } : null;
};

export const LEGACY_KEY = "endgamefitness.local.v1";
const GOAL = { balanced: "General Fitness", strength: "Get Stronger", muscle: "Build Muscle" };
const GOAL_BACK = { "Get Stronger": "strength", "Build Muscle": "muscle" };
const EQUIP = { gym: "Full Gym", dumbbells: "Home Gym", bodyweight: "Bodyweight" };
const EQUIP_BACK = { "Full Gym": "gym", "Home Gym": "dumbbells", Minimal: "dumbbells", Bodyweight: "bodyweight" };
const EXP = { beginner: "Beginner", intermediate: "Intermediate", advanced: "Advanced" };
const YEARS = { Beginner: 0, Intermediate: 1, Advanced: 3, Veteran: 6, Expert: 6 };
const PRIORITY_FOR_GOAL = { "Build Muscle": "muscle", "Get Stronger": "strength", "Lose Weight": "fatloss", "Improve Endurance": "conditioning",
  "Increase Flexibility": "mobility", Longevity: "longevity" };
const num = v => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : null);
const isObj = v => v && typeof v === "object" && !Array.isArray(v);
const LB_TO_KG = 0.45359237;
const KG_TO_LB = 2.20462262;

const CATALOG_PATTERN = new Map(SP.CATALOG.map(m => [m.name.toLowerCase(), m.pattern]));
const SP_TO_SERVER_PATTERN = {
  squat: "squat", lunge: "squat", quadIso: "squat",
  hinge: "hinge", glute: "hinge", hamIso: "hinge",
  hPush: "push", chestIso: "push",
  hPull: "pull", vPull: "pull", biceps: "pull", rearDelt: "pull",
  vPush: "vertical", lateral: "vertical", triceps: "vertical",
  calf: "calf",
  core: "core", carry: "core",
};
const MUSCLE_TO_SERVER_PATTERN = {
  quadriceps: "squat", quads: "squat", legs: "squat",
  hamstrings: "hinge", glutes: "hinge",
  chest: "push", pectorals: "push",
  lats: "pull", "middle back": "pull", "lower back": "pull", traps: "pull", back: "pull", biceps: "pull", forearms: "pull",
  shoulders: "vertical", triceps: "vertical", neck: "vertical",
  calves: "calf",
  abdominals: "core", core: "core",
};
const safeServerName = s => String(s || "Exercise").replace(/[<>"'\x00-\x1f]/g, "").trim().slice(0, 80) || "Exercise";

/** Infers the server movement pattern ("squat"|"hinge"|"push"|"pull"|"vertical"|"calf"|"core"|"other") for a web exercise. */
export function serverPatternFor(e) {
  const base = String(e?.baseName || e?.name || "").toLowerCase();
  const cat = CATALOG_PATTERN.get(base);
  if (cat && SP_TO_SERVER_PATTERN[cat]) return SP_TO_SERVER_PATTERN[cat];
  const m0 = String(e?.primaryMuscles?.[0] || "").toLowerCase();
  if (MUSCLE_TO_SERVER_PATTERN[m0]) return MUSCLE_TO_SERVER_PATTERN[m0];
  if (/squat|lunge|leg press|leg ext/i.test(base)) return "squat";
  if (/deadlift|hinge|rdl|hip thrust|glute|leg curl|swing|good morning/i.test(base)) return "hinge";
  if (/bench|push-up|pushup|chest|fly|dip/i.test(base)) return "push";
  if (/row|pulldown|pull-up|chin-up|curl|face pull/i.test(base)) return "pull";
  if (/overhead|shoulder press|lateral raise|tricep|pushdown|skull/i.test(base)) return "vertical";
  if (/calf/i.test(base)) return "calf";
  if (/plank|dead bug|bird dog|pallof|rollout|carry|crunch|sit-up|knee raise|toes-to-bar|l-sit/i.test(base)) return "core";
  return "other";
}

/** Maps a web WorkoutSession exercise to an engine.byId-valid exercise id. */
export function serverExerciseId(e) {
  const key = String(e?.key || "");
  if (key && byId(key)) return key;
  const rawName = safeServerName(e?.name);
  if (byId("catalog:" + rawName)) return "catalog:" + rawName;
  const pat = serverPatternFor(e);
  const id = `web:${pat}:${rawName}`;
  return byId(id) ? id : `web:other:Exercise`;
}

/** Parses an engine exercise id back into { name, pattern }. */
export function parseServerExerciseId(id) {
  const entry = byId(id);
  if (entry) return { name: entry.name, pattern: entry.pattern || "" };
  return { name: String(id || "Exercise"), pattern: "" };
}

/** Converts one web WorkoutSession (internal lb weights) into a validateState-safe server session. */
export function toServerSession(s, unit = "lb") {
  if (!s || !s.id || !s.date || !Array.isArray(s.exercises)) return null;
  const started = Date.parse(s.date);
  if (!Number.isFinite(started)) return null;
  const durMs = Math.min(6 * 3600 * 1000, Math.max(60000, Math.round(Number(s.duration || 60) * 1000)));
  const finished = Number.isFinite(Date.parse(s.updatedAt)) && Date.parse(s.updatedAt) >= started
    ? Math.min(started + 6 * 3600 * 1000, Math.max(started + 60000, started + durMs))
    : started + durMs;
  const factor = unit === "kg" ? LB_TO_KG : 1;
  const exercises = [];
  for (const e of s.exercises) {
    if (exercises.length >= 50) break;
    if (e.tracking === "timed") continue; // timed-only exercises stay in port.sessionsMeta
    const completed = (Array.isArray(e.sets) ? e.sets : []).filter(x => x && x.completed !== false && Number(x.reps) > 0).slice(0, 30);
    if (!completed.length) continue;
    exercises.push({
      id: serverExerciseId(e),
      sets: completed.map(x => ({
        weight: Math.min(2000, Math.max(0, Math.round((Number(x.weight) || 0) * factor * 100) / 100)),
        reps: Math.min(500, Math.max(0, Math.round(Number(x.reps) || 0))),
        rir: Number.isInteger(x.rir) ? Math.min(10, Math.max(0, x.rir)) : 2,
        angle: x.angle == null || !Number.isFinite(Number(x.angle)) ? null : Math.max(0, Math.min(90, Math.round(Number(x.angle)))),
        done: true,
      })),
    });
  }
  const timedOnly = exercises.length === 0 && s.exercises.some(e => (e.sets || []).some(x => x.completed !== false));
  if (!exercises.length && !timedOnly) return null;
  const safeName = safeServerName(s.programName || "Workout").slice(0, 120);
  return {
    id: String(s.id).slice(0, 80),
    name: safeName,
    day: dayKey(new Date(finished)),
    started,
    finished,
    exercises,
  };
}

/** Is this an old-web-app player with a completed onboarding (preferences form)? */
export function isLegacyPlayer(p) {
  return isObj(p) && typeof p.name === "string" && p.name.trim() && GOAL[p.goal] !== undefined && EQUIP[p.equipment] !== undefined;
}

/**
 * Old player → port answers. Port-only questions (priorities, sex, training age, injuries) get defaults
 * derived from the old answers and `needsReview: true` so the dashboard can offer a review card.
 * A player that already carries `port` answers (saved by this port) restores them verbatim.
 */
export function mapLegacyPlayer(p) {
  if (isObj(p?.port?.profile) && isObj(p.port.programming)) {
    return { name: String(p.port.profile.name || p.name || "").slice(0, 40), profile: p.port.profile, programming: PG.normalizeAnswers(p.port.programming),
      game: isObj(p.port.game) ? p.port.game : {}, needsReview: !!p.port.needsReview, updatedAt: answersTime(p.port), sessions: mapLegacySessions(p),
      portMeta: p.port };
  }
  if (!isLegacyPlayer(p)) return null;
  const a = isObj(p.assessment) ? p.assessment : {};
  const goal = GOAL[p.goal], equipment = EQUIP[p.equipment], experience = EXP[a.experience] || "Beginner";
  const weight = num(a.weight), height = num(a.height), age = num(a.age);
  const unitPreference = p.unit === "kg" ? "kg" : "lb";
  const profile = { name: p.name.trim().slice(0, 40), age: age || 35, weight: weight || 0, height: height || 0, experienceLevel: experience, primaryGoals: [goal],
    availableEquipment: equipment, healthConditions: [], benchPress5RM: num(a.bench) || 0, squat5RM: num(a.squat) || 0, deadlift5RM: num(a.deadlift) || 0,
    initialWeight: weight || 0, unitPreference };
  const first = PRIORITY_FOR_GOAL[goal];
  const priorities = p.goal === "balanced" ? ["longevity", "strength", "muscle"] : [first];
  const programming = PG.normalizeAnswers({ priorities, age: age || 35, sex: "unspecified", trainingYears: YEARS[experience],
    injuries: Array.isArray(p.injuries) ? p.injuries.map(x => String(x).replace(/^\w/, c => c.toUpperCase())) : [],
    equipment, daysPerWeek: p.days, sessionLength: p.minutes === 20 ? 30 : p.minutes });
  const game = { trainingGoal: goal, experienceLevel: experience, equipmentLevel: equipment, bodyWeight: weight || 0, heightInches: height || 0, units: unitPreference };
  return { name: profile.name, profile, programming, game, needsReview: true, updatedAt: 0, sessions: mapLegacySessions(p) };
}

/**
 * Cloud / old finished workouts → port WorkoutSessions (weights in lb, completed sets only).
 * Supports both legacy v7 sessions and synced web sessions (preserving id for deduplication/merge).
 */
export function mapLegacySessions(p) {
  const lb = p?.unit === "kg" ? KG_TO_LB : 1;
  const list = Array.isArray(p?.sessions) ? p.sessions : [];
  const metaMap = isObj(p?.port?.sessionsMeta) ? p.port.sessionsMeta : {};
  const deleted = new Set(Array.isArray(p?.port?.deletedSessions) ? p.port.deletedSessions : []);
  const out = [];
  for (const s of list) {
    if (!isObj(s) || typeof s.id !== "string" || !Number.isFinite(s.started) || !Array.isArray(s.exercises)) continue;
    if (deleted.has(s.id)) continue;
    const meta = isObj(metaMap[s.id]) ? metaMap[s.id] : null;
    const isPortOrigin = !!meta || s.exercises.some(e => typeof e?.id === "string" && e.id.startsWith("web:"));
    const webId = isPortOrigin ? s.id : (s.id.startsWith("v7-") ? s.id : "v7-" + s.id);
    if (deleted.has(webId)) continue;
    const exercises = s.exercises.filter(isObj).map(e => {
      const parsed = parseServerExerciseId(e.id);
      const name = parsed.name || String(e.name || e.id || "Exercise");
      const sets = (Array.isArray(e.sets) ? e.sets : []).filter(t => isObj(t) && t.done).map(t => ({
        id: crypto.randomUUID(),
        reps: Math.max(0, Number(t.reps) || 0),
        weight: Math.round(Math.max(0, Number(t.weight) || 0) * lb * 10) / 10,
        rir: Number.isFinite(t.rir) ? t.rir : null,
        ...(Number.isFinite(t.angle) ? { angle: t.angle } : {}),
        completed: true,
      }));
      // The key is what ties a set to its history. It used to stay the account's own id ("web:squat:Belt Squats"), which no lift in the
      // app has, so after a restore every lift looked brand new: no previous sets, no records, starting weights all over again.
      return { id: crypto.randomUUID(), name, key: normalizeName(name), restored: true, exerciseID: null, category: null, mechanic: null, primaryMuscles: [], tracking: repTracking(name, null),
        targetSets: null, targetRepMin: e.low ?? null, targetRepMax: e.high ?? null, targetSeconds: null, targetLoadLb: null, sets };
    }).filter(e => e.sets.length);
    if (Array.isArray(meta?.lifts)) meta.lifts.forEach((m, i) => { // how each lift was planned, so its progression carries on (exportAnswers)
      const e = exercises[i];
      if (!e || !isObj(m) || (m.n && normalizeName(m.n) !== e.key && !/^exercise$/i.test(e.name))) return;
      if (m.n) Object.assign(e, { name: String(m.n).slice(0, 120), key: normalizeName(m.n), tracking: repTracking(m.n, null) });
      if (Number(m.lo) > 0) Object.assign(e, { targetRepMin: Number(m.lo), targetRepMax: Number(m.hi) || Number(m.lo) });
      if (Number(m.p) > 0) e.plannedSets = Number(m.p);
      if (Array.isArray(m.u)) for (const k of m.u) if (e.sets[k]) e.sets[k].rir = null; // reps left was never answered: the account format needs a number, so the gap is listed
      if (Array.isArray(m.rpe)) for (const [k, v] of m.rpe) if (e.sets[k] && Number.isFinite(Number(v))) e.sets[k].rpe = Math.max(5, Math.min(10, Math.round(Number(v))));
      if (Number(m.eff) > 0) e.effort = Math.max(1, Math.min(10, Math.round(Number(m.eff))));
      if (typeof m.note === "string" && m.note) e.note = m.note.slice(0, 120);
      if (Number(m.box) > 0) e.boxIn = Math.round(Number(m.box) * 10) / 10;
      if (typeof m.lim === "string" && m.lim) e.limiter = m.lim.slice(0, 40);
      if (isObj(m.lf) || typeof m.lim === "string") {
        const nf = normalizeFatigue(isObj(m.lf) ? { muscle: m.lim || m.lf.mu, mode: m.lf.m === "rpe" ? "rpe" : m.lf.m === "rir" ? "rir" : null, value: m.lf.v, rir: m.lf.r, role: m.lf.ro } : null, m.lim);
        if (nf) { e.fatigue = nf; if (!e.limiter) e.limiter = nf.muscle; }
      }
      if (Array.isArray(m.as)) for (const [k, v] of m.as) if (e.sets[k] && Number(v) > 0) e.sets[k].assistLb = Number(v);
      if (m.x === "myo" || m.x === "restpause") Object.assign(e, { protocol: m.x, activation: Number(m.a) || null });
      if (isObj(m.w) && Number(m.w.tm) > 0 && Array.isArray(m.w.reps)) e.wave = { tm: Number(m.w.tm), week: Number(m.w.week) || 0, reps: m.w.reps.map(Number).filter(r => r > 0) };
    });
    if (Array.isArray(meta?.timed)) {
      for (const te of meta.timed) if (isObj(te) && te.name && Array.isArray(te.sets)) exercises.push(te);
    }
    if (!exercises.length) continue;
    const finished = Number.isFinite(s.finished) ? s.finished : s.started;
    out.push({
      id: webId,
      date: new Date(s.started).toISOString(),
      programName: String(meta?.programName || s.name || "Workout"),
      notes: meta?.notes ?? undefined,
      ...(Number.isInteger(meta?.dayIndex) && meta.dayIndex >= 0 && meta.dayIndex < 50 ? { dayIndex: meta.dayIndex } : {}),
      ...(Number.isInteger(meta?.rollDay) && meta.rollDay >= 1 && meta.rollDay <= 14 ? { rollDay: meta.rollDay } : {}),
      ...(meta?.deload === true ? { deload: true } : {}),
      ...(planOf(meta?.plan) ? { plan: planOf(meta.plan) } : {}),
      ...(cleanPartialDraft(meta?.partialDraft) ? { partialDraft: cleanPartialDraft(meta.partialDraft) } : {}),
      ...(SESSION_ID.test(meta?.continues || "") ? { continues: meta.continues } : {}),
      ...(CK.normalizeCheckin(meta?.checkin) ? { checkin: CK.normalizeCheckin(meta.checkin) } : {}),
      exercises,
      duration: meta?.duration ?? Math.min(21600, Math.max(60, Math.round((finished - s.started) / 1000))),
      completed: true,
      clientRev: Number.isInteger(meta?.clientRev) ? meta.clientRev : 1,
      updatedAt: meta?.updatedAt || new Date(finished).toISOString(),
      flagged: !!s.flagged,
    });
  }
  return out;
}

/**
 * Gives workouts restored from the account their exercise back once the library is loaded: the library id the app keys history by,
 * and the muscles the weekly charts count. Also repairs workouts restored before 8.0.0. Returns how many exercises it changed.
 */
export function relinkRestored(sessions, match, records = null) {
  let n = 0;
  const moved = new Map();
  for (const s of sessions || []) for (const e of s.exercises || []) {
    const old = /^(web|catalog):/.test(String(e.key || ""));
    if (!old && !e.restored) continue;
    const name = old && parseServerExerciseId(e.key).name !== e.key ? e.name || parseServerExerciseId(e.key).name : e.name, entry = match(name) || null;
    const was = e.key;
    Object.assign(e, { key: entry?.id || normalizeName(name), exerciseID: entry?.id || null, category: entry?.category || null, mechanic: entry?.mechanic || null, primaryMuscles: entry?.primary || e.primaryMuscles || [], tracking: countedReps(e) ? repTracking(name, entry) : inferTracking(name, entry) });
    if (was !== e.key) moved.set(was, e.key);
    delete e.restored; n++;
  }
  // The records to beat were counted under the old key: they follow the lift, or the next workout would miss every record.
  if (records) for (const [from, to] of moved) if (records[from]) {
    const best = records[to] ||= {};
    for (const [reps, w] of Object.entries(records[from])) best[reps] = Math.max(best[reps] || 0, w);
    delete records[from];
  }
  return n;
}
/** Writes mapped answers into a port player and marks them onboarded. Never overwrites an onboarded player. */
export function applyMapped(store, playerId, mapped) {
  const g = L.game(store, playerId), t = L.training(store, playerId);
  if (g.onboarded || !mapped) return false;
  t.profile = { ...mapped.profile };
  t.programming = mapped.programming;
  if (mapped.needsReview) t.programmingReview = "pending";
  t.answersAt = mapped.updatedAt || 0; // restored, not edited here: a device with newer edits still wins
  const { bio, title, cosmetic, avatar, isPublic, ...gameFields } = mapped.game || {};
  Object.assign(g, gameFields, { onboarded: true });
  if (bio) g.bio = bio;
  if (title) g.title = title;
  if (cosmetic) g.cosmetic = cosmetic;
  if (avatar) g.avatar = avatar;
  if (typeof isPublic === "boolean") g.isPublic = isPublic;
  if (isObj(mapped.portMeta?.prefs)) t.prefs = mapped.portMeta.prefs;
  if (typeof mapped.portMeta?.settings?.inDepthTraining === "boolean") t.settings = { ...(t.settings || {}), inDepthTraining: mapped.portMeta.settings.inDepthTraining };
  if (Array.isArray(mapped.portMeta?.deletedSessions)) t.deletedSessions = [...mapped.portMeta.deletedSessions];
  const restoredWeighins = cleanWeighins(mapped.portMeta?.weighins);
  if (restoredWeighins.length) t.weighins = restoredWeighins;
  const restoredBwMem = cleanBodyweightMemory(mapped.portMeta?.bodyweightMemory);
  if (restoredBwMem) t.bodyweightMemory = restoredBwMem;
  const restoredSkips = cleanSkips(mapped.portMeta?.workoutSkips), restoredRoll = cleanRollSkips(mapped.portMeta?.rollSkips);
  const restoredOff = cleanTimeOff(mapped.portMeta?.timeOff);
  if (restoredOff.length) t.timeOff = mergeTimeOff(t.timeOff, restoredOff);
  if (restoredSkips.length) t.workoutSkips = restoredSkips;
  if (restoredRoll.length) t.rollSkips = restoredRoll;
  importSessions(store, playerId, mapped.sessions);
  mergeProgress(g, mapped.portMeta?.progress);
  return true;
}

export const answersTime = port => (Number.isSafeInteger(port?.updatedAt) && port.updatedAt > 0 ? port.updatedAt : 0);
/**
 * Player-level deletion tombstones: deleting the account's player on this device must not be undone by the next
 * sync pulling the account's copy back in. recordPlayerDelete stamps the deleted player's last edit time; a cloud
 * copy no newer than that is the deleted player, so pullBlockedByDelete refuses the pull. A newer cloud copy (another
 * device saved after the delete) still wins, and prunePlayerDeletes drops tombstones it supersedes.
 */
const DELETED_CAP = 20;
export function recordPlayerDelete(store, id, answersAt, now = Date.now()) {
  if (!id) return;
  const d = { ...(store.deletedPlayers || {}) };
  d[id] = { at: now, answersAt: Number.isSafeInteger(answersAt) && answersAt > 0 ? answersAt : 0 };
  const keys = Object.keys(d);
  if (keys.length > DELETED_CAP) for (const k of keys.slice(0, keys.length - DELETED_CAP)) delete d[k];
  store.deletedPlayers = d;
}
/** True when the account's cloud copy is no newer than a player deleted on this device: pulling would resurrect it. */
export function pullBlockedByDelete(store, cloudPlayer) {
  if (!cloudPlayer) return false; // no cloud copy at all: nothing to pull, nothing to block
  const cloudAt = answersTime(cloudPlayer.port), tombstones = Object.values(store?.deletedPlayers || {});
  if (!tombstones.length) return false;
  return tombstones.some(d => (Number(d?.answersAt) || 0) >= cloudAt);
}
/** A cloud copy newer than a tombstone supersedes it: the other device's newer save wins. */
export function prunePlayerDeletes(store, cloudAt) {
  if (!store?.deletedPlayers || !(cloudAt > 0)) return;
  for (const [id, d] of Object.entries(store.deletedPlayers)) if ((Number(d?.answersAt) || 0) < cloudAt) delete store.deletedPlayers[id];
  if (!Object.keys(store.deletedPlayers).length) delete store.deletedPlayers;
}

/**
 * Which way an onboarded player's answers should move between this device and the account save:
 * "push" (this device's are newer, or the account has none / only defaults mapped from the old web app),
 * "pull" (another device edited them more recently) or "none". Answer edits stamp training.answersAt.
 */
/**
 * Is this device's copy of the account's player left over from an account that was since deleted? A deleted account is
 * never restored, so that copy must not be uploaded into the new one. True only when the server says an earlier account
 * of this member was deleted (user.replaced_at, seconds) and the copy belongs to that earlier account: the device
 * remembers which account it last saved to (store.accountIds), and a device from before that was kept goes by the
 * player's age instead. Only ever asked about a link that already existed when the app opened.
 */
export function staleLinkedCopy(store, key, user) {
  const at = Number(user?.replaced_at) || 0, id = store?.membershipLinks?.[key];
  const p = id ? store.players?.find(x => x.id === id) : null;
  if (!at || !p || !user?.id) return false;
  const known = store.accountIds?.[key];
  if (known) return known !== user.id;
  return (Number(p.createdAt) || 0) < at * 1000;
}
export function syncDecision(store, playerId, cloudPlayer) {
  const g = L.game(store, playerId), t = L.training(store, playerId);
  if (!g.onboarded) return "none";
  const port = cloudPlayer?.port;
  if (!isObj(port?.profile) || !isObj(port.programming)) return "push";
  const cloudAt = answersTime(port), localAt = Number.isSafeInteger(t.answersAt) ? t.answersAt : 0;
  if (cloudAt > localAt) return "pull";
  if (localAt > cloudAt) return "push";
  // Same age (e.g. both saved before edit times existed): reviewed answers beat defaults mapped from the old web app.
  const localDefaults = t.programmingReview === "pending";
  if (port.needsReview && !localDefaults) return "push";
  if (!port.needsReview && localDefaults) return "pull";
  return "none";
}

/** Replaces an onboarded player's answers with the account's newer copy. Workout history and game progress stay. */
export function adoptAnswers(store, playerId, mapped) {
  const g = L.game(store, playerId), t = L.training(store, playerId);
  if (!mapped) return false;
  t.profile = { ...mapped.profile };
  t.programming = mapped.programming;
  t.programmingReview = mapped.needsReview ? "pending" : null;
  t.answersAt = mapped.updatedAt || 0;
  const { bio, title, cosmetic, avatar, isPublic, ...gameFields } = mapped.game || {};
  Object.assign(g, gameFields);
  if (bio !== undefined) g.bio = bio;
  if (title !== undefined) g.title = title;
  if (cosmetic !== undefined) g.cosmetic = cosmetic;
  if (avatar) g.avatar = avatar;
  if (typeof isPublic === "boolean") g.isPublic = isPublic;
  if (typeof mapped.portMeta?.settings?.inDepthTraining === "boolean") t.settings = { ...(t.settings || {}), inDepthTraining: mapped.portMeta.settings.inDepthTraining };
  const pulledOff = cleanTimeOff(mapped.portMeta?.timeOff);
  if (pulledOff.length) t.timeOff = mergeTimeOff(t.timeOff, pulledOff);
  return true;
}

/**
 * Bidirectionally merges cloud sessions + deletion tombstones into the local player.
 * Returns { added, updated, deleted, needsPush } so the caller knows whether to upload local-only sessions back.
 */
export function mergeCloudSessions(store, playerId, cloudPlayer) {
  const t = L.training(store, playerId), g = L.game(store, playerId);
  if (!cloudPlayer) return { added: 0, updated: 0, deleted: 0, needsPush: false };
  const cloudDeleted = new Set(Array.isArray(cloudPlayer.port?.deletedSessions) ? cloudPlayer.port.deletedSessions : []);
  const localDeleted = new Set(Array.isArray(t.deletedSessions) ? t.deletedSessions : []);
  const allDeleted = new Set([...localDeleted, ...cloudDeleted]);
  t.deletedSessions = [...allDeleted].slice(-500);
  const mergedWeighins = cleanWeighins([...(t.weighins || []), ...cleanWeighins(cloudPlayer.port?.weighins)]);
  if (mergedWeighins.length || (t.weighins || []).length) t.weighins = mergedWeighins;
  const locBw = cleanBodyweightMemory(t.bodyweightMemory), cldBw = cleanBodyweightMemory(cloudPlayer.port?.bodyweightMemory);
  if (locBw || cldBw) {
    const base = !locBw ? cldBw : !cldBw ? locBw : (cldBw.updatedAt > locBw.updatedAt ? cldBw : locBw);
    const movements = {};
    for (const key of new Set([...Object.keys(locBw?.movements || {}), ...Object.keys(cldBw?.movements || {})])) {
      const lm = locBw?.movements?.[key], cm = cldBw?.movements?.[key];
      if (!lm || !cm) { movements[key] = lm || cm; continue; }
      const newer = (cm.lastDoneAt || 0) > (lm.lastDoneAt || 0) ? cm : lm;
      movements[key] = {
        ...newer,
        ...(Math.max(lm.minWarmupSets || 0, cm.minWarmupSets || 0) > 0 ? { minWarmupSets: Math.max(lm.minWarmupSets || 0, cm.minWarmupSets || 0) } : {}),
        ...(Math.max(lm.workingTopReps || 0, cm.workingTopReps || 0) > 0 ? { workingTopReps: Math.max(lm.workingTopReps || 0, cm.workingTopReps || 0) } : {}),
        ...(Math.max(lm.maxLoadLb || 0, cm.maxLoadLb || 0) > 0 ? { maxLoadLb: Math.max(lm.maxLoadLb || 0, cm.maxLoadLb || 0) } : {}),
      };
    }
    t.bodyweightMemory = cleanBodyweightMemory({ ...base, movements });
  }
  // Skipped workouts (skip-workout.mjs) and skipped days-on/off days (rolling.mjs): a skip on one device is a skip on every device.
  const skips = mergeByTime(cleanSkips(t.workoutSkips), cleanSkips(cloudPlayer.port?.workoutSkips), 60);
  if (skips.length) t.workoutSkips = skips;
  const roll = mergeByTime(cleanRollSkips(t.rollSkips), cleanRollSkips(cloudPlayer.port?.rollSkips), 40);
  if (roll.length) t.rollSkips = roll;
  const off = mergeTimeOff(t.timeOff, cloudPlayer.port?.timeOff);
  if (off.length) t.timeOff = off;

  let deleted = 0, added = 0, updated = 0;
  const beforeLen = t.sessions.length;
  t.sessions = t.sessions.filter(s => !allDeleted.has(s.id));
  deleted = beforeLen - t.sessions.length;

  const cloudSessions = mapLegacySessions(cloudPlayer);
  const byLocalId = new Map(t.sessions.map((s, idx) => [s.id, idx]));
  const cloudIds = new Set(cloudSessions.map(s => s.id));

  for (const cs of cloudSessions) {
    if (allDeleted.has(cs.id)) continue;
    const idx = byLocalId.get(cs.id);
    if (idx == null) {
      const { flagged, ...clean } = cs;
      t.sessions.push(clean);
      byLocalId.set(cs.id, t.sessions.length - 1);
      if (!flagged && !g.sessions[clean.id]) {
        try { clean.xpEarned = L.applySession(store, playerId, clean, { now: Math.floor(new Date(clean.date).getTime() / 1000) }).xpGained || 0; } catch {}
      }
      added++;
    } else {
      const ls = t.sessions[idx];
      const cRev = cs.clientRev || 1, lRev = ls.clientRev || 1;
      const cAt = Date.parse(cs.updatedAt || cs.date) || 0, lAt = Date.parse(ls.updatedAt || ls.date) || 0;
      if (cRev > lRev || (cRev === lRev && cAt > lAt + 1000)) {
        const { flagged, ...clean } = cs;
        // The account copy has no plan counts or skipped list, and older saves no day number: keep this device's (they place the day in the cycle).
        for (const k of ["dayIndex", "rollDay", "plan", "continues", "skipped", "xpEarned", "partialDraft"]) if (clean[k] == null && ls[k] != null) clean[k] = ls[k];
        // Preserve per-set RPE / effort metadata when a newer cloud copy didn't carry it.
        if (Array.isArray(clean.exercises) && Array.isArray(ls.exercises)) {
          clean.exercises.forEach((ce, ei) => {
            const le = ls.exercises[ei];
            if (!le || le.name !== ce.name) return;
            if (ce.effort == null && le.effort > 0) ce.effort = le.effort;
            if (!ce.note && le.note) ce.note = le.note;
            if (!ce.limiter && le.limiter) ce.limiter = le.limiter;
            if (!ce.fatigue && le.fatigue) ce.fatigue = le.fatigue;
            (ce.sets || []).forEach((cs, si) => { if (cs.rpe == null && le.sets?.[si]?.rpe != null) cs.rpe = le.sets[si].rpe; });
          });
        }
        t.sessions[idx] = clean;
        updated++;
      }
    }
  }
  t.sessions.sort((a, b) => new Date(a.date) - new Date(b.date));
  const progress = mergeProgress(g, cloudPlayer.port?.progress);

  const needsPush = progressAhead(g, cloudPlayer.port?.progress) || t.sessions.some(s => s.completed !== false && !cloudIds.has(s.id) && toServerSession(s, g.units || "lb"))
    || t.sessions.some(s => {
      const cs = cloudSessions.find(x => x.id === s.id);
      return cs && ((s.clientRev || 1) > (cs.clientRev || 1) || Date.parse(s.updatedAt || s.date) > Date.parse(cs.updatedAt || cs.date) + 1000);
    })
    || [...localDeleted].some(id => !cloudDeleted.has(id));

  return { added, updated, deleted, progress, needsPush };
}

/** Adds mapped legacy sessions to the training log and replays them through the game (XP, streak, records). */
export function importSessions(store, playerId, sessions) {
  const t = L.training(store, playerId), known = new Set(t.sessions.map(s => s.id));
  const deleted = new Set(Array.isArray(t.deletedSessions) ? t.deletedSessions : []);
  let n = 0;
  for (const s of [...(sessions || [])].sort((a, b) => new Date(a.date) - new Date(b.date))) {
    if (known.has(s.id) || deleted.has(s.id)) continue;
    const { flagged, ...session } = s;
    t.sessions.push(session); known.add(s.id); n++;
    if (!flagged) { try { session.xpEarned = L.applySession(store, playerId, session, { now: Math.floor(new Date(s.date).getTime() / 1000) }).xpGained || 0; } catch {} }
  }
  t.sessions.sort((a, b) => new Date(a.date) - new Date(b.date));
  return n;
}

/** Stable 8-hex id seed: re-importing the same parsed rows maps to the same ids, so importSessions skips them as dupes. */
const fnv1a = str => {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(16).padStart(8, "0");
};
/**
 * AI-parsed log rows (the server's validateImportRows shape) into importSessions-shaped sessions.
 * `unit` is the player's display unit (a set's own unit wins when stated, else the player's is assumed and weights
 * are stored in lb, exactly like mapLegacySessions). `resolve` maps a raw exercise name to a library entry
 * ({ id, primary, category, mechanic }) or null; without it the normalized name is the key, the same fallback
 * makeExercise uses — so imported history keys match the workouts the app programs later.
 * Like legacy imports the sets carry completed (not done): they feed prescriptions, calibration and the coach, but
 * mint no XP and no volume stats.
 */
export function mapImportSessions(rows, { unit = "lb", resolve = null } = {}) {
  const out = [];
  for (const s of Array.isArray(rows) ? rows : []) {
    const date = typeof s?.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s.date) ? s.date : null;
    if (!date) continue;
    const exercises = [];
    for (const e of Array.isArray(s.exercises) ? s.exercises : []) {
      const raw = String(e?.name || "").trim().slice(0, 120);
      if (!raw) continue;
      const entry = typeof resolve === "function" ? resolve(raw) : null;
      const sets = (Array.isArray(e.sets) ? e.sets : []).map((st, si) => {
        const reps = Math.floor(Number(st?.reps));
        if (!Number.isFinite(reps) || reps < 1) return null;
        const w = st?.weight == null ? 0 : Number(st.weight);
        if (!Number.isFinite(w) || w < 0) return null;
        const setUnit = st?.unit === "kg" || st?.unit === "lb" ? st.unit : unit;
        const rir = st?.rir == null ? null : Math.floor(Number(st.rir));
        return {
          id: `import-${fnv1a(date + "|" + raw + "|s" + si + "|" + reps + "x" + w + (setUnit || ""))}`,
          reps, weight: Math.round(w * (setUnit === "kg" ? KG_TO_LB : 1) * 10) / 10,
          rir: rir !== null && rir >= 0 && rir <= 10 ? rir : null, completed: true,
        };
      }).filter(Boolean);
      if (!sets.length) continue;
      const tag = date + "|" + (s.name || "") + "|" + raw;
      exercises.push({
        id: `import-${fnv1a(tag)}`, name: raw, key: entry?.id || normalizeName(raw), exerciseID: entry?.id || null,
        category: entry?.category || null, mechanic: entry?.mechanic || null, primaryMuscles: entry?.primary || [],
        tracking: inferTracking(raw, entry || null),
        targetSets: sets.length, targetRepMin: null, targetRepMax: null, targetSeconds: null, targetLoadLb: null, sets,
      });
    }
    if (!exercises.length) continue;
    const at = new Date(date + "T12:00:00"), iso = Number.isNaN(at.getTime()) ? new Date().toISOString() : at.toISOString();
    const totalSets = exercises.reduce((n, e) => n + e.sets.length, 0);
    out.push({
      id: `import-${fnv1a(date + "|" + (s.name || "") + "|" + totalSets + "|" + exercises.map(e => e.key + e.sets.map(x => x.reps + "x" + x.weight).join(",")).join(";"))}`,
      date: iso, day: dayKey(at), programName: String(s.name || "").trim().slice(0, 80) || "Imported workout",
      exercises, duration: Math.min(21600, Math.max(600, totalSets * 150)),
      completed: true, clientRev: 1, updatedAt: iso, flagged: false,
    });
  }
  return out;
}

/** All old-web-app states found in localStorage: [{ key, accountId|null, state }]. */
export function readLegacy(storage) {
  const out = [];
  if (!storage) return out;
  let keys = [];
  try { keys = Array.from({ length: storage.length }, (_, i) => storage.key(i)).filter(k => k && (k === LEGACY_KEY || k.startsWith(LEGACY_KEY + "."))); } catch { return out; }
  for (const key of keys.sort()) {
    const suffix = key.slice(LEGACY_KEY.length + 1);
    if (suffix === "last") continue;
    let data; try { data = JSON.parse(storage.getItem(key)); } catch { continue; }
    const state = isObj(data?.state) ? data.state : data;
    if (!Array.isArray(state?.players)) continue;
    out.push({ key, accountId: suffix ? suffix.replace(/\.recovery$/, "") : null, state });
  }
  return out;
}

/**
 * One-time migration of old-web-app saves into the port store (store.legacyMigrated marks it done).
 * Legacy keys are never modified or deleted. Returns the number of players onboarded from legacy data.
 */
export function migrateLegacy(store, storage, now = Date.now()) {
  if (store.legacyMigrated && store.legacySessionsImported) return 0;
  const first = !store.legacyMigrated; // later runs only backfill workout history for stores migrated before it was imported
  let n = 0;
  const seen = new Set();
  for (const { accountId, state } of readLegacy(storage)) {
    for (const p of state.players) {
      const mapped = mapLegacyPlayer(p);
      if (!mapped) continue;
      const tag = (accountId || "") + "|" + mapped.name.toLowerCase();
      if (seen.has(tag)) continue; // the .recovery copy of the same player
      seen.add(tag);
      let target = (accountId && store.players.find(x => x.legacyAccountId === accountId)) ||
        store.players.find(x => x.name.toLowerCase() === mapped.name.toLowerCase());
      if (!target && !first) continue;
      if (!target) target = L.addPlayer(store, { name: mapped.name }, now);
      if (accountId && !target.legacyAccountId) target.legacyAccountId = accountId;
      if (first && applyMapped(store, target.id, mapped)) n++;
      else importSessions(store, target.id, mapped.sessions);
    }
  }
  if (first && !store.currentPlayerId && store.players.length === 1) store.currentPlayerId = store.players[0].id;
  store.legacyMigrated = true;
  store.legacySessionsImported = true;
  return n;
}

/** Which sent sets have no reps-left answer, as { u: [positions] }. Same filter and order as toServerSession. */
const unknownRir = e => {
  const done = (e.sets || []).filter(x => x && x.completed !== false && Number(x.reps) > 0).slice(0, 30);
  const u = done.flatMap((x, i) => (Number.isInteger(x.rir) ? [] : [i]));
  const rpe = done.flatMap((x, i) => (x.rpe != null && Number.isFinite(Number(x.rpe)) ? [[i, Math.max(5, Math.min(10, Math.round(Number(x.rpe))))]] : []));
  const as = done.flatMap((x, i) => (Number(x.assistLb) > 0 ? [[i, Number(x.assistLb)]] : []));
  return { ...(u.length ? { u } : {}), ...(rpe.length ? { rpe } : {}), ...(as.length ? { as } : {}) };
};
/** The port's answers, profile and sync metadata for one player, as stored in the cloud save (`players[0].port`). */
export function exportAnswers(store, playerId) {
  const t = L.training(store, playerId), g = L.game(store, playerId);
  if (!g.onboarded || !t.profile) return null;
  const pick = ["trainingGoal", "experienceLevel", "equipmentLevel", "bodyWeight", "heightInches", "units", "bio", "title", "cosmetic", "avatar", "isPublic"];
  const sessionsMeta = {};
  const all = t.sessions || [], detailFrom = all.length - 400;
  for (const [at, s] of all.entries()) {
    const timed = (s.exercises || []).filter(e => e.tracking === "timed" && (e.sets || []).some(x => x.completed !== false)).slice(0, 15);
    // How each lift was planned, in the order toServerSession sends them: rep range, sets, myo/rest-pause, the 5/3/1 training max.
    const lifts = at < detailFrom ? [] : (s.exercises || []).filter(e => e.tracking !== "timed" && (e.sets || []).some(x => x && x.completed !== false && Number(x.reps) > 0)).slice(0, 50)
      .map(e => ({ n: String(e.name || "").slice(0, 120), ...(e.targetRepMin > 0 ? { lo: e.targetRepMin, hi: e.targetRepMax ?? e.targetRepMin } : {}), ...(e.plannedSets > 0 ? { p: e.plannedSets } : {}),
        ...(e.protocol === "myo" || e.protocol === "restpause" ? { x: e.protocol, a: e.activation ?? null } : {}), ...unknownRir(e),
        ...(Number(e.effort) > 0 ? { eff: Math.max(1, Math.min(10, Math.round(Number(e.effort)))) } : {}),
        ...(e.note ? { note: String(e.note).slice(0, 120) } : {}),
        ...(Number(e.boxIn) > 0 ? { box: Math.round(Number(e.boxIn) * 10) / 10 } : {}),
        ...(e.limiter ? { lim: String(e.limiter).slice(0, 40) } : {}),
        ...((nf => (nf ? { lf: { ...(nf.mode ? { m: nf.mode, v: nf.value } : {}), ...(nf.rir != null ? { r: nf.rir } : {}), ...(nf.role ? { ro: nf.role } : {}) } } : {}))(normalizeFatigue(e.fatigue, e.limiter))),
        ...(e.wave?.tm > 0 ? { w: { tm: Math.round(e.wave.tm * 10) / 10, week: e.wave.week, reps: (e.wave.reps || []).slice(0, 10) } } : {}) }));
    sessionsMeta[s.id] = {
      clientRev: s.clientRev || 1,
      updatedAt: s.updatedAt || s.date,
      programName: String(s.programName || "Workout").slice(0, 120),
      duration: Number(s.duration) || 60,
      // which program day it was, so another device (or this one after its storage is cleared) can still place it after a rebuild renames the days
      ...(Number.isInteger(s.dayIndex) ? { dayIndex: s.dayIndex } : {}),
      ...(Number.isInteger(s.rollDay) ? { rollDay: s.rollDay } : {}),
      ...(s.deload ? { deload: true } : {}), // a lighter week on purpose, so progress is not judged by it
      // how much of the plan was done, and the workout this one finished the rest of: "partly done" reads the same on every device (calendar.mjs)
      ...(planOf(s.plan) ? { plan: planOf(s.plan) } : {}),
      ...(cleanPartialDraft(s.partialDraft) ? { partialDraft: cleanPartialDraft(s.partialDraft) } : {}),
      ...(SESSION_ID.test(s.continues || "") ? { continues: s.continues } : {}),
      ...(lifts.length ? { lifts } : {}),
      ...(s.notes ? { notes: String(s.notes).slice(0, 1000) } : {}),
      ...(CK.normalizeCheckin(s.checkin) ? { checkin: CK.normalizeCheckin(s.checkin) } : {}),
      ...(timed.length ? { timed } : {}),
    };
  }
  const deletedSessions = Array.isArray(t.deletedSessions) ? t.deletedSessions.slice(-500) : [];
  const weighins = cleanWeighins(t.weighins), workoutSkips = cleanSkips(t.workoutSkips), rollSkips = cleanRollSkips(t.rollSkips);
  const timeOff = cleanTimeOff(t.timeOff);
  const bodyweightMemory = cleanBodyweightMemory(t.bodyweightMemory);
  return {
    version: 2,
    profile: t.profile,
    programming: PG.normalizeAnswers(t.programming || {}),
    needsReview: t.programmingReview === "pending",
    updatedAt: Number.isSafeInteger(t.answersAt) && t.answersAt > 0 ? t.answersAt : 0,
    game: Object.fromEntries(pick.filter(k => g[k] != null).map(k => [k, g[k]])),
    progress: progressOf(g),
    ...(t.prefs ? { prefs: t.prefs } : {}),
    ...(typeof t.settings?.inDepthTraining === "boolean" ? { settings: { inDepthTraining: t.settings.inDepthTraining } } : {}),
    ...(Object.keys(sessionsMeta).length ? { sessionsMeta } : {}),
    ...(deletedSessions.length ? { deletedSessions } : {}),
    ...(weighins.length ? { weighins } : {}),
    ...(bodyweightMemory ? { bodyweightMemory } : {}),
    ...(workoutSkips.length ? { workoutSkips } : {}),
    ...(rollSkips.length ? { rollSkips } : {}),
    ...(timeOff.length ? { timeOff } : {}),
  };
}
/** Days-on / days-off skips ({ k, at }, rolling.mjs skipDay): validated, oldest first, the newest 40. */
export function cleanRollSkips(list) {
  return (Array.isArray(list) ? list : []).filter(x => x && Number.isInteger(x.k) && x.k > 0 && x.k < 100 && Number.isSafeInteger(x.at) && x.at > 0)
    .map(x => ({ k: x.k, at: x.at })).sort((a, b) => a.at - b.at).slice(-40);
}
/** Two skip lists as one: one entry per moment (same `at` is the same skip), oldest first, the newest `cap`. */
const mergeByTime = (a, b, cap) => [...new Map([...a, ...b].map(x => [x.at, x])).values()].sort((x, y) => x.at - y.at).slice(-cap);
/** Planned time off ({ id, label, from, to }): validated, long-past windows dropped, oldest first, capped. */
export function cleanTimeOff(list, now = Date.now()) {
  const day = new Date(now); day.setHours(0, 0, 0, 0);
  const keep = day.getTime() - 30 * 864e5;
  return (Array.isArray(list) ? list : [])
    .filter(w => w && typeof w.id === "string" && w.id.length <= 60 && Number.isFinite(w.from) && Number.isFinite(w.to) && w.from <= w.to && w.to >= keep)
    .map(w => ({ id: w.id, label: String(w.label || "Time off").slice(0, 40), from: w.from, to: w.to }))
    .sort((a, b) => a.from - b.from).slice(0, 20);
}
/** Time off from two devices as one: same id is the same window (later copy wins), oldest first. */
export const mergeTimeOff = (a, b, now = Date.now()) => cleanTimeOff([...new Map([...(a || []), ...(b || [])].map(w => [w?.id, w])).values()], now);
/**
 * Weigh-in log entries ({d: "YYYY-MM-DD", lb, at}): validated, one per date (latest write wins),
 * oldest first, capped at a year. Shared by the port payload, the cloud merge and the log UI.
 */
export function cleanWeighins(list) {
  const byDate = new Map();
  for (const w of Array.isArray(list) ? list : []) {
    const d = String(w?.d || w?.date || ""), lb = Math.round(Number(w?.lb ?? w?.weight) * 10) / 10;
    const at = Number.isSafeInteger(w?.at) ? w.at : 0;
    const gone = w?.x === 1; // removed by the player: kept as a marker so another device does not bring it back
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || !(gone || lb >= 50 && lb <= 1500)) continue;
    const cur = byDate.get(d);
    if (!cur || at >= cur.at) byDate.set(d, gone ? { d, lb: 0, at, x: 1 } : { d, lb, at });
  }
  return [...byDate.values()].sort((a, b) => (a.d < b.d ? -1 : 1)).slice(-365);
}

/**
 * Cloud state (validateState format, one player whose id is the account id) with the port's answers
 * AND completed workout sessions attached so server leaderboards, raids, feed and cross-device sync all work.
 */
export function cloudPayload(cloudState, user, store, playerId) {
  const port = exportAnswers(store, playerId);
  if (!port) return null;
  const t = L.training(store, playerId), g = L.game(store, playerId);
  const old = cloudState?.players?.[0];
  const prof = port.profile, prog = port.programming;
  const days = Math.min(6, Math.max(2, prog.daysPerWeek));
  const minutes = [20, 30, 45, 60].reduce((b, m) => (Math.abs(m - prog.sessionLength) < Math.abs(b - prog.sessionLength) ? m : b), 60);
  const name = (String(prof.name || "").trim() || String(user.display_name || "").trim() || "Player").slice(0, 40);
  const u = prof.unitPreference === "kg" ? "kg" : "lb";
  const deleted = new Set(port.deletedSessions || []);
  const base = old && old.id === user.id ? JSON.parse(JSON.stringify(old)) :
    { id: user.id, unit: u, created: Date.now(), sessions: [], active: null, plan: null, claimed: [], recovery: 3 };

  // Merge local finished sessions into base.sessions (keeping any cloud-only non-deleted sessions)
  const mergedMap = new Map();
  for (const s of Array.isArray(base.sessions) ? base.sessions : []) {
    if (s?.id && !deleted.has(s.id) && !deleted.has("v7-" + s.id)) mergedMap.set(s.id, s);
  }
  for (const s of t.sessions || []) {
    if (s.completed === false || deleted.has(s.id)) continue;
    const srv = toServerSession(s, u);
    if (!srv) continue;
    if (s.id.startsWith("v7-")) mergedMap.delete(s.id.slice(3));
    mergedMap.set(srv.id, srv);
  }
  const sessions = [...mergedMap.values()].sort((a, b) => a.started - b.started).slice(-5000);

  const player = {
    ...base,
    name,
    goal: GOAL_BACK[prof.primaryGoals?.[0]] || "balanced",
    equipment: EQUIP_BACK[prof.availableEquipment] || "gym",
    days,
    minutes,
    unit: u,
    sessions,
    port,
  };
  if (g.streak?.lastDate && /^\d{4}-\d{2}-\d{2}$/.test(g.streak.lastDate) && g.streak.current >= 1) {
    player.streak = { lastDate: g.streak.lastDate, current: Math.min(20000, g.streak.current), longest: Math.min(20000, Math.max(g.streak.current, g.streak.longest || g.streak.current)) };
  }
  if (!old) player.assessment = { experience: { Beginner: "beginner", Intermediate: "intermediate" }[prof.experienceLevel] || "advanced",
    age: prof.age, weight: prof.weight, height: prof.height, bench: prof.benchPress5RM, squat: prof.squat5RM, deadlift: prof.deadlift5RM, accepted: true };
  return { version: 1, selected: user.id, players: [player], rivals: [] };
}
