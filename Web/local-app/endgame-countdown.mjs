// endgame-countdown.mjs — Home screen countdown to the player's next concrete goal ("endgame").
// Pure (no DOM, no storage). Priority order:
//   1. Explicit event / peak date (programming.peakDate)
//   2. Active fat-loss / recomposition diet block end date (from views-nutrition.mjs dietCountdown, health-screen gated)
//   3. Current training block (mesocycle) finish date (from program-model.mjs mesoPosition)
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
import { dayKey, diffDays, isDayKey, parseDay } from "./diet-dates.mjs";
import { esc } from "./core.mjs";
import { icon as I } from "./icons.mjs";

const DAY_MS = 864e5;
const PRIO_GOAL = {
  muscle: "building muscle",
  strength: "getting stronger",
  longevity: "longevity and healthspan",
  mobility: "mobility and range of motion",
  fatloss: "losing fat",
  conditioning: "better conditioning",
  sport: "sport performance",
};

const formatTarget = key => parseDay(key).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", year: "numeric" });

/** Grounded, motivating line matched to how close the deadline is (no emojis). */
export function pumpLine(days) {
  if (days <= 0) return "Today is the day. Step in and finish your endgame.";
  if (days === 1) return "One day left. Lock in, recover well, and bring your best to the finish.";
  if (days <= 7) return "Final stretch. Every rep this week takes you straight into your endgame.";
  if (days <= 21) return "You are closing in. Stay locked in and stack every session toward your endgame.";
  if (days <= 60) return "Momentum is built one workout at a time. Keep showing up for your endgame.";
  return "The long road builds champions. Every session today pays off at your endgame.";
}

function defaultGoalLabel(t, goalName) {
  if (goalName && typeof goalName === "string" && goalName.trim()) return goalName.trim();
  const ans = t?.programming || t?.customProgram?.answers;
  const top = ans?.priorities?.[0];
  return PRIO_GOAL[top] || "finishing your training block";
}

/**
 * Builds the countdown model for Home, or null when the player has no active target date or program.
 * @param t player training state
 * @param opts.now Date (default now)
 * @param opts.mesoPos result of PM.mesoPosition(t, +now)
 * @param opts.dietGoal { kind: "lose"|"recomp", end: "YYYY-MM-DD" } | null
 * @param opts.goalName resolved pursuit/tracked goal name | null
 */
export function countdownModel(t, { now = new Date(), mesoPos = null, dietGoal = null, goalName = null } = {}) {
  if (!t) return null;
  const today = dayKey(now);
  const ans = t.programming || t.customProgram?.answers;
  const peak = ans?.peakDate;

  if (isDayKey(peak)) {
    const days = diffDays(today, peak);
    if (days >= 0) {
      const label = goalName || defaultGoalLabel(t, null);
      return {
        source: "peak",
        days,
        date: peak,
        dateLabel: formatTarget(peak),
        goal: label,
        note: "",
        cta: ans?.pursuitGoal || ans?.trackedGoal ? { label: "View Goal", tab: "goals" } : { label: "View Program", tab: "program" },
        line: pumpLine(days),
      };
    }
  }

  if (dietGoal && isDayKey(dietGoal.end)) {
    const days = diffDays(today, dietGoal.end);
    if (days >= 0) {
      const label = dietGoal.kind === "recomp" ? "completing your recomposition block" : "completing your fat-loss block";
      return {
        source: "diet",
        days,
        date: dietGoal.end,
        dateLabel: formatTarget(dietGoal.end),
        goal: label,
        note: "Based on 100% adherence.",
        cta: { label: "View Plan", tab: "nutrition" },
        line: pumpLine(days),
      };
    }
  }

  if (mesoPos && Number.isFinite(mesoPos.weekStartMs) && mesoPos.total >= mesoPos.week && mesoPos.week >= 1) {
    const endMs = mesoPos.weekStartMs + (mesoPos.total - mesoPos.week + 1) * 7 * DAY_MS - DAY_MS;
    const endKey = dayKey(new Date(endMs));
    const days = Math.max(0, diffDays(today, endKey));
    // A concrete pursuit goal ends at the block's end; a custom mix just keeps building, so the countdown names the block, not the goal.
    const concrete = !!(goalName && (ans?.pursuitGoal || ans?.trackedGoal));
    const label = goalName ? `${goalName}` : defaultGoalLabel(t, null);
    return {
      source: "meso",
      days,
      date: endKey,
      dateLabel: formatTarget(endKey),
      goal: label,
      custom: !concrete,
      note: `Training block week ${mesoPos.week} of ${mesoPos.total}${mesoPos.deload ? " (lighter week)" : ""}.`,
      cta: goalName && (ans?.pursuitGoal || ans?.trackedGoal) ? { label: "View Goal", tab: "goals" } : { label: "View Program", tab: "program" },
      line: pumpLine(days),
    };
  }

  return null;
}

/** HTML for Home's Endgame countdown notice ("" when null). */
export function endgameCardHtml(m, standing = null) {
  if (!m) return "";
  const heading = m.days === 0
    ? `Endgame day: ${m.goal}`
    : m.custom
      ? `${m.days} day${m.days === 1 ? "" : "s"} left in this training block for ${m.goal}`
      : `${m.days} day${m.days === 1 ? "" : "s"} until your goal of ${m.goal}`;
  const detail = [m.dateLabel ? `Target: ${m.dateLabel}` : "", m.note || ""].filter(Boolean).join(" · ");
  const rank = standing && Number.isFinite(standing.topPct)
    ? `<span class="chip hint endgame-rank">${I("trophy", { cls: "ico-sm" })} Top ${standing.topPct}% of ${esc(standing.goalLabel)} athletes</span>`
    : "";
  const rankNote = standing && standing.metricLabel
    ? `<small class="caption">Estimated from ${esc(standing.metricLabel)} vs. ${esc(standing.source)} (unofficial guide).</small>`
    : "";
  const cta = m.cta ? `<button type="button" class="btn sm primary" data-act="tab" data-tab="${esc(m.cta.tab)}">${esc(m.cta.label)}</button>` : "";
  return `<section class="card banner endgame-card" aria-label="Goal countdown"><div><b>${I("finish")} ${esc(heading)}</b><small>${esc(m.line)}${detail ? ` ${esc(detail)}` : ""}</small>${rank ? `<div class="row-wrap">${rank}</div>${rankNote}` : ""}</div>${cta ? `<div class="banner-btns">${cta}</div>` : ""}</section>`;
}
