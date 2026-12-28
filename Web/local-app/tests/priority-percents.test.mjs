// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. https://batesai.org · help@batesai.org
// Percentage-based priority customization, continuous programming effects, live mid-mesocycle reprogramming, and custom SVG allocation bar.
import test from "node:test";
import assert from "node:assert/strict";
import * as PG from "../program-generator.mjs";
import * as PM from "../program-model.mjs";
import * as GL from "../goals.mjs";
import { hasEmoji } from "../icons.mjs";
import { allocationBar, prioritiesStep, progSheets } from "../views-programming.mjs";

const sumPct = p => Math.round(PG.PRIORITY_IDS.reduce((s, id) => s + (p[id] || 0), 0) * 10) / 10;
const base = { age: 30, sex: "male", trainingYears: 3, daysPerWeek: 4, sessionLength: 60, equipment: "Full Gym", injuries: [], sessionsPerDay: 2 };

test("normalizePercents and rebalancePercents always total exactly 100 and honor locked sliders", () => {
  const hyp90 = PG.normalizePercents({ muscle: 90, strength: 4, longevity: 2, mobility: 1, fatloss: 1, conditioning: 1, sport: 1 });
  assert.equal(hyp90.muscle, 90);
  assert.equal(sumPct(hyp90), 100);

  const rebal = PG.rebalancePercents(PG.DEFAULT_CUSTOM_PERCENTS, "muscle", 90);
  assert.equal(rebal.muscle, 90);
  assert.equal(sumPct(rebal), 100);
  assert.ok(rebal.strength > 0 && rebal.strength < 5);

  const locked = PG.rebalancePercents(hyp90, "muscle", 60, ["strength", "longevity"]);
  assert.equal(locked.strength, 4, "locked strength stays unchanged");
  assert.equal(locked.longevity, 2, "locked longevity stays unchanged");
  assert.equal(locked.muscle, 60);
  assert.equal(sumPct(locked), 100);

  const w = PG.priorityWeights(PG.PRIORITY_IDS, hyp90);
  assert.ok(Math.abs(w.muscle - 0.9) < 1e-6);
  assert.ok(Math.abs(Object.values(w).reduce((a, b) => a + b, 0) - 1) < 1e-9);
});

test("90% hypertrophy intelligently focuses programming compared with conditioning-heavy mix", () => {
  const hyp90Pct = { muscle: 90, strength: 4, longevity: 2, mobility: 1, fatloss: 1, conditioning: 1, sport: 1 };
  const condPct = { muscle: 10, strength: 5, longevity: 10, mobility: 5, fatloss: 10, conditioning: 55, sport: 5 };
  const hyp = PG.generateProgram({ ...base, priorityMode: "custom", priorityPercents: hyp90Pct });
  const cond = PG.generateProgram({ ...base, priorityMode: "custom", priorityPercents: condPct });

  const liftSets = p => Object.values(PG.weeklySets(p)).reduce((a, b) => a + b, 0);
  const cardioMin = p => p.days.reduce((n, d) => n + d.items.filter(i => ["cardio", "intervals", "metcon"].includes(i.kind)).reduce((m, i) => m + (i.minutes || 0), 0), 0);

  assert.equal(PG.extraQuotas(hyp.answers, hyp.weights).zone2, 0, "1% conditioning/fatloss/longevity schedules zero forced Zone 2 extras");
  assert.ok(PG.extraQuotas(cond.answers, cond.weights).zone2 >= 4, "55% conditioning schedules heavy Zone 2 extras");
  assert.equal(hyp.config.jointCare, false, "2% longevity does not restrict hypertrophy rotation with jointCare");
  assert.ok(liftSets(hyp) > liftSets(cond), `90% hypertrophy (${liftSets(hyp)} sets) lifts more than 55% conditioning (${liftSets(cond)} sets)`);
  assert.ok(cardioMin(cond) > cardioMin(hyp), `conditioning (${cardioMin(cond)}m) prescribes more cardio than 90% hypertrophy (${cardioMin(hyp)}m)`);
  assert.ok(hyp.targets.Chest.want > hyp.targets.Chest.lo, "dominant 90% muscle biases target sets above floor toward MAV");
  assert.ok(hyp.meso.rampEnd > cond.meso.rampEnd, "90% hypertrophy ramps volume steeper across the mesocycle");
});

test("mid-mesocycle reprogramMix updates percentages, preserves week, history, XP, and records diff", () => {
  const NOW = 1_800_000_000_000, DAY = 864e5;
  const t = { sessions: [{ id: "h1", date: new Date(NOW - 7 * DAY).toISOString(), exercises: [] }], pain: [], prefs: { log: [] } };
  const initial = { ...base, priorityMode: "custom", priorityPercents: { muscle: 25, strength: 25, longevity: 15, mobility: 10, fatloss: 10, conditioning: 10, sport: 5 } };
  const before = PM.buildFromAnswers(t, initial, NOW - 14 * DAY);
  t.cycleStartDay = PM.weekStart(NOW - 14 * DAY);
  assert.equal(PM.mesoPosition(t, NOW).week, 3);

  const hyp90Pct = { muscle: 90, strength: 4, longevity: 2, mobility: 1, fatloss: 1, conditioning: 1, sport: 1 };
  const after = PM.reprogramMix(t, hyp90Pct, { continueMeso: true, now: NOW });
  assert.equal(PM.mesoPosition(t, NOW).week, 3, "current mesocycle week is preserved");
  assert.equal(t.sessions.length, 1, "workout history is preserved");
  assert.equal(after.answers.priorityPercents.muscle, 90);
  assert.ok(t.prefs.log.some(x => x.kind === "mix"));

  const diff = PM.explainMixDiff(before, after);
  assert.ok(diff && Number.isFinite(diff.totalSetsAfter) && Number.isFinite(diff.cardioMinAfter));
  assert.ok(PM.explainProgram(after).some(([k, v]) => k === "Focus" && /90%/.test(v)));

  PM.reprogramMix(t, { muscle: 15, strength: 75, longevity: 3, mobility: 3, fatloss: 1, conditioning: 1, sport: 2 }, { continueMeso: false, now: NOW });
  assert.equal(PM.mesoPosition(t, NOW).week, 1, "restart option starts fresh at week 1");
});

test("switching between goal and custom preserves saved percentage mix", () => {
  const pct = { muscle: 90, strength: 4, longevity: 2, mobility: 1, fatloss: 1, conditioning: 1, sport: 1 };
  const custom = PG.normalizeAnswers({ priorityMode: "custom", priorityPercents: pct });
  const withGoal = GL.applyGoalToAnswers(custom, { id: "marathon", level: "intermediate" });
  assert.equal(withGoal.priorityMode, "goal");
  assert.equal(withGoal.priorityPercents, null);
  assert.equal(withGoal.customPriorityPercents.muscle, 90);
  const back = GL.setPriorityMode(withGoal, "custom");
  assert.equal(back.priorityPercents.muscle, 90);
});

test("allocationBar and reprogramMix sheet render custom SVG with zero emojis", () => {
  const pct = { muscle: 90, strength: 4, longevity: 2, mobility: 1, fatloss: 1, conditioning: 1, sport: 1 };
  const svg = allocationBar(pct);
  assert.match(svg, /<svg class="pct-bar-svg"/);
  assert.match(svg, /data-pct-seg="muscle"/);
  assert.ok(!hasEmoji(svg));
  const uiHtml = prioritiesStep({ priorityMode: "custom", priorityPercents: pct, priorities: PG.orderFromPercents(pct) });
  assert.match(uiHtml, /Total 100%/);
  assert.match(uiHtml, /Expert: custom sliders/);
  assert.match(uiHtml, /data-act="pfTier" data-k="muscle" data-v="primary"/);
  assert.ok(!hasEmoji(uiHtml));
  const expertHtml = prioritiesStep({ priorityMode: "custom", priorityUi: "sliders", priorityPercents: pct, priorities: PG.orderFromPercents(pct) });
  assert.match(expertHtml, /data-pct-slider="muscle"/);
  assert.match(expertHtml, /Simple tiers/);
  assert.ok(!hasEmoji(expertHtml));
  const sheetHtml = progSheets({ name: "reprogramMix", a: { priorityMode: "custom", priorityPercents: pct, priorities: PG.orderFromPercents(pct), ...base } });
  assert.match(sheetHtml, /Reprogram current mesocycle/);
  assert.match(sheetHtml, /Start fresh mesocycle/);
  assert.ok(!hasEmoji(sheetHtml));
});

test("removed goals (X) sit at 0% while the rest renormalize to 100", () => {
  assert.deepEqual(PG.offList({ pctOff: ["sport", "bogus"] }), ["sport"]);
  assert.deepEqual(PG.offList({ pctOff: PG.PRIORITY_IDS }), [], "wiping the board is refused");
  const base = PG.normalizePercents({ muscle: 40, strength: 30, longevity: 10, mobility: 10, fatloss: 4, conditioning: 4, sport: 2 });
  const cut = PG.zeroOff(base, ["sport", "conditioning"]);
  assert.equal(cut.sport, 0);
  assert.equal(cut.conditioning, 0);
  assert.equal(sumPct(cut), 100);
  assert.ok(cut.muscle > base.muscle, "the survivors absorb the removed share");
  const kept = PG.normalizeAnswers({ priorityMode: "custom", priorityPercents: { ...base, sport: 0 }, pctOff: ["sport", "conditioning"] });
  assert.deepEqual(kept.pctOff, ["sport", "conditioning"]);
  assert.equal(kept.priorityPercents.sport, 0);
  assert.equal(kept.priorityPercents.conditioning, 0);
  const w = PG.priorityWeights(PG.PRIORITY_IDS, kept.priorityPercents);
  assert.equal(w.sport, 0, "a removed goal gets no training volume");
});

test("the X deletes a goal from every custom-mix mode, with restore and a last-one guard", () => {
  const fresh = () => PG.normalizeAnswers({ priorityMode: "custom", priorityUi: "tiers" });
  const plain = prioritiesStep(fresh());
  assert.equal((plain.match(/data-act="pfPctOff"/g) || []).length, 7, "every goal has an X");
  assert.ok(!plain.includes("pfPctBack"), "nothing removed, nothing to bring back");
  const cut = fresh();
  cut.pctOff = ["sport", "conditioning"];
  const html = prioritiesStep(cut);
  assert.ok(!html.includes('data-act="pfPctOff" data-k="sport"'), "the removed goal keeps no X");
  assert.ok(!html.includes('data-tier-row="sport"'), "the removed goal leaves the tiers list");
  assert.ok(html.includes('data-act="pfPctBack" data-k="sport"'), "removed goals come back from the tray");
  assert.ok(html.includes('data-act="pfPctBack" data-k="conditioning"'), "every removed goal has a restore chip");
  const rankCut = fresh();
  rankCut.priorityUi = "rank";
  rankCut.pctOff = ["sport"];
  assert.ok(!prioritiesStep(rankCut).includes("data-k=\"sport\" data-d="), "rank skips removed goals");
  const expCut = fresh();
  expCut.priorityUi = "sliders";
  expCut.pctOff = ["mobility"];
  const expHtml = prioritiesStep(expCut);
  assert.ok(expHtml.includes("data-act=\"pfPctOff\" data-k=\"muscle\""), "expert sliders have an X on every kept goal");
  assert.ok(!expHtml.includes("data-pct-row=\"mobility\""), "the removed goal leaves the sliders list");
  assert.ok(expHtml.includes("data-act=\"pfPctBack\" data-k=\"mobility\""), "the tray restores it in expert mode too");
  const norm = PG.normalizeAnswers({ priorityMode: "custom", priorityPercents: { muscle: 50, strength: 30, longevity: 10, mobility: 0, fatloss: 4, conditioning: 4, sport: 2 }, pctOff: ["mobility"] });
  assert.ok(!norm.priorities.includes("mobility"), "a removed goal leaves the ranking entirely");
  assert.equal(PG.priorityWeights(norm.priorities, norm.priorityPercents).mobility, 0, "and gets no weight in the built program");
  const w = PG.priorityWeights(PG.PRIORITY_IDS, PG.zeroOff(PG.DEFAULT_CUSTOM_PERCENTS, ["sport", "conditioning"]));
  assert.equal(w.sport + w.conditioning, 0, "removed goals get no volume in the built program");
});

test("Focus Tiers map cleanly onto the continuous percentage engine and round-trip with Expert sliders", () => {
  const pct = PG.percentsFromTiers({ muscle: "primary", strength: "secondary", longevity: "maintain", mobility: "maintain", fatloss: "off", conditioning: "maintain", sport: "off" });
  assert.equal(sumPct(pct), 100);
  assert.equal(pct.fatloss, 0);
  assert.equal(pct.sport, 0);
  assert.ok(pct.muscle > pct.strength && pct.strength > pct.longevity);
  const back = PG.tiersFromPercents(pct);
  assert.equal(back.muscle, "primary");
  assert.equal(back.strength, "secondary");
  assert.equal(back.longevity, "maintain");
  assert.equal(back.fatloss, "off");
  assert.equal(back.sport, "off");
  assert.equal(sumPct(PG.percentsFromTiers({ muscle: "off", strength: "off", longevity: "off", mobility: "off", fatloss: "off", conditioning: "off", sport: "off" })), 100, "all Off falls back safely");
  assert.equal(PG.normalizeAnswers({ priorityUi: "sliders" }).priorityUi, "sliders");
  assert.equal(PG.normalizeAnswers({ priorityUi: "bogus" }).priorityUi, "tiers");
});
