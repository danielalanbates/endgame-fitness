// core.mjs — shared state, persistence, helpers and action registry for the web port.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import { stripEmoji, icon } from "./icons.mjs";
import * as L from "./local-game.mjs";
import * as AS from "./account-sync.mjs";
import { inferTracking, normalizeName, parseTarget } from "./plan-text.mjs";
import * as PM from "./program-model.mjs";

const storage = (() => { try { const s = globalThis.localStorage; s.getItem("x"); return s; } catch { return null; } })();
export const store = L.load(storage);
// One-time import of the previous web app's saves (legacy keys are left untouched).
try { if (storage && !(store.legacyMigrated && store.legacySessionsImported)) { AS.migrateLegacy(store, storage); L.save(storage, store); } } catch {}
// Single-program model: anyone on a library, combined, wizard, quick or hand-made program (or none, after a v7 import)
// gets a program generated from their answers. History, XP, records and streaks are untouched.
try { if (PM.migrateStore(store)) L.save(storage, store); } catch {}
export const ui = { stage: "start", tab: "dashboard", sheet: null, community: "friends", notice: "", online: globalThis.navigator?.onLine ?? true,
  user: null, authChecked: false, quote: null, library: [], libraryById: new Map(), libraryByName: new Map() };

export function persist() {
  if (!L.save(storage, store)) note("Couldn't save on this device. Export a backup from Settings.");
}
/**
 * Loads the account's cloud save (GET /api/endgame/state). Returns { state, revision } (state null = the account has no
 * save yet) or null when it couldn't be read; ui.cloudError tells those apart, so a failed read never looks like a new
 * account (that sent returning players back through onboarding, 2026-12-02).
 */
export async function loadCloud() {
  try { const r = await api("state"); ui.cloud = { state: r.state || null, revision: r.revision || 0 }; ui.cloudError = false; }
  catch (e) { ui.cloud = null; ui.cloudError = e.status === 401 ? false : true; }
  return ui.cloud;
}
const accountKey = () => (ui.user ? ui.user.membership_user_id || ui.user.id : null);
/**
 * Erases a player from this device: progress, workout log, food diary and coach chat, and any account link to them.
 * Used when a player is deleted here and when their account is deleted (a deleted account is never restored).
 */
export function forgetPlayer(id, { unlink = false } = {}) {
  if (!id) return;
  const wasLinked = Object.values(store.membershipLinks || {}).includes(id);
  const answersAt = Number(L.training(store, id)?.answersAt) || 0;
  L.deletePlayer(store, id);
  // The account's player, deleted here: stamp it so the next sync does not pull the account's copy back in.
  if (wasLinked) AS.recordPlayerDelete(store, id, answersAt);
  // The link goes only when the account itself is gone. After a plain delete it stays, pointing at nobody, so no other
  // player on a shared device is taken for the account's player in the meantime.
  if (unlink) for (const [k, v] of Object.entries(store.membershipLinks || {})) if (v === id) { delete store.membershipLinks[k]; if (store.accountIds) delete store.accountIds[k]; }
  try { globalThis.localStorage?.removeItem("endgamefitness.nutrition.v1." + id); } catch {}
  if (ui.nutrition?.owner === "endgamefitness.nutrition.v1." + id) ui.nutrition = null;
  if (!store.players.length) { try { globalThis.localStorage?.removeItem("endgamefitness.coach.v1"); } catch {} ui.coach = null; }
  persist();
}
/**
 * Is this the player the signed-in account belongs to? On a shared device only that player's answers and workouts go to the
 * account; everyone else's stay on the device. True when signed out or not linked yet, so nothing else has to ask first.
 */
export const isLinked = (id = store.currentPlayerId) => { const k = accountKey(); return !k || !store.membershipLinks?.[k] || store.membershipLinks[k] === id; };
/** Name of the player the account belongs to, or "" when it isn't linked. */
export const linkedName = () => store.players.find(p => p.id === store.membershipLinks?.[accountKey()])?.name || "";
/** The player chose to make this the account's player (Settings). Never done by just switching players. */
export function linkAccountTo(id) { const k = accountKey(); if (!k || !store.players.some(p => p.id === id)) return false; store.membershipLinks[k] = id; ui.cloud = null; ui.lastSocialProfileSig = null; persist(); return true; }
/**
 * Pain log sync (signed in): pushes this device's unsynced entries and deletions, then adds entries the account has
 * that this device lacks. Entries are never edited, so the id is the whole merge key.
 */
export async function syncPainLog(playerId = store.currentPlayerId) {
  if (!ui.user || !playerId || !isLinked(playerId)) return false;
  const t = L.training(store, playerId);
  try {
    // One entry the server will not take must not hold up the rest: it is tried again next time, and the others go through.
    for (const e of (t.pain || []).filter(x => !x.synced)) {
      try { await api("pain", "POST", { event: { id: e.id, exercise: e.exercise, severity: e.severity, timing: e.timing, area: e.area, note: e.note, at: e.at, kind: e.kind ?? null, set: e.set ?? null, muscle: e.muscle ?? null } }); e.synced = true; }
      catch (err) { if (!/Invalid pain event/.test(err?.message || "")) throw err; }
    }
    for (const id of t.painDeleted || []) await api("pain/delete", "POST", { id });
    t.painDeleted = [];
    const { events } = await api("pain");
    const have = new Set((t.pain || []).map(e => e.id)), kept = new Set(events.map(e => e.id));
    // An entry deleted on another device goes here too. Only when the server sent its whole list (under its 300 limit), and
    // only for entries it had confirmed and would still be listing (inside the last year).
    const yearAgo = Math.floor(Date.now() / 1000) - 364 * 86400, before = (t.pain || []).length;
    if (events.length < 300) t.pain = (t.pain || []).filter(e => !e.synced || kept.has(e.id) || !(e.at > yearAgo));
    let fresh = before - (t.pain || []).length;
    for (const e of events) if (!have.has(e.id)) { (t.pain ||= []).push({ ...e, synced: true }); fresh++; }
    // Pain that arrived from another device accommodates the program the same way a local entry does.
    // The program itself is derived (answers + pain + sessions), so no account push is needed for it.
    if (fresh) PM.accommodatePain(t, Date.now());
    persist();
    return true;
  } catch { return false; }
}
export async function syncSocialProfile() {
  const p = cur(), t = T();
  if (!ui.user || !p || !isLinked(p.id) || !(t.profile?.weight > 0)) return false;
  const kg = Math.min(300, Math.max(30, Math.round(Number(t.profile.weight) * 0.45359237 * 10) / 10));
  const sex = t.programming?.sex === "female" ? "f" : "m";
  const sig = `${kg}:${sex}`;
  if (ui.lastSocialProfileSig === sig) return true;
  try {
    await api("social/profile", "PUT", { bodyweightKg: kg, sex });
    ui.lastSocialProfileSig = sig;
    return true;
  } catch { return false; }
}
/**
 * Saves the current player's answers, workouts and progress to the BatesAI account (revision-checked PUT, one retry on 409).
 * edited (default): the player just changed their answers, so they become the newest copy every device adopts.
 */
let saving = 0; // saves in flight: a retry never races a save that is already going
export async function saveAnswersToAccount(opts) { saving++; try { return await saveOnce(opts); } finally { saving--; } }
async function saveOnce({ edited = true, reason = "answers" } = {}) {
  const p = cur();
  if (!p) return false;
  if (edited) { L.training(store, p.id).answersAt = Date.now(); persist(); }
  if (!ui.user || !isLinked(p.id)) return false; // someone else on this device: theirs stays here
  markSyncPending(true); // cleared below once the account has it; a phone with no signal keeps it and retries (7.58.0)
  for (let attempt = 0; attempt < 2; attempt++) {
    const known = !!ui.cloud, cloud = ui.cloud || (await loadCloud()) || { state: null, revision: 0 };
    // A copy just read from the account can be newer than this device: another phone or laptop saved while this one was away.
    // Take what is newer there first, so a late upload never puts old answers, corrected workouts or deleted ones back.
    if (!known && cloud.state?.players?.[0]) {
      const theirs = cloud.state.players[0];
      // A player deleted on this device stays deleted: the account's copy of them is never pulled back in.
      // A newer cloud copy (another device saved after the delete) still wins, and drops the tombstone.
      AS.prunePlayerDeletes(store, AS.answersTime(theirs.port));
      if (!AS.pullBlockedByDelete(store, theirs)) {
        AS.mergeCloudSessions(store, p.id, theirs); relinkHistory();
        if (AS.syncDecision(store, p.id, theirs) === "pull" && AS.adoptAnswers(store, p.id, AS.mapLegacyPlayer(theirs))) {
          const t = L.training(store, p.id);
          if (t.active) t.programModel = 0; // rebuilt once the workout in progress is finished
          else PM.buildFromAnswers(t, t.programming, Date.now(), { continueMeso: true });
        }
      }
      persist();
    }
    const state = AS.cloudPayload(cloud.state, ui.user, store, p.id);
    if (!state) { markSyncPending(false); return false; } // nothing to send
    try {
      // `replaced` tells the server this copy of the app knows the account was deleted and started again, and has already
      // dropped any copy from before that (staleLinkedCopy): what it sends now belongs to the new account.
      const r = await api("state", "PUT", { state, revision: cloud.revision, ...(ui.user.replaced_at ? { replaced: ui.user.replaced_at } : {}) });
      ui.cloud = { state, revision: r.revision };
      markSyncPending(false);
      ui.cloudStatus = reason === "workouts" ? "workouts synced to your account" : "answers saved to your account";
      if (ui.srv) {
        for (const k of Object.keys(ui.srv)) {
          if (k.startsWith("lb:") || k === "feed" || k === "ach") delete ui.srv[k];
        }
      }
      render();
      return true;
    } catch (e) {
      ui.cloud = null;
      if (e.status !== 409) {
        ui.cloudStatus = pendingText(reason);
        render();
        return false;
      }
    }
  }
  ui.cloudStatus = pendingText(reason);
  render();
  return false;
}
let soon = null;
/** Quest claims and season rewards reach the account a moment after the last tap, as one save. */
export function saveSoon(ms = 2500) {
  if (!ui.user) return;
  markSyncPending(true); // closing the app before the save goes out is fine: the next launch sends it
  clearTimeout(soon); soon = setTimeout(() => saveAnswersToAccount({ edited: false, reason: "answers" }), ms);
}
// ---------- Sync later (7.58.0) ----------
// Everything is saved on the phone first (localStorage), so a workout logged with no signal is never lost. What can be
// missing is the copy in the account: the flag below remembers that, across a closed app, until a save goes through.
// app.mjs retries when the phone comes back online, when the app is shown again and after sign-in (retryPendingSync).
const SYNC_KEY = "endgame.syncPending";
export function markSyncPending(on) { try { on ? storage?.setItem(SYNC_KEY, String(Date.now())) : storage?.removeItem(SYNC_KEY); } catch { /* private mode */ } }
export const syncPending = () => { try { return !!storage?.getItem(SYNC_KEY); } catch { return false; } };
/** The account line after a save that didn't reach the account. */
export function pendingText(reason, online = ui.online) {
  if (!online) return reason === "answers" ? "offline: answers saved on this device, they sync when you're back online" : "offline: saved on this device, syncs when you're back online";
  return reason === "workouts" ? "saved on this device (sync pending)" : "answers saved on this device only";
}
let retrying = null, lastRetry = 0;
/** If a save didn't reach the account, try again (signed in and online only; at most every 20 s). Resolves true when it went through. */
export function retryPendingSync(force = false) {
  if (!ui.user || !ui.online || !syncPending() || !cur()) return Promise.resolve(false);
  if (retrying) return retrying;
  if (saving) return Promise.resolve(false);
  if (!force && Date.now() - lastRetry < 20000) return Promise.resolve(false);
  lastRetry = Date.now();
  retrying = saveAnswersToAccount({ edited: false, reason: "workouts" }).catch(() => false).finally(() => { retrying = null; });
  return retrying;
}
export const cur = () => store.players.find(p => p.id === store.currentPlayerId) || null;
export const T = () => (cur() ? L.training(store, cur().id) : L.freshTraining());
export const G = () => (cur() ? L.game(store, cur().id) : L.freshGame());
export const unit = () => G().units || "lb";
export const now = () => Math.floor(Date.now() / 1000);

export const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const attr = esc;
export const fmt = n => Math.round(n).toLocaleString("en-US");
export const plural = (n, w, p = w + "s") => `${n} ${n === 1 ? w : p}`;

let noticeTimer, undoFn = null;
/** GUI idea 37 (8.16.0): a message reads as a warning when it says something didn't or can't happen; otherwise it is a done. */
export function noticeTone(text) {
  return /\b(can'?t|cannot|couldn'?t|isn'?t|aren'?t|wasn'?t|weren'?t|didn'?t|doesn'?t|don'?t|won'?t|not|no|failed|error|invalid|unable|offline|missing|too (?:many|long|short|high|low|big|small))\b/i.test(String(text || "")) ? "warn" : "ok";
}
/** The small mark at the start of a message: a tick, or a warning sign. */
const noticeMark = tone => `<i class="notice-ic" aria-hidden="true">${icon(tone === "warn" ? "warning" : "check", { size: 14 })}</i>`;
/** How long a message stays up: long enough to read. Five seconds at least, a third of a second more for each word past
 *  the first eight, fourteen seconds at most. Anything that matters longer than that also stays on the page. */
export const noticeMs = text => { const words = String(text || "").trim().split(/\s+/).filter(Boolean).length; return Math.min(14000, 5000 + Math.max(0, words - 8) * 330); };
const noticeOff = el => { clearTimeout(noticeTimer); undoFn = null; el.textContent = ""; el.classList.remove("show", "has-undo"); if (el.dataset) delete el.dataset.act; };
export function note(text) {
  const el = globalThis.document?.getElementById("notice");
  undoFn = null;
  if (!el) return;
  el.classList.remove("has-undo");
  const msg = stripEmoji(text), tone = noticeTone(msg);
  el.textContent = msg; // plain text: any emoji in a message is dropped (7.56.0, the app draws its own icons)
  if (msg) el.insertAdjacentHTML?.("afterbegin", noticeMark(tone));
  el.classList.toggle("warn", tone === "warn");
  el.classList.toggle("show", !!text);
  if (el.dataset) { if (text) el.dataset.act = "noticeClose"; else delete el.dataset.act; } // a tap puts the message away
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => noticeOff(el), noticeMs(msg));
}
/**
 * A message with an Undo button (GUI idea 21, 8.15.0): deleting a set, removing or skipping an exercise can be taken back
 * for 6 seconds. `undo` puts things back; the button runs it through actions.undoLast (the page's one click handler).
 */
export function noteUndo(text, undo) {
  const el = globalThis.document?.getElementById("notice");
  undoFn = typeof undo === "function" ? undo : null;
  if (!el) return;
  const span = globalThis.document.createElement("span"); span.textContent = stripEmoji(text);
  const btn = globalThis.document.createElement("button"); btn.type = "button"; btn.className = "notice-undo"; btn.dataset.act = "undoLast"; btn.textContent = "Undo";
  el.replaceChildren(span, btn);
  el.insertAdjacentHTML?.("afterbegin", noticeMark("ok"));
  el.classList.remove("warn"); el.classList.add("show", "has-undo");
  if (el.dataset) delete el.dataset.act; // only the Undo button acts here: a stray tap must not throw the undo away
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { undoFn = null; el.textContent = ""; el.classList.remove("show", "has-undo"); }, 6000);
}
/** Runs the waiting undo once. Returns true when there was one. */
export function runUndo() {
  const fn = undoFn; undoFn = null;
  const el = globalThis.document?.getElementById("notice");
  if (el) { clearTimeout(noticeTimer); el.textContent = ""; el.classList.remove("show", "has-undo"); }
  if (!fn) return false;
  fn(); return true;
}

/** GUI idea 4 (8.16.0): the first banner that has something to say (Home shows one at a time). */
export const firstBanner = list => list.find(Boolean) || "";
/** GUI idea 8 (8.16.0): which edges of a sideways strip have more past them. */
export function stripFades({ scrollLeft = 0, scrollWidth = 0, clientWidth = 0 } = {}) {
  return { left: scrollLeft > 2, right: scrollWidth - clientWidth - scrollLeft > 2 };
}

export const actions = {};

// ---------- Standing banners a player can put away ----------
// A banner that stays up until something changes gets a Dismiss button. Dismissing hides that message, not what it is about:
// the mark stores what the banner said (a short hash), so a new problem under the same heading shows again. Kept on the
// device with the training data (t.bannersOff), like the other "not now" marks.
const saidMark = said => { const s = String(said ?? ""); let h = 5381; for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return h.toString(36); };
/** True when the player dismissed the banner `key` while it said `said`. */
export const bannerOff = (t, key, said = "") => !!t?.bannersOff && t.bannersOff[key] === saidMark(said);
/** The Dismiss button for the banner `key`, saying `said` right now. */
export const bannerDismiss = (key, said = "", label = "Dismiss", cls = "btn") => `<button class="${cls}" data-act="bannerDismiss" data-k="${esc(key)}" data-v="${saidMark(said)}">${label}</button>`;
Object.assign(actions, {
  bannerDismiss(el) {
    const t = T(), k = el.dataset.k;
    if (!k) return;
    t.bannersOff = { ...(t.bannersOff || {}), [k]: String(el.dataset.v || "") };
    persist(); render();
  },
});
actions.undoLast = () => { runUndo(); };
actions.noticeClose = () => { const el = globalThis.document?.getElementById("notice"); if (el) noticeOff(el); };
/** Open a page at its top: a workout that just started, a page just switched to. */
/** GUI idea 40: one empty-state pattern everywhere. A drawn icon, one plain line, and at most one button. */
export const emptyState = (iconName, line, button = "") => `<div class="empty-state"><span class="es-ic" aria-hidden="true">${icon(iconName)}</span><p>${esc(line)}</p>${button}</div>`;
/** GUI idea 39: a soft placeholder in the shape of what's coming, instead of "Loading…". Still at rest under Reduce Motion. */
export const shimmer = (what, rows = 3) => `<div class="shimmer" role="status" aria-label="Loading ${esc(what)}">${Array.from({ length: rows }, (_, i) => `<i style="--w:${[92, 74, 86, 60][i % 4]}%"></i>`).join("")}</div>`;
export const toTop = () => { try { globalThis.document?.getElementById("content")?.scrollTo?.(0, 0); globalThis.window?.scrollTo?.(0, 0); } catch {} };
let renderFn = () => {};
const afterRenderHooks = [];
export const setRender = fn => { renderFn = fn; };
export const onAfterRender = fn => { afterRenderHooks.push(fn); };
export const runAfterRender = () => { for (const fn of afterRenderHooks) try { fn(); } catch {} };
export const render = () => renderFn();
export const openSheet = (name, data = {}) => { ui.sheet = { name, ...data }; render(); };
export const closeSheet = () => { ui.sheet = null; render(); };
/** Index Enter should focus in a picker list: the first entry with an id (a real match),
 * else the first row, else none. Enter never adds anything by itself. */
export function firstPickIndex(ids) {
  if (!Array.isArray(ids) || !ids.length) return -1;
  const lib = ids.findIndex(id => id);
  return lib === -1 ? 0 : lib;
}
export const val = name => globalThis.document.querySelector(`[name="${name}"]`)?.value ?? "";
export const checked = name => !!globalThis.document.querySelector(`[name="${name}"]`)?.checked;

export const API_TIMEOUT_MS = 8000;
/** A hung server must never strand the "Restoring your session…" screen: every call aborts after API_TIMEOUT_MS. */
export async function api(path, method = "GET", body, timeoutMs = API_TIMEOUT_MS) {
  const ctl = typeof AbortController === "function" ? new AbortController() : null;
  const wait = Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : API_TIMEOUT_MS;
  const timer = ctl ? setTimeout(() => ctl.abort(), wait) : null;
  let r, data = {};
  try {
    r = await fetch("/api/endgame/" + path, { method, credentials: "same-origin", cache: "no-store", signal: ctl?.signal,
      headers: body ? { "Content-Type": "application/json" } : {}, body: body ? JSON.stringify(body) : undefined });
    try { data = await r.json(); } catch {}
  } finally { if (timer) clearTimeout(timer); }
  // A fault on our side comes with a reference: it is shown with the message, so a player who writes in can quote it.
  if (!r.ok) { const e = Error((data.error || "The server could not complete this request.") + (data.ref ? ` Reference: ${data.ref}.` : "")); e.status = r.status; e.code = data.code || null; throw e; }
  return data;
}

/** Library helpers (ExerciseLibrary.match / entry). */
const activity = (name, how) => ({ id: name.replace(/\W+/g, "_"), name, category: "cardio", equipment: "outdoors", level: "beginner", mechanic: null, force: null, primary: ["cardio"], secondary: [], instructions: [how] });
export const ACTIVITIES = [
  activity("Hiking", "Log the time you were moving, and the distance if you know it."),
  activity("Walking, Outdoor", "Log the time you were moving, and the distance if you know it."),
  activity("Running, Outdoor", "Log the time you were moving, and the distance if you know it."),
  activity("Cycling, Outdoor", "Log the time you were riding, and the distance if you know it."),
  activity("Swimming", "Log your swimming time, and the distance if you know it."),
];
/** Workouts that came back from the account get their exercise ids and muscles (account-sync.mjs relinkRestored). Needs the library. */
export function relinkHistory() {
  if (!ui.library?.length) return;
  let n = 0;
  for (const [id, t] of Object.entries(store.training || {})) n += AS.relinkRestored(t.sessions, libraryMatch, store.games?.[id]?.records);
  if (n) persist();
}
export function setLibrary(library) {
  const names = new Set(library.map(e => e.name)), list = [...library, ...ACTIVITIES.filter(a => !names.has(a.name))];
  ui.library = list;
  ui.libraryById = new Map(list.map(e => [e.id, e]));
  ui.libraryByName = new Map(list.map(e => [normalizeName(e.name), e]));
  relinkHistory();
}
export function libraryMatch(name) {
  const base = normalizeName(parseTarget(name).name);
  return ui.libraryByName.get(base) || ui.libraryByName.get("barbell " + base) || null;
}
/** A fresh Exercise for the active workout from a plan or a name. */
export function makeExercise(nameOrPlan) {
  const plan = typeof nameOrPlan === "string" ? parseTarget(nameOrPlan) : nameOrPlan;
  const entry = plan.exerciseID ? ui.libraryById.get(plan.exerciseID) : libraryMatch(plan.name);
  // Skill drills are bodyweight practice: reps plus an optional added weight, never a barbell estimate.
  // A plan can say how it is logged (a band drill in a warm-up is reps against a band, not a timed block).
  const tracking = plan.seconds != null ? "timed" : plan.tracking || (/^(Skill|Rehab):/.test(plan.name) ? "bodyweight" : inferTracking(plan.name, entry));
  const ex = { id: crypto.randomUUID(), name: plan.name, key: entry?.id || normalizeName(plan.name), exerciseID: entry?.id || null,
    category: entry?.category || null, mechanic: entry?.mechanic || null, primaryMuscles: entry?.primary || [], tracking,
    kind: plan.kind ?? null,
    targetSets: plan.sets ?? null, targetRepMin: plan.repMin ?? null, targetRepMax: plan.repMax ?? null, targetSeconds: plan.seconds ?? null,
    targetLoadLb: plan.loadLb ?? null, sets: [] };
  if (plan.protocol) Object.assign(ex, { protocol: plan.protocol, minutes: plan.minutes ?? null, rounds: plan.rounds ?? null,
    movements: plan.movements ? structuredClone(plan.movements) : undefined, activation: plan.activation ?? null,
    miniSets: plan.miniSets ?? null, miniReps: plan.miniReps ?? null, restSecs: plan.restSecs ?? null, restSec: plan.restSec ?? null });
  return ex;
}

/** Sign-in status line: truthful, never "Offline" when the browser is online. */
export function statusText() {
  if (ui.user && cur() && !isLinked()) return `Saved on this device only. Your account saves ${linkedName()}.`;
  if (ui.user) return `Signed in as ${ui.user.display_name}` + (ui.cloudStatus ? ` · ${ui.cloudStatus}` : "");
  return "Saved on this device";
}
