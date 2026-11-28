// Copyright (c) 2026 Daniel Bates / Bates LLC. All rights reserved.
import {tiersFor} from "./seasons.mjs";
import {TALENT_TREE, validateSpend} from "./talents.mjs";
import { catalog, recipes, catalogAsProgram } from "./native-programs.mjs";
import * as E from "./engine.mjs";
import * as S from "./science.mjs";
import { createSocialClient, KUDOS, BOARD_METRICS, LB_TO_KG, achievementProgress, weeklyQuests, weeklyScores, auditSessions } from "./social.mjs";
const socialApi = createSocialClient();
const GUEST_KEY = E.key + ".guest";
const patternOf = (id) => E.byId(id)?.pattern || "";
const METRIC_LABEL = { relVolume: "Volume ÷ bodyweight", dots: "DOTS strength", days: "Training days" };
const MUSCLES = ["chest", "back", "shoulders", "legs", "posterior", "calves", "core", "arms"];
const $ = (s) => document.querySelector(s),
  root = $("#app");
const esc = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
let state = E.fresh(),
  user = null,
  revision = 0,
  tab = (() => { try { return sessionStorage.getItem(E.key + ".tab") || "home"; } catch { return "home"; } })(),
  cloudStatus = "Checking connection",
  social = null,
  timerEnd = 0,
  saving = false,
  dirty = false,
  saveTimer = null,
  noticeTimer = null,
  storageIssue = false,
  saveEpoch = 0;
let nativeExercises = [];
let soc = {}, socView = "feed", boardScope = "friends", boardMetric = "relVolume", lab = null, celebrate = null;
const tabs = [
  ["home", "◈", "Home"],
  ["workout", "↗", "Workout"],
  ["social", "♧", "Community"],
  ["lab", "⚗", "Program Lab"],
  ["progress", "⌁", "Progress"],
  ["program", "▦", "Programs"],
  ["mesocycle", "▦", "Mesocycle"],
  ["library", "⌕", "Tools"],
  ["settings", "⚙", "Settings"],
];
const player = () => state.players.find((p) => p.id === state.selected);
const fmt = (n) =>
  new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 }).format(n);
const button = (label, action, cls = "", extra = "") =>
  `<button class="${cls}" data-action="${action}" ${extra}>${label}</button>`;
const progress = (n, total) =>
  `<div class="progress"><span style="width:${Math.max(0, Math.min(100, (n / Math.max(total, 1)) * 100))}%"></span></div>`;
function notice(text) {
  $("#notice").textContent = text;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => ($("#notice").textContent = ""), 6500);
}
async function api(path, method = "GET", body) {
  const r = await fetch("/api/endgame/" + path, {
    method,
    credentials: "same-origin",
    headers: body ? { "Content-Type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });
  const data = await r.json();
  if (!r.ok) {
    const error = Error(
      data.error || "The server could not complete this request.",
    );
    error.status = r.status;
    throw error;
  }
  return data;
}
function localKey() {
  return E.key + "." + user.id;
}
function persist() {
  try {
    localStorage.setItem(
      localKey(),
      JSON.stringify({ state, revision, dirty: true }),
    );
    storageIssue = false;
  } catch {
    storageIssue = true;
    notice(
      "Device storage is full or unavailable. Keep this page open and export a backup.",
    );
  }
  saveEpoch++;
  if (user?.local) {
    dirty = false;
    cloudStatus = storageIssue ? "Device storage unavailable" : "Saved on this device";
    updateStatus();
    return;
  }
  dirty = true;
  cloudStatus = "Changes saved on this device";
  clearTimeout(saveTimer);
  saveTimer = setTimeout(sync, 1200);
}
async function sync() {
  if (user?.local || saving || !dirty || !player() || !navigator.onLine) return;
  saving = true;
  const epoch = saveEpoch;
  try {
    const r = await api("state", "PUT", { state, revision });
    revision = r.revision;
    if (Array.isArray(r.raidRewards)) player().raidRewards = r.raidRewards;
    dirty = saveEpoch !== epoch;
    cloudStatus = dirty ? "Saving latest changes…" : "Saved to your account";
    try {
      localStorage.setItem(
        localKey(),
        JSON.stringify({ state, revision, dirty }),
      );
    } catch {
      storageIssue = true;
    }
    if (dirty) {
      clearTimeout(saveTimer);
      saveTimer = setTimeout(sync, 100);
    }
  } catch (e) {
    cloudStatus =
      e.status === 409
        ? "Cloud conflict · export a backup before reloading"
        : "Saved on this device · cloud unavailable";
    notice(e.message);
  } finally {
    saving = false;
    updateStatus();
  }
}
function updateStatus() {
  const el = $("#cloud");
  if (el) el.textContent = cloudStatus;
}
async function boot() {
  fetch("./exercise_library.json").then(r => r.json()).then(data => {
    nativeExercises = data.exercises;
    if ($("#guides")) $("#guides").innerHTML = guides($("#search").value);
  }).catch(() => {});

  root.innerHTML =
    '<div class="empty"><div class="glyph">◈</div><h1>Preparing your next level.</h1><p>Restoring your saved session…</p></div>';
  try {
    ({ user } = await api("me"));
    try {
      localStorage.setItem(E.key + ".last", JSON.stringify({ user }));
    } catch {
      storageIssue = true;
    }
    const cloud = await api("state");
    revision = cloud.revision;
    let cached = null;
    try {
      const raw = localStorage.getItem(localKey());
      if (raw) {
        cached = JSON.parse(raw);
        cached.state = E.validateState(cached.state);
        if (cached.state.selected !== user.id) cached = null;
      }
    } catch {
      storageIssue = true;
    }
    if (cached && cached.state.players.length !== 1) cached = null;
    if (cached?.dirty && cached.revision === revision) {
      state = cached.state;
      dirty = true;
      cloudStatus = "Recovered unsynced device changes";
    } else if (cloud.state) {
      state = E.validateState(cloud.state);
      cloudStatus = "Saved to your account";
      if (cached?.dirty) {
        localStorage.setItem(localKey() + ".recovery", JSON.stringify(cached));
        notice(
          "A newer cloud save was loaded. Your unsynced device backup is available in Settings.",
        );
      }
    } else if (cached) {
      state = cached.state;
      dirty = !!cached.dirty;
      cloudStatus = "Recovered device save";
    } else state = E.fresh();
  } catch (e) {
    const guest = readGuest();
    if (!user && guest) {
      user = guest;
      try {
        const cached = JSON.parse(localStorage.getItem(localKey()) || "null");
        if (cached?.state) state = E.validateState(cached.state);
      } catch {
        notice("Your device save could not be read. Export a backup if you have one.");
      }
      cloudStatus = "Saved on this device";
    }
    if (!user && !navigator.onLine) {
      try {
        const last = JSON.parse(localStorage.getItem(E.key + ".last"));
        if (last?.user?.expires_at * 1000 > Date.now()) user = last.user;
      } catch {}
    }
    if (user) {
      try {
        const cached = JSON.parse(localStorage.getItem(localKey()));
        state = E.validateState(cached.state);
        revision = cached.revision;
        dirty = !!cached.dirty;
        cloudStatus = "Offline · using your device save";
      } catch {
        user = null;
        notice("Your cloud save could not be loaded. Retry when connected.");
      }
    }
  }
  rehydrate();
  render();
  if (dirty) sync();
  if (user && !user.local && player()) syncBodyweight();
  if ("serviceWorker" in navigator)
    navigator.serviceWorker.register("./sw.js").catch(() => {});
}
function readGuest() {
  try {
    const g = JSON.parse(localStorage.getItem(GUEST_KEY) || "null");
    return g && typeof g.id === "string" && g.local ? g : null;
  } catch {
    return null;
  }
}
function startGuest() {
  user = readGuest() || { id: "local-" + crypto.randomUUID(), display_name: "Adventurer", friend_code: "", local: true };
  try {
    localStorage.setItem(GUEST_KEY, JSON.stringify(user));
  } catch {
    storageIssue = true;
  }
  try {
    const cached = JSON.parse(localStorage.getItem(localKey()) || "null");
    if (cached?.state) state = E.validateState(cached.state);
  } catch {}
  cloudStatus = "Saved on this device";
  rehydrate();
  render();
}
// ---------- Endgame Engine plans ----------
const planCount = (p) => p.sessions.filter((s) => s.planId === p.plan?.id).length;
const mesoWeek = (p) => (Math.floor(planCount(p) / Math.max(1, p.days)) % 5) + 1;
const levelOf = (p) => (["beginner", "intermediate", "advanced"].includes(p.assessment?.experience) ? p.assessment.experience : "intermediate");
function buildSciencePlan(p, keep = null) {
  const plan = E.makeSciencePlan({ ...p, level: levelOf(p) }, { week: keep ? mesoWeek(p) : 1 });
  for (const s of plan.sessions)
    for (const e of s.exercises) {
      const to = p.swaps?.[e.id];
      if (to && E.byId(to)) e.id = to;
    }
  plan.kind = "science";
  if (keep?.id) {
    plan.id = keep.id;
    plan.created = keep.created || plan.created;
  }
  return plan;
}
/** validateState rebuilds every plan with the legacy makePlan; restore Endgame Engine plans and active ranges. */
function rehydrate() {
  for (const p of state.players || []) {
    if (p.planKind !== "science" || p.schedule) continue;
    try {
      p.plan = buildSciencePlan(p, p.plan);
    } catch {
      continue;
    }
    if (!p.active) continue;
    const slot = p.plan.sessions.find((s) => s.name === p.active.name);
    for (const e of p.active.exercises) {
      const want = slot?.exercises.find((x) => x.id === e.id);
      if (!want) continue;
      Object.assign(e, { low: want.low, high: want.high, rest: want.rest, targetRir: e.targetRir ?? want.rir });
    }
  }
}
/** First-session load from the onboarding five-rep maxes (lb), so nobody starts at "choose a weight". */
function seedLoad(p, ex, reps, rir) {
  const a = p.assessment || {};
  const base = { push: a.bench, squat: a.squat, hinge: a.deadlift, vertical: a.bench * 0.62, pull: a.bench * 0.8 }[ex?.pattern];
  if (!(base > 0) || ex.equipment === "bodyweight") return 0;
  const perHand = ex.equipment === "dumbbells" ? 0.4 : 1;
  const lb = S.loadFor(S.e1rm(base * perHand, 5, 0), reps, rir);
  const w = p.unit === "kg" ? lb * LB_TO_KG : lb;
  return S.roundLoad(w * 0.92, p.unit);
}
function missedRepStreak(p) {
  let n = 0;
  for (const s of p.sessions.slice().reverse()) {
    const missed = s.exercises.some((e) => e.sets.some((t) => t.done && e.low && t.reps < e.low));
    if (!missed) break;
    n++;
  }
  return n;
}
function startScience(p, recovery) {
  p.plan = buildSciencePlan(p, p.plan);
  const slot = p.plan.sessions[planCount(p) % p.plan.sessions.length];
  const decision = S.shouldDeload({ week: p.plan.science.week, mesoWeeks: 5, readiness: recovery, missedRepSessions: missedRepStreak(p) });
  // A scheduled deload week is already halved by the generator; only fatigue triggers halve again.
  const fatigue = decision.fatigue;
  p.active = {
    id: crypto.randomUUID(),
    name: slot.name,
    started: Date.now(),
    planId: p.plan.id,
    deload: decision.deload,
    deloadReasons: decision.reasons,
    exercises: slot.exercises.map((e) => {
      const target = decision.deload ? 4 : e.rir ?? 2;
      const sug = E.nextLoadScience(p, e.id, e.low, e.high, target);
      let weight = sug.weight, reason = sug.reason;
      if (sug.action === "start") {
        const seeded = seedLoad(p, E.byId(e.id), e.low, target);
        if (seeded) {
          weight = seeded;
          reason = "Estimated from your onboarding five-rep max. Adjust if it feels off; your logged RIR recalibrates it next time.";
        }
      }
      if (fatigue) weight = S.roundLoad(weight * 0.9, p.unit);
      return {
        id: e.id, low: e.low, high: e.high, rest: e.rest, targetRir: target, muscle: e.muscle,
        action: sug.action, e1rm: sug.e1rm || 0, swap: sug.swap || null,
        reason: fatigue ? "Recovery: " + decision.reasons.join(" ") + " Fewer sets, about 10% lighter." : reason,
        sets: Array.from({ length: fatigue ? Math.max(1, Math.ceil(e.sets / 2)) : e.sets }, () => ({
          weight, reps: decision.deload ? e.low : sug.reps, rir: target, done: false,
        })),
      };
    }),
  };
  return p.active;
}
async function syncBodyweight() {
  const p = player();
  const lb = Number(p?.assessment?.weight);
  if (!(lb > 0)) return;
  const r = await socialApi.profile();
  if (r.ok && r.data?.bodyweightKg == null) {
    const kg = Math.round(lb * LB_TO_KG * 10) / 10;
    if (kg >= 30 && kg <= 300) await socialApi.setProfile({ bodyweightKg: kg });
  }
}
function welcome() {
  const authError = new URLSearchParams(location.search).get("auth");
  if (authError) {
    const clean = new URL(location.href);
    clean.searchParams.delete("auth");
    history.replaceState({}, "", clean.pathname + clean.search + clean.hash);
  }
  const errors = {
    cancelled: "Sign-in was cancelled. You can try again whenever you are ready.",
    state_mismatch: "That sign-in attempt expired. Please try again.",
    bad_response: "The sign-in provider returned an incomplete response. Please try again.",
    sign_in_failed: "Sign-in could not be completed. Please try again.",
    server_error: "The sign-in service is temporarily unavailable. Please try again.",
  };
  const error = errors[authError] || (authError ? "Sign-in could not be completed. Please try again." : "");
  const returnTo = encodeURIComponent("/endgamefitness/");
  return `<main class="welcome"><section><div class="brand">${dragonLogo()}<div>ENDGAME<small>FITNESS · LEVEL UP FOR LIFE</small></div></div><div class="eyebrow" style="margin-top:50px">Your strongest story starts here</div><h1>Real training.<br>Epic progress.<br><em>Your next level.</em></h1><p class="pitch">A smarter strength program. A party that shows up. Turn every workout into a little more of the person you want to become.</p><div class="benefits"><span>↗ Adaptive training</span><span>◈ Earn your progress</span><span>♧ Train with friends</span></div></section><section class="card"><span class="badge green">PUBLIC BETA · NO SUBSCRIPTION</span><h2 style="margin-top:25px">Your adventure, continued.</h2><p>Use your existing BatesAI account to save your program, remember your preferences, and build your training party.</p>${error ? `<p class="error">${esc(error)} Your training progress is safe.</p>` : ""}<a class="login primary" href="/api/auth/oauth/google?return_to=${returnTo}">Continue with Google →</a><a class="login" href="/api/auth/oauth/apple?return_to=${returnTo}">Continue with Apple →</a><button class="login guest" data-action="guest" style="width:100%">Play on this device · no account →</button><p><small>Device play keeps everything in this browser. Sign in later to sync and unlock friends, rivals and leaderboards.</small></p><p><small>Google and Apple authenticate your BatesAI account. Endgame never posts to those services or imports your contacts.</small></p><hr style="border:0;border-top:1px solid var(--line);margin:24px 0"><div class="row"><a href="./privacy.html">Privacy & data</a><a href="https://github.com/danielalanbates/endgame-fitness">Explore the source ↗</a></div><p><small>Your native Mac training profile and onboarding answers stay on this Mac. Native and web training logs currently use separate formats.</small></p></section></main>`;
}
function dragonLogo() {
  return '<picture><source media="(prefers-color-scheme: light)" srcset="./dragon-light.webp"><img src="./dragon-dark.webp" alt=""></picture>';
}
function onboarding() {
  return `<main class="welcome"><section><div class="brand">${dragonLogo()}ENDGAME FITNESS</div><span class="eyebrow" style="display:block;margin-top:45px">Welcome, ${esc(user.display_name)}</span><h1>Build your<br><em>starting point.</em></h1><p class="pitch">A plan that fits your equipment, your week, and your goals. These answers are saved to your account.</p><p>Start with comfortable loads, learn the movement, then progress. You can change your preferences anytime.</p>${button("Sign out", "logout", "quiet")}</section><section class="card"><h2>Make it yours</h2>${preferencesForm(null, "create")}<p><small>General strength training for adults. Adjust for your experience and health. Stop an exercise if it causes pain.</small></p></section></main>`;
}
const trainingTerms = [
  [
    "🏥 Medical Disclaimer",
    "Endgame Fitness and its developers are not medical professionals and do not provide medical advice, diagnosis, or treatment. The information and workout programs provided by this application are for educational and informational purposes only.\n\nBefore beginning any exercise program, you should consult with your primary care physician or other qualified healthcare provider to ensure that exercise is safe and appropriate for your individual circumstances.\n\nIf you experience any pain, discomfort, dizziness, or other adverse symptoms during exercise, stop immediately and consult a healthcare professional."
  ],
  [
    "⚠️ Assumption of Risk",
    "You acknowledge and agree that participation in physical exercise activities involves inherent risks, including but not limited to:\n\n• Risk of serious injury or death\n• Muscle strains, sprains, and tears\n• Joint injuries\n• Cardiovascular incidents\n• Equipment-related injuries\n\nYou voluntarily assume all such risks and agree to participate at your own risk."
  ],
  [
    "🛡️ Limitation of Liability",
    "TO THE FULLEST EXTENT PERMITTED BY LAW, Bates LLC, its owners, developers, and affiliates SHALL NOT BE LIABLE for any injuries, damages, or losses of any kind arising from:\n\n• Use of this application\n• Following workout programs or recommendations\n• Use of exercise equipment\n• Any direct, indirect, incidental, consequential, or punitive damages\n\nYou release and hold harmless Bates LLC and all associated parties from any and all claims, liabilities, damages, or expenses arising from your use of this application."
  ],
  [
    "🏢 Business Indemnification",
    "You agree to indemnify and hold harmless Bates LLC, its officers, directors, employees, contractors, and agents from any claims, lawsuits, damages, losses, or expenses (including attorney fees) arising from:\n\n• Your use of this application\n• Your breach of these terms\n• Your violation of any law or rights of third parties\n\nBates LLC provides this software \"AS IS\" without warranties of any kind, either express or implied."
  ],
  [
    "✅ Your Acknowledgment",
    "By checking the box below, you acknowledge that:\n\n• You have read and understood all waivers and disclaimers\n• You have been advised to consult with a physician before starting any exercise program\n• You voluntarily assume all risks associated with physical exercise\n• You release Bates LLC from all liability\n• You are of legal age to enter into this agreement\n• This agreement is legally binding"
  ]
];
const assessmentFields = [
  ["age", "Age in years", 1], ["weight", "Body weight (lb)", 0.1],
  ["height", "Height (in)", 0.1], ["bench", "Bench press five-rep weight (lb)", 0.5],
  ["squat", "Squat five-rep weight (lb)", 0.5], ["deadlift", "Deadlift five-rep weight (lb)", 0.5]
];
function trainingProfileForm(player) {
  const profile = player?.assessment || {};
  return `<fieldset><legend>Training profile</legend><label>Experience<select name="experience">
    ${["beginner","intermediate","advanced"].map(value => `<option ${value === profile.experience ? "selected" : ""}>${value}</option>`).join("")}</select></label>
    <div class="formgrid">${assessmentFields.map(([key,label,step]) => `<label>${label}<input name="${key}" type="number" min="${["age","weight","height"].includes(key) ? step : 0}" step="${step}" value="${esc(profile[key] ?? "")}" required></label>`).join("")}</div></fieldset>
    ${player?.assessment?.accepted ? "" : `<details><summary>Read the training terms</summary>${trainingTerms.map(([title,body]) => `<h3>${esc(title)}</h3><p style="white-space:pre-line">${esc(body)}</p>`).join("")}</details><label><input type="checkbox" name="accepted" required> I agree to the training terms.</label>`}`;
}
function preferencesForm(p, action) {
  return `<form data-form="${action}"><label>Player name<input name="name" required maxlength="40" value="${esc(p?.name || user.display_name.slice(0, 40))}" autocomplete="nickname"></label><label>Your main goal<select name="goal">${[
    ["balanced", "Build a balanced foundation"],
    ["strength", "Get stronger"],
    ["muscle", "Build muscle"],
  ]
    .map(
      ([v, t]) =>
        `<option value="${v}" ${p?.goal === v ? "selected" : ""}>${t}</option>`,
    )
    .join("")}</select></label><label>Your equipment<select name="equipment">${[
    ["dumbbells", "Dumbbells at home"],
    ["gym", "Full gym"],
    ["bodyweight", "Bodyweight only"],
  ]
    .map(
      ([v, t]) =>
        `<option value="${v}" ${p?.equipment === v ? "selected" : ""}>${t}</option>`,
    )
    .join(
      "",
    )}</select></label><div class="formgrid"><label>Sessions per week<select name="days">${[2, 3, 4, 5, 6].map((n) => `<option ${n === (p?.days || 3) ? "selected" : ""}>${n}</option>`).join("")}</select></label><label>Minutes per session<select name="minutes">${[20, 30, 45, 60].map((n) => `<option ${n === (p?.minutes || 45) ? "selected" : ""}>${n}</option>`).join("")}</select></label></div><fieldset><legend>Joints to protect (optional)</legend><div class="chips">${[["shoulder","Shoulder"],["knee","Knee"],["lowBack","Lower back"],["wrist","Wrist"]].map(([v,t]) => `<label class="chip"><input type="checkbox" name="injuries" value="${v}" ${(p?.injuries || []).includes(v) ? "checked" : ""}> ${t}</label>`).join("")}</div><small>The engine swaps out movements that load these joints.</small></fieldset>${trainingProfileForm(p)}${button(p ? "Update preferences & rebuild plan" : "Build my program →", "submit", "primary", 'type="submit" style="width:100%"')}</form>`;
}
function frame(content) {
  const p = player(),
    s = E.stats(p);
  return `<div class="layout"><aside class="sidebar"><div class="brand">${dragonLogo()}<div>ENDGAME<small>FITNESS</small></div></div><nav aria-label="Main navigation">${tabs.map(([id, icon, label]) => button(`<span class="navicon" aria-hidden="true">${icon}</span>${label}`, "nav", "", 'data-tab="' + id + '" ' + (id === tab ? 'aria-current="page"' : ""))).join("")}</nav><div class="playerbox"><div class="playerline"><span class="avatar">${esc(p.name.slice(0, 1).toUpperCase())}</span><div><strong>${esc(p.name)}</strong><br><small>Level ${s.level} · Adventurer</small></div></div>${progress(s.xp - E.xpForLevel(s.level), E.xpForLevel(s.level + 1) - E.xpForLevel(s.level))}${user.local ? '<span class="badge">● Device profile</span>' : '<span class="badge green">● BatesAI account connected</span>'}</div></aside><main class="main"><div class="topline"><span>YOUR JOURNEY / ${esc(tabs.find((t) => t[0] === tab)?.[2].toUpperCase())}</span><span id="cloud">${esc(cloudStatus)}</span></div>${content}<footer class="footer"><span>© 2026 Daniel Bates / Bates LLC. All rights reserved.</span><span><a href="./privacy.html">Privacy</a> · <a href="mailto:help@batesai.org">Support</a> · <a href="https://github.com/danielalanbates/endgame-fitness">Source ↗</a> · Public beta 1.1</span></footer></main></div>`;
}
function heading(eyebrow, title, description) {
  return `<header class="pagehead"><div><span class="eyebrow">${eyebrow}</span><h1>${title}</h1><p>${description}</p></div><span class="badge green">✧ YOUR NEXT LEVEL IS EARNED</span></header>`;
}
function stat(label, value, detail) {
  return `<div class="card stat"><span class="eyebrow muted">${label}</span><div class="number">${value}</div><small>${detail}</small></div>`;
}
function questList(p) {
  return E.quests(p)
    .map(
      (q) =>
        `<div class="quest"><div class="row"><h3>${q.claimed ? "✓ " : ""}${q.title}</h3><small class="lime">+75 XP</small></div><small>${q.detail}</small>${progress(q.current, q.target)}<div class="row"><small>${Math.min(q.current, q.target)} / ${q.target}</small>${button(q.claimed ? "Claimed" : q.current >= q.target ? "Claim reward" : "In progress", "claim", "quiet", `data-id="${q.id}" ${q.claimed || q.current < q.target ? "disabled" : ""}`)}</div></div>`,
    )
    .join("");
}
function home() {
  const p = player(),
    s = E.stats(p),
    plan = p.plan || E.makePlan(p),
    next =
      plan.sessions[
        p.sessions.filter((w) => w.planId === plan.id).length %
          plan.sessions.length
      ],
    week = E.weeklySessions(p),
    thisLevel = E.xpForLevel(s.level),
    nextLevel = E.xpForLevel(s.level + 1);
  return `${heading("THE LONG GAME", `Ready for your next level, ${esc(p.name.split(" ")[0])}?`, "Small wins. Stronger habits. A little more you, every session.")}<div class="grid"><section class="card hero"><span class="badge">${p.active ? "SESSION IN PROGRESS" : "YOUR NEXT WORKOUT"}</span><h2>${esc(p.active?.name || next.name)}</h2><div class="hero-meta"><span>◷ ~${p.minutes} min</span><span>▦ ${p.active?.exercises.length || next.exercises.length} exercises</span><span>↗ ${esc(p.goal === "muscle" ? "Hypertrophy" : p.goal === "strength" ? "Strength" : "Balanced")}</span></div><p>${p.active ? "Your session is saved. Pick up where you left off." : "A purposeful session, with room to recover. Warm up first and let good technique lead."}</p>${button(p.active ? "Resume workout →" : "Let’s train →", "start", "primary")}</section><section class="card"><div class="row"><span class="eyebrow purple">Your character</span><span class="avatar">✧</span></div><h2 style="margin-top:20px">Level ${s.level} adventurer</h2><p>Consistency is your superpower.</p>${progress(s.xp - thisLevel, nextLevel - thisLevel)}<div class="row"><small>${fmt(s.xp)} XP total</small><small>${fmt(nextLevel - s.xp)} to level ${s.level + 1}</small></div><p><small>Training rewards effort and consistency, never lifting heavier than you should.</small></p>${engineChip(p, plan)}</section></div><div class="cards">${stat("Training days", new Set(week.map((s) => s.day)).size + "/" + p.days, "This week’s rhythm")}${stat(
    "Working sets",
    week.reduce((n, s) => n + E.completedSets(s).length, 0),
    "Completed this week",
  )}${stat("Sessions", s.sessions, "All-time adventures")}${stat("Total XP", fmt(s.xp), "Earned, never bought")}</div><div class="grid"><section class="card"><div class="row"><h2>Your week, your pace</h2><small>Recovery counts too</small></div>${calendar(p)}<div class="sectiontitle"><h2>Recent adventures</h2>${button("View progress ↗", "nav", "quiet", 'data-tab="progress"')}</div>${
    p.sessions.length
      ? p.sessions
          .slice(-3)
          .reverse()
          .map(
            (s) =>
              `<div class="listrow row"><div><h3>${esc(s.name)}</h3><small>${esc(s.day)} · ${E.completedSets(s).length} sets</small></div><span class="lime">+${E.sessionXP(s)} XP</span></div>`,
          )
          .join("")
      : "<p>Your story starts with one workout. Your first completed session will appear here.</p>"
  }</section><section class="card"><div class="row"><h2>Your quests</h2><span class="purple">◈</span></div>${questList(p)}</section></div>`;
}
function engineChip(p, plan) {
  const a = E.auditPlan(p, plan), sci = plan.kind === "science";
  return `<button class="enginechip" data-action="nav" data-tab="lab"><span>${sci ? "⚗ Endgame Engine" : "⚗ Program score"}</span><strong>${a.score}/100</strong><small>${sci ? `Week ${plan.science?.week || 1} of 5${plan.science?.week === 5 ? " · deload" : ""}` : "Tap to compare"}</small></button>`;
}
function calendar(p) {
  const days = ["M", "T", "W", "T", "F", "S", "S"],
    today = new Date(),
    mon = new Date(today);
  mon.setDate(mon.getDate() - ((mon.getDay() + 6) % 7));
  const done = new Set(p.sessions.map((s) => s.day));
  return `<div class="schedule">${days
    .map((d, i) => {
      const date = new Date(mon);
      date.setDate(date.getDate() + i);
      const k = E.dayKey(date);
      return `<div class="day ${done.has(k) ? "done" : ""} ${k === E.dayKey() ? "today" : ""}">${d}<strong>${date.getDate()}</strong>${done.has(k) ? "✓" : "·"}</div>`;
    })
    .join("")}</div>`;
}
function program() {
  const p = player(),
    plan = p.plan || E.makePlan(p);
  return `${heading("INTENTION BEFORE INTENSITY", "A plan with a purpose.", "Train the patterns. Build your base. Progress when you’re ready.")}<div class="grid"><div class="stack"><section class="card"><span class="eyebrow purple">${esc(plan.split)} · ${plan.sessions.length} SCHEDULED WORKOUTS</span><h2 style="margin-top:15px">Your next training block</h2><p>${esc(plan.explanation)}</p><div class="actions">${button(p.active ? "Resume your session" : "Start next session →", "start", "primary")}</div></section>${plan.sessions
    .map(
      (s) =>
        `<section class="card"><h2>${esc(s.name)}</h2>${s.exercises
          .map((e) => {
            const ex = E.byId(e.id),
              suggestion = E.nextLoad(p, e.id, e.low, e.high);
            return `<div class="listrow"><div class="row"><h3>${ex.name}</h3><small>${e.sets} × ${e.low}–${e.high}</small></div><small>${ex.muscle} · ${e.rest}s rest · ${suggestion.weight > 0 ? fmt(suggestion.weight) + " " + p.unit : "choose a comfortable load"}</small><details><summary>Why this load? / Movement guide</summary><p>${esc(suggestion.reason)}</p><p>${esc(ex.guide)}</p></details></div>`;
          })
          .join("")}</section>`,
    )
    .join(
      "",
    )}${programPicker()}</div><aside class="stack"><section class="card"><h2>The progression rule</h2><p>First, add good repetitions within your target range. When all sets at your heaviest load reach the top with at least one rep in reserve, the next session suggests more weight.</p><p>Otherwise, keep the weight and work toward another rep. Every fifth training week reduces volume; your readiness can trigger an earlier recovery session.</p><small>These are conservative programming rules, not a guarantee of individual outcomes. Bodyweight plans have limited pulling resistance.</small></section><section class="card"><h2>Fit your real life</h2><p>Sessions rotate by completion. Rest between hard sessions. A missed day never creates a debt you need to repay.</p>${button("Adjust preferences", "nav", "quiet", 'data-tab="settings"')}</section><section class="card"><h3>Built on evidence</h3><p><a href="https://pubmed.ncbi.nlm.nih.gov/19204579/" target="_blank" rel="noopener">ACSM progression guidance ↗</a><br><a href="https://pubmed.ncbi.nlm.nih.gov/38970765/" target="_blank" rel="noopener">Proximity to failure research ↗</a></p><small>Our specific rules are implementation choices. No study proves this app superior to every custom program.</small></section></aside></div>`;
}
function workout() {
  const p = player(),
    s = p.active;
  if (!s)
    return `${heading("SHOW UP. THAT’S STEP ONE.", "Your next adventure awaits.", "Choose your readiness, then start your next planned session.")}<div class="grid"><section class="card hero"><h2>Train with intention.</h2><p>Start light, warm up, and leave a few good repetitions in reserve. Nothing to prove. Progress to make.</p><label style="max-width:350px">How ready do you feel?<select id="readiness">${[
      [1, "1 · Very low"],
      [2, "2 · Need an easy day"],
      [3, "3 · Ready"],
      [4, "4 · Feeling good"],
      [5, "5 · Excellent"],
    ]
      .map(
        ([n, t]) =>
          `<option value="${n}" ${n === (p.recovery || 3) ? "selected" : ""}>${t}</option>`,
      )
      .join(
        "",
      )}</select></label>${button("Start workout →", "start", "primary")}</section><section class="card"><h2>Your recovery matters.</h2><p>Low readiness reduces your sets and suggested load. If you’re unwell or in pain, take a rest day.</p><small>Reps in reserve (RIR) means how many more clean repetitions you could have performed. It’s a useful estimate, not a test you must push to failure to check.</small></section></div>`;
  return `${heading(s.deload ? "RECOVERY SESSION" : "ONE GOOD SET AT A TIME", esc(s.name), s.deloadReasons?.length ? esc(s.deloadReasons.join(" ")) + " Recovery now, stronger next week." : "Your session saves as you go. Log reps and reps in reserve (RIR); the engine sets next session's load from them.")}<div class="timer" ${timerEnd > Date.now() ? "" : "hidden"}><span>Rest · <strong id="countdown"></strong></span>${button("Skip rest", "skip", "quiet")}</div><div class="grid"><div class="stack">${s.exercises
    .map(
      (e, ei) =>
        `<section class="card"><div class="row"><div><span class="eyebrow purple">${String(ei + 1).padStart(2, "0")} / ${s.exercises.length}</span><h2 style="margin-top:8px">${E.byId(e.id).name}</h2></div><span class="badge">${e.low}–${e.high} REPS${e.targetRir != null ? " · " + e.targetRir + " RIR" : ""}</span></div><small>${esc(e.reason)}</small>${exerciseExtras(e, ei, p)}<details><summary>Movement guide</summary><p>${esc(E.byId(e.id).guide)}</p></details><div class="settable heading"><span>SET</span><span>${p.unit.toUpperCase()}</span><span>REPS</span><span>RIR</span><span>DONE</span></div>${e.sets
          .map(
            (t, si) =>
              `<div class="settable"><span class="muted">${si + 1}</span>${[
                ["weight", t.weight, 0, 2000, "any"],
                ["reps", t.reps, 1, 500, 1],
                ["rir", t.rir, 0, 10, 1],
              ]
                .map(
                  ([field, v, min, max, step]) =>
                    `<input type="number" inputmode="decimal" aria-label="${E.byId(e.id).name} set ${si + 1} ${field}" data-ex="${ei}" data-set="${si}" data-field="${field}" value="${v}" min="${min}" max="${max}" step="${step}" ${t.done ? "disabled" : ""}>`,
                )
                .join(
                  "",
                )}${button(t.done ? "✓" : "Log", "set", t.done ? "checked" : "", `data-ex="${ei}" data-set="${si}" aria-label="${t.done ? "Undo" : "Log"} ${E.byId(e.id).name} set ${si + 1}" aria-pressed="${t.done}"`)}</div>`,
          )
          .join("")}</section>`,
    )
    .join(
      "",
    )}</div><aside class="stack" style="align-content:start"><section class="card"><span class="eyebrow">Session progress</span><div class="number">${E.completedSets(s).length} / ${s.exercises.reduce((n, e) => n + e.sets.length, 0)} sets</div>${progress(
    E.completedSets(s).length,
    s.exercises.reduce((n, e) => n + e.sets.length, 0),
  )}<p>Only completed sets count. Bodyweight sets use 0 ${p.unit} of external load.</p>${button("Finish workout →", "finish", "primary", 'style="width:100%"')}<div class="actions">${button("Discard session", "discard", "danger quiet")}</div></section><section class="card"><h3>Keep a little in the tank.</h3><p>RIR 3 = about 3 more good reps possible. Your load suggestion adapts to reps and reserve, not just the biggest number you lifted.</p><small>Warm-up sets aren’t working sets. Take a few easier practice sets before logging your first working set.</small></section></aside></div>`;
}
function seasonAndTalents(p) {
  const {season, total, tier, claims} = E.seasonProgress(p);
  const streak = E.trainingStreak(p);
  const points = E.unspentPoints(p), ranks = p.ranks || {};
  return `<section class="card"><h2>${esc(season.name)}</h2><p>${esc(season.theme)}</p>
    <p>${fmt(total)} season XP · Tier ${tier} of 30</p>
    <details><summary>Season rewards</summary>${tiersFor(season.number).map(t => `<div class="listrow row"><span>Tier ${t.tier} · ${esc(t.reward.label)}</span>
    ${claims.includes(t.tier) ? "Claimed" : t.tier <= tier ? button("Claim tier "+t.tier,"claimTier","primary",'data-tier="'+t.tier+'"') : fmt(t.xp_required)+" XP"}</div>`).join("")}</details></section>
    <section class="card"><h2>Training streak</h2><p>${streak.current} days · Best ${streak.longest} · ${streak.freezes} available freezes</p></section><section class="card"><h2>Talents</h2><p>${points} unspent talent points</p>${TALENT_TREE.branches.map(branch => `<details><summary>${esc(branch.name)}</summary>${TALENT_TREE.nodes.filter(n => n.branch === branch.id).map(n => {
      const allowed = validateSpend(ranks, points, n.id);
      return `<div class="listrow"><h3>${esc(n.name)} · ${esc(ranks[n.id] || 0)}/${n.max_rank}</h3><p>${esc(n.description)}</p>${allowed.ok ? button("Spend one point","spendTalent","primary",'data-id="'+n.id+'"') : esc(allowed.error)}</div>`;
    }).join("")}</details>`).join("")}</section>`;
}
function progressPage() {
  const p = player(),
    s = E.stats(p),
    recent = p.sessions.slice(-8),
    vol = (w) => E.completedSets(w).reduce((n, t) => n + t.weight * t.reps, 0),
    max = Math.max(1, ...recent.map(vol));
  return `${heading("PROOF YOU’RE SHOWING UP", "Look how far you’ve come.", "Your own history is the benchmark that matters.")}<div class="cards">${stat("Training days", s.days, "Different days trained")}${stat("Working sets", s.sets, "Lifetime completed sets")}${stat("External volume", fmt(s.volume), p.unit + " × reps · not a score")}${stat("Character level", s.level, fmt(s.xp) + " total XP")}</div>${volumeDashboard(p)}${strengthCard(p)}${seasonAndTalents(p)}${recent.length ? `<section class="card" style="padding-bottom:48px"><h2>Recent external load volume</h2><small>Compare like-for-like sessions. Bodyweight difficulty and range of motion aren’t captured here.</small><div class="volumechart">${recent.map((w) => `<div class="bar" style="height:${Math.max(3, (vol(w) / max) * 100)}%" title="${esc(w.day)}: ${fmt(vol(w))} ${p.unit} × reps"><small>${esc(w.day.slice(5))}</small></div>`).join("")}</div></section>` : ""}<section class="card" style="margin-top:22px"><h2>Your training journal</h2>${
    p.sessions.length
      ? p.sessions
          .slice()
          .reverse()
          .map(
            (w) =>
              `<details class="listrow"><summary>${esc(w.name)} · ${esc(w.day)} · ${E.completedSets(w).length} sets · +${E.sessionXP(w)} XP</summary>${w.exercises
                .filter((e) => e.sets.some((t) => t.done))
                .map(
                  (e) =>
                    `<p class="historysets"><strong>${E.byId(e.id).name}</strong><br>${e.sets
                      .filter((t) => t.done)
                      .map(
                        (t) =>
                          `${fmt(t.weight)} ${p.unit} × ${t.reps} · ${t.rir} RIR`,
                      )
                      .join(" / ")}</p>`,
                )
                .join("")}</details>`,
          )
          .join("")
      : '<div class="empty"><div class="glyph">⌁</div><h3>Your future self will thank you.</h3><p>Finish your first session to start your training journal.</p>' +
        button("Start your journey →", "nav", "primary", 'data-tab="workout"') +
        "</div>"
  }</section>`;
}
function raidPanel(raid) {
  if (!raid?.boss) return "";
  return `<section class="card"><h2>${esc(raid.boss)}</h2><p>${esc(raid.group)} weekly raid · ${fmt(Math.min(raid.hp,raid.damage))} / ${fmt(raid.hp)} damage</p>
    ${progress(raid.damage,raid.hp)}<p>${raid.damage >= raid.hp ? "Boss defeated" : "Saved workouts deal one damage per pound of volume. Personal records add bonus damage."}</p>
    ${raid.rewards.length ? '<details><summary>Raid rewards</summary>'+raid.rewards.map(r=>'<p>'+esc(r.title)+' · '+esc(r.aura)+' · '+fmt(r.xp)+' XP</p>').join("")+'</details>' : ""}</section>`;
}
function guildPanel(status) {
  if (!status) return '<section class="card"><h2>Guild</h2><p>Guild data is unavailable.</p></section>';
  if (status.guild) {
    const g = status.guild;
    return `<section class="card"><h2>${esc(g.emblem)} ${esc(g.name)}</h2><p>${esc(g.motto)}</p><p>Invite code: <code>${esc(g.invite_code)}</code></p>
      ${g.members.map(m => '<p>'+esc(m.name)+' · '+esc(m.role)+'</p>').join("")}
      ${button("Leave guild","leaveGuild","quiet")}</section>`;
  }
  return `<section class="card"><h2>Guilds</h2>
    <form data-form="joinGuild"><label>Invite code<input name="code" maxlength="16" required></label><button>Join by code</button></form>
    ${(status.open || []).map(g => '<div class="listrow">'+esc(g.name)+' · '+g.members+'/50 '+button("Join","joinOpenGuild","quiet",'data-id="'+esc(g.id)+'"')+'</div>').join("")}
    <details><summary>Found a guild</summary><form data-form="createGuild"><label>Name<input name="name" minlength="3" maxlength="32" required></label>
    <label>Motto<input name="motto" maxlength="160"></label><label>Emblem<input name="emblem" maxlength="16"></label><label><input type="checkbox" name="open"> Open to other players</label><button>Create guild</button></form></details></section>`;
}
function makePhases(goal, weeks) {
  const recipe = recipes[goal];
  const total = recipe.reduce((sum, row) => sum + Number(row[1]), 0);
  const phases = recipe.map(([name, share, reps, focus]) => ({
    name, weeks: Math.max(1, Math.floor(weeks * share / total)), reps, focus
  }));
  let remaining = weeks - phases.reduce((sum, p) => sum + p.weeks, 0);
  for (let i = 0; i < remaining; i++) phases[i % phases.length].weeks++;
  return phases;
}
function mesocycle() {
  const p = player();
  const phases = p.phases || makePhases("general", 12);
  const days = p.plan?.sessions.length || p.days;
  const total = phases.reduce((sum, phase) => sum + phase.weeks, 0) * days;
  const current = p.sessions.length % total;
  let end = 0;
  const active = phases.find(phase => current < (end += phase.weeks * days));
  return heading("Mesocycle", "Mesocycle Training", "Plan training phases and track your place in the cycle.") +
    `<section class="card"><h2>Current phase: ${esc(active.name)}</h2>${progress(current,total)}<p>Workout ${current} of ${total}</p></section>
    <form class="card" data-form="template"><h2>Start from a template</h2><label>Goal<select name="goal">${Object.keys(recipes).map(key => '<option value="'+key+'">'+esc(key === "fatLoss" ? "Fat loss" : key)+'</option>').join("")}</select></label><label>Cycle length in weeks<input name="weeks" type="number" min="4" max="24" step="2" value="12" required></label><button>Use template</button></form>
    <form class="card" data-form="phases"><h2>Your phases</h2>${phases.map(phase => `<fieldset><label>Phase name<input name="name" maxlength="60" value="${esc(phase.name)}" required></label><label>Weeks<input type="number" name="weeks" min="1" max="24" value="${phase.weeks}" required></label><label>Rep range<input name="reps" maxlength="30" value="${esc(phase.reps)}" required></label><label>Focus<input name="focus" maxlength="200" value="${esc(phase.focus)}"></label></fieldset>`).join("")}<button>Save phases</button></form>`;
}
function programPicker() {
  return `<section class="card"><h2>Pre-built programs</h2>${catalog.map((entry,i) => `<details class="listrow"><summary>${esc(entry.name)}</summary><p>${esc(entry.description)}</p>${entry.sessions.map(day => '<p><strong>'+esc(day.name)+'</strong> · '+esc(day.exercises.join(", "))+'</p>').join("")}<button data-action="useProgram" data-index="${i}">Use program</button></details>`).join("")}</section>
    <form class="card" data-form="custom"><h2>Build a custom program</h2><label>Program name<input required maxlength="80" name="name"></label><label>Workout days<textarea required rows="5" name="days" placeholder="Upper body: Bench Press, Pull-ups&#10;Lower body: Squats, Calf Raises"></textarea></label><details><summary>Available exercise names</summary><p>${E.availableMovements.map(e => esc(e.name)).join(", ")}</p></details><button>Use custom program</button></form>`;
}
function selectProgram(p, schedule) {
  if (p.active) throw Error("Finish or discard your active workout before changing programs.");
  const plan = E.makePlan({...p, schedule});
  p.schedule = schedule;
  p.planKind = "custom";
  p.plan = plan;
  persist();
  render();
}
function library() {
  const unit = player().unit;
  const bar = unit === "kg" ? 20 : 45;
  return heading("Tools", "Training tools", "Calculate plates per side or look up a movement.") +
    `<section class="card"><h2>Plate calculator</h2><label>Target weight (${esc(unit)})<input type="number" step="any" min="0" id="targetWeight"></label><label>Bar weight (${esc(unit)})<input type="number" step="any" min="0" id="barWeight" value="${bar}"></label><output id="plateResult" aria-live="polite"></output></section>
    <h2>Exercise guide</h2><label>Find an exercise<input id="search" placeholder="Exercise, muscle, or equipment" type="search"></label><div id="guides">${guides("")}</div>`;
}
function guides(query) {
  const list = nativeExercises.length ? nativeExercises : E.exercises.map(e => ({
    name: e.name, primary: [e.muscle], equipment: e.equipment, instructions: [e.guide]
  }));
  const matches = list.filter(e => [e.name, ...e.primary, e.equipment].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  return `<p>${matches.length} exercises</p>` + matches.map(e =>
    `<details class="listrow"><summary>${esc(e.name)}</summary><p>${esc(e.primary.join(", "))} · ${esc(e.equipment)}</p><ol>${e.instructions.map(line => "<li>" + esc(line) + "</li>").join("")}</ol></details>`
  ).join("");
}
function updatePlates() {
  const target = $("#targetWeight").valueAsNumber;
  const bar = $("#barWeight").valueAsNumber;
  const unit = player().unit;
  const output = $("#plateResult");
  if (!(target >= bar && bar >= 0)) {
    output.textContent = "Enter a target at or above the bar weight.";
    return;
  }
  let remaining = (target - bar) / 2;
  const plates = unit === "kg" ? [25,20,15,10,5,2.5,1.25] : [45,35,25,10,5,2.5];
  const parts = [];
  for (const plate of plates) {
    const count = Math.floor((remaining + 0.0001) / plate);
    if (count) parts.push(count + " × " + plate + " " + unit);
    remaining -= count * plate;
  }
  output.textContent = (parts.length ? "Per side: " + parts.join(", ") : "Bar only") +
    (remaining > 0.0001 ? ". Closest total: " + fmt(target - 2 * remaining) + " " + unit : "");
}
function settings() {
  const p = player();
  return `${heading("MAKE IT WORK FOR YOU", "Your setup. Your data.", "Preferences stay remembered across sessions and devices.")}<div class="two"><section class="card"><h2>Training preferences</h2>${preferencesForm(p, "preferences")}</section><div class="stack"><section class="card"><h2>Units & data</h2><label>External load unit<select id="unit"><option value="kg" ${p.unit === "kg" ? "selected" : ""}>Kilograms (kg)</option><option value="lb" ${p.unit === "lb" ? "selected" : ""}>Pounds (lb)</option></select></label><p>Changing units converts all stored loads and active sets.</p><div class="actions">${button("Export backup", "export", "primary")}${button("Import web backup", "import", "quiet")}${button("Export recovered device copy", "recovered", "quiet")}${button("Save to cloud now", "sync", "quiet")}</div><input type="file" id="importFile" accept="application/json,.json" hidden><p><small>Backups contain personal training data. Store them privately. Web backups restore to your BatesAI account. Mac backups use a separate format.</small></p></section>${user.local ? `<section class="card"><h2>Device profile</h2><p>You are playing without an account. Everything is saved in this browser and restored automatically each time you open Endgame here.</p><p><a href="/api/auth/oauth/google?return_to=${encodeURIComponent("/endgamefitness/")}">Sign in with Google</a> · <a href="/api/auth/oauth/apple?return_to=${encodeURIComponent("/endgamefitness/")}">Apple</a> to sync and play with friends. Export a backup first, then import it after signing in.</p>${button("Leave device profile", "logout", "quiet")}</section>` : ""}<section class="card" ${user.local ? "hidden" : ""}><h2>BatesAI account</h2><p>Signed in as ${esc(user.display_name)}. Your shared BatesAI session lasts up to 30 days; Google or Apple may ask you to sign in again.</p>${button("Sign out", "logout", "quiet")}<p><small>Signing out keeps your device backup for recovery. Clearing site data removes device saves.</small></p></section><section class="card"><h2>${user.local ? "Erase device profile" : "Account deletion"}</h2><p>${user.local ? "Erase this device's Endgame profile and training log. Export a backup first." : ""}</p><p ${user.local ? "hidden" : ""}>Delete your Endgame profile, cloud training log, friendships and current BatesAI session. This cannot be undone. Export a backup first.</p>${button("Delete my Endgame account", "deleteAccount", "quiet danger")}</section></div></div>`;
}
// ---------- Program Lab: score any program against the Endgame Engine ----------
const DIMENSIONS = {
  volume: "Weekly volume vs MEV/MRV", frequency: "Each muscle 2×/week", balance: "Push:pull & quad:hip balance",
  repRanges: "Room to progress reps", undulation: "Daily undulation", progression: "Progressive overload",
  autoregulation: "Effort targets (RIR)", periodization: "Mesocycle & deloads", plateau: "Plateau detection", selection: "Equipment, joints, rest",
};
function ring(score, label, cls = "") {
  const c = 2 * Math.PI * 42, v = Math.max(0, Math.min(100, Number(score) || 0));
  return `<div class="ring ${cls}" role="img" aria-label="${esc(label)} score ${v} of 100"><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="42" class="track"/><circle cx="50" cy="50" r="42" class="fill" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${(c * (1 - v / 100)).toFixed(1)}"/></svg><div><strong>${v}</strong><small>${esc(label)}</small></div></div>`;
}
function parseUserProgram(text) {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (!lines.length) throw Error("Enter at least one training day.");
  if (lines.length > 14) throw Error("Enter up to 14 training days.");
  const sessions = lines.map((line, i) => {
    const [head, rest] = line.includes(":") ? [line.slice(0, line.indexOf(":")), line.slice(line.indexOf(":") + 1)] : ["Day " + (i + 1), line];
    const exercises = rest.split(",").map((t) => t.trim()).filter(Boolean).slice(0, 20).map((t) => {
      const m = t.match(/^(.*?)\s*(?:(\d{1,2})\s*[x×]\s*(\d{1,3})(?:\s*[-–]\s*(\d{1,3}))?)?$/i);
      const name = (m?.[1] || t).trim().slice(0, 60);
      const known = E.availableMovements.find((e) => e.name.toLowerCase() === name.toLowerCase());
      const sets = Number(m?.[2]) || 3, low = Number(m?.[3]) || 10, high = Number(m?.[4]) || low;
      return { id: known?.id, name: known?.name || name, sets, low, high: Math.max(low, high) };
    });
    if (!exercises.length) throw Error(`Day "${head.trim()}" has no exercises.`);
    return { name: head.trim().slice(0, 40), exercises };
  });
  return { split: "Custom", sessions };
}
function runAudit(program, name, ctx = {}) {
  const p = player();
  const theirs = S.auditProgram(program, { library: E.availableMovements, daysPerWeek: Math.min(7, program.sessions.length) || p.days,
    equipment: p.equipment, injuries: p.injuries || [], level: levelOf(p), ...ctx });
  const ours = E.auditPlan(p, buildSciencePlan(p));
  return { name, theirs, ours };
}
function dimensionBars(a, b) {
  return `<div class="dims">${Object.entries(DIMENSIONS).map(([k, label]) => `<div class="dim"><span>${esc(label)} <small class="muted">· weight ${S.AUDIT_WEIGHTS[k]}</small></span><div class="dimbars"><i class="them" style="width:${a.scores[k]}%"></i><i class="us" style="width:${b.scores[k]}%"></i></div><small>${a.scores[k]} vs ${b.scores[k]}</small></div>`).join("")}</div>`;
}
function labPage() {
  const p = player(), plan = p.plan || E.makePlan(p), current = E.auditPlan(p, plan), engine = plan.kind === "science";
  const sample = "Push: Bench Press 3x10, Overhead Press 3x10\nPull: Barbell Row 3x10, Pull-ups 3x10\nLegs: Back squat 3x10, Romanian deadlift 3x10";
  const result = lab ? `<section class="card labresult"><span class="eyebrow">HEAD TO HEAD</span><h2>${esc(lab.name)} vs the Endgame Engine</h2><div class="versus">${ring(lab.theirs.score, "yours", "them")}<span class="vs">VS</span>${ring(lab.ours.score, "Endgame", "us")}</div><p class="verdict">${lab.ours.score > lab.theirs.score ? `The Endgame Engine scores <strong>${lab.ours.score - lab.theirs.score} points higher</strong> on the same ten evidence-based measures.` : "Your program matches the engine on these measures. Impressive."}</p><div class="legend"><span><i class="them"></i>Yours</span><span><i class="us"></i>Endgame</span></div>${dimensionBars(lab.theirs, lab.ours)}<h3>What your program is missing</h3><ul class="defs">${lab.theirs.deficiencies.slice(0, 12).map((d) => `<li><span class="badge">${esc(d.dimension)}</span> ${esc(d.text)}</li>`).join("") || "<li>No deficiencies found.</li>"}</ul>${engine ? "" : button("Switch to the Endgame Engine plan →", "useEngine", "primary")}</section>` : "";
  return `${heading("PROGRAM LAB", "Score any program.", "Paste your own split or pick a classic. We audit it on ten measures from training research, then put it next to what the Endgame Engine builds for you.")}<div class="grid"><section class="card"><span class="eyebrow purple">YOUR CURRENT PLAN</span><div class="versus solo">${ring(current.score, engine ? "Endgame" : "current", engine ? "us" : "them")}<div><h2>${esc(plan.split)}</h2><p>${engine ? `Mesocycle week ${plan.science?.week || 1} of 5 · target ${plan.sessions[0]?.exercises[0]?.rir ?? 2} RIR · deloads scheduled and fatigue-triggered.` : "This plan does not use the Endgame Engine's periodization, effort targets or plateau detection."}</p>${engine ? "" : button("Upgrade to the Endgame Engine →", "useEngine", "primary")}</div></div>${current.deficiencies.length ? `<details><summary>${current.deficiencies.length} things the audit flags</summary><ul class="defs">${current.deficiencies.map((d) => `<li>${esc(d.text)}</li>`).join("")}</ul></details>` : "<p class='lime'>No deficiencies flagged.</p>"}</section><section class="card"><span class="eyebrow">CHALLENGE THE ENGINE</span><h2>Score your own program</h2><form data-form="audit"><label>Program name<input name="name" maxlength="60" value="${esc(lab?.name && lab.source ? lab.name : "My split")}"></label><label>One day per line: <small>Day: Exercise SETSxREPS, …</small><textarea name="program" rows="5" required>${esc(lab?.source || sample)}</textarea></label><label>How do you progress?<select name="progression"><option value="none">I add weight when it feels right</option><option value="linear">Add weight every session</option><option value="double">Reps first, then weight</option></select></label>${button("Score my program →", "submit", "primary", 'type="submit"')}</form><hr class="rule"><label>Or audit a classic<select id="labCatalog">${catalog.map((c, i) => `<option value="${i}">${esc(c.name)}</option>`).join("")}</select></label>${button("Audit this classic", "auditCatalog", "quiet")}</section></div>${result}<section class="card"><h3>How the audit works</h3><p>Ten weighted measures: weekly sets per muscle against minimum and maximum recoverable volume, training each muscle twice a week, push:pull and quad:hip balance, rep ranges with room to progress, varying rep ranges across the week, progressive overload, effort targets (reps in reserve), mesocycle ramps and deloads, plateau handling, and exercise fit for your equipment and joints.</p><small>Scores compare program structure, not individual outcomes. The weights are our implementation choices, documented in the open-source repo.</small></section>`;
}

// ---------- Volume dashboard ----------
const MUSCLE_OF_PATTERN = { push: "chest", pull: "back", vertical: "shoulders", squat: "legs", hinge: "posterior", calf: "calves", core: "core" };
function weeklyMuscleSets(p) {
  const out = Object.fromEntries(MUSCLES.map((m) => [m, 0]));
  for (const s of E.weeklySessions(p))
    for (const e of s.exercises) {
      const ex = E.byId(e.id), pattern = ex?.pattern || S.inferMeta(ex?.name).pattern;
      const muscle = MUSCLE_OF_PATTERN[pattern] || S.inferMeta(ex?.name).muscle;
      const hard = e.sets.filter((t) => t.done && t.rir <= 4).length;
      if (!muscle || !hard) continue;
      out[muscle] += hard;
      for (const [m, k] of Object.entries(S.SECONDARY[pattern] || {})) out[m] += hard * k;
    }
  return out;
}
function volumeDashboard(p) {
  const done = weeklyMuscleSets(p), planned = p.plan?.science?.weeklySets || {}, level = levelOf(p);
  const rows = MUSCLES.map((m) => {
    const L = S.landmarks(m, level), max = L.mrv * 1.15, pos = (v) => Math.min(100, (v / max) * 100);
    const v = Math.round(done[m] * 10) / 10, zone = v > L.mrv ? "over" : v >= L.mav[0] ? "optimal" : v >= L.mev ? "growing" : "under";
    return `<div class="vrow"><span class="vname">${m}</span><div class="vtrack" title="MEV ${L.mev} · MAV ${L.mav[0]}–${L.mav[1]} · MRV ${L.mrv}"><i class="z mev" style="left:${pos(L.mev)}%;width:${pos(L.mav[0]) - pos(L.mev)}%"></i><i class="z mav" style="left:${pos(L.mav[0])}%;width:${pos(L.mav[1]) - pos(L.mav[0])}%"></i><i class="z mrv" style="left:${pos(L.mrv)}%;right:0"></i><b class="vfill ${zone}" style="width:${pos(v)}%"></b>${planned[m] ? `<em class="vplan" style="left:${pos(planned[m])}%" title="Planned ${planned[m]}"></em>` : ""}</div><span class="vnum">${fmt(v)}${planned[m] ? `<small>/${planned[m]}</small>` : ""}</span></div>`;
  }).join("");
  return `<section class="card"><div class="row"><h2>Weekly volume by muscle</h2><small>Hard sets (≤4 RIR) this week</small></div><div class="vlegend"><span><i class="z mev"></i>Minimum effective</span><span><i class="z mav"></i>Most productive</span><span><i class="z mrv"></i>Past recoverable</span><span><em class="vplan static"></em>Planned</span></div>${rows}<small>Landmarks follow published volume dose-response ranges, scaled for ${level} lifters. Indirect work counts as half a set.</small></section>`;
}
function strengthCard(p) {
  const ids = [...new Set(p.sessions.flatMap((s) => s.exercises.map((e) => e.id)))];
  const rows = ids.map((id) => ({ id, h: S.e1rmHistory(p.sessions, id) })).filter((r) => r.h.length).sort((a, b) => Math.max(...b.h) - Math.max(...a.h)).slice(0, 6);
  if (!rows.length) return "";
  return `<section class="card"><h2>Estimated strength</h2><small>Best e1RM per session, counting reps in reserve.</small>${rows.map(({ id, h }) => {
    const max = Math.max(...h), first = h[0], last = h[h.length - 1], plateau = S.detectPlateau(h);
    const pts = h.slice(-12).map((v, i, a) => `${(i / Math.max(1, a.length - 1)) * 100},${30 - (v / max) * 26}`).join(" ");
    return `<div class="listrow row"><div><h3>${esc(E.byId(id).name)}</h3><small>${fmt(last)} ${p.unit} · ${last >= first ? "+" : ""}${fmt(last - first)} since first log${plateau.plateau ? ' · <span class="warn">plateau: swap suggested</span>' : ""}</small></div><svg class="spark" viewBox="0 0 100 32" preserveAspectRatio="none" aria-hidden="true"><polyline points="${pts}"/></svg></div>`;
  }).join("")}</section>`;
}

// ---------- Social game ----------
async function loadSocial(parts = ["feed", "board", "challenges", "achievements", "contributors", "profile"]) {
  if (!user || user.local) return;
  const calls = { feed: () => socialApi.feed(), board: () => socialApi.leaderboard(boardScope, boardMetric), challenges: () => socialApi.challenges(),
    achievements: () => socialApi.achievements(), contributors: () => socialApi.raidContributors(), profile: () => socialApi.profile() };
  const res = await Promise.all(parts.map((k) => calls[k]()));
  parts.forEach((k, i) => (soc[k] = res[i]));
  if (tab === "social" || tab === "home") render();
}
function localGame(p) {
  const bw = Number(p.assessment?.weight) > 0 ? p.assessment.weight * LB_TO_KG : null;
  const audit = auditSessions(p, { bodyweightKg: bw, patternOf });
  let volumeKg = 0, prs = 0, sessions = 0;
  const weeks = new Set();
  for (const s of audit.sessions) {
    if (!s.sets.length) continue;
    sessions++; prs += s.prs.length;
    weeks.add(Math.floor((s.finished / 1000 - 345600) / 604800));
    for (const t of s.sets) volumeKg += t.weightKg * t.reps;
  }
  const week = weeklyScores(p, { bodyweightKg: bw }, Date.now() / 1000, patternOf);
  const facts = { sessions, volumeKg: Math.round(volumeKg), prs, bestDots: week.dots, weeksTrained: weeks.size, friends: 0, inGuild: 0 };
  return { week, achievements: achievementProgress(facts), quests: weeklyQuests(Date.now() / 1000, { days: week.days, prs: week.prs, relVolume: week.relVolume }) };
}
function stale(r) {
  return r?.stale ? '<span class="badge">OFFLINE · LAST SAVED</span>' : "";
}
function failMsg(r) {
  return r && !r.ok ? `<p class="muted">${esc(r.error || "Unavailable right now.")}</p>` : !r ? '<p class="muted">Loading…</p>' : "";
}
function questCards(quests) {
  return quests.map((q) => `<div class="quest ${q.done ? "done" : ""}"><div class="row"><h3>${q.done ? "✓ " : ""}${esc(q.name)}</h3><small class="lime">+${q.xp} XP</small></div><small>${esc(q.desc)}</small>${progress(q.progress, q.goal)}<small>${fmt(q.progress)} / ${fmt(q.goal)}</small></div>`).join("");
}
function achievementGrid(list) {
  const got = list.filter((a) => a.unlocked).length;
  return `<div class="row"><h2>Achievements</h2><small>${got} / ${list.length} unlocked</small></div><div class="achgrid">${list.map((a) => `<div class="ach ${a.unlocked ? "on" : ""}" title="${esc(a.desc)}"><span class="achicon" aria-hidden="true">${a.unlocked ? "🏆" : "🔒"}</span><strong>${esc(a.name)}</strong><small>${esc(a.desc)}</small>${a.unlocked ? `<small class="lime">+${a.xp} XP</small>` : progress(a.progress, a.goal)}</div>`).join("")}</div>`;
}
function feedView() {
  const r = soc.feed;
  if (!r?.ok) return `<section class="card"><h2>Activity feed</h2>${failMsg(r)}</section>`;
  const ev = r.data.events || [];
  return `<section class="card"><div class="row"><h2>Activity feed</h2>${stale(r)}</div>${ev.length ? ev.map((e) => `<article class="feeditem ${e.kind}"><span class="avatar">${esc((e.name || "?").slice(0, 1).toUpperCase())}</span><div><p><strong>${esc(e.name)}</strong> ${e.kind === "pr" ? "set a <span class='lime'>personal record</span> in" : "finished"} <strong>${esc(e.title)}</strong></p><small>${new Date(e.at).toLocaleString(undefined, { weekday: "short", hour: "numeric", minute: "2-digit" })} · ${e.sets} sets · ${fmt(e.volumeKg)} kg moved${e.prs?.length ? " · " + e.prs.map((x) => esc(E.byId(x.exercise)?.name || x.exercise) + " " + fmt(x.e1rm) + " kg e1RM").join(", ") : ""}</small><div class="kudos">${KUDOS.map((k) => `<button class="kudo ${e.myKudos === k ? "mine" : ""}" data-action="kudos" data-id="${esc(e.id)}" data-emoji="${k}" ${e.mine ? "disabled" : ""} aria-label="React ${k}">${k}${e.kudos?.[k] ? `<small>${e.kudos[k]}</small>` : ""}</button>`).join("")}</div></div></article>`).join("") : "<p>No activity in the last 14 days. Add friends or join a guild and their workouts will appear here.</p>"}</section>`;
}
function boardView() {
  const r = soc.board, prof = soc.profile;
  const needBw = prof?.ok && prof.data?.bodyweightKg == null;
  const head = `<div class="row wrap"><h2>Weekly leaderboard</h2><div class="actions"><select id="boardScope" aria-label="Leaderboard scope"><option value="friends" ${boardScope === "friends" ? "selected" : ""}>Friends</option><option value="guild" ${boardScope === "guild" ? "selected" : ""}>Guild</option></select><select id="boardMetric" aria-label="Leaderboard metric">${BOARD_METRICS.map((m) => `<option value="${m}" ${m === boardMetric ? "selected" : ""}>${METRIC_LABEL[m]}</option>`).join("")}</select></div></div>`;
  const bwForm = needBw ? `<form data-form="bodyweight" class="inline"><p>Add your bodyweight so strength and volume are scored fairly against lighter and heavier friends.</p><div class="formgrid"><label>Bodyweight<input name="bw" type="number" min="30" max="660" step="0.1" required></label><label>Unit<select name="unit"><option>lb</option><option>kg</option></select></label><label>DOTS formula<select name="sex"><option value="m">Men's</option><option value="f">Women's</option></select></label></div><button class="primary">Save bodyweight</button></form>` : "";
  if (!r?.ok) return `<section class="card">${head}${failMsg(r)}${bwForm}</section>`;
  const list = r.data.entries || [];
  return `<section class="card">${head}${stale(r)}${r.data.inGuild === false ? "<p>Join a guild to see the guild board.</p>" : ""}<ol class="board">${list.map((e) => `<li class="${e.me ? "me" : ""} rank${e.rank}"><span class="rank">${e.rank <= 3 ? ["🥇", "🥈", "🥉"][e.rank - 1] : e.rank}</span><span class="who">${esc(e.name)}${e.me ? " <small>(you)</small>" : ""}${e.scores?.normalized === false ? ' <small class="muted">· est. bodyweight</small>' : ""}</span><strong>${fmt(e.value)}</strong></li>`).join("")}</ol>${list.length <= 1 ? "<p><small>Invite friends with your code in the Party tab to fill the board.</small></p>" : ""}<small>Resets Monday. Scores are recomputed on the server from logged sets; implausible sets are excluded.</small>${bwForm}</section>`;
}
function rivalsView() {
  const r = soc.challenges, friends = social?.friends || [];
  const form = friends.length ? `<form data-form="challenge" class="card inset"><h3>Throw down a challenge</h3><div class="formgrid"><label>Rival<select name="opponent">${friends.map((f) => `<option value="${esc(f.id)}">${esc(f.name)}</option>`).join("")}</select></label><label>Contest<select name="metric">${BOARD_METRICS.map((m) => `<option value="${m}">${METRIC_LABEL[m]}</option>`).join("")}</select></label></div><button class="primary">Challenge for this week ⚔</button><small>Win 150 XP · tie 75 · finish 25. One challenge per friend per week.</small></form>` : "<p>Add a friend in the Party tab to start a 1v1 rivalry.</p>";
  const list = r?.ok ? r.data.challenges || [] : [];
  return `<section class="card"><div class="row"><h2>Rivals</h2>${stale(r)}</div>${failMsg(r)}${list.map((c) => {
    const lead = (c.myScore ?? 0) - (c.theirScore ?? 0);
    return `<div class="duel ${c.outcome || c.status}"><div class="row"><h3>⚔ You vs ${esc(c.rival.name)}</h3><span class="badge">${esc(c.outcome ? c.outcome.toUpperCase() + " · +" + c.rewardXp + " XP" : c.status.toUpperCase())}</span></div><small>${METRIC_LABEL[c.metric] || esc(c.metric)} · ends ${new Date(c.endsAt * 1000).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}</small>${c.status === "active" || c.status === "done" ? `<div class="duelbar"><i style="width:${(100 * (c.myScore || 0)) / Math.max(1, (c.myScore || 0) + (c.theirScore || 0))}%"></i></div><div class="row"><strong>${fmt(c.myScore ?? 0)}</strong><small>${lead > 0 ? "You lead" : lead < 0 ? "You trail" : "Dead even"}</small><strong>${fmt(c.theirScore ?? 0)}</strong></div>` : ""}${c.incoming ? `<div class="actions">${button("Accept", "challengeRespond", "primary", `data-id="${esc(c.id)}" data-accept="true"`)}${button("Decline", "challengeRespond", "quiet", `data-id="${esc(c.id)}" data-accept="false"`)}</div>` : ""}</div>`;
  }).join("")}${r?.ok && !list.length ? "<p>No rivalries yet this week.</p>" : ""}${form}</section>`;
}
function raidView() {
  const r = soc.contributors, raid = social?.raid;
  const rows = r?.ok ? r.data.contributors || [] : [];
  return `${raidPanel(raid) || `<section class="card"><h2>Weekly raid</h2><p>Your workouts deal damage to this week's boss. Join a guild to raid together.</p></section>`}<section class="card"><div class="row"><h2>Damage meter</h2>${stale(r)}</div>${failMsg(r)}${rows.map((c, i) => `<div class="dmg ${c.me ? "me" : ""}"><span>${i + 1}. ${esc(c.name)}${c.me ? " (you)" : ""}</span><div class="dmgbar"><i style="width:${c.share}%"></i></div><small>${fmt(c.damage)} · ${fmt(c.share)}%</small></div>`).join("")}${r?.ok && !rows.length ? "<p>No damage yet this week. Your next workout opens the fight.</p>" : ""}</section>`;
}
function partyView(p) {
  const s = E.stats(p), days = new Set(E.weeklySessions(p).map((w) => w.day)).size;
  return `${guildPanel(social?.guildStatus)}<div class="grid"><div class="stack"><section class="card"><h2>Your party this week</h2><p><small>Friends see your display name and aggregate training stats.</small></p><div class="listrow row"><div><h3>${esc(p.name)} <small>(you)</small></h3><small>Level ${s.level} · ${s.sessions} sessions</small></div><span class="lime">${days} / 3 days</span></div>${social ? social.friends.map((f) => `<div class="listrow row"><div><h3>${esc(f.name)}</h3><small>Level ${f.level} · ${f.sessions} sessions · ${f.weeklySets} sets this week</small></div><div><span class="lime">${f.weeklyDays} / 3 days</span><br>${button("Remove", "removeFriend", "quiet danger", `data-id="${esc(f.id)}"`)}</div></div>`).join("") : "<p>Loading party…</p>"}${social && !social.friends.length ? "<p>Your party is waiting to be formed. Share your friend code with someone you train with.</p>" : ""}</section>${social?.incoming?.length ? `<section class="card"><h2>Party invitations</h2>${social.incoming.map((f) => `<div class="listrow row"><h3>${esc(f.name)}</h3><div class="actions">${button("Accept", "respond", "primary", `data-id="${esc(f.id)}" data-accept="true"`)}${button("Decline", "respond", "quiet", `data-id="${esc(f.id)}" data-accept="false"`)}</div></div>`).join("")}</section>` : ""}</div><aside class="stack"><section class="card"><span class="eyebrow purple">Your friend code</span><h2 class="readonlycode" style="font-size:20px;margin-top:16px;letter-spacing:2px">${esc(user.friend_code)}</h2><p>Share this code privately. A friend can send an invitation; you decide whether to accept.</p><div class="actions">${button("Copy invite link", "invite", "primary")}${button("Refresh", "refresh", "quiet")}</div></section><section class="card"><h2>Add a friend</h2><form data-form="friend"><label>Friend code<input name="code" required maxlength="16" pattern="[a-fA-F0-9]{16}" placeholder="16-character code" autocomplete="off" value="${esc(new URLSearchParams(location.search).get("invite") || "")}"></label>${button("Send invitation →", "submit", "primary", 'type="submit"')}</form>${social?.outgoing?.length ? `<p><small>${social.outgoing.length} invitation(s) awaiting acceptance.</small></p>` : ""}</section></aside></div>`;
}
function socialPage() {
  const p = player();
  if (user.local) {
    const g = localGame(p), returnTo = encodeURIComponent("/endgamefitness/");
    return `${heading("STRONGER TOGETHER", "Your party is waiting.", "Friends, rivals, guild raids and fair weekly leaderboards unlock when you sign in. Your device progress comes with you via backup.")}<div class="grid"><section class="card hero"><span class="eyebrow">UNLOCK MULTIPLAYER</span><h2>Bring your crew.</h2><p>Kudos on every workout. 1v1 rivalries every week. A shared raid boss your guild takes down with real training volume.</p><a class="login primary" href="/api/auth/oauth/google?return_to=${returnTo}">Sign in with Google →</a><a class="login" href="/api/auth/oauth/apple?return_to=${returnTo}">Sign in with Apple →</a><small>Export a backup in Settings first, then import it after signing in.</small></section><section class="card"><span class="eyebrow purple">THIS WEEK</span><div class="cards three">${stat("Days", g.week.days, "trained")}${stat("Rel. volume", fmt(g.week.relVolume), "× bodyweight")}${stat("DOTS", fmt(g.week.dots), g.week.normalized ? "strength score" : "est. bodyweight")}</div><h3>Weekly quests</h3>${questCards(g.quests)}</section></div><section class="card">${achievementGrid(g.achievements)}</section>`;
  }
  const views = [["feed", "Feed"], ["board", "Leaderboard"], ["rivals", "Rivals"], ["raid", "Raid"], ["quests", "Quests"], ["party", "Party"]];
  const a = soc.achievements;
  const body = { feed: feedView, board: boardView, rivals: rivalsView, raid: raidView,
    quests: () => `<section class="card"><div class="row"><h2>Weekly quests</h2>${stale(a)}</div>${failMsg(a)}${a?.ok ? questCards(a.data.quests) : ""}</section><section class="card">${a?.ok ? achievementGrid(a.data.achievements) : achievementGrid(localGame(p).achievements)}</section>`,
    party: () => partyView(p) }[socView] || feedView;
  return `${heading("STRONGER TOGETHER", "Find your training party.", "Real friends. Fair scores. A reason to show up for each other.")}<nav class="seg" aria-label="Community sections">${views.map(([id, label]) => button(label, "socView", "", `data-view="${id}" ${id === socView ? 'aria-current="page"' : ""}`)).join("")}</nav>${body()}`;
}
function celebration() {
  if (!celebrate) return "";
  const c = celebrate;
  return `<div class="celebrate ${c.kind}" role="dialog" aria-live="assertive" aria-label="${esc(c.title)}"><div class="burst">${dragonLogo()}<h2>${esc(c.title)}</h2><p>${esc(c.text)}</p>${button("Onward →", "closeCelebrate", "primary")}</div></div>`;
}
function exerciseExtras(e, ei, p) {
  const done = e.sets.filter((t) => t.done && t.reps > 0);
  const est = S.bestE1rm(done);
  return `<div class="exmeta">${est > 0 ? `<span class="chip">e1RM ${fmt(est)} ${p.unit}</span>` : ""}${e.e1rm > 0 ? `<span class="chip muted">last ${fmt(e.e1rm)}</span>` : ""}${e.targetRir != null ? `<span class="chip">Stop at ${e.targetRir} RIR</span>` : ""}${e.swap && E.byId(e.swap) ? button(`Plateau · swap to ${E.byId(e.swap).name}`, "swapExercise", "quiet warnbtn", `data-ex="${ei}"`) : ""}</div>`;
}
function render() {
  try { sessionStorage.setItem(E.key + ".tab", tab); } catch {}
  root.innerHTML = !user
    ? welcome()
    : !player()
      ? onboarding()
      : frame(
          (
            {
              home,
              workout,
              program,
              progress: progressPage,
              social: socialPage,
              lab: labPage,
              mesocycle,
              library,
              settings,
            }[tab] || home
          )(),
        );
  if (user && !user.local && player() && tab === "social" && !social) refreshSocial();
  if (celebrate) root.insertAdjacentHTML("beforeend", celebration());
  tick();
}
async function refreshSocial() {
  try {
    const [party,guildStatus,raid] = await Promise.all([api("social"),api("guild/status").catch(() => null),api("raid/status").catch(() => null)]);
    social = {...party,guildStatus,raid};
    loadSocial();
    if (player() && guildStatus && Array.isArray(party.friends))
      player().community = {friends:party.friends.length,inGuild:Boolean(guildStatus.guild)};
    if (player() && Array.isArray(raid?.rewards)) player().raidRewards = raid.rewards;
    if (tab === "social") render();
  } catch (e) {
    social = { friends: [], incoming: [], outgoing: [] };
    notice(e.message);
    if (tab === "social") render();
  }
}
function download(content, name) {
  const url = URL.createObjectURL(
      new Blob([content], { type: "application/json" }),
    ),
    a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function confirmAction(title, text, callback) {
  const d = document.createElement("dialog");
  d.innerHTML = `<h2>${esc(title)}</h2><p>${esc(text)}</p><div class="actions"><button data-ok class="danger">Confirm</button><button data-cancel>Cancel</button></div>`;
  document.body.append(d);
  d.querySelector("[data-cancel]").onclick = () => d.close();
  d.querySelector("[data-ok]").onclick = async () => {
    d.close();
    try {
      await callback();
    } catch (e) {
      notice(e.message);
    }
  };
  d.addEventListener("close", () => d.remove());
  d.showModal();
}
root.addEventListener("click", async (event) => {
  const b = event.target.closest("[data-action]");
  if (!b || b.disabled || (b.type === "submit" && b.closest("form"))) return;
  const p = player();
  try {
    switch (b.dataset.action) {
      case "useProgram": {
        const entry = catalog[Number(b.dataset.index)];
        const sessions = entry.sessions.map(day => ({ name: day.name,
          exercises: day.exercises.map(name => ({id: "catalog:" + name, sets: entry.sets, low: entry.low, high: entry.high, rest: 90})) }));
        selectProgram(p, {name: entry.name, sessions});
        break;
      }
      case "guest":
        startGuest();
        break;
      case "closeCelebrate":
        celebrate = null;
        document.querySelector(".celebrate")?.remove();
        break;
      case "swapExercise": {
        const e = p.active.exercises[Number(b.dataset.ex)];
        if (!e?.swap || !E.byId(e.swap)) break;
        p.swaps = { ...(p.swaps || {}), [e.id]: e.swap };
        const to = E.byId(e.swap);
        notice(`Swapped ${E.byId(e.id).name} for ${to.name} to break the plateau. Your plan uses it from now on.`);
        Object.assign(e, { id: to.id, swap: null, action: "start", reason: "New variation: choose a load you could lift for " + (e.high + e.targetRir) + " reps." });
        e.sets.forEach((t) => Object.assign(t, { weight: 0, done: false }));
        persist(); render(); break;
      }
      case "useEngine":
        if (p.active) throw Error("Finish or discard your active workout before changing programs.");
        delete p.schedule;
        p.planKind = "science";
        p.plan = buildSciencePlan(p);
        lab = null;
        persist(); render();
        notice("You are on the Endgame Engine plan.");
        break;
      case "auditCatalog": {
        const entry = catalog[Number($("#labCatalog").value)];
        lab = runAudit(catalogAsProgram(entry), entry.name, { progression: "none" });
        render(); break;
      }
      case "socView":
        socView = b.dataset.view;
        render(); break;
      case "kudos": {
        const r = await socialApi.kudos(b.dataset.id, b.dataset.emoji);
        if (!r.ok) throw Error(r.error);
        await loadSocial(["feed"]);
        break;
      }
      case "challengeRespond": {
        const r = await socialApi.respondChallenge(b.dataset.id, b.dataset.accept === "true");
        if (!r.ok) throw Error(r.error);
        await loadSocial(["challenges"]);
        break;
      }
      case "retry":
        await boot();
        break;
      case "nav":
        tab = b.dataset.tab;
        try { sessionStorage.setItem(E.key + ".tab", tab); } catch {}
        render();
        window.scrollTo(0, 0);
        break;
      case "start":
        p.recovery = Number($("#readiness")?.value || p.recovery || 3);
        if (!p.active && p.planKind === "science" && !p.schedule) startScience(p, p.recovery);
        else {
          if (!p.plan) p.plan = E.makePlan(p);
          E.startWorkout(p, p.recovery);
        }
        persist();
        tab = "workout";
        render();
        window.scrollTo(0, 0);
        break;
      case "set": {
        if (
          ![...root.querySelectorAll("input[data-field]")].every((i) =>
            i.checkValidity(),
          )
        )
          throw Error("Correct invalid set values before logging.");
        const e = p.active.exercises[Number(b.dataset.ex)],
          s = e.sets[Number(b.dataset.set)];
        if (
          s.reps < 1 ||
          !Number.isInteger(s.reps) ||
          s.weight < 0 ||
          s.weight > 2000 ||
          s.rir < 0 ||
          s.rir > 10
        )
          throw Error("Enter valid load, repetitions, and RIR before logging.");
        s.done = !s.done;
        if (s.done) {
          timerEnd = Date.now() + e.rest * 1000;
          const prior = Math.max(0, ...S.e1rmHistory(p.sessions, e.id));
          const now = S.e1rm(s.weight, s.reps, s.rir);
          if (s.weight > 0 && prior > 0 && now > prior * 1.005) {
            celebrate = { kind: "pr", title: "New record!", text: `${E.byId(e.id).name}: estimated max ${fmt(now)} ${p.unit} (was ${fmt(prior)}).` };
          }
        }
        persist();
        const y = window.scrollY;
        render();
        window.scrollTo(0, y);
        break;
      }
      case "skip":
        timerEnd = 0;
        render();
        break;
      case "finish": {
        const activeId = p.active?.id;
        if (!activeId) return;
        if (!E.completedSets(p.active).length) throw Error("Complete at least one set before finishing.");
        b.disabled = true;
        if ((p.ranks?.rally || p.ranks?.guild_banner) && navigator.onLine) {
          try { p.community = await api("talents/community"); } catch { /* Offline workouts use the last saved membership. */ }
        }
        if (player() !== p || p.active?.id !== activeId) return;
        const before = E.stats(p).level;
        const w = E.finishWorkout(p);
        const after = E.stats(p).level;
        celebrate = after > before
          ? { kind: "level", title: `Level ${after}!`, text: `You leveled up. +${E.sessionXP(w)} XP from this session.` }
          : { kind: "xp", title: `+${E.sessionXP(w)} XP`, text: "Workout saved. Another chapter written." };
        timerEnd = 0;
        persist();
        tab = "home";
        render();
        window.scrollTo(0, 0);
        notice(
          `Workout saved. +${E.sessionXP(w)} XP. That’s another step forward.`,
        );
        break;
      }
      case "discard":
        confirmAction(
          "Discard this workout?",
          "Completed sets in this active workout will not enter your history.",
          () => {
            p.active = null;
            timerEnd = 0;
            persist();
            render();
          },
        );
        break;
      case "joinOpenGuild":
        await api("guild/join","POST",{id:b.dataset.id});
        await refreshSocial(); break;
      case "leaveGuild":
        confirmAction("Leave this guild?", "Ownership passes to another member when the owner leaves.", async () => {
          await api("guild/leave","POST",{}); await refreshSocial();
        });
        break;
      case "claimTier":
        notice(E.claimTier(p, Number(b.dataset.tier)));
        persist(); render(); break;
      case "spendTalent":
        E.spendTalent(p, b.dataset.id);
        persist(); render(); break;
      case "claim":
        E.claim(p, b.dataset.id);
        persist();
        render();
        notice("+75 XP · Quest complete.");
        break;
      case "sync":
        dirty = true;
        await sync();
        break;
      case "export":
        download(
          JSON.stringify(state, null, 2),
          "endgame-web-backup-" + E.dayKey() + ".json",
        );
        break;
      case "recovered": {
        const raw =
          localStorage.getItem(localKey() + ".recovery") ||
          localStorage.getItem(localKey());
        if (!raw) throw Error("No device recovery copy found.");
        download(raw, "endgame-device-recovery-" + E.dayKey() + ".json");
        break;
      }
      case "import":
        $("#importFile").click();
        break;
      case "invite": {
        const link =
          location.origin + "/endgamefitness/?invite=" + user.friend_code;
        try {
          await navigator.clipboard.writeText(link);
          notice("Invite link copied.");
        } catch {
          notice("Your friend code: " + user.friend_code);
        }
        break;
      }
      case "refresh":
        social = null;
        soc = {};
        await refreshSocial();
        break;
      case "respond":
        await api("friends/respond", "POST", {
          id: b.dataset.id,
          accept: b.dataset.accept === "true",
        });
        await refreshSocial();
        break;
      case "removeFriend":
        confirmAction(
          "Remove this friend?",
          "Your aggregate training stats will no longer be shared with this player.",
          async () => {
            await api("friends/remove", "POST", { id: b.dataset.id });
            await refreshSocial();
          },
        );
        break;
      case "logout":
        if (user?.local) {
          confirmAction("Leave this device profile?", "Your device save stays in this browser and returns next time you choose device play.", () => {
            try { localStorage.removeItem(GUEST_KEY); } catch {}
            user = null; state = E.fresh(); render();
          });
          break;
        }
        await sync();
        if (dirty) {
          confirmAction(
            "Sign out with unsynced changes?",
            "Your device backup is kept. Export a backup if you want another copy.",
            async () => {
              await api("logout", "POST", {});
              user = null;
              localStorage.removeItem(E.key + ".last");
              render();
            },
          );
        } else {
          await api("logout", "POST", {});
          user = null;
          localStorage.removeItem(E.key + ".last");
          state = E.fresh();
          render();
        }
        break;
      case "deleteAccount":
        confirmAction(
          "Permanently delete your Endgame account?",
          "All cloud training data, invitations, friendships and sessions will be removed. This action cannot be undone.",
          async () => {
            if (!user.local) await api("account", "DELETE", { confirm: "DELETE" });
            try { localStorage.removeItem(GUEST_KEY); } catch {}
            clearTimeout(saveTimer);
            localStorage.removeItem(localKey());
            localStorage.removeItem(E.key);
            localStorage.removeItem(E.key + ".last");
            user = null;
            state = E.fresh();
            dirty = false;
            render();
            notice("Your Endgame account has been deleted.");
          },
        );
        break;
    }
  } catch (e) {
    notice(e.message);
  }
});
root.addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.target,
    data = new FormData(form),
    p = player();
  try {
    if (["createGuild","joinGuild"].includes(form.dataset.form)) {
      const creating = form.dataset.form === "createGuild";
      await api(creating ? "guild/create" : "guild/join","POST",{...Object.fromEntries(data),open:data.has("open")});
      await refreshSocial(); return;
    }
    if (form.dataset.form === "audit") {
      const program = parseUserProgram(String(data.get("program") || ""));
      lab = runAudit(program, String(data.get("name") || "Your program").slice(0, 60), { progression: String(data.get("progression") || "none") });
      lab.source = String(data.get("program"));
      render();
      return;
    }
    if (form.dataset.form === "bodyweight") {
      const unit = data.get("unit");
      const kg = Number(data.get("bw")) * (unit === "lb" ? LB_TO_KG : 1);
      const r = await socialApi.setProfile({ bodyweightKg: Math.round(kg * 10) / 10, sex: data.get("sex") });
      if (!r.ok) throw Error(r.error);
      notice("Bodyweight saved. Scores are now normalized fairly.");
      await loadSocial(["profile", "board"]);
      return;
    }
    if (form.dataset.form === "challenge") {
      const r = await socialApi.challenge(String(data.get("opponent")), String(data.get("metric")));
      if (!r.ok) throw Error(r.error);
      notice("Challenge sent. It runs until Sunday night.");
      await loadSocial(["challenges"]);
      return;
    }
    if (form.dataset.form === "template") {
      p.phases = makePhases(data.get("goal"), Number(data.get("weeks")));
      persist(); render(); return;
    }
    if (form.dataset.form === "phases") {
      p.phases = data.getAll("name").map((name,i) => ({ name, weeks: Number(data.getAll("weeks")[i]), reps: data.getAll("reps")[i], focus: data.getAll("focus")[i] }));
      persist(); render(); return;
    }
    if (form.dataset.form === "custom") {
      const sessions = data.get("days").trim().split(/\r?\n/).map(line => {
        const [name, names] = line.split(":");
        if (!names) throw Error("Use one day per line: day name followed by a colon and exercises.");
        const exercises = names.split(",").map(text => {
          const e = E.availableMovements.find(item => item.name.toLowerCase() === text.trim().toLowerCase());
          if (!e) throw Error("Unknown exercise: " + text);
          return {id: e.id, sets: 3, low: 8, high: 12, rest: 90};
        });
        return {name: name.trim(), exercises};
      });
      selectProgram(p, {name: data.get("name").trim(), sessions}); return;
    }
    if (["create", "preferences"].includes(form.dataset.form)) {
      if (p?.active)
        throw Error(
          "Finish or discard your active workout before rebuilding your plan.",
        );
      const prefs = E.newPlayer(
        String(data.get("name")),
        String(data.get("goal")),
        String(data.get("equipment")),
        Number(data.get("days")),
        Number(data.get("minutes")),
      );
      prefs.assessment = Object.fromEntries(assessmentFields.map(([key]) => [key, Number(data.get(key))]));
      prefs.assessment.experience = data.get("experience");
      prefs.assessment.accepted = Boolean(p?.assessment?.accepted || data.has("accepted"));
      prefs.injuries = data.getAll("injuries").filter((v) => S.INJURIES.includes(v));
      if (!p) {
        prefs.id = user.id;
        prefs.planKind = "science";
        prefs.plan = buildSciencePlan(prefs);
        state = { version: 1, selected: user.id, players: [prefs], rivals: [] };
      } else {
        for (const k of ["name", "goal", "equipment", "days", "minutes", "assessment", "injuries"])
          p[k] = prefs[k];
        delete p.schedule;
        p.planKind = "science";
        p.plan = buildSciencePlan(p);
      }
      persist();
      lab = null;
      render();
      if (!user.local) syncBodyweight();
      notice(p ? "Preferences saved. Your Endgame Engine plan was rebuilt." : "Welcome aboard. Your Endgame Engine plan is ready.");
    } else if (form.dataset.form === "friend") {
      await api("friends", "POST", { code: data.get("code") });
      form.reset();
      await refreshSocial();
      notice("Invitation sent. Your friend can accept it in their party.");
    }
  } catch (e) {
    notice(e.message);
  }
});
root.addEventListener("input", (event) => {
  const t = event.target,
    p = player();
  if (["targetWeight", "barWeight"].includes(t.id)) updatePlates();
  if (t.id === "search") {
    $("#guides").innerHTML = guides(t.value);
    return;
  }
  if (t.dataset.field && p?.active) {
    const value = Number(t.value),
      limits = { weight: [0, 2000], reps: [1, 500], rir: [0, 10] },
      [min, max] = limits[t.dataset.field];
    if (
      t.value === "" ||
      !Number.isFinite(value) ||
      value < min ||
      value > max ||
      (t.dataset.field !== "weight" && !Number.isInteger(value))
    ) {
      t.setCustomValidity(
        `Enter ${min}–${max}${t.dataset.field === "weight" ? "" : " as a whole number"}.`,
      );
      t.reportValidity();
      return;
    }
    t.setCustomValidity("");
    p.active.exercises[+t.dataset.ex].sets[+t.dataset.set][t.dataset.field] =
      value;
    persist();
  }
});
root.addEventListener("change", async (event) => {
  const t = event.target,
    p = player();
  try {
    if (t.id === "boardScope" || t.id === "boardMetric") {
      if (t.id === "boardScope") boardScope = t.value;
      else boardMetric = t.value;
      await loadSocial(["board"]);
      return;
    }
    if (t.id === "unit" && t.value !== p.unit) {
      const factor = t.value === "lb" ? 2.2046226218 : 1 / 2.2046226218;
      for (const s of [...p.sessions, ...(p.active ? [p.active] : [])])
        for (const e of s.exercises)
          for (const set of e.sets)
            set.weight = Math.round(set.weight * factor * 100) / 100;
      p.unit = t.value;
      persist();
      notice("All logged and active loads converted.");
    }
    if (t.id === "importFile" && t.files[0]) {
      const file = t.files[0];
      if (file.size > 3000000) throw Error("Backup exceeds the 3 MB limit.");
      let incoming = JSON.parse(await file.text());
      if (incoming.state) incoming = incoming.state;
      incoming = E.validateState(incoming);
      if (incoming.players.length !== 1)
        throw Error("Import a single-player web backup.");
      confirmAction(
        "Restore this web backup?",
        "This replaces the training data in your current BatesAI account. Export your current data first.",
        () => {
          const imported = incoming.players[0];
          imported.id = user.id;
          state = {
            version: 1,
            selected: user.id,
            players: [imported],
            rivals: [],
          };
          persist();
          tab = "home";
          render();
          notice("Backup restored. Saving to your account.");
        },
      );
    }
  } catch (e) {
    notice(e.message);
  }
});
function tick() {
  const c = $("#countdown");
  if (c) {
    const sec = Math.max(0, Math.ceil((timerEnd - Date.now()) / 1000));
    c.textContent = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
    if (sec === 0) {
      timerEnd = 0;
      const t = $(".timer");
      if (t) t.hidden = true;
    }
  }
}
setInterval(tick, 1000);
window.addEventListener("online", () => {
  notice("You’re back online. Syncing your progress.");
  sync();
});
window.addEventListener("beforeunload", (e) => {
  if (storageIssue && dirty) {
    e.preventDefault();
    e.returnValue = "";
  }
});
boot();
