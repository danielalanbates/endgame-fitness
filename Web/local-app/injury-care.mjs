// injury-care.mjs — "Is your elbow better?" every four weeks for an injury the player ticked, and what each answer does.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
//
// An injury ticked under Build Your Program keeps every move that loads it out of the program until it is un-ticked, and nothing
// reminded anyone to un-tick it (Daniel, 2026-12-16: "How long are injuries going to stay out of the program?"). Now a card asks after
// four weeks; "It's better" un-ticks it and the moves come back, "Still hurts" asks again in four more weeks. Not medical advice.
// The dates live in `t.injurySince` / `t.injuryAsked` (program-model.mjs `trackInjuries`, this device only).
import * as PM from "./program-model.mjs";

export const CHECK_DAYS = 28;
const DAY = 86400000;

/** Injuries (areas the player ticked) that are due the question: four weeks since they were noted or last said "still hurts". */
export function dueAreas(t, now = Date.now()) {
  if (t.active || t.customProgram?.source !== "generated") return [];
  return (t.programming?.injuries || []).filter(area => {
    const since = t.injurySince?.[area];
    return !!since && now - Math.max(since, t.injuryAsked?.[area] || 0) >= CHECK_DAYS * DAY;
  });
}
/** Whole weeks since the injury was noted, for the card's wording. */
export const weeksSince = (t, area, now = Date.now()) => Math.max(1, Math.round((now - (t.injurySince?.[area] || now)) / (7 * DAY)));
/** "Still hurts": keep the injury in the program and ask again in four weeks. */
export function stillHurts(t, area, now = Date.now()) {
  if (!(t.programming?.injuries || []).includes(area)) return false;
  t.injuryAsked = { ...(t.injuryAsked || {}), [area]: now };
  return true;
}
/** "It's better": un-tick it and rebuild so the moves that load it can come back. */
export const itsBetter = (t, area, now = Date.now()) => PM.clearInjury(t, area, now);
