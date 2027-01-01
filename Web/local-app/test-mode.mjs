// test-mode.mjs — a preview-only test mode. A draft build (a Cloudflare Pages preview) opened with ?testmode=1 skips
// setup and starts with a sample athlete, six weeks of sample workouts and sample friends, so every screen can be
// checked in a browser without anyone accepting the safety terms for a real person. The terms are left unaccepted:
// Home still shows the "I Agree" banner. It can never switch on in the live app: the live app's addresses
// (endgamefitness.app, the bare Pages domain and its main alias) never match PREVIEW_HOST.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. https://batesai.org · help@batesai.org

/** A preview build's own address: one extra label in front of the Pages project's domain. */
export const PREVIEW_HOST = /^[a-z0-9-]+\.endgame-fitness-app\.pages\.dev$/;
/** Labels that are, or may be, the production deployment on the Pages domain. */
const LIVE_LABELS = new Set(["main", "master", "production", "prod", "www"]);

export function isPreviewHost(hostname) {
  const host = String(hostname || "").toLowerCase();
  return PREVIEW_HOST.test(host) && !LIVE_LABELS.has(host.split(".")[0]);
}

/** True only on a preview build that was opened with ?testmode=1. */
export function testModeAllowed(loc) {
  if (!loc || !isPreviewHost(loc.hostname)) return false;
  try { return new URLSearchParams(loc.search || "").get("testmode") === "1"; } catch { return false; }
}

/** What a real setup would have asked. Nothing here is a real person's. */
export const SAMPLE_ANSWERS = Object.freeze({ name: "Sample Athlete", units: "imperial", age: "35", weight: "180", ft: "5", inch: "10",
  experience: "Intermediate", equipment: "Full Gym", goalSkipped: true, bench: "185", squat: "225", deadlift: "275" });

const LIFTS = [
  ["Barbell_Full_Squat", "Barbell Full Squat", 205, 5, "quadriceps"],
  ["Barbell_Bench_Press_-_Medium_Grip", "Barbell Bench Press - Medium Grip", 165, 5, "chest"],
  ["Barbell_Deadlift", "Barbell Deadlift", 255, 5, "lower back"],
  ["Bent_Over_Barbell_Row", "Bent Over Barbell Row", 135, 8, "middle back"],
];

/** Twelve finished workouts over the last six weeks, each lift a little heavier every few workouts. */
export function sampleSessions(nowMs = Date.now()) {
  const day = 86400000, out = [];
  // Twelve workouts about every 3.5 days over the last six weeks, so the strength rate (needs a month) and weekly charts fill.
  for (let i = 0; i < 12; i++) {
    const at = nowMs - (1 + (11 - i) * 3.5) * day - 2 * 3600000, k = i % 3, w = Math.floor(i / 3);
    const lifts = k === 0 ? [LIFTS[0], LIFTS[1]] : k === 1 ? [LIFTS[2], LIFTS[3]] : [LIFTS[0], LIFTS[3]];
    const id = `sample-${i}`;
    const exercises = lifts.map(([exerciseID, name, base, reps, muscle], li) => ({
      id: `${id}-e${li}`, name, key: exerciseID, exerciseID, primaryMuscles: [muscle], tracking: "weight", plannedSets: 3, targetRepMin: reps, targetRepMax: reps + 2,
      sets: [0, 1, 2].map(s => ({ id: `${id}-e${li}-s${s}`, reps: reps + (s === 0 ? 1 : 0), weight: base + w * 10, rir: 2 - Math.min(s, 1), completed: true, completedAt: at + (li * 3 + s) * 180000 })),
    }));
    out.push({ id, date: new Date(at).toISOString(), programName: "Sample Program", dayIndex: k, exercises, duration: 2700, completed: true, clientRev: 1, updatedAt: new Date(at).toISOString(), sample: true });
  }
  return out.sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
}

/** Friends as the account service lists them, for the Friends pane in test mode. */
export function sampleFriends(nowMs = Date.now()) {
  const h = 3600000;
  return [
    { id: "sample-f1", name: "Sample Sam", level: 14, weeklyDays: 3, weeklySets: 48, lastAt: nowMs - 2 * h, symbol: 3, colorIndex: 2 },
    { id: "sample-f2", name: "Sample Riley", level: 9, weeklyDays: 1, weeklySets: 16, lastAt: nowMs - 50 * h, symbol: 7, colorIndex: 5 },
    { id: "sample-f3", name: "Sample Jordan", level: 4, weeklyDays: 0, weeklySets: 0, lastAt: nowMs - 9 * 24 * h, symbol: 1, colorIndex: 0 },
  ];
}
