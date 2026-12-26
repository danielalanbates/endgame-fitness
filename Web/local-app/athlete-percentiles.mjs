// athlete-percentiles.mjs — saved historical athlete/population percentile distributions and goal standing calculator.
// Pure (no DOM, no storage, no network calls at runtime). Source citations and update notes: Docs/ATHLETE_PERCENTILES.md.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
import { dotsCoefficient, LB_TO_KG } from "./social.mjs";
import { e1RM } from "./smart-coach.mjs";
import { cardioSeconds } from "./tools.mjs";
import { goalById } from "./goals.mjs";

export const PERCENTILE_KNOTS = Object.freeze([10, 25, 50, 75, 90, 95, 99]);

/**
 * Saved historical reference distributions (pulled 2026-12-26).
 * Every table maps male / female to values at PERCENTILE_KNOTS = [10, 25, 50, 75, 90, 95, 99].
 * Higher values are better unless `lowerBetter: true` (race finish times in seconds).
 */
export const HISTORICAL_DATASETS = Object.freeze({
  dots: {
    id: "openpowerlifting-dots-raw",
    label: "DOTS",
    source: "OpenPowerlifting raw full-power historical archive",
    updated: "2026-12-26",
    male: [264.1, 310.2, 353.8, 395.0, 431.3, 453.7, 495.9],
    female: [224.6, 265.1, 310.2, 357.3, 400.7, 427.8, 481.0],
  },
  lifts: {
    source: "Strength Level published 1RM bodyweight-ratio standards",
    updated: "2026-12-26",
    squat: { male: [0.75, 1.0, 1.25, 1.5, 2.0, 2.25, 2.5], female: [0.5, 0.75, 1.0, 1.15, 1.5, 1.7, 1.9], label: "Squat" },
    bench: { male: [0.5, 0.75, 1.0, 1.25, 1.75, 2.0, 2.25], female: [0.3, 0.5, 0.65, 0.75, 1.1, 1.25, 1.4], label: "Bench" },
    deadlift: { male: [1.0, 1.25, 1.5, 2.0, 2.5, 2.75, 3.0], female: [0.75, 1.0, 1.25, 1.5, 2.0, 2.25, 2.5], label: "Deadlift" },
    press: { male: [0.4, 0.55, 0.75, 0.9, 1.25, 1.4, 1.5], female: [0.25, 0.4, 0.5, 0.6, 0.85, 0.98, 1.1], label: "Overhead Press" },
    row: { male: [0.5, 0.75, 0.88, 1.0, 1.35, 1.5, 1.65], female: [0.35, 0.55, 0.68, 0.8, 1.1, 1.25, 1.4], label: "Row" },
    hip: { male: [1.0, 1.5, 1.9, 2.25, 3.0, 3.38, 3.75], female: [0.8, 1.15, 1.5, 1.85, 2.4, 2.7, 3.0], label: "Hip Thrust" },
    snatch: { male: [0.5, 0.75, 0.88, 1.0, 1.25, 1.38, 1.5], female: [0.35, 0.55, 0.65, 0.75, 0.95, 1.05, 1.15], label: "Snatch" },
    cleanjerk: { male: [0.6, 0.9, 1.05, 1.2, 1.5, 1.68, 1.85], female: [0.45, 0.65, 0.78, 0.9, 1.15, 1.28, 1.4], label: "Clean & Jerk" },
  },
  reps: {
    source: "Strength Level published bodyweight rep standards",
    updated: "2026-12-26",
    pullups: { male: [1, 5, 8, 13, 20, 25, 30], female: [0, 1, 4, 7, 13, 18, 22], label: "Pull-ups" },
    pushups: { male: [10, 25, 38, 50, 75, 90, 100], female: [5, 10, 16, 23, 45, 60, 75], label: "Push-ups" },
  },
  races: {
    source: "RunRepeat global race meta-analyses & HYROX 2024–2025 Open datasets",
    updated: "2026-12-26",
    lowerBetter: true,
    "5k": { meters: 5000, male: [3004, 2400, 2010, 1680, 1410, 1260, 1080], female: [3200, 2640, 2248, 1920, 1704, 1500, 1260], label: "5K", source: "RunRepeat global 5K meta-analysis" },
    "10k": { meters: 10000, male: [4761, 4020, 3435, 3000, 2711, 2460, 2100], female: [5594, 4680, 4014, 3480, 3215, 2940, 2520], label: "10K", source: "RunRepeat global 10K meta-analysis" },
    half: { meters: 21097, male: [9900, 8880, 7188, 6553, 6035, 5400, 4717], female: [11700, 10440, 8643, 7558, 7021, 6420, 5755], label: "Half marathon", source: "RunRepeat global half-marathon meta-analysis" },
    marathon: { meters: 42195, male: [19800, 17700, 15269, 13680, 12160, 11220, 10200], female: [21391, 19080, 16929, 15120, 13762, 12600, 11400], label: "Marathon", source: "RunRepeat global marathon meta-analysis" },
    hyrox: { meters: 0, male: [6900, 5820, 5280, 4680, 4230, 3960, 3690], female: [7500, 6450, 5820, 5190, 4710, 4440, 4140], label: "HYROX Open", source: "HYROX 2024–2025 Open finisher distribution" },
  },
  weeklyCardioMin: {
    source: "CDC / ACSM U.S. adult aerobic activity surveillance (NHIS)",
    updated: "2026-12-26",
    all: [0, 60, 140, 250, 390, 480, 650],
  },
});

const DAY_MS = 864e5;
const LIFT_PATTERNS = {
  squat: /\b(back squat|front squat|safety bar squat|box squat|squats?)\b/i,
  bench: /\b(barbell bench|bench press)\b/i,
  deadlift: /\b(trap bar deadlift|sumo deadlift|deadlifts?)\b/i,
  press: /\b(overhead press|military press|shoulder press)\b/i,
  row: /\b(barbell row|pendlay row|bent[- ]?over row)\b/i,
  hip: /\b(barbell hip thrust|hip thrust)\b/i,
  snatch: /\b(snatch)\b/i,
  cleanjerk: /\b(clean and jerk|clean & jerk)\b/i,
};
const EXCLUDE_LIFT = /bodyweight|pistol|sissy|goblet|split|lunge|dumbbell|kettlebell|band|assisted|cable|machine|step-?up|calf|jump/i;
const BW_REPS = {
  pullups: /\b(pull-?ups?|chin-?ups?)\b/i,
  pushups: /\b(push-?ups?)\b/i,
};

function curveFor(table, sex) {
  if (Array.isArray(table)) return table;
  if (sex === "male") return table.male;
  if (sex === "female") return table.female;
  return table.male.map((m, i) => (m + table.female[i]) / 2);
}

/** Piecewise-linear percentile (1..99) for `value` against PERCENTILE_KNOTS. */
export function percentileOf(value, table, { sex = "unspecified", lowerBetter = false } = {}) {
  const v = Number(value);
  if (!Number.isFinite(v)) return null;
  const xs = curveFor(table, sex);
  const ks = PERCENTILE_KNOTS;
  if (!lowerBetter) {
    if (v <= xs[0]) return Math.max(1, Math.round(ks[0] * Math.max(0, v / (xs[0] || 1))));
    if (v >= xs.at(-1)) return 99;
    for (let i = 1; i < xs.length; i++) {
      if (v <= xs[i]) {
        const t = (v - xs[i - 1]) / Math.max(1e-9, xs[i] - xs[i - 1]);
        return Math.max(1, Math.min(99, Math.round(ks[i - 1] + t * (ks[i] - ks[i - 1]))));
      }
    }
    return 99;
  }
  // Lower is better (race finish times): xs is strictly descending from slow (10th) to fast (99th).
  if (v >= xs[0]) return Math.max(1, Math.round(ks[0] * Math.min(1, xs[0] / Math.max(1, v))));
  if (v <= xs.at(-1)) return 99;
  for (let i = 1; i < xs.length; i++) {
    if (v >= xs[i]) {
      const t = (xs[i - 1] - v) / Math.max(1e-9, xs[i - 1] - xs[i]);
      return Math.max(1, Math.min(99, Math.round(ks[i - 1] + t * (ks[i] - ks[i - 1]))));
    }
  }
  return 99;
}

/** Converts a percentile (e.g. 90) into "top X%" (e.g. 10), clamped to 1..99. */
export const topPercent = pct => Math.max(1, Math.min(99, Math.round(100 - pct)));

function bestMetrics(t, nowMs) {
  const cutoff180 = nowMs - 180 * DAY_MS;
  const cutoff28 = nowMs - 28 * DAY_MS;
  const lifts = {
    bench: Number(t?.profile?.benchPress5RM) > 0 ? e1RM(Number(t.profile.benchPress5RM), 5) : 0,
    squat: Number(t?.profile?.squat5RM) > 0 ? e1RM(Number(t.profile.squat5RM), 5) : 0,
    deadlift: Number(t?.profile?.deadlift5RM) > 0 ? e1RM(Number(t.profile.deadlift5RM), 5) : 0,
    press: 0, row: 0, hip: 0, snatch: 0, cleanjerk: 0,
  };
  const reps = { pullups: 0, pushups: 0 };
  const races = {};
  let cardio28Secs = 0;

  for (const s of t?.sessions || []) {
    const at = typeof s?.date === "number" ? s.date * 1000 : Date.parse(s?.date);
    if (!Number.isFinite(at) || at > nowMs + DAY_MS) continue;
    if (at >= cutoff28) cardio28Secs += cardioSeconds(s);
    if (at < cutoff180) continue;

    for (const e of s?.exercises || []) {
      const name = String(e?.baseName || e?.name || "");
      const done = (e?.sets || []).filter(x => x && x.completed !== false);
      if (!done.length) continue;

      if (e.tracking !== "timed") {
        if (!EXCLUDE_LIFT.test(name)) {
          for (const [k, re] of Object.entries(LIFT_PATTERNS)) {
            if (!re.test(name)) continue;
            for (const st of done) {
              const w = Number(st.weight) || 0, r = Number(st.reps) || 0;
              if (w > 0 && r > 0) lifts[k] = Math.max(lifts[k], e1RM(w, r, st.rir ?? null));
            }
          }
        }
        if (!/weighted|assisted|band/i.test(name)) {
          for (const [k, re] of Object.entries(BW_REPS)) {
            if (!re.test(name)) continue;
            for (const st of done) reps[k] = Math.max(reps[k], Number(st.reps) || 0);
          }
        }
      } else {
        for (const [rk, info] of Object.entries(HISTORICAL_DATASETS.races)) {
          if (rk === "source" || rk === "updated" || rk === "lowerBetter" || !info.meters) continue;
          for (const st of done) {
            const dist = Number(st.distanceM) || 0, secs = Number(st.durationSecs) || 0;
            if (secs > 0 && dist >= info.meters * 0.9) {
              const est = Math.round(secs * (info.meters / dist));
              if (!races[rk] || est < races[rk]) races[rk] = est;
            }
          }
        }
      }
    }
  }

  return { lifts, reps, races, weeklyCardioMin: Math.round(cardio28Secs / 60 / 4) };
}

const fmtTime = secs => {
  const h = Math.floor(secs / 3600), m = Math.floor((secs % 3600) / 60), s = Math.round(secs % 60);
  const p = n => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${p(m)}:${p(s)}` : `${m}:${p(s)}`;
};

/**
 * Rates a player's current performance as "Top X% of <goal> athletes" from real logged/entered metrics
 * compared against saved published historical benchmarks. Returns null when no matching real data exists.
 */
export function goalStanding(t, { goalId = null, goalName = null, now = Date.now() } = {}) {
  if (!t) return null;
  const nowMs = +now;
  const bwLb = Number(t?.profile?.weight || t?.profile?.initialWeight) || 0;
  const sex = t?.programming?.sex || t?.profile?.sex || "unspecified";
  const ans = t?.programming || t?.customProgram?.answers;
  const gid = goalId || ans?.pursuitGoal?.id || ans?.trackedGoal?.id || null;
  const gDef = gid ? goalById(gid) : null;
  const label = goalName || gDef?.name || ({
    muscle: "Build muscle",
    strength: "Strength",
    longevity: "Longevity",
    mobility: "Mobility",
    fatloss: "Fat loss",
    conditioning: "Conditioning",
    sport: "Sport performance",
  }[ans?.priorities?.[0]] || "General fitness");

  const m = bestMetrics(t, nowMs);
  const benchKeys = new Set((gDef?.benchmarks || []).map(b => b.key));
  const raceKey = gDef?.time && HISTORICAL_DATASETS.races[gDef.time] ? gDef.time : null;

  // 1. Direct event race finish time (logged distance >= 90% of race distance)
  if (raceKey && m.races[raceKey] > 0) {
    const table = HISTORICAL_DATASETS.races[raceKey];
    const pct = percentileOf(m.races[raceKey], table, { sex, lowerBetter: true });
    return {
      topPct: topPercent(pct),
      percentile: pct,
      goalLabel: label,
      metricLabel: `${table.label} ${fmtTime(m.races[raceKey])}`,
      source: table.source,
      metricsCount: 1,
    };
  }

  // 2. Powerlifting / raw full-power DOTS score (when squat, bench, deadlift and bodyweight exist)
  if (bwLb > 0 && (gid === "powerlifting" || gid === "general-strength") && m.lifts.squat > 0 && m.lifts.bench > 0 && m.lifts.deadlift > 0) {
    const totalKg = (m.lifts.squat + m.lifts.bench + m.lifts.deadlift) * LB_TO_KG;
    const dots = Math.round(totalKg * dotsCoefficient(bwLb * LB_TO_KG, sex === "female" ? "f" : "m") * 10) / 10;
    const pct = percentileOf(dots, HISTORICAL_DATASETS.dots, { sex });
    return {
      topPct: topPercent(pct),
      percentile: pct,
      goalLabel: label,
      metricLabel: `${Math.round(dots)} DOTS`,
      source: HISTORICAL_DATASETS.dots.source,
      metricsCount: 3,
    };
  }

  // 3. Goal-matched strength ratios, bodyweight reps, and weekly aerobic minutes
  const hits = [];
  const wantsLift = k => (benchKeys.size ? benchKeys.has(k) : ["squat", "bench", "deadlift", "press", "row"].includes(k));
  if (bwLb > 0) {
    for (const [k, tbl] of Object.entries(HISTORICAL_DATASETS.lifts)) {
      if (k === "source" || k === "updated" || !wantsLift(k) || !(m.lifts[k] > 0)) continue;
      const ratio = m.lifts[k] / bwLb;
      const pct = percentileOf(ratio, tbl, { sex });
      hits.push({ pct, desc: `${tbl.label} ${ratio.toFixed(2)}× BW`, source: HISTORICAL_DATASETS.lifts.source });
    }
  }
  const wantsRep = k => (benchKeys.size ? benchKeys.has(k) : k === "pullups" || k === "pushups");
  for (const [k, tbl] of Object.entries(HISTORICAL_DATASETS.reps)) {
    if (k === "source" || k === "updated" || !wantsRep(k) || !(m.reps[k] > 0)) continue;
    const pct = percentileOf(m.reps[k], tbl, { sex });
    hits.push({ pct, desc: `${m.reps[k]} ${tbl.label.toLowerCase()}`, source: HISTORICAL_DATASETS.reps.source });
  }
  const wantsCardio = benchKeys.has("weekly") || benchKeys.has("zone2") || benchKeys.has("longest") || ["fatloss", "conditioning", "longevity"].includes(ans?.priorities?.[0]);
  if (wantsCardio && m.weeklyCardioMin > 0) {
    const pct = percentileOf(m.weeklyCardioMin, HISTORICAL_DATASETS.weeklyCardioMin.all);
    hits.push({ pct, desc: `${m.weeklyCardioMin} cardio min/wk`, source: HISTORICAL_DATASETS.weeklyCardioMin.source });
  }

  if (!hits.length) return null;
  const avg = Math.round(hits.reduce((a, h) => a + h.pct, 0) / hits.length);
  const sources = [...new Set(hits.map(h => h.source))];
  const metricLabel = hits.slice(0, 2).map(h => h.desc).join(" · ");
  return {
    topPct: topPercent(avg),
    percentile: avg,
    goalLabel: label,
    metricLabel,
    source: sources.length === 1 ? sources[0] : "published athlete benchmark datasets",
    metricsCount: hits.length,
  };
}
