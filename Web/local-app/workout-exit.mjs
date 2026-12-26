// workout-exit.mjs — how a workout in progress ends: save it, end it without saving, or keep going.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
//
// Pure logic, no screens. Ending a workout offers only Save (or Save as partly done), End without saving, and Keep going.
// There is no Close / "Keep it for later" option. Ending without saving only clears the workout in progress; saved workouts,
// the cycle position and XP are never touched.

/** Sets done (ticked) in the workout in progress. */
export const setsDone = a => (a?.exercises || []).reduce((n, e) => n + (e.sets || []).filter(s => s.completed).length, 0);

import { dayCheckin } from "./checkins.mjs";
import { planCounts } from "./calendar.mjs";
/** Sets still open, not counting exercises that were skipped on purpose. */
export const setsOpen = a => (a?.exercises || []).reduce((n, e) => n + (e.skipped ? 0 : (e.sets || []).filter(s => !s.completed).length), 0);

const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;

/**
 * What the "End this workout?" choice shows. `from` is the button that opened it: "close" or "finish".
 * Returns { done, title, text, choices: [{ act, label, kind }] } with the first choice the one to press.
 */
export function exitChoices(a, from = "finish", { canFinishLater = true } = {}) {
  const done = setsDone(a);
  const save = { act: "endWorkoutSave", label: `Finish and save ${plural(done, "set")}`, kind: "primary" };
  const drop = { act: "endWorkoutDiscard", label: done ? `End without saving (deletes ${plural(done, "set")})` : "End workout", kind: done ? "danger" : "primary" };
  const keep = { act: "closeSheet", label: "Keep going", kind: "" };
  if (!done) return {
    done, title: "End this workout?",
    text: "Nothing is logged yet, so there is nothing to save. Ending it clears the workout in progress. Your saved workouts and your place in the program stay as they are.",
    choices: [drop, keep],
  };
  // Planned sets still open: saving now is saving a workout that is partly done, and the choice says so before it is made.
  const plan = planCounts(a?.exercises), open = setsOpen(a);
  if (plan && open > 0 && plan.done < plan.sets) return {
    done, partly: true, title: from === "finish" ? "Finish with sets left?" : "End this workout?",
    text: `${plan.done} of ${plan.sets} planned sets are logged. Saving now keeps your sets, reps and ratings as partly done${canFinishLater ? ", and you can finish the rest later today from Workouts" : ""}.`,
    choices: [{ ...save, label: `Save as partly done (${plan.done} of ${plan.sets} sets)` }, keep, drop],
  };
  return {
    done, title: "End this workout?",
    text: `You have ${plural(done, "set")} logged. Save them as a finished workout, or end without saving.`,
    choices: [save, drop, keep],
  };
}

/** Ends the workout in progress without saving it. Only `t.active` changes (plus today's check-in answers when
 *  nothing was logged — see below). Returns the number of logged sets that were dropped, or -1 when there was no workout. */
export function endWithoutSaving(t) {
  if (!t?.active) return -1;
  const dropped = setsDone(t.active);
  t.active = null;
  // Ending with nothing logged forgets today's check-in answers (Daniel, 2026-12-18): they never made it into a
  // workout, so the next start asks the questionnaire again instead of silently reusing them. When an earlier
  // finished session today already carries answers, dayCheckin still finds those, so nothing is lost.
  if (dropped === 0 && t.dayCheckin && !dayCheckin({ ...t, dayCheckin: undefined })) delete t.dayCheckin;
  return dropped;
}
