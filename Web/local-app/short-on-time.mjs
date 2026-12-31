// short-on-time.mjs — "Short on Time": one day's workout cut down to its essentials, for today only.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
//
// Pure logic, no screens. Daniel (2026-12-24): "on the workout screen i would like the user to be able to press a short on time
// button before they start their workout. it should reprogram just that days workout to be just the essentials and use time
// saving tactics." The player picks how many minutes they have; `shortenDay` rebuilds that one day of the generated program and
// nothing else changes. The pick is kept for today and this day only (`pickFor`), and Undo puts the full day back.
//
// What a short day keeps, in this order (Docs/SHORT_ON_TIME.md):
//  1. The day's main lifts (`essential`), always. They start at two sets and win back sets first as time allows.
//  2. The ramp-up sets of every compound lift that stays and has them in the plan. A heavy lift is never started cold; the line
//     is timed at 2 minutes (ramp.mjs still works the sets out from the day's first working weight).
//  3. Other lifts in the plan's own order, while the day still fits, paired with `SP.pairUp` (a push with a pull, a big lift with
//     a small move), so two lifts share one rest. A lift on its own gets a shorter rest (`shortRest`).
//  4. A shorter warm-up: two drills (one at 20 minutes or less); the easy-cardio warm-up only from age 55 (2 minutes).
//  5. Power moves and conditioning finishers only when they fit whole. At most one cooldown stretch, when there is room.
// A day without lifts (cardio, intervals, a metcon, a walk, mobility) keeps its main piece and shortens it to fit.
import * as SP from "./smart-planner.mjs";
import { itemLine } from "./program-generator.mjs";

/** The minutes a player can pick. Only the ones that save real time are offered (`choicesFor`). */
export const CHOICES = [15, 20, 30, 45];
/** A pick has to save at least this many minutes to be offered. */
export const MIN_SAVE = 8;
/** A lift done on its own with today's shorter rests: each set costs this share of its usual time. */
export const SOLO_FACTOR = 0.8;
/** Minutes for the ramp-up sets of a lift, the easy-cardio warm-up (55 and over), and the build-up before cardio. */
export const RAMP_MIN = 2, PULSE_MIN = 2, BUILD_MIN = 3;

const RAMP = /^\s*warm-?up\s*:\s*ramp-?up sets?\s+for\s+(.+?)\s*(\(.*)?$/i;
const PULSE = /^\s*warm-?up\s*:\s*(easy cardio|gentle pulse raise|easy build)/i;
const PRACTICE = /^\s*warm-?up\s*:\s*practice set/i;
const norm = s => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const WORK = new Set(["cardio", "walk", "intervals", "metcon"]);
const STRETCH = new Set(["mobility", "stability", "balance", "accessory"]);

/** The date key a pick is kept under: today only. */
export const dayKey = (ms = Date.now()) => new Date(ms).toDateString();

/**
 * One block for the day: the items of several days merged. The first day keeps everything (its warm-up opens
 * the block); later days bring only work, never a second warm-up. Shortening then runs once over the whole block.
 */
export function mergedItems(days) {
  const lists = (days || []).map(d => d?.items || []);
  const out = (lists[0] || []).map(clone);
  for (const items of lists.slice(1)) for (const it of items) if (it?.kind !== "warmup") out.push(clone(it));
  return out;
}

/** The minutes the player can pick for a day planned at `planned` minutes (smallest first); empty when none saves enough. */
export function choicesFor(planned) {
  const p = Number(planned) || 0;
  return CHOICES.filter(m => m <= p - MIN_SAVE);
}
/** The pick offered first: about half the planned time, never under 15 minutes. */
export function defaultChoice(planned) {
  const list = choicesFor(planned); if (!list.length) return null;
  const half = (Number(planned) || 0) * 0.55;
  return [...list].reverse().find(m => m <= half) ?? list[0];
}

/** Today's pick for this schedule entry (minutes), or null. A pick from another day, or for another day of the plan, is ignored. */
export function pickFor(t, w, now = Date.now()) {
  const s = t?.shortOnTime;
  if (!s || !w || s.date !== dayKey(now) || !(s.minutes > 0)) return null;
  if (Number.isInteger(w.dayIndex) || Number.isInteger(s.dayIndex)) return s.dayIndex === w.dayIndex ? s.minutes : null;
  return s.workoutType === w.workoutType ? s.minutes : null;
}
/** Keeps the pick for today and this day of the plan. One pick at a time: picking for another day replaces it. */
export function setPick(t, w, minutes, now = Date.now()) {
  t.shortOnTime = { date: dayKey(now), dayIndex: Number.isInteger(w?.dayIndex) ? w.dayIndex : null, workoutType: w?.workoutType || null, minutes: Number(minutes), at: now };
  return t.shortOnTime;
}
/** Undo: the full day comes back. */
export function clearPick(t) { if (t) delete t.shortOnTime; }

/** The rest between sets of a lift done on its own today, in seconds (the usual rests are 180, 120, 75 and 45). */
export function shortRest(it) {
  if (it.protocol === "myo" || it.protocol === "restpause") return 20;
  if (it.superset) return 60;
  if (it.pattern === "core" || it.pattern === "carry") return 30;
  const compound = SP.isCompound(it.pattern), lo = parseInt(String(it.reps).split("-")[0], 10);
  if (compound && (it.heavyLoad || lo <= 5)) return 120;
  return compound ? 90 : 60;
}

const liftTime = it => (it.superset ? SP.duration(it) : it.sets * it.perSet * SOLO_FACTOR + 1);
const pieceTime = it => (it.kind === "lift" ? liftTime(it) : it.kind === "outside" ? 0 : Number(it.minutes) || 0);
const total = xs => xs.reduce((a, it) => a + pieceTime(it), 0);
const clone = it => ({ ...it, muscles: { ...(it.muscles || {}) } });
const rampFor = (ramps, lift) => ramps.find(r => { const n = norm(RAMP.exec(r.name)?.[1]); return n && [lift.name, lift.baseName].some(x => { const m = norm(x); return m && (m === n || m.includes(n) || n.includes(m)); }); });

/** Shortens a cardio, interval or metcon piece to `minutes` (at least 5). Returns a new item. */
function shortenWork(it, minutes) {
  const m = Math.max(5, Math.floor(minutes));
  if ((Number(it.minutes) || 0) <= m) return it;
  const out = { ...it };
  if (it.kind === "metcon") {
    if (it.protocol === "emom") { out.rounds = out.sets = out.minutes = Math.max(5, m); }
    else if (it.protocol === "amrap") { out.minutes = m; out.seconds = m * 60; }
    else return it; // a Tabata is four minutes; a chipper is one pass: kept as written or left out
    out.name = itemLine(out);
    return out;
  }
  if (it.kind === "intervals") {
    const per = (Number(it.minutes) || 1) / Math.max(1, Number(it.sets) || 1);
    const sets = Math.max(2, Math.floor(m / per));
    out.sets = sets; out.minutes = Math.round(sets * per * 10) / 10;
    out.reps = String(it.reps || "").replace(/^\s*\d+\s*x/i, `${sets}x`);
    return out;
  }
  out.minutes = m;
  if (out.aerobic) out.aerobic = Math.round(it.aerobic * (m / it.minutes) * 10) / 10;
  return out;
}

/**
 * One day of the generated program (`PG.dayForWeek`) cut to fit `minutes`. Returns a new day with `items` and
 * `short: { minutes, before, after, lines, left, paired }`; the day passed in is not changed. When the day already fits, the
 * items come back as they were and `short.fits` is true.
 */
export function shortenDay(day, minutes, { age = null } = {}) {
  const items = (day?.items || []).map(clone);
  const before = Math.round(items.reduce((a, it) => a + (it.kind === "power" ? Number(it.minutes) || 0 : SP.duration(it)), 0));
  const budget = Math.max(10, Number(minutes) || 0);
  const info = { minutes: budget, before, after: before, lines: [], left: [], paired: 0 };
  if (!items.length || before <= budget) return { ...day, items, short: { ...info, fits: true } };

  const lifts = items.filter(it => it.kind === "lift");
  const ramps = items.filter(it => it.kind === "warmup" && RAMP.test(it.name || ""));
  const pulse = items.filter(it => it.kind === "warmup" && PULSE.test(it.name || ""));
  const practice = items.filter(it => it.kind === "warmup" && PRACTICE.test(it.name || ""));
  const drills = items.filter(it => it.kind === "warmup" && !ramps.includes(it) && !pulse.includes(it) && !practice.includes(it));
  const keep = new Set(), why = new Set();
  const older = Number(age) >= 55;

  if (lifts.length) {
    // Warm-up: shorter, never skipped. The ramp-ups follow the lifts that stay (below).
    for (const p of pulse) if (older) { p.minutes = Math.min(Number(p.minutes) || PULSE_MIN, PULSE_MIN); keep.add(p); }
    for (const p of practice) keep.add(p);
    for (const d of drills.slice(0, budget <= 20 ? 1 : 2)) keep.add(d);
    const warmTime = () => total(items.filter(it => it.kind === "warmup" && keep.has(it) && !ramps.includes(it)));
    const rampsOf = kept => kept.filter(l => SP.isCompound(l.pattern)).map(l => rampFor(ramps, l)).filter(Boolean);
    const timeOf = (kept, extra, trio) => { SP.pairUp(kept, trio); return warmTime() + new Set(rampsOf(kept)).size * RAMP_MIN + total(kept) + total(extra); };

    const want = new Map(lifts.map(l => [l, l.sets]));
    for (const l of lifts) l.sets = Math.min(2, l.sets);
    let kept = lifts.filter(l => l.essential);
    if (!kept.length) kept = lifts.slice(0, 1);
    const trio = timeOf([...kept], [], false) > budget + 1e-9;
    for (const l of lifts) {
      if (kept.includes(l)) continue;
      const trial = lifts.filter(x => x === l || kept.includes(x)); // always in the plan's own order
      if (timeOf(trial, [], trio) <= budget + 1e-9) kept = trial;
    }
    // The main lifts alone still run long: single sets from the last lift back, then the last lift goes (never the first).
    for (let i = kept.length - 1; timeOf(kept, [], trio) > budget && i >= 0; i--) if (kept[i].sets > 1) kept[i].sets--;
    while (timeOf(kept, [], true) > budget && kept.length > 1) kept.pop();
    SP.pairUp(kept, trio || timeOf(kept, [], false) > budget);
    // Power moves, then a finisher, then one stretch, each only when it fits whole.
    const extra = [];
    for (const kind of ["power", ...WORK]) for (const it of items.filter(x => x.kind === kind)) if (timeOf(kept, [...extra, it], trio) <= budget + 1e-9) extra.push(it);
    const stretch = items.find(it => it.kind === "mobility") || items.find(it => STRETCH.has(it.kind));
    if (stretch && timeOf(kept, [...extra, stretch], trio) <= budget + 1e-9) extra.push(stretch);
    // Spare minutes win sets back: the main lifts first, then everything, one round of a pair at a time, never past the plan.
    for (const mainOnly of [true, false]) {
      let grew = true;
      while (grew) {
        grew = false;
        for (const g of SP.pairGroups(kept)) {
          if ((mainOnly && !g.some(l => l.essential)) || !g.every(l => l.sets < want.get(l))) continue;
          for (const l of g) l.sets++;
          if (timeOf(kept, extra, trio) <= budget + 1e-9) grew = true; else for (const l of g) l.sets--;
        }
      }
    }
    SP.pairUp(kept, trio || timeOf(kept, extra, false) > budget);
    for (const l of kept) { keep.add(l); if (l.protocol !== "myo" && l.protocol !== "restpause") l.restSec = shortRest(l); }
    for (const r of rampsOf(kept)) { r.minutes = Math.min(Number(r.minutes) || RAMP_MIN, RAMP_MIN); keep.add(r); }
    for (const it of extra) keep.add(it);
    for (const it of items.filter(x => x.kind === "outside")) keep.add(it);
    info.paired = SP.pairGroups(kept).filter(g => g.length > 1).length;
    if (info.paired) why.add(`${info.paired === 1 ? "One pair" : `${info.paired} pairs`} of lifts done back to back, sharing one rest`);
    if (kept.some(l => !l.superset)) why.add("Shorter rests between sets");
    if (kept.some(l => l.sets < want.get(l))) why.add("Fewer sets on some lifts");
    // The output keeps the plan's order, with the lifts in their paired order where the first lift stood.
    const out = [];
    let placed = false;
    for (const it of items) {
      if (it.kind === "lift") { if (!placed) { out.push(...kept); placed = true; } continue; }
      if (keep.has(it)) out.push(it);
    }
    info.left = items.filter(it => !keep.has(it) && it.kind !== "warmup").map(it => it.name);
    info.after = Math.round(total(out));
    info.lines = [
      `Kept: ${kept.filter(l => l.essential).map(l => l.name).join(", ") || kept[0].name}${kept.some(l => l.essential) ? " (today's main work)" : ""}`,
      ...why,
      ramps.length ? "A shorter warm-up that keeps your ramp-up sets" : "A shorter warm-up",
    ];
    if (info.left.length) info.lines.push(`Left out today: ${info.left.join(", ")}`);
    return { ...day, items: out, short: info };
  }

  // No lifts: the day's main piece stays and is shortened to fit; a short build-up stays in front of cardio.
  const work = items.filter(it => WORK.has(it.kind) || it.kind === "power");
  const out = [];
  if (work.length) {
    const lead = pulse[0] || null;
    if (lead) { lead.minutes = Math.min(Number(lead.minutes) || BUILD_MIN, BUILD_MIN); out.push(lead); }
    let room = budget - total(out);
    const main = work.reduce((a, b) => ((Number(b.minutes) || 0) > (Number(a.minutes) || 0) ? b : a));
    const others = work.filter(it => it !== main);
    const mainShort = shortenWork(main, Math.max(5, room));
    room -= pieceTime(mainShort);
    const kept = new Map([[main, mainShort]]);
    for (const it of others) if (pieceTime(it) <= room + 1e-9) { kept.set(it, it); room -= pieceTime(it); }
    for (const it of items) if (kept.has(it)) out.push(kept.get(it));
    if (mainShort !== main) why.add(`${main.name} shortened to ${Math.round(pieceTime(mainShort))} minutes`);
  } else {
    // A mobility or recovery day: its drills in order while they fit, each at one set.
    let room = budget;
    for (const it of items) {
      const one = it.kind === "warmup" ? it : { ...it, reps: SP.oneSet(it.reps || ""), minutes: Math.min(Number(it.minutes) || 0, 2) };
      if (pieceTime(one) <= room + 1e-9) { out.push(one); room -= pieceTime(one); }
    }
    why.add("One set of each drill");
  }
  const outNames = new Set(out.map(it => it.name));
  info.left = items.filter(it => !outNames.has(it.name) && it.kind !== "warmup").map(it => it.name);
  info.after = Math.round(total(out));
  info.lines = [...why];
  if (info.left.length) info.lines.push(`Left out today: ${info.left.join(", ")}`);
  return { ...day, items: out, short: info };
}
