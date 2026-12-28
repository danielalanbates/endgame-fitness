// views-coach.mjs — the Coach tab: a chat-only AI coach. It recommends only; it cannot change the program.
// The model reasons from the training summary (coach-summary.mjs); the server rebuilds that summary from the
// account before asking the model, and the tab shows the user exactly what the coach sees.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import { icon as I } from "./icons.mjs";
import { NOT_A_PRO } from "./waiver.mjs";
import { ui, T, G, cur, esc, api, actions, render, persist, note, store, unit, libraryMatch, saveAnswersToAccount } from "./core.mjs";
import * as PM from "./program-model.mjs";
import * as SC from "./smart-coach.mjs";
import * as AS from "./account-sync.mjs";
import { dayKey } from "./engine.mjs";
import { coachSummary, factCheckFlags } from "./coach-summary.mjs";
import { nutritionSafety } from "./views-nutrition.mjs";
import { HELP_RESOURCES, MESSAGES } from "./diet-safety.mjs";

const KEY = "endgamefitness.coach.v1";
const MAX_HISTORY = 4; // turns sent with each question
const MAX_STORED = 50;

function loadSaved() {
  try {
    const raw = globalThis.localStorage?.getItem(KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    if (Array.isArray(parsed?.messages)) return { messages: parsed.messages.filter(m => m && typeof m.text === "string").slice(-MAX_STORED), serverSummary: typeof parsed.serverSummary === "string" ? parsed.serverSummary : null };
  } catch {}
  return { messages: [], serverSummary: null };
}
function saveSaved() {
  try { globalThis.localStorage?.setItem(KEY, JSON.stringify({ messages: (ui.coach?.messages || []).slice(-MAX_STORED), serverSummary: ui.coach?.serverSummary || null })); } catch {}
}
const state = () => (ui.coach ||= loadSaved());

/** Normalized coach-summary input from this device's training log and answers. */
export function inputFromTraining(t, g, nowSecs = Math.floor(Date.now() / 1000)) {
  const { answers } = PM.answersFor(t, g);
  const prof = t.profile || {};
  const sessions = PM.coachHistory(t.sessions || []).map(s => ({
    date: s.date, ...(s.deload ? { deload: true } : {}),
    exercises: (s.exercises || []).map(e => ({
      key: e.key || e.exerciseID || e.name,
      name: e.name,
      muscles: (e.primaryMuscles || []).map(m => SC.groupForMuscle(m)).filter(Boolean),
      sets: (e.sets || []).filter(x => x.completed !== false && x.reps > 0)
        .map(x => ({ weightLb: Number(x.weight) || 0, reps: Number(x.reps) || 0, rir: x.rir ?? null })),
    })).filter(e => e.sets.length),
  })).filter(s => s.exercises.length);
  return {
    goals: prof.primaryGoals || [], priorities: answers.priorities || [],
    age: prof.age || answers.age || null, sex: answers.sex || "unspecified",
    equipment: answers.equipment || prof.availableEquipment || "Full Gym",
    daysPerWeek: answers.daysPerWeek || 4, sessionLength: answers.sessionLength || 60,
    dailyMinutes: answers.dailyMinutes || 0, sessionsPerDay: answers.sessionsPerDay || 1,
    injuries: answers.injuries || [],
    fiveRMs: { bench: Number(prof.benchPress5RM) || 0, squat: Number(prof.squat5RM) || 0, deadlift: Number(prof.deadlift5RM) || 0 },
    sessions, now: nowSecs,
  };
}
/** What SmartCoach already knows, in plain words — the fallback when the AI coach is unavailable. */
export function smartCoachNotes(t) {
  const flagged = PM.fatigueFlagged(t);
  const notes = [];
  if (flagged.length) notes.push(`${flagged.join(", ")} ${flagged.length === 1 ? "is" : "are"} showing fatigue across recent sessions. Take a deload week or repeat this week lighter.`);
  else notes.push("No lift is flagging fatigue right now.");
  return notes;
}

const imp = () => (ui.coach.import ||= {});
/** Review-then-confirm import: the server only parses, so what lands in the log is exactly what the player approved. */
function importSection() {
  const s = imp(), rows = Array.isArray(s.rows) ? s.rows : [];
  const totalSets = rows.reduce((n, r) => n + r.exercises.reduce((m, e) => m + e.sets.length, 0), 0);
  const review = rows.map(r => {
    const ex = r.exercises.map(e => {
      const hit = libraryMatch(e.name);
      const sets = e.sets.map(x => `${x.reps}${x.weight ? ` @ ${x.weight}${x.unit ? ` ${x.unit}` : ""}` : ""}${x.rir != null ? ` RIR ${x.rir}` : ""}`).join(", ");
      const label = hit && hit.name !== e.name ? `${hit.name} (as "${e.name}")` : e.name;
      return `<li>${esc(label)} — ${esc(sets)}${hit ? "" : ` <span class="caption">new exercise</span>`}</li>`;
    }).join("");
    return `<div style="margin:8px 0"><b>${esc(r.date)}${r.name ? ` · ${esc(r.name)}` : ""}</b><ul>${ex}</ul></div>`;
  }).join("");
  return `<details class="card"${rows.length || s.error ? " open" : ""}><summary><b>Import past training logs</b></summary>
  <p class="caption">Paste a log from another app, a spreadsheet or your notes. You review it before anything is saved.</p>
  <label class="field">Past log<textarea name="importText" rows="5" maxlength="12000" placeholder="Dec 1: Bench Press 3x8 @ 135 lb, Rows 3x10 @ 90">${esc(s.text || "")}</textarea></label>
  <div class="row-end">${s.busy ? `<span class="muted">Reading…</span>` : `<button class="btn" data-act="importParse">Parse with AI</button>`}${rows.length && !s.busy ? ` <button class="btn primary" data-act="importConfirm">Add ${rows.length} workout${rows.length === 1 ? "" : "s"} (${totalSets} sets) to my log</button>` : ""}${(s.text || rows.length) && !s.busy ? ` <button class="btn" data-act="importClear">Clear</button>` : ""}</div>
  ${s.error ? `<p class="error">${esc(s.error)}</p>` : ""}${s.done ? `<p><b>${esc(s.done)}</b></p>` : ""}${review}</details>`;
}

export function coachView() {
  const s = state(), t = T(), g = G(), p = cur();
  const safety = nutritionSafety();
  const chatOff = safety?.allow?.chat === false;
  if (chatOff) {
    const why = safety.mode === "edSafe" ? MESSAGES.edSafe : safety.mode === "minor" ? MESSAGES.minor : safety.mode === "paused" ? MESSAGES.paused : "Chat coaching is paused right now.";
    const help = `<ul class="nut-why">${HELP_RESOURCES.map(r => `<li>${esc(r)}</li>`).join("")}</ul>`;
    return `<div class="page"><h1 class="page-title">Coach</h1>
    <section class="card nut-ed-safe"><h3>${I("chat")} Coach chat is paused</h3><p>${esc(why)}</p>${help}</section>
    ${safety.mode === "edSafe" ? "" : `<section class="card"><h3>SmartCoach notes</h3>${smartCoachNotes(t).map(n => `<p>${esc(n)}</p>`).join("")}</section>`}</div>`;
  }
  const input = inputFromTraining(t, g);
  const preview = coachSummary(input);
  const summaryText = s.serverSummary || preview;
  const summaryCaption = s.serverSummary
    ? "This is the exact summary the server sent to the coach with your last question."
    : "This is what the coach reads before it answers.";
  const notes = smartCoachNotes(t);
  const msgs = s.messages.map(m => `<div class="card ${m.role === "user" ? "soft" : ""}" style="margin:8px 0"><b>${m.role === "user" ? "You" : "Coach"}</b><p>${esc(m.text)}</p>`
    + (m.flags || []).map(f => `<p class="caption" style="color:var(--amber)">${I("warning")} ${esc(f)}</p>`).join("")
    + (m.error ? `<p class="caption">The AI coach is unavailable, so these notes are from your training log.</p>` : "") + `</div>`).join("");
  return `<div class="page">${`<h1 class="page-title">Coach</h1>`}
  <section class="card"><h3>${I("chat")} Ask your coach</h3>
  <p class="muted">Ask about your training, recovery or food. The coach knows your log.</p>
  <p class="caption">${NOT_A_PRO} If something hurts, see a clinician.</p></section>
  ${ui.user ? "" : `<section class="card banner"><div><b>Sign in to ask the coach</b><small>The coach reads your account's training log. On this device, SmartCoach can still tell you what it sees below.</small></div></section>`}
  <div class="coach-log">${msgs || `<p class="muted">No questions yet. Try: “Why has my bench stalled?” or “What should I do differently this week?”</p>`}</div>
  ${ui.user ? `<section class="card form"><label class="field">Your question<textarea name="coachMsg" rows="2" maxlength="1000" placeholder="Ask about your training…" ${s.busy ? "disabled" : ""}>${esc(s.draft || "")}</textarea></label>
  <div class="row-end"><button class="btn" data-act="coachClear" ${s.messages.length ? "" : "disabled"}>Clear chat</button><button class="btn primary" data-act="coachSend" ${s.busy ? "disabled" : ""}>${s.busy ? "Thinking…" : "Ask"}</button></div>
  ${s.error ? `<p class="error">${esc(s.error)}</p>` : ""}</section>` : ""}
  <section class="card"><h3>SmartCoach notes</h3>${notes.map(n => `<p>${esc(n)}</p>`).join("")}</section>
  ${ui.user ? importSection() : ""}
  <details class="card"><summary><b>What the coach sees</b></summary><p class="caption">${esc(summaryCaption)}</p><pre style="white-space:pre-wrap">${esc(summaryText)}</pre></details>
  ${p ? "" : `<p class="caption">Pick a player to see their training summary.</p>`}</div>`;
}

Object.assign(actions, {
  async coachSend() {
    const s = state();
    if (s.busy || !ui.user || nutritionSafety()?.allow?.chat === false) return;
    const text = (globalThis.document?.querySelector(`[name="coachMsg"]`)?.value || "").trim();
    if (!text) return;
    s.draft = ""; s.busy = true; s.error = "";
    s.messages.push({ role: "user", text });
    render();
    const t = T(), g = G(), input = inputFromTraining(t, g);
    const history = s.messages.slice(0, -1).slice(-MAX_HISTORY).map(m => ({ role: m.role, text: m.text }));
    try {
      const data = await api("coach", "POST", { message: text, history });
      const reply = String(data.reply || "").trim();
      if (!reply) throw Error("The coach answered with nothing. Try again.");
      const flags = factCheckFlags(reply, input);
      s.messages.push({ role: "assistant", text: reply, flags });
      if (typeof data.summary === "string" && data.summary) s.serverSummary = data.summary;
    } catch (e) {
      s.error = e.status === 503 ? "The AI coach is switched off right now. These notes come from your own training log." : e.status === 429 ? "Slow down — the coach allows 20 questions an hour." : "The coach couldn't answer right now.";
      s.messages.push({ role: "assistant", text: smartCoachNotes(T()).join(" "), error: true });
    } finally {
      s.busy = false;
      saveSaved();
      render();
      globalThis.document?.querySelector(".coach-log")?.scrollTo(0, 1e9);
    }
  },
  coachClear() {
    const s = state();
    s.messages = []; s.serverSummary = null; s.draft = ""; s.error = "";
    saveSaved();
    render();
  },
  async importParse() {
    const s = imp();
    if (s.busy || !ui.user) return;
    const text = (globalThis.document?.querySelector(`[name="importText"]`)?.value || "").trim();
    s.text = text; s.rows = []; s.error = ""; s.done = "";
    if (!text) { render(); return; }
    s.busy = true; render();
    try {
      const data = await api("log-import", "POST", { text, today: dayKey() }, 60000);
      s.rows = Array.isArray(data.sessions) ? data.sessions : [];
      if (!s.rows.length) s.error = "No countable strength sets found in that text.";
    } catch (e) {
      s.error = e.status === 503 ? "Reading a pasted log is switched off right now. You can still add the workout by hand."
        : e.status === 429 ? "That's 10 imports this hour. Try again later."
        : (e.message || "The import couldn't be read right now.");
    } finally { s.busy = false; render(); }
  },
  importConfirm() {
    const s = imp(), p = cur();
    if (!s.rows?.length || !p) return;
    const mapped = AS.mapImportSessions(s.rows, { unit: p.unit || unit(), resolve: n => libraryMatch(n) || null });
    const n = AS.importSessions(store, p.id, mapped);
    s.rows = []; s.text = ""; s.error = "";
    s.done = n ? `${n} workout${n === 1 ? "" : "s"} added. Your next weights build on them.` : "Those workouts are already in your log.";
    persist();
    saveAnswersToAccount({ edited: false, reason: "workouts" });
    render();
  },
  importClear() {
    const s = imp();
    s.text = ""; s.rows = []; s.error = ""; s.done = "";
    render();
  },
});
