// diet-adherence.mjs — when the current fat-loss block ends if every day is on target, and how far days over target push it back (8.14.0).
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. https://batesai.org · help@batesai.org
//
// The block's planned deficit is a fixed amount of energy: days in the block × the daily deficit. Eating over the day's
// target cancels part of it, so the block needs extra days at the same deficit to get it back:
//   setback days = calories over the day's target ÷ daily deficit (energy use − the week's average target).
// The end date "at 100% adherence" is the block's planned last day plus the setback days so far (rounded to whole days);
// from here on every day on target. Under target never pulls the date forward: the deficit is capped for safety, so eating
// below it is not a plan the app rewards. Rule A9 in Docs/NUTRITION_SCIENCE.md.
import { addDays, isDayKey } from "./diet-dates.mjs";

/** Blocks that run on a deficit: the only ones where calories over target push a date back. */
export const DEFICIT_KINDS = Object.freeze(["lose", "recomp"]);
const dayKcal = entries => (entries || []).reduce((n, e) => n + (Number(e?.kcal) || 0), 0);
const pos = n => (Number.isFinite(Number(n)) && Number(n) > 0 ? Number(n) : 0);

/**
 * The daily deficit for today, from a runDiet() result: energy use minus the week's average calorie target (the week's
 * shape moves calories between days, not the total). 0 when this week is not a deficit week (diet break, time off,
 * maintenance, a safety pause), when numbers are not in play, or when the target is set by hand at or above energy use.
 */
export function dailyDeficit(v) {
  if (!v || v.missing?.length || !v.block || !DEFICIT_KINDS.includes(v.block.kind) || !DEFICIT_KINDS.includes(v.kind)) return 0;
  const use = pos(v.tdee?.kcal), target = pos(v.weekTargets?.kcal ?? v.targets?.kcal);
  return use && target && use > target ? Math.round(use - target) : 0;
}

/** Days a given number of calories over target sets the block back. */
export const setbackFor = (overKcal, deficitKcal) => (pos(deficitKcal) ? pos(overKcal) / deficitKcal : 0);

/**
 * The block's end date at 100% adherence.
 * log: { [date]: entries }, daily: { [date]: { goalKcal, deficitKcal } } (what the day's target and deficit were, saved on
 * the day), block: { kind, start, weeks }, today, now: { goalKcal, deficitKcal } for today and for days with nothing saved.
 * Returns null for a block with no end or no deficit; otherwise
 * { planned, end, setbackDays, overDays: [{ date, overKcal, days }] }.
 */
export function adherenceEnd({ log = {}, daily = {}, block, today, now = {} }) {
  if (!block || !DEFICIT_KINDS.includes(block.kind) || !(block.weeks > 0) || !isDayKey(block.start) || !isDayKey(today)) return null;
  const planned = addDays(block.start, block.weeks * 7 - 1);
  const overDays = [];
  let setbackDays = 0;
  for (const [date, entries] of Object.entries(log)) {
    if (!isDayKey(date) || date < block.start || date > today) continue;
    const saved = daily?.[date], on = saved && pos(saved.goalKcal) ? saved : date === today || !saved ? now : null;
    if (!on || !pos(on.goalKcal) || !pos(on.deficitKcal)) continue; // a diet-break or time-off day has no deficit to lose
    const overKcal = Math.round(dayKcal(entries) - on.goalKcal);
    if (overKcal <= 0) continue;
    const days = setbackFor(overKcal, on.deficitKcal);
    setbackDays += days;
    overDays.push({ date, overKcal, days });
  }
  overDays.sort((a, b) => (a.date < b.date ? -1 : 1));
  return { planned, end: addDays(planned, Math.round(setbackDays)), setbackDays, overDays };
}

/** Days shown to a person: one decimal under 10, whole days from there. */
export function daysText(days) {
  const n = days < 10 ? Math.round(days * 10) / 10 : Math.round(days);
  return `${n === 0 && days > 0 ? "less than 0.1" : n} day${n === 1 ? "" : "s"}`;
}

/**
 * What one log did to the end date: compares the block before and after it. Returns null when it pushed nothing back,
 * else { days, end, moved } (days added by this log, the new end date, whether the date itself moved).
 */
export function setbackFromLog(before, after) {
  if (!before || !after) return null;
  const days = after.setbackDays - before.setbackDays;
  if (!(days > 1e-9)) return null;
  return { days, end: after.end, moved: after.end !== before.end };
}
