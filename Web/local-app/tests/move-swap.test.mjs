// move-swap.test.mjs — every move inside a programmed EMOM, AMRAP, Tabata or chipper can be swapped, keeping its reps.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as MS from "../move-swap.mjs";
import * as PG from "../program-generator.mjs";
import * as SP from "../smart-planner.mjs";

const LIB = JSON.parse(readFileSync(new URL("../exercise_library.json", import.meta.url))).exercises;
const known = new Set([...LIB.map(x => x.name), ...SP.CATALOG.map(x => x.name), ...PG.METCON_MOVES, ...PG.metconMovesFor(["kettlebell", "pullupBar"])]);
const flagsOf = n => PG.injuryFlags(n);

test("every swap choice is a real library or catalog name", () => {
  for (const n of Object.values(MS.FAMILIES).flat()) assert.ok(known.has(n), n);
});

test("Daniel's swap: 12 sit-ups in an EMOM become 12 hanging leg raises", () => {
  const it = PG.metconItem("emom", { minutes: 10, seed: 4, moves: PG.metconMovesFor(["pullupBar"]) });
  const mi = it.movements.findIndex(m => m.name === "Sit-Up");
  assert.ok(mi >= 0, "the EMOM has sit-ups");
  assert.equal(it.movements[mi].reps, 12);
  const opts = MS.moveOptions("Sit-Up", { gear: ["pullupBar", "bodyweight"], exclude: it.movements.map(m => m.name), library: LIB });
  assert.equal(opts[0], "Hanging Leg Raise", "the same job, listed first");
  const ex = { ...it, sets: [{ reps: 20, completed: true }, { reps: 20, completed: false }] };
  const out = MS.swapMove(ex, mi, "Hanging Leg Raise");
  assert.equal(out.movements[mi].name, "Hanging Leg Raise");
  assert.equal(out.movements[mi].reps, 12, "the reps stay");
  assert.match(out.name, /^EMOM 10: .*Hanging Leg Raise 12/);
  assert.doesNotMatch(out.name, /Sit-Up/);
  assert.deepEqual(out.sets, ex.sets, "rounds and logged reps are untouched");
  assert.deepEqual(out.swappedMoves, [{ from: "Sit-Up", to: "Hanging Leg Raise", index: mi }]);
  assert.equal(ex.movements[mi].name, "Sit-Up", "the original block is not changed in place");
});

test("every move of every programmed circuit protocol has swap choices", () => {
  const gear = ["kettlebell", "pullupBar", "bodyweight"];
  for (const protocol of ["emom", "amrap", "tabata", "chipper"]) for (let seed = 0; seed < 8; seed++) {
    const it = PG.metconItem(protocol, { minutes: 20, seed, moves: PG.metconMovesFor(gear) });
    if (!it) continue;
    for (const [mi, m] of it.movements.entries()) {
      const opts = MS.moveOptions(m.name, { gear, exclude: it.movements.map(x => x.name), library: LIB, flagsOf });
      assert.ok(opts.length >= 3, `${protocol} ${m.name}`);
      assert.ok(!opts.includes(m.name) && !opts.some(o => it.movements.some(x => x.name === o)), "no move already in the block");
      const out = MS.swapMove(it, mi, opts[0]);
      assert.equal(out.movements.length, it.movements.length);
      assert.equal(out.movements[mi].reps, m.reps);
      if (protocol === "tabata") assert.equal(out.name, `Tabata: ${opts[0]}`);
    }
  }
});

test("choices respect gear and injuries", () => {
  const noBar = MS.moveOptions("Sit-Up", { gear: ["bodyweight"], library: LIB });
  assert.ok(!noBar.includes("Hanging Leg Raise"), "no pull-up bar, no hanging moves");
  assert.ok(noBar.length >= 5);
  const unknownGear = MS.moveOptions("Sit-Up", { gear: null, library: LIB });
  assert.ok(unknownGear.includes("Hanging Leg Raise"), "gear unknown: nothing is hidden");
  const elbow = MS.moveOptions("Pushups", { gear: null, injuries: ["Elbow"], flagsOf, library: LIB });
  for (const n of elbow) assert.ok(!flagsOf(n).includes("Elbow"), n);
});

test("a move the table does not know falls back to its library muscle", () => {
  assert.deepEqual(MS.familiesOf("Crunches", LIB), ["core"]);
  assert.deepEqual(MS.familiesOf("Hanging Leg Raise", LIB), ["core"]);
  const opts = MS.moveOptions("Janda Sit-Up", { library: LIB });
  assert.equal(opts[0], "Hanging Leg Raise");
});

test("search finds any library exercise by words in its name", () => {
  assert.deepEqual(MS.searchNames("", LIB), []);
  assert.ok(MS.searchNames("hanging leg", LIB).includes("Hanging Leg Raise"));
  assert.ok(MS.searchNames("leg raise", LIB, { exclude: ["Hanging Leg Raise"] }).every(n => n !== "Hanging Leg Raise"));
  assert.ok(MS.searchNames("raise", LIB, { limit: 5 }).length <= 5);
});

test("a hand-written circuit name without a protocol prefix still follows the swap", () => {
  const ex = { name: "Core circuit: Sit-Up and Superman", protocol: "emom", movements: [{ name: "Sit-Up", reps: 12 }, { name: "Superman", reps: 10 }] };
  assert.equal(MS.swapMove(ex, 0, "Hanging Leg Raise").name, "Core circuit: Hanging Leg Raise and Superman");
  assert.equal(MS.swapMove(ex, 5, "Crunches"), ex, "a bad index changes nothing");
  assert.equal(MS.swapMove(ex, 0, "Sit-Up"), ex, "the same move changes nothing");
});

test("the workout screen offers the swap on circuit blocks and Find Substitute on every other exercise", () => {
  const src = readFileSync(new URL("../views-train.mjs", import.meta.url), "utf8");
  assert.match(src, /data-act="swapMove"/);
  assert.match(src, /swapMovePick/);
  assert.match(src, /swapBtn = !rehab \? `<button type="button" class="btn sm" data-act="swapActive" data-ei="\$\{ei\}"/, "dedicated Swap button on non-rehab exercises including warm-ups");
  assert.doesNotMatch(src, /anySearch|swapAnyPick|Search all exercises/, "Find Substitute is a straight list, with no search of every exercise (Daniel, 2026-12-24)");
});
