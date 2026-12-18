// views-coach.mjs — the Coach tab: a chat-only AI coach. It recommends only; it cannot change the program.
// The model reasons from the training summary (coach-summary.mjs); the server rebuilds that summary from the
// account before asking the model, and the tab shows the user exactly what the coach sees.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import { icon as I } from "./icons.mjs";
import { ui, T, G, cur, esc, api, actions, render } from "./core.mjs";
import * as PM from "./program-model.mjs";
import * as SC from "./smart-coach.mjs";
import { coachSummary, factCheckFlags } from "./coach-summary.mjs";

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
    date: s.date,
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

export function coachView() {
  const s = state(), t = T(), g = G(), p = cur();
  const input = inputFromTraining(t, g);
  const preview = coachSummary(input);
  const summaryText = s.serverSummary || preview;
  const summaryCaption = s.serverSummary
    ? "This is the exact summary the server sent to the coach with your last question."
    : "Preview built from this device — the server rebuilds the same summary from your account before asking the coach.";
  const notes = smartCoachNotes(t);
  const msgs = s.messages.map(m => `<div class="card ${m.role === "user" ? "soft" : ""}" style="margin:8px 0"><b>${m.role === "user" ? "You" : "Coach"}</b><p>${esc(m.text)}</p>`
    + (m.flags || []).map(f => `<p class="caption" style="color:var(--amber)">${I("warning")} ${esc(f)}</p>`).join("")
    + (m.error ? `<p class="caption">The AI coach couldn't answer — the notes below are from SmartCoach, which runs on this device.</p>` : "") + `</div>`).join("");
  return `<div class="page">${`<h1 class="page-title">Coach</h1>`}
  <section class="card"><h3>${I("chat")} Ask your coach</h3>
  <p class="muted">The coach reads your training and answers with recommendations only. It cannot change your program — if you want to act on something it says, change it yourself on the Program tab.</p>
  <p class="caption">General fitness guidance only — not medical advice. If something hurts, or you have a health condition, talk to a clinician before training through it.</p></section>
  ${ui.user ? "" : `<section class="card banner"><div><b>Sign in to ask the coach</b><small>The coach reads your account's training log. On this device, SmartCoach can still tell you what it sees below.</small></div></section>`}
  <div class="coach-log">${msgs || `<p class="muted">No questions yet. Try: “Why has my bench stalled?” or “What should I do differently this week?”</p>`}</div>
  ${ui.user ? `<section class="card form"><label class="field">Your question<textarea name="coachMsg" rows="2" maxlength="1000" placeholder="Ask about your training…" ${s.busy ? "disabled" : ""}>${esc(s.draft || "")}</textarea></label>
  <div class="row-end"><button class="btn" data-act="coachClear" ${s.messages.length ? "" : "disabled"}>Clear chat</button><button class="btn primary" data-act="coachSend" ${s.busy ? "disabled" : ""}>${s.busy ? "Thinking…" : "Ask"}</button></div>
  ${s.error ? `<p class="error">${esc(s.error)}</p>` : ""}</section>` : ""}
  <section class="card"><h3>SmartCoach notes</h3>${notes.map(n => `<p>${esc(n)}</p>`).join("")}</section>
  <details class="card"><summary><b>What the coach sees</b></summary><p class="caption">${esc(summaryCaption)}</p><pre style="white-space:pre-wrap">${esc(summaryText)}</pre></details>
  ${p ? "" : `<p class="caption">Pick a player to see their training summary.</p>`}</div>`;
}

Object.assign(actions, {
  async coachSend() {
    const s = state();
    if (s.busy || !ui.user) return;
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
      s.error = e.status === 503 ? "The AI coach isn't set up yet — ask Daniel to add the AI binding in Cloudflare." : e.status === 429 ? "Slow down — the coach allows 20 questions an hour." : "The coach couldn't answer right now.";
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
});
