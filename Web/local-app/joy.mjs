// joy.mjs — draws and plays the rewards that celebrate.mjs describes: the +XP bubble and sparkles on every set, the bouncing XP
// counter, and the confetti, fanfare and count-up when a workout is finished or a level is earned.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
//
// Rules this file keeps (Daniel: "Getting exp needs to be more joyous and celebratory but still a fast process"):
//  - Nothing waits on an effect and nothing can be tapped through: everything lives in one fixed layer (#joy) with
//    pointer-events: none, built from transforms and opacity only, and removed the moment it ends.
//  - Settings are honoured: "XP pop-ups and effects" gates the per-set pop, "Celebration sounds" gates every note, "Vibration"
//    gates every buzz. A phone set to "reduce motion" gets the old plain "+12 XP" text instead of anything flying.
//  - Screen readers get the same news in a polite live region (#joy-live), and the XP counter's text is always the real number.
import { stripEmoji } from "./icons.mjs";
import { ui, T, note, fmt, onAfterRender } from "./core.mjs";
import { playTones } from "./sound.mjs";
import * as C from "./celebrate.mjs";

const doc = () => globalThis.document;
const reducedMotion = () => !!globalThis.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
const canAnimate = () => !reducedMotion() && typeof doc()?.body?.animate === "function";
const soundOn = () => T().settings.joySound !== false;
const play = tones => { try { playTones(tones); } catch { /* no sound is better than no logging */ } };
/** Celebrations are decoration. If anything in one fails on some phone (audio, animation, a missing feature), swallow it, so
 *  ticking a set, saving it, finishing and the results screen never depend on it (they all run after or around these calls). */
const safely = fn => (...args) => { try { return fn(...args); } catch { /* never let a celebration break logging */ } };
// A phone only lets a page buzz after the person has tapped it once; before that the browser refuses and logs a warning, so we stay quiet.
const buzz = safely(pattern => { const n = globalThis.navigator; if (T().settings.vibration && pattern && n?.userActivation?.hasBeenActive !== false) n?.vibrate?.(pattern); });
let seed = 1;

function layer() {
  const d = doc(); let el = d.getElementById("joy");
  if (!el) {
    el = d.createElement("div"); el.id = "joy"; el.setAttribute("aria-hidden", "true"); d.body.appendChild(el);
    const live = d.createElement("div"); live.id = "joy-live"; live.className = "sr-only"; live.setAttribute("role", "status"); live.setAttribute("aria-live", "polite"); d.body.appendChild(live);
  }
  return el;
}
const say = text => { layer(); const el = doc().getElementById("joy-live"); if (el) el.textContent = stripEmoji(text); };
/** Add `el` to the layer, animate it, and remove it when it ends (with a back-up timer so nothing is ever left behind). */
function fly(el, frames, opts) {
  const L = layer(); if (L.childElementCount > 160) return; // a hammered ✓ box can never pile up the page
  L.appendChild(el);
  const gone = () => el.remove();
  try { el.animate(frames, { fill: "both", ...opts }).onfinish = gone; } catch { gone(); return; }
  setTimeout(gone, (opts.duration || 800) + (opts.delay || 0) + 250);
}
const colorOf = name => (name.startsWith("--") ? `var(${name})` : name);

/** Where a tapped ✓ box is on the screen (its centre), or the lower middle of the screen when it cannot be found. */
function originOf(el, ei, si) {
  let box = el?.getBoundingClientRect?.();
  if (!box && ei != null) box = doc().querySelector(`[data-act="toggleSet"][data-ei="${ei}"][data-si="${si}"], [data-change="setRpe"][data-ei="${ei}"][data-si="${si}"], [data-act="finishRir"][data-ei="${ei}"][data-si="${si}"], [data-act="finishRpe"][data-ei="${ei}"][data-si="${si}"]`)?.getBoundingClientRect();
  if (box && box.width) return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  return { x: globalThis.innerWidth / 2, y: globalThis.innerHeight * 0.62 };
}

/** The pop for one ticked set: bubble + sparkles + notes. `el` is the tapped ✓ box (or { dataset } when it came from elsewhere). */
export const cheerSet = safely(function cheerSet({ el, ei, si, gain, combo = 0, exerciseDone = false, counter = true }) {
  const s = T().settings;
  if (!s.xpPopups) return;
  const cheer = C.setCheer({ gain: Math.max(0, Number(gain) || 0), combo, exerciseDone }); // every finished set gets its pop and sound, XP or not
  say(`${cheer.label}${cheer.sub ? `, ${cheer.sub}` : ""}`);
  if (soundOn()) play(C.toneFor(cheer.cue, cheer.step));
  if (cheer.tier > 1) buzz(cheer.vibrate);
  if (counter && gain > 0 && ui.xpFrom == null) ui.xpFrom = Math.max(0, (T().active?.xp || 0) - gain); // the workout's XP counter counts up from here (the first tap of a quick run of taps wins)
  if (!canAnimate()) return note(`${stripEmoji(cheer.label)}${combo >= 2 ? ` · Combo x${combo}` : ""}`); // plain text, as before
  const { x, y } = originOf(el, ei, si), d = doc(), w = globalThis.innerWidth;
  // The bubble floats up and fades.
  const b = d.createElement("div"); b.className = `joy-xp joy-t${cheer.tier}`;
  const main = d.createElement("b"); main.textContent = stripEmoji(cheer.label); b.appendChild(main);
  if (cheer.sub) { const sm = d.createElement("small"); sm.textContent = stripEmoji(cheer.sub); b.appendChild(sm); }
  b.style.left = `${x}px`; b.style.top = `${Math.max(40, y - 14)}px`;
  const k = cheer.scale;
  fly(b, [{ transform: "translate(-50%, 0) scale(.4)", opacity: 0 }, { transform: `translate(-50%, -20px) scale(${1.18 * k})`, opacity: 1, offset: 0.22 },
    { transform: `translate(-50%, -44px) scale(${k})`, opacity: 1, offset: 0.7 }, { transform: `translate(-50%, -78px) scale(${0.94 * k})`, opacity: 0 }],
  { duration: cheer.ms, easing: "cubic-bezier(.2,.8,.3,1)" });
  // Keep the whole bubble on the screen: the ✓ box sits at the right edge, and "Exercise complete! · Combo x3" is wide. Measured once it is in the page, at its biggest size.
  const half = ((b.offsetWidth || 140) / 2) * k * 1.2 + 6;
  b.style.left = `${Math.max(half, Math.min(w - half, x))}px`;
  // The sparkles burst outwards from the box.
  for (const p of C.sparksPlan(cheer.sparks, { seed: seed++, tier: cheer.tier })) {
    const sp = d.createElement("i"); sp.className = p.star ? "joy-spark star" : "joy-spark";
    if (!p.star) sp.style.background = colorOf(p.color); // a star spark is shaped in CSS (.joy-spark.star), so no markup is built here
    sp.style.width = sp.style.height = `${p.size}px`; if (p.star) sp.style.fontSize = `${p.size}px`;
    sp.style.left = `${x}px`; sp.style.top = `${y}px`;
    fly(sp, [{ transform: "translate(-50%, -50%) scale(.3)", opacity: 1 }, { transform: `translate(calc(-50% + ${p.dx}px), calc(-50% + ${p.dy}px)) scale(1)`, opacity: 1, offset: 0.55 },
      { transform: `translate(calc(-50% + ${p.dx * 1.15}px), calc(-50% + ${p.dy * 1.15 + 10}px)) scale(.2)`, opacity: 0 }], { duration: p.ms, delay: p.delay, easing: "cubic-bezier(.15,.7,.3,1)" });
  }
});

/** Confetti raining down from the top of the screen. */
export const confetti = safely(function confetti(n = 44, palette = "party") {
  if (!canAnimate()) return;
  const d = doc(), L = layer();
  for (const p of C.confettiPlan(n, { seed: seed++, palette })) {
    const c = d.createElement("i"); c.className = "joy-conf"; c.style.left = `${p.x}%`; c.style.width = `${p.w}px`; c.style.height = `${p.h}px`; c.style.background = colorOf(p.color);
    const fall = globalThis.innerHeight + 40;
    fly(c, [{ transform: "translate3d(0,-20px,0) rotate(0deg)", opacity: 1 }, { transform: `translate3d(${p.drift}px,${fall * 0.7}px,0) rotate(${p.rot * 0.7}deg)`, opacity: 1, offset: 0.75 },
      { transform: `translate3d(${p.drift * 1.2}px,${fall}px,0) rotate(${p.rot}deg)`, opacity: 0 }], { duration: p.ms, delay: p.delay, easing: "cubic-bezier(.3,.6,.5,1)" });
  }
  void L;
});

/** Count a number up from `from` to `to` in the element's text (a few hundred milliseconds), ending on the true value. */
function countUp(el, from, to, { prefix = "", format = fmt } = {}) {
  if (!el) return;
  const total = to - from, ms = C.countMs(total), t0 = performance.now();
  const final = `${prefix}${format(to)}`;
  if (!canAnimate() || total <= 0) { el.textContent = final; return; }
  setTimeout(() => { if (el.isConnected) el.textContent = final; }, ms + 150); // however slow or paused the screen is, the true number ends up on it
  const step = now => {
    if (!el.isConnected) return;
    const v = from + C.countValue(total, now - t0, ms);
    el.textContent = `${prefix}${format(v)}`;
    if (now - t0 < ms) requestAnimationFrame(step); else el.textContent = final;
  };
  requestAnimationFrame(step);
}
/** The XP counter in the workout header: bounces and counts up after a set earns XP. */
function bumpXpCounter() {
  const from = ui.xpFrom; ui.xpFrom = null;
  const chip = doc().getElementById("xpChip"); if (from == null || !chip) return;
  const to = Number(chip.dataset.xp) || 0, num = chip.querySelector(".xpnum");
  countUp(num, Math.min(from, to), to);
  if (canAnimate()) chip.animate([{ transform: "scale(1)" }, { transform: "scale(1.28)", offset: 0.3 }, { transform: "scale(1)" }], { duration: 420, easing: "cubic-bezier(.2,1.4,.4,1)" });
}

/** Milestone sheets celebrate once, the first time they are on screen. */
function celebrateSheet() {
  const s = ui.sheet; if (!s || s.joyed) return;
  if (s.name === "summary") {
    s.joyed = true;
    const xp = Number(s.res?.xpGained) || 0;
    if (soundOn()) play(C.toneFor("fanfare"));
    buzz([60, 40, 60, 40, 160]); confetti(44);
    const el = doc().getElementById("sumXP"); countUp(el, 0, xp, { prefix: "+" });
    const recs = Math.max(s.res?.records?.length || 0, Number(s.res?.prs) || 0); // a claimed personal record gets its own gold shower and a bright run of notes after the fanfare
    if (recs) { if (soundOn()) play(C.toneFor("record")); confetti(28, "gold"); }
    say(`${s.stand?.status === "partly" ? "Session saved as partly done" : "Workout complete"}. ${xp} XP earned.${recs ? ` ${recs === 1 ? "A new personal record" : `${recs} new personal records`}.` : ""}`);
  } else if (s.name === "levelup" || s.name === "goalLevelUp" || s.name === "goalAchieved") {
    s.joyed = true;
    if (soundOn()) play(C.toneFor("level"));
    buzz([80, 50, 80, 50, 80, 50, 240]); confetti(64);
    say(s.name === "levelup" ? `Level up! You reached level ${s.level}.` : s.name === "goalAchieved" ? "Goal achieved! Pick what is next." : "Level up!");
  }
}
onAfterRender(safely(() => { safely(bumpXpCounter)(); safely(celebrateSheet)(); }));
