// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
// The exercise demos are the app's own drawings: a figure rig posed in keyframes and animated in SVG. These tests keep
// every pose physically sensible (bones keep their length, limbs reach their targets, nothing leaves the frame), keep the
// drawings on the Forge theme tokens with no emoji or stock art, and check that the common programmed movements map to one.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as D from "../exercise-demos.mjs";

const web = new URL("../", import.meta.url);
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

test("the most common programmed movements each have a demo", () => {
  const cases = {
    "Goblet Squats": "gobletSquat", "Back Squats": "backSquat", "Front Squats": "frontSquat", "Bodyweight Squats": "airSquat",
    "Pistol Squats": "pistol", "Wall Sits": "wallSit", "Box Squats": "boxSquat", "Deep Squat Hold": "deepSquat",
    "Deadlifts": "deadlift", "Trap Bar Deadlifts": "deadlift", "Romanian Deadlifts": "rdl", "Single-Leg Hip Hinges": "rdl",
    "Kettlebell Swings": "kbSwing", "Barbell Hip Thrusts": "hipThrust", "Glute Bridges": "gluteBridge",
    "Walking Lunges": "lunge", "Split Squats": "lunge", "Bulgarian Split Squats": "bulgarian",
    "Barbell Bench Press": "benchPress", "Dumbbell Bench Press": "dbPress", "Neutral-Grip Dumbbell Press": "dbPress",
    "Push-ups": "pushUp", "Warm-up: Scapular Push-ups (10)": "scapPushUp", "Pike Push-ups": "pike",
    "Overhead Press": "ohp", "Dumbbell Shoulder Press": "dbOhp", "Landmine Press": "landmine",
    "Barbell Rows": "bbRow", "One-Arm Dumbbell Rows": "row", "Seated Cable Rows": "cableRow", "Doorframe Rows": "invertedRow",
    "Pull-ups": "pullUp", "Chin-ups": "pullUp", "Lat Pulldowns": "pulldown", "Dumbbell Curls": "curl", "Cable Pushdowns": "pushdown",
    "Skull Crushers": "skullCrusher", "Lateral Raises": "lateralRaise", "Face Pulls": "facePull", "Rear Delt Flyes": "rearFly",
    "Dumbbell Calf Raises": "calfRaise", "Leg Press": "legPress", "Leg Extensions": "legExtension", "Leg Curls": "legCurl",
    "Sliding Leg Curls": "slidingCurl", "Nordic Curls": "nordic", "Weighted Dips": "dip",
    "Plank": "plank", "Side Plank": "sidePlank", "Dead Bug": "deadBug", "Bird Dog": "birdDog", "Pallof Press": "pallof",
    "Hanging Knee Raises": "hangingKneeRaise", "Ab Wheel Rollouts": "rollout", "Suitcase Carry": "carry",
    "Cat-Cow": "catCow", "Child's Pose": "childPose", "Hip Flexor Stretch": "halfKneel", "Couch Stretch": "halfKneel",
    "World's Greatest Stretch": "worldsGreatest", "Thoracic Rotations": "tSpine", "Thread the Needle": "threadNeedle",
    "90/90 Hip Switches": "hip9090", "Hamstring Floss": "hamstringFloss", "Shoulder CARs": "armCircle",
    "Warm-up: Leg Swings (10 each leg)": "legSwing", "Warm-up: Wall Slides (10)": "wallSlide", "Single-Leg Balance": "balance",
    "Warm-up: Knee-to-Wall Ankle Rocks (10 each side)": "ankleRock", "Back Extensions": "backExtension",
  };
  for (const [name, id] of Object.entries(cases)) assert.equal(D.demoIdFor(name), id, name);
});

test("cardio picks the demo from the machine in brackets, and warm-up sets show the lift they lead into", () => {
  assert.equal(D.demoIdFor("Zone 2 Cardio (Brisk walk)"), "walk");
  assert.equal(D.demoIdFor("Zone 2 Cardio (Bike)"), "bike");
  assert.equal(D.demoIdFor("Warm-up: Easy Cardio (Rower)"), "rower");
  assert.equal(D.demoIdFor("Warm-up: Easy Cardio (Jog)"), "run");
  assert.equal(D.demoIdFor("Uphill Walk Intervals: 1 min brisk / 2 min easy"), "walk");
  assert.equal(D.demoIdFor("Warm-up: Ramp-up Sets for Back Squats (2-3 lighter sets building to your working weight)"), "backSquat");
  assert.equal(D.demoIdFor("Warm-up: Practice Set of Push-ups (1 easy set at half your reps)"), "pushUp");
  assert.equal(D.demoIdFor("Tabata: Mountain Climbers"), "mountainClimber");
  // A circuit of several moves has no single demo; each move's own "?" still has one.
  assert.equal(D.demoIdFor("AMRAP 8: Pushups 8, Bodyweight Squats 12, Mountain Climbers 20"), null);
  assert.equal(D.demoIdFor("Turkish Get-up"), null);
  assert.equal(D.demoIdFor(""), null);
  assert.equal(D.demoBlock("Turkish Get-up"), "");
});

test("every rule points at a demo that exists", () => {
  for (const [, id] of D.DEMO_RULES) assert.ok(D.DEMOS[id], id);
});

test("every pose is reachable, keeps its bone lengths and stays inside the frame", () => {
  const [x0, y0, w, h] = D.VIEWBOX.split(" ").map(Number);
  for (const [id, demo] of Object.entries(D.DEMOS)) {
    assert.ok(demo.label && demo.frames.length >= 1, id);
    demo.frames.forEach((f, i) => {
      const P = D.solvePose(f);
      for (const [limb, miss] of Object.entries(P.miss)) assert.ok(miss <= 0.75, `${id} frame ${i}: ${limb} misses its target by ${miss.toFixed(1)}`);
      assert.ok(Math.abs(dist(P.hipN, P.kN) - D.BONES.thigh) < 0.01 && Math.abs(dist(P.kN, P.aN) - D.BONES.shin) < 0.6, `${id} frame ${i}: leg length`);
      assert.ok(Math.abs(dist(P.shN, P.eN) - D.BONES.upper) < 0.01 && Math.abs(dist(P.eN, P.hN) - D.BONES.fore) < 0.6, `${id} frame ${i}: arm length`);
      for (const k of ["hip", "sh", "kN", "kF", "aN", "aF", "eN", "eF", "hN", "hF", "toeN", "toeF"]) {
        const [x, y] = P[k];
        assert.ok(x >= x0 - 1 && x <= x0 + w + 1 && y >= y0 - 1 && y <= y0 + h + 1, `${id} frame ${i}: ${k} at ${x.toFixed(1)},${y.toFixed(1)} is outside the frame`);
      }
      const head = P.headC;
      assert.ok(head[1] - D.BONES.head >= y0 - 1, `${id} frame ${i}: head is cut off`);
      if (demo.floor !== false) assert.ok(head[1] + D.BONES.head <= D.FLOOR + 3, `${id} frame ${i}: head is below the floor`);
    });
  }
});

test("hamstring floss keeps the leg up: only the ankle pumps and the chin nods", () => {
  const f = D.DEMOS.hamstringFloss.frames.map(D.solvePose);
  assert.equal(f.length, 2);
  assert.ok(dist(f[0].aN, f[1].aN) < 5, "the raised foot stays up between frames");
  assert.ok(Math.abs(f[0].hip[1] - f[1].hip[1]) < 3, "the hips stay down");
  assert.ok(Math.abs(f[0].toeN[0] - f[1].toeN[0]) > 3 || Math.abs(f[0].toeN[1] - f[1].toeN[1]) > 3, "the toes move (point to flex)");
});

test("demos draw with theme colours only, carry no emoji, and loop smoothly", () => {
  for (const id of Object.keys(D.DEMOS)) {
    const svg = D.demoSvg(id);
    assert.match(svg, /^<svg class="ex-demo-svg" viewBox="[^"]+" role="img" aria-label="[^"]+ demo"/, id);
    assert.doesNotMatch(svg, /#[0-9a-f]{3,8}\b|rgb\(/i, `${id} uses a hard-coded colour`);
    assert.doesNotMatch(svg, /\p{Extended_Pictographic}/u, `${id} has an emoji`);
    assert.doesNotMatch(svg, /<image|href=/, `${id} pulls in an outside image`);
    assert.match(svg, /var\(--accent\)/, `${id} highlights no working body part`);
    if (D.DEMOS[id].frames.length > 1) {
      assert.match(svg, /<animate[^>]+repeatCount="indefinite"/, `${id} does not move`);
      for (const m of svg.matchAll(/values="([^"]+)" keyTimes="([^"]+)"/g)) assert.equal(m[1].split(";").length, m[2].split(";").length, id);
    }
    const still = D.demoSvg(id, { frame: 0 });
    assert.doesNotMatch(still, /<animate/, `${id} still frame moves`);
  }
});

test("with reduced motion the sheet shows start and finish frames side by side instead of a loop", () => {
  const moving = D.demoBlock("Goblet Squats");
  assert.match(moving, /class="ex-demo" data-demo="gobletSquat"/);
  assert.match(moving, /<animate/);
  const still = D.demoBlock("Goblet Squats", { reduced: true });
  assert.equal((still.match(/<svg /g) || []).length, 2);
  assert.doesNotMatch(still, /<animate/);
  assert.match(still, /Start/);
  assert.match(still, /Finish/);
  // An out-and-back loop repeats a middle pose, so the demo marks its extreme: the sliding curl shows the curled
  // finish, not the mid slide.
  const curl = D.demoBlock("Sliding Leg Curls", { reduced: true });
  assert.equal((curl.match(/<svg /g) || []).length, 2);
  assert.doesNotMatch(curl, /<animate/);
  assert.match(curl, /Start/);
  assert.match(curl, /Finish/);
});

test("the sliding leg curl rides the knee high through the whole loop", () => {
  // Daniel, 2026-12-19: the animation was borked — the heel travels 28 units along the floor while the hips rise, so a
  // straight two-frame blend buckled the knee (it sagged 5+ units below where the bones say it must be) instead of
  // sliding. The loop runs out and back through an IK-solved mid pose, so the drawn knee stays near its IK truth.
  const demo = D.DEMOS.slidingCurl;
  assert.deepEqual(D.loopOf(demo).order, [0, 1, 2, 3, 0], "the loop runs out and back through the mid pose");
  assert.equal(demo.finish, 2, "reduced-motion stills show the curled extreme");
  const poses = demo.frames.map(D.solvePose), loop = D.loopOf(demo).order, dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  for (let s = 0; s < loop.length - 1; s++) {
    const F = demo.frames[loop[s]], G = demo.frames[loop[s + 1]], P = poses[loop[s]], Q = poses[loop[s + 1]];
    for (const t of [0.25, 0.5, 0.75]) {
      const hip = [F.hip[0] + (G.hip[0] - F.hip[0]) * t, F.hip[1] + (G.hip[1] - F.hip[1]) * t];
      const foot = [F.foot[0] + (G.foot[0] - F.foot[0]) * t, F.foot[1] + (G.foot[1] - F.foot[1]) * t];
      const drawn = [P.kN[0] + (Q.kN[0] - P.kN[0]) * t, P.kN[1] + (Q.kN[1] - P.kN[1]) * t];
      const truth = D.ik(hip, foot, D.BONES.thigh, D.BONES.shin, "up").joint;
      assert.ok(dist(drawn, truth) < 3, `loop ${loop[s]}->${loop[s + 1]} at ${t}: the knee sags ${dist(drawn, truth).toFixed(1)} (half a head-width is the limit)`);
    }
  }
});

test("the How To sheet shows the demo, and the module ships with the app and works offline", () => {
  const train = readFileSync(new URL("views-train.mjs", web), "utf8");
  assert.match(train, /ED\.demoBlock\(/);
  assert.match(train, /prefers-reduced-motion/);
  const build = readFileSync(new URL("../../scripts/build-web.mjs", web), "utf8");
  assert.match(build, /"exercise-demos\.mjs"/);
  assert.match(readFileSync(new URL("sw.js", web), "utf8"), /'exercise-demos\.mjs'/);
  assert.match(readFileSync(new URL("exercise-demos.mjs", web), "utf8"), /All rights reserved/);
});
