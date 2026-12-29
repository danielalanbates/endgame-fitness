// tempo.mjs — "In-depth coaching" (Settings): how to move on each rep, and what to do when you can't.
// Says whether reps are paused, how fast to lift and lower, and the rule for when the pause or the speed breaks:
// stop the set, or keep going. Pure: built only from the movement it is given.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
//
// The pause itself is decided elsewhere (program-model.mjs pauseFor, saved on a running exercise as ex.pause): this
// module only explains it. A per-lift speed guide (Slow / Medium / Fast / Explosive) may be stored on a movement as
// `speed`; when it is present it wins over speedGuess below, so there is one source of truth for tempo.

/** Moves done as fast as possible: Olympic lifts and their pulls, jumps, throws, swings, slams, sprints. */
const EXPLOSIVE = /snatch|clean|jerk|push press|high pull|swing|slam|throw|toss|jump|bound|\bhops?\b|sprint|plyo|clap/i;
// A deadlift that starts from the floor resets there. Romanian, stiff-legged and single-leg versions never touch down: their
// pause is the stretch at the bottom, under tension.
const DEAD_STOP = /^(?!.*(romanian|stiff|single-leg|rdl)).*deadlift/i, BOX = /box squat/i;
/** Lifts whose hardest point is the squeeze at the end of the lift, so the pause goes there, not at the stretch. */
// Where a paused rep stops. Muscle grows most from tension while it is long, so the pause sits in the stretch wherever the
// weight still pulls there. The lifts below have no load in the stretch (gravity or the lever takes it away), so they pause
// in the squeeze instead.
const SQUEEZE = /hip thrust|glute bridge|leg extension|lateral raise|front raise|rear delt|kickback|face pull|shrug|pull-apart|reverse fl|pushdown/i;
// The stretch is at the top of the movement for these (arms long overhead), not the bottom.
const STRETCH_TOP = /pulldown|lat pull/i;
/** Warm-up drills that are easy cardio, with no reps to pace. */
const WARM_CARDIO = /Easy Cardio|Pulse Raise|Easy Build|Easy Walk|Build-up Efforts|Jump Rope/i;
/** True for a name that is done as fast as possible (Olympic lifts and their pulls, jumps, throws, swings). */
export const isExplosiveName = name => EXPLOSIVE.test(String(name || ""));
const CARDIO_KINDS = new Set(["cardio", "walk", "intervals", "outside"]);

/**
 * The speed a movement is done at, when no speed guide is stored on it: "explosive", "fast", "medium" or "slow".
 * `it`: { name, kind, reps, seconds, olympic, event, skill }.
 */
export function speedGuess(it = {}) {
  const stored = String(it.speed || "").toLowerCase();
  if (["explosive", "fast", "medium", "slow"].includes(stored)) return stored;
  const name = String(it.name || "");
  if (it.kind === "power" || it.olympic || EXPLOSIVE.test(name)) return it.event ? "medium" : "explosive";
  if (["mobility", "balance", "stability", "warmup"].includes(it.kind)) return "slow";
  const lo = parseInt(String(it.reps ?? it.repMin ?? ""), 10);
  if (Number.isFinite(lo) && lo <= 5) return "fast"; // heavy: lower under control, drive up as fast as the weight allows
  return "medium";
}
const speedOf = it => {
  const s = String(it?.speed || "").toLowerCase();
  return ["explosive", "fast", "medium", "slow"].includes(s) ? s : speedGuess(it);
};
const isTimed = it => it.seconds != null || /^\d+\s*s$/i.test(String(it.reps || "")) || /\bhold\b|plank|wall sit/i.test(it.name || "");
const coreOnly = it => {
  const m = Object.entries(it.muscles || {}).filter(([, k]) => k > 0);
  return m.length > 0 && m.every(([g]) => /core|abs/i.test(g));
};

/**
 * How to do each rep of this movement, and what to do when the pause or the speed breaks down.
 * `it`: a program item or a running exercise ({ name, kind, reps | repMin, seconds, muscles, speed, olympic, event }).
 * `pause`: whether reps are paused (ex.pause, or program-model.mjs pauseFor for a planned movement).
 * Returns "" for cardio, where there are no reps to pace.
 */
/** Where the pause belongs for a lift: "top" for a squeeze or a stretch that sits at the top, "bottom" otherwise. */
export function pausePosition(name) {
  const n = String(name || "");
  return SQUEEZE.test(n) || STRETCH_TOP.test(n) ? "top" : "bottom";
}
/** The pause in words: "at the bottom", "at the top", or "with your arms long" for a row, which has neither. */
export const pauseWhere = name => (/\brows?\b/i.test(String(name || "")) && pauseKind(name) === "stretch" ? "with your arms long" : `at the ${pausePosition(name)}`);
/** What the pause is for: "squeeze" (the muscle short and working hardest) or "stretch" (the muscle long under the weight). */
export const pauseKind = name => (SQUEEZE.test(String(name || "")) ? "squeeze" : "stretch");
export function tempoLine(it, { pause = false } = {}) {
  if (!it || CARDIO_KINDS.has(it.kind)) return "";
  if (it.kind === "metcon" || it.protocol === "amrap" || it.protocol === "emom") {
    return it.protocol === "emom" || /EMOM/i.test(it.name || "")
      ? "No pause. Do each minute's reps at a steady pace and rest for what is left of the minute. If you stop finishing inside the minute, cut a rep or two and keep going."
      : "No pause. Keep a steady pace you can hold to the end. If your form breaks, rest a few breaths and keep going; if it keeps breaking, switch to an easier version.";
  }
  const name = String(it.name || ""), speed = speedOf(it);
  if (it.kind === "warmup" && WARM_CARDIO.test(name)) return "";
  if (/Ramp-up Sets|Practice Set/i.test(name)) return "No pause. Lift these the way you will lift your working sets, just lighter. They are not meant to be hard, so keep going.";
  if (it.kind === "warmup" || it.kind === "mobility" || (it.kind === "balance" && !isTimed(it))) {
    return "No pause needed. Move slowly through the range you can control. If you can't go that slowly, keep going with smaller, easier movements; stop only if it hurts.";
  }
  if (it.event) {
    return "No pause. Move steadily and stay tight. If your grip or position goes, set it down safely, take a few breaths and finish the distance or reps.";
  }
  if (isTimed(it)) return "Hold still the whole time. If the position breaks before the time is up, rest a few seconds and finish the time. Stop if it hurts.";
  if (speed === "explosive") {
    return "No pause. Move as fast as you can on every rep. If a rep slows down or your position breaks, stop the set there: slow reps don't build power.";
  }
  if (pause && DEAD_STOP.test(name)) {
    return "Pause at the bottom: let the weight settle on the floor with no bounce. Lift fast and lower under control. If you can't reset cleanly between reps, stop the set.";
  }
  if (pause && BOX.test(name)) {
    return "Pause at the bottom: sit fully on the box, staying tight, then stand up fast. The pause kills your bounce off the box, so every rep starts dead and the legs do the work instead of momentum. If you start dropping onto the box or rocking off it, stop the set.";
  }
  if (pause) {
    const at = pauseWhere(name), where = pauseKind(name) === "squeeze" ? `Pause ${at} of every rep and squeeze` : `Pause ${at}${at.startsWith("at") ? " of" : " on"} every rep, in the stretch, with the weight still pulling on the muscle`;
    return `${where}, staying tight, then carry on. Lower under control. If the pause slips only on the last rep or two, finish the set; if it slips earlier, stop and take about 10% off the next set.`;
  }
  if (coreOnly(it) || speed === "slow") {
    return "No pause. Move slowly, about two seconds each way, keeping your back still. If you can't stay that slow or your back starts to arch, stop the set.";
  }
  if (speed === "fast") {
    return "No pause. Lower under control, then drive up as fast as you can; a heavy weight may still move slowly, and that is fine. Keep going while your form holds, and stop the set the moment a rep breaks form.";
  }
  return "No pause. Lower over about two seconds, then lift smoothly. If you can't control the lowering any more, stop the set: you have reached today's effort target.";
}
