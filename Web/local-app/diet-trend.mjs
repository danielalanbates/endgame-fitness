// Copyright (c) 2026 Daniel Bates / Bates LLC. All rights reserved.
// Endgame Fitness nutrition (from Portion Daily) — weight trend. A daily scale reading is mostly water; the
// engine only ever acts on the smoothed trend. Pure functions over
// state.weights ([{ date: 'YYYY-MM-DD', kg }], one per day, sorted).

import { addDays, diffDays, startOfWeek } from './diet-dates.mjs';
import { TREND, SHIFT } from './diet-constants.mjs';

const round = (n, p) => Math.round(n * 10 ** p) / 10 ** p;

function clean(weights) {
  return (weights || [])
    .filter((w) => w && typeof w.date === 'string' && Number.isFinite(w.kg))
    .slice()
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

/**
 * Weigh-ins without the typing mistakes: a reading more than 10% away from the ones just before and after it, while those agree
 * with each other, or a newest reading more than 15% from the one before it within two weeks (kept once a second reading agrees).
 */
export function plausible(weights) {
  const rows = clean(weights), out = [];
  const off = (a, b) => Math.abs(a - b) / b;
  rows.forEach((w, i) => {
    const prev = out.at(-1), next = rows[i + 1];
    if (prev && diffDays(prev.date, w.date) <= 14 && off(w.kg, prev.kg) > (next ? 0.1 : 0.15) && (!next || off(w.kg, next.kg) > 0.1 && off(next.kg, prev.kg) < 0.06)) return;
    out.push(w);
  });
  return out;
}

/**
 * The smoothed series, one point per weigh-in: [{ date, kg, trend }].
 * Exponentially weighted moving average, seeded with the running mean of the
 * first seven readings. Days without a weigh-in carry the trend forward
 * (nothing is imputed). A gap of 30 days or more starts a fresh seed, so an
 * old trend never drags a returning user's numbers.
 *
 * `anchors` ([{ date, kg }], from state.plan.weightShifts) are new levels that
 * held (rule J32): at the weigh-in on an anchor's day the trend is set to the
 * anchor's level, and smoothing carries on from there. An anchor whose day has
 * no weigh-in (it was deleted) is ignored.
 * @science B1 B3 J32
 */
export function trendSeries(weights, { alpha = TREND.ALPHA, anchors = null } = {}) {
  const rows = plausible(weights);
  const at = new Map();
  for (const a of Array.isArray(anchors) ? anchors : []) {
    if (a && typeof a.date === 'string' && Number.isFinite(a.kg) && a.kg > 0) at.set(a.date, a.kg);
  }
  const out = [];
  let trend = null;
  let seedSum = 0;
  let seedCount = 0;
  let prevDate = null;
  for (const w of rows) {
    if (prevDate && diffDays(prevDate, w.date) >= TREND.REBASELINE_GAP_DAYS) {
      trend = null; seedSum = 0; seedCount = 0;
    }
    if (at.has(w.date)) {
      trend = at.get(w.date);
      seedCount = TREND.SEED_READINGS;
    } else if (seedCount < TREND.SEED_READINGS) {
      seedSum += w.kg;
      seedCount += 1;
      trend = seedSum / seedCount;
    } else {
      trend += alpha * (w.kg - trend);
    }
    out.push({ date: w.date, kg: w.kg, trend: round(trend, 3) });
    prevDate = w.date;
  }
  return out;
}

/** The trend on a given day (carried forward from the last weigh-in on or before it), or null. */
export function trendOn(series, day) {
  let hit = null;
  for (const p of series) {
    if (p.date <= day) hit = p;
    else break;
  }
  return hit ? hit.trend : null;
}

/** The newest point of the series, or null. */
export function latest(series) {
  return series.length ? series[series.length - 1] : null;
}

/**
 * Rate of change from the slope of the trend over the window ending at
 * `endDay` (least squares on the actual dates). Negative = losing.
 * Returns { kgPerWeek, pctPerWeek, points, spanDays, ok } — ok is false with
 * fewer than three points or less than a week between the first and last.
 * @science B1 B5
 */
export function weeklyRate(series, endDay, { windowDays = TREND.RATE_WINDOW_DAYS } = {}) {
  const start = addDays(endDay, -(windowDays - 1));
  const pts = series.filter((p) => p.date >= start && p.date <= endDay);
  const none = { kgPerWeek: null, pctPerWeek: null, points: pts.length, spanDays: 0, ok: false };
  if (pts.length < 2) return none;
  const xs = pts.map((p) => diffDays(start, p.date));
  const ys = pts.map((p) => p.trend);
  const n = pts.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    num += (xs[i] - mx) * (ys[i] - my);
    den += (xs[i] - mx) ** 2;
  }
  const spanDays = xs[n - 1] - xs[0];
  if (!den) return { ...none, spanDays };
  const kgPerWeek = (num / den) * 7;
  const ref = ys[n - 1];
  return {
    kgPerWeek: round(kgPerWeek, 3),
    pctPerWeek: ref > 0 ? round((kgPerWeek / ref) * 100, 3) : null,
    points: n,
    spanDays,
    ok: n >= 3 && spanDays >= 7,
  };
}

/**
 * Weigh-ins per calendar week for the `weeks` weeks ending with the week of
 * `endDay`. A week counts toward trend-based decisions with four or more
 * weigh-ins; three is "low confidence".
 * Returns { weeks: [{ start, count }], enough, lowConfidence }.
 * @science B3
 */
export function weighInCoverage(weights, endDay, { weeks = 2, weekStart = 1 } = {}) {
  const rows = clean(weights);
  const out = [];
  const lastStart = startOfWeek(endDay, weekStart);
  for (let i = weeks - 1; i >= 0; i--) {
    const start = addDays(lastStart, -7 * i);
    const end = addDays(start, 6);
    out.push({ start, count: rows.filter((w) => w.date >= start && w.date <= end && w.date <= endDay).length });
  }
  // The current week is still filling up: judge it on the days so far.
  const daysIntoWeek = diffDays(lastStart, endDay) + 1;
  const need = (i, per) => (i === out.length - 1 ? Math.min(per, Math.ceil((per * daysIntoWeek) / 7)) : per);
  const enough = out.every((w, i) => w.count >= need(i, TREND.MIN_WEIGHINS_PER_WEEK));
  const lowConfidence = !enough && out.every((w, i) => w.count >= need(i, TREND.LOW_CONFIDENCE_WEIGHINS));
  return { weeks: out, enough, lowConfidence };
}

/** Weigh-ins in the trailing `days` days ending at `endDay`. */
export function weighInsInWindow(weights, endDay, days) {
  const start = addDays(endDay, -(days - 1));
  return clean(weights).filter((w) => w.date >= start && w.date <= endDay).length;
}

/**
 * Is a single reading just normal fluctuation? Within ±1.5 % of the trend it
 * must never be described as fat gained or lost.
 * Returns { deltaKg, deltaPct, expected }.
 * @science B4
 */
export function classifyReading(kg, trendKg) {
  if (!Number.isFinite(kg) || !(trendKg > 0)) return { deltaKg: null, deltaPct: null, expected: true };
  const deltaKg = kg - trendKg;
  const deltaPct = (deltaKg / trendKg) * 100;
  return { deltaKg: round(deltaKg, 2), deltaPct: round(deltaPct, 2), expected: Math.abs(deltaPct) <= TREND.NOISE_PCT };
}

/**
 * Days since the last weigh-in, and whether the user is coming back after a
 * break long enough to re-baseline.
 * @science B3
 */
export function weighInGap(weights, today) {
  const rows = clean(weights);
  if (!rows.length) return { days: null, rebaseline: false };
  const days = diffDays(rows[rows.length - 1].date, today);
  return { days, rebaseline: days >= TREND.REBASELINE_GAP_DAYS };
}

/**
 * Change since a day: trend now minus trend then, so both ends are smoothed
 * the same way. Returns { fromKg, toKg, deltaKg, deltaPct } or null.
 */
export function changeSince(series, fromDay, toDay) {
  const fromKg = trendOn(series, fromDay) ?? (series.length ? series[0].trend : null);
  const toKg = trendOn(series, toDay);
  if (fromKg === null || toKg === null) return null;
  return { fromKg, toKg, deltaKg: round(toKg - fromKg, 2), deltaPct: fromKg > 0 ? round(((toKg - fromKg) / fromKg) * 100, 2) : null };
}

/**
 * Chart data for the last `days` days: raw readings as dots, the trend as a
 * line. Returns [{ date, kg, trend }] (only days with a weigh-in).
 */
export function chartPoints(series, endDay, days = 90) {
  const start = addDays(endDay, -(days - 1));
  return series.filter((p) => p.date >= start && p.date <= endDay);
}

/**
 * Has a new weight held (rule J32)? Looks at the weigh-ins up to `endDay` for
 * a run of readings that all sit on the same side of the week before it:
 *
 *   - the run covers at least HOLD_DAYS calendar days (HOLD_DAYS_CYCLE with a
 *     menstrual cycle), with MIN_READINGS weigh-ins and no gap over MAX_GAP_DAYS;
 *   - "the week before" is the mean of the weigh-ins in the BASELINE_DAYS days
 *     before the run began (at least BASELINE_MIN of them);
 *   - every reading in the run is at least EACH_PCT % from that mean, and the
 *     run's own mean at least MIN_PCT % (beyond ordinary fluctuation, B4).
 *
 * The longest such run wins. Runs that begin on or before `after` (the last
 * shift already acted on) are not looked at again.
 *
 * With `partial: true` it reports a run that is still being watched (one
 * reading or more, any length), for the Today screen; `held` says whether it
 * already meets the full rule.
 *
 * Returns null, or { direction: 'up' | 'down', startDate, endDate, days,
 * readings, baseKg, heldKg, deltaKg, deltaPct, held, needDays }.
 * @science J32 B4 B5
 */
export function heldShift(weights, endDay, { after = null, cycle = false, partial = false } = {}) {
  const needDays = cycle ? SHIFT.HOLD_DAYS_CYCLE : SHIFT.HOLD_DAYS;
  const from = addDays(endDay, -(SHIFT.LOOKBACK_DAYS - 1));
  const all = clean(weights).filter((w) => w.date <= endDay);
  const recent = all.filter((w) => w.date >= from && (!after || w.date > after));
  if (!recent.length) return null;
  let best = null;
  // Walk the start of the run back from the newest reading; the run always ends at the newest.
  for (let s = recent.length - 1; s >= 0; s--) {
    const run = recent.slice(s);
    if (run.length > 1 && diffDays(run[0].date, run[1].date) > SHIFT.MAX_GAP_DAYS) break;
    const baseStart = addDays(run[0].date, -SHIFT.BASELINE_DAYS);
    const base = all.filter((w) => w.date >= baseStart && w.date < run[0].date);
    if (base.length < SHIFT.BASELINE_MIN) continue;
    const baseKg = base.reduce((a, w) => a + w.kg, 0) / base.length;
    if (!(baseKg > 0)) continue;
    const pcts = run.map((w) => ((w.kg - baseKg) / baseKg) * 100);
    const sign = Math.sign(pcts[0]);
    if (!sign || !pcts.every((p) => Math.sign(p) === sign && Math.abs(p) >= SHIFT.EACH_PCT)) continue;
    const heldKg = run.reduce((a, w) => a + w.kg, 0) / run.length;
    const deltaPct = ((heldKg - baseKg) / baseKg) * 100;
    if (Math.abs(deltaPct) < SHIFT.MIN_PCT) continue;
    const days = diffDays(run[0].date, run[run.length - 1].date) + 1;
    const held = days >= needDays && run.length >= SHIFT.MIN_READINGS;
    best = {
      direction: sign > 0 ? 'up' : 'down', startDate: run[0].date, endDate: run[run.length - 1].date, days, readings: run.length,
      baseKg: round(baseKg, 2), heldKg: round(heldKg, 2), deltaKg: round(heldKg - baseKg, 2), deltaPct: round(deltaPct, 2), held, needDays,
    };
  }
  if (!best) return null;
  return partial || best.held ? best : null;
}
