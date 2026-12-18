// strongman.mjs — strongman events for the program (7.63.0).
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. Support: help@batesai.org · https://batesai.org
//
// Daniel, 2026-12-18: "Let's make sure we have strong man goals and training modalities in there too".
//
// Each event names the real implement first and then the substitutes, best first. The first option whose gear the player
// has (Equipment tab, or the equipment preset) is the one programmed, so a home gym with a barbell still trains the yoke
// pattern as a Zercher carry and the stones as Zercher squats. An event whose joints are flagged as injured is skipped,
// and so is one with no option the gear allows. Carries and the sled are timed (the app logs time, not distance).

/** @typedef {{ any: string[], name: string, sets: number, reps: string, minutes: number }} EventOption */
/** @type {Record<string, { id: string, label: string, flags: string[], options: EventOption[] }>} */
export const EVENTS = {
  yoke: { id: "yoke", label: "Yoke", flags: ["Low back", "Knee"], options: [
    { any: ["yoke"], name: "Yoke Walk", sets: 4, reps: "30s", minutes: 10 },
    { any: ["barbell"], name: "Zercher Carry", sets: 4, reps: "30s", minutes: 10 },
    { any: ["sandbag"], name: "Sandbag Bear Hug Carry", sets: 4, reps: "30s", minutes: 10 },
    { any: ["farmersHandles", "dumbbell", "kettlebell"], name: "Farmer's Walk", sets: 4, reps: "30s", minutes: 10 },
  ] },
  farmers: { id: "farmers", label: "Farmer's walk", flags: ["Low back"], options: [
    { any: ["farmersHandles", "dumbbell", "kettlebell"], name: "Farmer's Walk", sets: 4, reps: "30s", minutes: 10 },
    { any: ["sandbag"], name: "Sandbag Bear Hug Carry", sets: 4, reps: "30s", minutes: 10 },
  ] },
  log: { id: "log", label: "Log press", flags: ["Shoulder", "Elbow", "Low back"], options: [
    { any: ["log"], name: "Log Lift", sets: 5, reps: "3", minutes: 12 },
    { any: ["axle"], name: "Axle Clean and Press", sets: 5, reps: "3", minutes: 12 },
    { any: ["barbell"], name: "Push Press", sets: 5, reps: "3", minutes: 12 },
    { any: ["kettlebell"], name: "Double Kettlebell Push Press", sets: 5, reps: "5", minutes: 10 },
    { any: ["dumbbell"], name: "Dumbbell Push Press", sets: 5, reps: "5", minutes: 10 },
  ] },
  stones: { id: "stones", label: "Atlas stones", flags: ["Low back", "Knee", "Elbow"], options: [
    { any: ["atlasStone"], name: "Atlas Stones", sets: 5, reps: "2", minutes: 12 },
    { any: ["sandbag"], name: "Sandbag Load", sets: 5, reps: "3", minutes: 10 },
    { any: ["keg"], name: "Keg Load", sets: 5, reps: "3", minutes: 10 },
    { any: ["barbell"], name: "Zercher Squats", sets: 4, reps: "5", minutes: 10 },
  ] },
  sled: { id: "sled", label: "Sled push and drag", flags: ["Knee"], options: [
    { any: ["sled"], name: "Sled Push", sets: 5, reps: "30s", minutes: 10 },
    { any: ["sandbag"], name: "Sandbag Drag", sets: 5, reps: "30s", minutes: 10 },
  ] },
};
export const EVENT_IDS = Object.keys(EVENTS);
/** Every name an event can be programmed as (guides and tests check each one). */
export const EVENT_NAMES = [...new Set(Object.values(EVENTS).flatMap(e => e.options.map(o => o.name)))];
/** A strongman goal or style with no list of its own practises these, in this order. */
export const DEFAULT_EVENTS = ["yoke", "log", "farmers", "stones", "sled"];

/** The option a player can train for one event, or null (injury, or no gear for any option). */
export function eventOption(id, gear = [], injuries = []) {
  const e = EVENTS[id];
  if (!e || e.flags.some(f => injuries.includes(f))) return null;
  return e.options.find(o => o.any.some(g => gear.includes(g))) || null;
}
/** True when the programmed name is a substitute, not the real implement. */
export const isSubstitute = (id, name) => EVENTS[id]?.options[0].name !== name;

/**
 * The k-th event block of the week: walks the event list from k, skipping events the gear or injuries rule out, so two
 * event days in a week train two different events (`used`: names already programmed this week). Returns a power item's fields, or null when nothing fits.
 */
export function eventFor(events, k, gear = [], injuries = [], used = new Set()) {
  const list = (events && events.length ? events : DEFAULT_EVENTS).filter(id => EVENTS[id]);
  for (let step = 0; step < list.length; step++) {
    const id = list[(k + step) % list.length], o = eventOption(id, gear, injuries);
    if (o && !used.has(o.name)) return { event: id, name: o.name, sets: o.sets, reps: o.reps, minutes: o.minutes, substitute: isSubstitute(id, o.name) };
  }
  return null;
}
/** Events in the list that no option fits (for "Where this program falls short"). */
export function blockedEvents(events, gear = [], injuries = []) {
  return (events && events.length ? events : DEFAULT_EVENTS).filter(id => EVENTS[id] && !eventOption(id, gear, injuries));
}
/** Logged names that count as strongman event work (Goals page: event sessions per week). */
export const isEventName = name => EVENT_NAMES.some(n => String(name || "").toLowerCase().startsWith(n.toLowerCase()));
