// exercise-demos.mjs — the app's own animated exercise demos, drawn in code (no photos, clips, stock art or icon packs).
// A demo is a figure rig (fixed bone lengths, two-joint IK for elbows and knees) posed in two or more keyframes and
// animated with SVG SMIL, so it scales, follows the Forge theme tokens and works offline. Docs/EXERCISE_DEMOS.md
// explains how to add a movement; `node scripts/demo-coverage.mjs` lists which exercises have one.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
import { guideKey, warmupTarget } from "./exercise-guides.mjs";

/** Bone lengths in viewBox units (the box is 120 wide; the floor is y = 92; standing height is about 85). */
export const BONES = Object.freeze({ torso: 27, neck: 3, head: 6, upper: 15, fore: 14, thigh: 22, shin: 21, foot: 8 });
export const FLOOR = 92;
export const VIEWBOX = "0 -8 120 104";
const SHOULDER_HALF = 7, HIP_HALF = 5; // front view only

const rad = d => (d * Math.PI) / 180;
/** Direction for an angle in degrees: 0 points up, 90 points right (the way the figure faces), 180 down. */
const dir = a => [Math.sin(rad(a)), -Math.cos(rad(a))];
const add = (p, v, k = 1) => [p[0] + v[0] * k, p[1] + v[1] * k];
const PREF = { front: [1, 0], back: [-1, 0], up: [0, -1], down: [0, 1], out: [-1, 0] };
const prefVec = (p, mirror = false) => { const v = Array.isArray(p) ? p : PREF[p] || PREF.back; return mirror ? [-v[0], v[1]] : v; };

/** Two-bone IK: root → joint (length a) → end (length b) reaching for target; the joint bends towards `pref`. */
export function ik(root, target, a, b, pref) {
  const dx = target[0] - root[0], dy = target[1] - root[1], d = Math.hypot(dx, dy);
  const ux = d ? dx / d : 0, uy = d ? dy / d : 1;
  const dd = Math.min(Math.max(d, Math.abs(a - b) + 0.01), a + b - 0.001);
  const A = Math.acos(Math.max(-1, Math.min(1, (a * a + dd * dd - b * b) / (2 * a * dd))));
  const base = Math.atan2(uy, ux);
  const [c1, c2] = [base + A, base - A].map(t => [root[0] + a * Math.cos(t), root[1] + a * Math.sin(t)]);
  const mid = [root[0] + (ux * dd) / 2, root[1] + (uy * dd) / 2], v = Array.isArray(pref) ? pref : prefVec(pref);
  const score = c => (c[0] - mid[0]) * v[0] + (c[1] - mid[1]) * v[1];
  return { joint: score(c1) >= score(c2) ? c1 : c2, end: [root[0] + ux * dd, root[1] + uy * dd], miss: Math.abs(d - dd) };
}

/**
 * Solves one pose. Fields: hip [x,y]; t torso angle; hd head tilt; sc torso stretch (shoulder blades); arch spine curve
 * (+ rounds the back); hand/hand2 and foot/foot2 targets; elbow/elbow2 and knee/knee2 bend preferences
 * ("front", "back", "up", "down", "out" or a vector); toe/toe2 foot angles; front: true for a front view.
 */
export function solvePose(p) {
  const t = p.t ?? 0, front = !!p.front, hd = p.hd ?? 0;
  const hip = p.hip, sh = add(hip, dir(t), BONES.torso + (p.sc || 0));
  const neckTop = add(sh, dir(t + hd), BONES.neck), headC = add(sh, dir(t + hd), BONES.neck + BONES.head);
  const shN = front ? add(sh, dir(t - 90), SHOULDER_HALF) : sh, shF = front ? add(sh, dir(t + 90), SHOULDER_HALF) : sh;
  const hipN = front ? add(hip, dir(t - 90), HIP_HALF) : hip, hipF = front ? add(hip, dir(t + 90), HIP_HALF) : hip;
  const mirrorX = (pt, c) => [2 * c[0] - pt[0], pt[1]];
  const hand2 = p.hand2 ?? (front ? mirrorX(p.hand, sh) : p.hand), foot2 = p.foot2 ?? (front ? mirrorX(p.foot, hip) : p.foot);
  const armN = ik(shN, p.hand, BONES.upper, BONES.fore, prefVec(p.elbow ?? "back"));
  const armF = ik(shF, hand2, BONES.upper, BONES.fore, prefVec(p.elbow2 ?? p.elbow ?? "back", front && !p.elbow2));
  const legN = ik(hipN, p.foot, BONES.thigh, BONES.shin, prefVec(p.knee ?? "front"));
  const legF = ik(hipF, foot2, BONES.thigh, BONES.shin, prefVec(p.knee2 ?? p.knee ?? "front", front && !p.knee2));
  const footLen = front ? 5 : BONES.foot;
  const toeN = add(legN.end, dir(p.toe ?? (front ? -110 : 90)), footLen);
  const toeF = add(legF.end, dir(p.toe2 ?? p.toe ?? (front ? 110 : 90)), footLen);
  const mid = add(hip, dir(t), (BONES.torso + (p.sc || 0)) / 2), spine = add(mid, dir(t - 90), p.arch || 0);
  return {
    hip, sh, spine, neckTop, headC, shN, shF, hipN, hipF,
    eN: armN.joint, hN: armN.end, eF: armF.joint, hF: armF.end,
    kN: legN.joint, aN: legN.end, kF: legF.joint, aF: legF.end, toeN, toeF,
    handMid: [(armN.end[0] + armF.end[0]) / 2, (armN.end[1] + armF.end[1]) / 2],
    miss: { hand: armN.miss, hand2: armF.miss, foot: legN.miss, foot2: legF.miss },
  };
}

// ---------- Poses ----------
const STAND = { hip: [56, 49], t: 0, foot: [56, 92], hand: [57, 51] };
const at = (base, extra) => ({ ...base, ...extra });
const PLATE = at => ({ type: "plate", at }), DB = at => ({ type: "db", at }), KB = at => ({ type: "kb", at });
const BENCH = (x, y, w) => ({ type: "bench", x, y, w });
const SQUAT_LOW = { hip: [42, 73], t: 42, foot: [56, 92] };
// Push-up plank: ankle [24, 89] on the toes; the body line is 70 long (legs 43 + torso 27).
const onToes = { foot: [24, 89], toe: 112 };
const plank = deg => { const c = Math.cos(rad(deg)), s = Math.sin(rad(deg)); return { hip: [24 + 43 * c, 89 - 43 * s], t: 90 - deg }; };
const QUAD = { hip: [44, 66], t: 90, foot: [22, 90], knee: "down", toe: 100, hand: [72, 92], elbow: "back", hd: 0 };
const LYING = { hip: [45, 88], t: 90, hd: -14, foot: [2, 89], toe: 0, knee: "up" }; // on the back, head to the right
const PRONE = { hip: [50, 88], t: 90, hd: -14, foot: [7, 89], toe: 255, knee: "up" }; // face down, head to the right
// Sliding leg curl: hips low and heels out, half slid in, heels to the hips. Shoulders stay planted (hand fixed).
const slidingStart = { hip: [54, 84], t: 98.6, hd: -12, foot: [12, 91], toe: 20, knee: "up", hand: [72, 92], elbow: "up" };
const slidingMid = { hip: [56, 78], t: 110, hd: -16, foot: [26, 91], toe: 20, knee: "up", hand: [72, 92], elbow: "up" };
const slidingEnd = { hip: [58, 72], t: 121.6, hd: -20, foot: [40, 91], toe: 20, knee: "up", hand: [72, 92], elbow: "up" };

/**
 * Every demo: label, frames (poses), props, focus (which bones are drawn in the accent colour: legs, arms, torso),
 * dur (seconds per loop), timing (weights of each step of the loop) and floor: false for moves off the ground.
 */
export const DEMOS = {
  airSquat: { label: "Bodyweight squat", focus: ["legs"], frames: [at(STAND, { hand: [84, 25], elbow: "down" }), at(SQUAT_LOW, { hand: [88, 52], elbow: "down" })] },
  backSquat: { label: "Barbell back squat", focus: ["legs"], props: [PLATE("bar")], frames: [at(STAND, { hand: [60, 19], elbow: "down" }), at(SQUAT_LOW, { hand: [63, 49], elbow: "down" })] },
  frontSquat: { label: "Front squat", focus: ["legs"], props: [PLATE("hN")], frames: [at(STAND, { hand: [64, 21], elbow: "down" }), at({ hip: [45, 74], t: 22, foot: [56, 92] }, { hand: [61, 46], elbow: "down" })] },
  gobletSquat: { label: "Goblet squat", focus: ["legs"], props: [KB("hN")], frames: [at(STAND, { hand: [62, 32], elbow: "down" }), at({ hip: [44, 74], t: 28, foot: [56, 92] }, { hand: [61, 56], elbow: "down" })] },
  boxSquat: { label: "Box squat", focus: ["legs"], props: [{ type: "box", x: 22, y: 70, w: 22, h: 22 }], frames: [at(STAND, { hand: [84, 25], elbow: "down" }), at({ hip: [40, 67], t: 34, foot: [56, 92] }, { hand: [84, 44], elbow: "down" })] },
  pistol: { label: "Pistol squat", focus: ["legs"], frames: [at(STAND, { hand: [84, 25], elbow: "down", foot2: [74, 76], knee2: "front" }), at({ hip: [44, 80], t: 40, foot: [52, 92] }, { hand: [90, 58], elbow: "down", foot2: [86, 82], knee2: "up", toe2: 60 })] },
  wallSit: { label: "Wall sit (hold)", focus: ["legs"], props: [{ type: "wall", x: 30 }], frames: [{ hip: [34, 70], t: 0, foot: [56, 92], hand: [48, 68], elbow: "down" }] },
  deepSquat: { label: "Deep squat hold", focus: ["legs"], frames: [at(STAND, { hand: [70, 32], elbow: "down" }), { hip: [44, 84], t: 32, foot: [56, 92], hand: [66, 66], elbow: "down" }], timing: [3, 3, 3, 1] },
  deadlift: { label: "Deadlift", focus: ["legs", "torso"], props: [PLATE("hN")], frames: [{ hip: [42, 68], t: 60, foot: [58, 92], hand: [65, 84], elbow: "back" }, { hip: [56, 49], t: -3, foot: [58, 92], hand: [56, 51], elbow: "back" }] },
  rdl: { label: "Stiff-legged deadlift", focus: ["legs", "torso"], props: [PLATE("hN")], frames: [{ hip: [56, 49], t: -2, foot: [58, 92], hand: [57, 51] }, { hip: [44, 52], t: 74, foot: [58, 92], hand: [70, 72] }] },
  hinge: { label: "Hip hinge", focus: ["legs", "torso"], frames: [{ hip: [56, 49], t: 0, foot: [58, 92], hand: [54, 46], elbow: "back" }, { hip: [45, 52], t: 70, foot: [58, 92], hand: [48, 48], elbow: "up" }] },
  kbSwing: { label: "Kettlebell swing", focus: ["legs", "torso"], props: [KB("hN")], dur: 1.8, timing: [4, 1, 4, 1], frames: [{ hip: [42, 58], t: 66, foot: [58, 92], hand: [58, 74] }, { hip: [56, 49], t: -4, foot: [58, 92], hand: [82, 28], elbow: "down" }] },
  hipThrust: { label: "Barbell hip thrust", focus: ["legs"], props: [BENCH(10, 64, 26), PLATE("hip")], frames: [{ hip: [56, 82], t: -55, foot: [80, 92], knee: "up", hand: [50, 76], elbow: "down" }, { hip: [60, 61], t: -88, foot: [80, 92], knee: "up", hand: [56, 58], elbow: "down" }] },
  gluteBridge: { label: "Glute bridge", focus: ["legs"], frames: [{ hip: [58, 88], t: -90, hd: 14, foot: [80, 92], knee: "up", hand: [44, 92], elbow: "up" }, { hip: [55, 75], t: -118, hd: 40, foot: [80, 92], knee: "up", hand: [44, 92], elbow: "up" }] },
  lunge: { label: "Lunge", focus: ["legs"], frames: [{ hip: [57, 53], t: 0, foot: [74, 92], foot2: [37, 89], toe2: 112, knee2: "down", hand: [58, 54] }, { hip: [54, 70], t: 0, foot: [74, 92], foot2: [36, 89], toe2: 112, knee2: [0.3, 1], hand: [55, 72] }] },
  bulgarian: { label: "Bulgarian split squat", focus: ["legs"], props: [BENCH(14, 68, 22)], frames: [{ hip: [56, 53], t: 0, foot: [72, 92], foot2: [30, 67], toe2: 150, knee2: [0, 1], hand: [57, 54] }, { hip: [52, 71], t: 8, foot: [72, 92], foot2: [30, 67], toe2: 150, knee2: [0, 1], hand: [54, 72] }] },
  worldsGreatest: { label: "Lunge with reach", focus: ["legs", "arms"], frames: [{ hip: [50, 76], t: 72, foot: [76, 92], foot2: [14, 90], toe2: 112, knee2: [0.2, 1], hand: [72, 92], hand2: [72, 92], elbow: "back" }, { hip: [50, 76], t: 64, foot: [76, 92], foot2: [14, 90], toe2: 112, knee2: [0.2, 1], hand: [72, 92], hand2: [76, 36], elbow: "back", elbow2: "back" }] },
  halfKneel: { label: "Half-kneeling hip stretch", focus: ["legs"], frames: [{ hip: [48, 69], t: 0, foot: [72, 92], foot2: [24, 91], toe2: 262, knee2: [0, 1], hand: [52, 66], elbow: "back" }, { hip: [55, 71], t: -6, foot: [72, 92], foot2: [24, 91], toe2: 262, knee2: [0, 1], hand: [56, 68], elbow: "back" }], timing: [3, 3, 3, 1] },
  benchPress: { label: "Bench press", focus: ["arms"], props: [BENCH(28, 69, 56), PLATE("hN")], frames: [{ hip: [42, 66], t: 90, foot: [24, 92], knee: "up", hand: [69, 38], elbow: [-1, 1] }, { hip: [42, 66], t: 90, foot: [24, 92], knee: "up", hand: [66, 58], elbow: [-1, 1] }] },
  dbPress: { label: "Dumbbell bench press", focus: ["arms"], props: [BENCH(28, 69, 56), DB("hN")], frames: [{ hip: [42, 66], t: 90, foot: [24, 92], knee: "up", hand: [69, 38], elbow: [-1, 1] }, { hip: [42, 66], t: 90, foot: [24, 92], knee: "up", hand: [67, 56], elbow: [-1, 1] }] },
  pushUp: { label: "Push-up", focus: ["arms"], frames: [{ ...plank(22), ...onToes, hand: [88, 92], elbow: [-1, -1] }, { ...plank(6), ...onToes, hand: [88, 92], elbow: [-1, -1] }] },
  scapPushUp: { label: "Scapular push-up", focus: ["torso"], frames: [{ ...plank(22), ...onToes, hand: [88, 92] }, { hip: [66.2, 80.9], t: 51.5, sc: 2, ...onToes, hand: [88, 92] }] },
  pike: { label: "Pike push-up", focus: ["arms"], frames: [{ hip: [50, 53], t: 140, foot: [34, 92], toe: 100, hand: [82, 92], elbow: [-1, -0.2] }, { hip: [50, 53], t: 155, foot: [34, 92], toe: 100, hand: [82, 92], elbow: [-1, -0.2] }] },
  ohp: { label: "Overhead press", focus: ["arms"], props: [PLATE("hN")], frames: [at(STAND, { hand: [62, 18], elbow: [0.3, 1] }), at(STAND, { hand: [57, -1], elbow: "front" })] },
  dbOhp: { label: "Dumbbell shoulder press", focus: ["arms"], props: [DB("hN")], frames: [at(STAND, { hand: [60, 16], elbow: [0, 1] }), at(STAND, { hand: [57, -2], elbow: "front" })] },
  landmine: { label: "Landmine press", focus: ["arms"], props: [{ type: "lever", from: [6, FLOOR], at: "hN" }], frames: [at(STAND, { foot: [60, 92], hand: [64, 22], elbow: "down" }), at(STAND, { foot: [60, 92], hand: [78, 4], elbow: "down" })] },
  row: { label: "Bent-over row", focus: ["arms", "torso"], props: [DB("hN")], frames: [{ hip: [44, 52], t: 70, foot: [58, 92], hand: [70, 72] }, { hip: [44, 52], t: 70, foot: [58, 92], hand: [60, 54], elbow: [-1, -1] }] },
  bbRow: { label: "Barbell row", focus: ["arms", "torso"], props: [PLATE("hN")], frames: [{ hip: [44, 52], t: 70, foot: [58, 92], hand: [70, 72] }, { hip: [44, 52], t: 70, foot: [58, 92], hand: [62, 55], elbow: [-1, -1] }] },
  cableRow: { label: "Seated cable row", focus: ["arms"], props: [{ type: "seat", x: 30, y: 80, w: 26 }, { type: "cable", from: [112, 62], at: "hN" }, { type: "plate2", x: 92, y: 84 }], frames: [{ hip: [44, 76], t: 18, foot: [82, 84], knee: "up", toe: 10, hand: [78, 60] }, { hip: [44, 76], t: -4, foot: [82, 84], knee: "up", toe: 10, hand: [56, 60], elbow: "back" }] },
  invertedRow: { label: "Inverted row", focus: ["arms"], props: [{ type: "bar", x: 86, y: 48 }], frames: [{ hip: [53.8, 82], t: 79.2, foot: [12, 90], toe: 10, hand: [86, 50] }, { hip: [51.7, 73.4], t: 67.4, foot: [12, 90], toe: 10, hand: [86, 50], elbow: "down" }] },
  pullUp: { label: "Pull-up", focus: ["arms"], floor: false, props: [{ type: "bar", x: 60, y: 8 }], frames: [{ hip: [60, 64], t: 0, foot: [50, 88], knee: "front", toe: 150, hand: [60, 8] }, { hip: [57, 38], t: 2, foot: [48, 72], knee: "front", toe: 150, hand: [60, 8], elbow: [0.4, 1] }] },
  pulldown: { label: "Lat pulldown", focus: ["arms"], props: [{ type: "seat", x: 40, y: 74, w: 24 }, { type: "cable", from: [62, -8], at: "hN" }], frames: [{ hip: [52, 70], t: -6, foot: [74, 92], hand: [58, 16], elbow: "front" }, { hip: [52, 70], t: -12, foot: [74, 92], hand: [56, 38], elbow: [-0.4, 1] }] },
  curl: { label: "Biceps curl", focus: ["arms"], props: [DB("hN")], frames: [at(STAND, { hand: [58, 51], elbow: [-0.2, 1] }), at(STAND, { hand: [64, 25], elbow: [-0.2, 1] })] },
  pushdown: { label: "Triceps pushdown", focus: ["arms"], props: [{ type: "cable", from: [72, -6], at: "hN" }], frames: [at(STAND, { hand: [68, 28], elbow: [-0.3, 1] }), at(STAND, { hand: [60, 51], elbow: [-0.3, 1] })] },
  overheadExt: { label: "Overhead triceps extension", focus: ["arms"], props: [DB("hN")], frames: [at(STAND, { hand: [56, -6], elbow: "front" }), at(STAND, { hand: [48, 12], elbow: [0.4, -1] })] },
  skullCrusher: { label: "Skull crusher", focus: ["arms"], props: [BENCH(28, 69, 56), DB("hN")], frames: [{ hip: [42, 66], t: 90, foot: [24, 92], knee: "up", hand: [70, 38], elbow: [0.3, -1] }, { hip: [42, 66], t: 90, foot: [24, 92], knee: "up", hand: [80, 52], elbow: [0, -1] }] },
  lateralRaise: { label: "Lateral raise (front view)", focus: ["arms"], props: [DB("hN"), DB("hF")], frames: [{ front: true, hip: [60, 49], t: 0, foot: [54, 92], hand: [51, 51], elbow: "out" }, { front: true, hip: [60, 49], t: 0, foot: [54, 92], hand: [26, 25], elbow: [-0.2, 1] }] },
  wallSlide: { label: "Wall slide (front view)", focus: ["arms"], frames: [{ front: true, hip: [60, 49], t: 0, foot: [54, 92], hand: [39, 9], elbow: [-1, 0.4] }, { front: true, hip: [60, 49], t: 0, foot: [54, 92], hand: [50, -5], elbow: [-1, 0] }] },
  calfRaise: { label: "Calf raise", focus: ["legs"], props: [DB("hN")], frames: [at(STAND, { hand: [57, 51] }), { hip: [56, 43], t: 0, foot: [56, 86], toe: 128, hand: [57, 45] }] },
  legPress: { label: "Leg press", focus: ["legs"], props: [{ type: "seatBack", x1: 18, y1: 46, x2: 44, y2: 78 }, { type: "sled", at: "aN", angle: 50 }], frames: [{ hip: [42, 74], t: -52, foot: [58, 50], toe: 40, knee: "up", hand: [40, 74], elbow: "down" }, { hip: [42, 74], t: -52, foot: [70, 42], toe: 40, knee: "up", hand: [40, 74], elbow: "down" }] },
  legExtension: { label: "Leg extension", focus: ["legs"], props: [{ type: "seat", x: 26, y: 66, w: 40 }, { type: "pad", at: "aN" }], frames: [{ hip: [44, 63], t: -6, foot: [66, 85], knee: "up", hand: [48, 63], elbow: "down" }, { hip: [44, 63], t: -6, foot: [86, 58], knee: "up", hand: [48, 63], elbow: "down" }] },
  legCurl: { label: "Lying leg curl", focus: ["legs"], props: [BENCH(30, 75, 62), { type: "pad", at: "aN" }], frames: [{ ...PRONE, hip: [50, 72], foot: [8, 74], hand: [96, 78], elbow: "down" }, { ...PRONE, hip: [50, 72], foot: [34, 50], toe: 120, hand: [96, 78], elbow: "down" }] },
  // Four frames: the heel travels 28 units along the floor while the hips rise, so a straight blend of the two ends
  // would buckle the knee (Daniel, 2026-12-19: the animation was borked). The mid pose is solved fresh by IK, and the
  // loop runs out and back through it, so the knee rides high the whole rep. `finish` marks the curled extreme for
  // reduced-motion stills.
  slidingCurl: {
    label: "Sliding leg curl", focus: ["legs"], finish: 2, frames: [slidingStart, slidingMid, slidingEnd, slidingMid],
  },
  nordic: { label: "Nordic curl", focus: ["legs"], props: [{ type: "pad", at: "aN" }], frames: [{ hip: [52, 70], t: 0, foot: [30, 90], toe: 270, knee: "down", hand: [58, 52], elbow: "down" }, { hip: [70, 79.4], t: 55, foot: [30, 90], toe: 270, knee: "down", hand: [96, 70], elbow: "down" }] },
  dip: { label: "Dip", focus: ["arms"], floor: false, props: [{ type: "rail", x: 60, y: 41 }], frames: [{ hip: [57.2, 38.9], t: 6, foot: [48, 76], knee: "front", toe: 150, hand: [60, 41] }, { hip: [51.4, 58.4], t: 14, foot: [42, 88], knee: "front", toe: 150, hand: [60, 41], elbow: [-1, -0.4] }] },
  mountainClimber: { label: "Mountain climber", focus: ["legs"], dur: 1.6, timing: [1, 1], frames: [{ ...plank(20), foot: [62, 84], knee: [0.3, 1], foot2: [24, 89], toe2: 112, hand: [88, 92] }, { ...plank(20), foot: [24, 89], toe: 112, foot2: [62, 84], knee2: [0.3, 1], hand: [88, 92] }] },
  plank: { label: "Plank (hold)", focus: ["torso"], frames: [{ hip: [20 + 43 * 0.986, 89 - 43 * 0.17], t: 80.2, foot: [20, 89], toe: 112, hand: [102, 92], elbow: "down" }] },
  sidePlank: { label: "Side plank (hold)", focus: ["torso"], frames: [{ hip: [20 + 43 * 0.94, 90 - 43 * 0.34], t: 70, foot: [20, 90], toe: 110, hand: [94, 92], elbow: "down", hand2: [64, 74], elbow2: "up" }] },
  deadBug: { label: "Dead bug", focus: ["torso"], frames: [{ ...LYING, hip: [50, 88], foot: [29, 66], knee: [0.3, -1], toe: 270, hand: [77, 60], elbow: "back" }, { ...LYING, hip: [50, 88], foot: [8, 84], toe: 0, foot2: [29, 66], knee2: [0.3, -1], toe2: 270, hand: [104, 82], hand2: [77, 60], elbow: "up" }] },
  birdDog: { label: "Bird dog", focus: ["torso"], frames: [{ ...QUAD }, { ...QUAD, hand: [98, 62], elbow: "down", hand2: [72, 92], foot2: [8, 64], toe2: 270, knee2: "down" }] },
  catCow: { label: "Cat-cow", focus: ["torso"], dur: 4, timing: [3, 1, 3, 1], frames: [{ ...QUAD, arch: 6, hd: 35 }, { ...QUAD, arch: -5, hd: -25 }] },
  childPose: { label: "Child's pose", focus: ["torso"], dur: 4, timing: [3, 2, 3, 2], frames: [{ ...QUAD }, { hip: [18, 78], t: 102, foot: [14, 91], toe: 270, knee: [1, 0.3], hand: [70, 91], elbow: "down", arch: 4, hd: 10 }] },
  superman: { label: "Superman", focus: ["torso"], frames: [{ ...PRONE, hand: [104, 88], elbow: "up" }, { ...PRONE, hip: [50, 86], t: 82, foot: [8, 81], hand: [104, 74], elbow: "up" }] },
  prone: { label: "Prone pull (lying face down)", focus: ["arms", "torso"], frames: [{ ...PRONE, hand: [104, 86], elbow: "up" }, { ...PRONE, t: 84, hand: [71, 84], elbow: [-0.5, -1] }] },
  hangingKneeRaise: { label: "Hanging knee raise", focus: ["torso"], floor: false, props: [{ type: "bar", x: 60, y: 4 }], frames: [{ hip: [60, 60], t: 0, foot: [58, 90], knee: "front", toe: 150, hand: [60, 4] }, { hip: [61, 60], t: -4, foot: [72, 70], knee: "up", toe: 120, hand: [60, 4] }] },
  rollout: { label: "Ab wheel rollout", focus: ["torso"], props: [{ type: "wheel", at: "hN" }], frames: [{ hip: [40, 72], t: 60, foot: [20, 90], toe: 270, knee: "down", hand: [66, 86], elbow: "down" }, { hip: [56, 80], t: 80, foot: [20, 90], toe: 270, knee: "down", hand: [104, 86], elbow: "down" }] },
  carry: { label: "Loaded carry", focus: ["torso"], props: [DB("hN")], dur: 1.4, timing: [1, 1], frames: [{ hip: [56, 50], t: 0, foot: [68, 92], foot2: [44, 90], toe2: 108, hand: [57, 52] }, { hip: [56, 50], t: 0, foot: [44, 90], toe: 108, foot2: [68, 92], hand: [57, 52] }] },
  walk: { label: "Walking", focus: ["legs"], dur: 1.4, timing: [1, 1], frames: [{ hip: [56, 50], t: 2, foot: [68, 92], foot2: [44, 90], toe2: 108, hand: [50, 50], hand2: [64, 49], elbow2: "down" }, { hip: [56, 50], t: 2, foot: [44, 90], toe: 108, foot2: [68, 92], hand: [64, 49], elbow: "down", hand2: [50, 50] }] },
  run: { label: "Running", focus: ["legs"], dur: 0.9, timing: [1, 1], frames: [{ hip: [56, 47], t: 10, foot: [71, 87], foot2: [36, 78], knee2: "front", toe2: 160, hand: [46, 40], elbow: "down", hand2: [72, 34], elbow2: "down" }, { hip: [56, 47], t: 10, foot: [36, 78], knee: "front", toe: 160, foot2: [71, 87], hand: [72, 34], elbow: "down", hand2: [46, 40], elbow2: "down" }] },
  bike: { label: "Bike", focus: ["legs"], dur: 1.2, timing: [1, 1, 1, 1], props: [{ type: "bike" }], frames: [
    { hip: [46, 52], t: 40, foot: [68, 80], foot2: [48, 80], knee: "front", knee2: "front", hand: [80, 44], elbow: "down" },
    { hip: [46, 52], t: 40, foot: [58, 90], foot2: [58, 70], knee: "front", knee2: "front", hand: [80, 44], elbow: "down" },
    { hip: [46, 52], t: 40, foot: [48, 80], foot2: [68, 80], knee: "front", knee2: "front", hand: [80, 44], elbow: "down" },
    { hip: [46, 52], t: 40, foot: [58, 70], foot2: [58, 90], knee: "front", knee2: "front", hand: [80, 44], elbow: "down" }] },
  rower: { label: "Rowing machine", focus: ["legs", "arms"], dur: 2.4, timing: [2, 1, 3, 1], props: [{ type: "rail" , x: 60, y: 88, w: 96 }, { type: "cable", from: [110, 76], at: "hN" }], frames: [
    { hip: [54, 82], t: 30, foot: [82, 84], toe: 40, knee: "up", hand: [92, 72] },
    { hip: [40, 82], t: -24, foot: [82, 84], toe: 40, knee: "up", hand: [44, 62], elbow: "back" }] },
  kneeHug: { label: "Walking knee hug", focus: ["legs"], frames: [at(STAND, { hand: [57, 51] }), { hip: [56, 49], t: 0, foot: [56, 92], foot2: [64, 64], knee2: "up", toe2: 120, hand: [70, 40], elbow: "down" }] },
  balance: { label: "Single-leg balance", focus: ["legs"], dur: 4, timing: [3, 1, 3, 1], frames: [at(STAND, { foot2: [62, 74], knee2: "front", toe2: 140, hand: [48, 46], elbow: "back" }), { hip: [57, 49], t: 2, foot: [56, 92], foot2: [64, 72], knee2: "front", toe2: 140, hand: [47, 47], elbow: "back" }] },
  legSwing: { label: "Leg swing", focus: ["legs"], dur: 1.6, timing: [1, 1], props: [{ type: "wall", x: 86 }], frames: [{ hip: [60, 49], t: -4, foot: [60, 92], foot2: [92, 74], toe2: 40, hand: [84, 30], elbow: "down" }, { hip: [60, 49], t: 6, foot: [60, 92], foot2: [32, 82], toe2: 130, hand: [84, 30], elbow: "down" }] },
  armCircle: { label: "Arm circle", focus: ["arms"], dur: 3, timing: [1, 1, 1, 1], frames: [at(STAND, { hand: [58, 51], elbow: "back" }), at(STAND, { hand: [85, 23], elbow: "down" }), at(STAND, { hand: [55, -7], elbow: "front" }), at(STAND, { hand: [28, 25], elbow: "down" })] },
  tSpine: { label: "Upper-back rotation on all fours", focus: ["torso", "arms"], dur: 3.4, frames: [{ ...QUAD, hand: [79, 59], elbow: [0.2, 1], hd: 20 }, { ...QUAD, t: 84, hand: [79, 57], elbow: [-0.3, -1], hd: -30 }] },
  threadNeedle: { label: "Thread the needle", focus: ["torso", "arms"], dur: 3.6, frames: [{ ...QUAD, hand: [54, 88], elbow: "down", hd: 40, arch: 2 }, { ...QUAD, hand: [72, 40], elbow: "back", hd: -30 }] },
  hip9090: { label: "90/90 hip switch", focus: ["legs"], dur: 3.2, frames: [{ hip: [52, 86], t: -6, foot: [70, 92], knee: "up", toe: 100, hand: [42, 86], elbow: "back" }, { hip: [52, 86], t: -2, foot: [74, 92], knee: [1, 0.2], toe: 90, foot2: [32, 92], knee2: [-0.2, -1], toe2: 270, hand: [42, 86], elbow: "back" }] },
  // Neural floss: the leg stays up with hands laced behind the thigh; only the ankle pumps (point to flex) and the chin nods.
  hamstringFloss: { label: "Hamstring floss", focus: ["legs"], frames: [{ ...LYING, foot: [44, 46], knee: "up", toe: 0, foot2: [10, 90], toe2: 90, hand: [52, 72], elbow: "down", hd: -4 }, { ...LYING, foot: [46, 45], knee: "up", toe: 110, foot2: [10, 90], toe2: 90, hand: [52, 72], elbow: "down", hd: -14 }] },
  pallof: { label: "Pallof press (cable pulls from the side)", focus: ["torso", "arms"], frames: [at(STAND, { foot: [58, 92], hand: [64, 34], elbow: "down" }), at(STAND, { foot: [58, 92], hand: [84, 30], elbow: "down" })] },
  facePull: { label: "Face pull", focus: ["arms"], props: [{ type: "cable", from: [112, 22], at: "hN" }], frames: [at(STAND, { hand: [84, 24], elbow: "down" }), at(STAND, { hand: [68, 18], elbow: [-0.4, -1] })] },
  pullApart: { label: "Band pull-apart (front view)", focus: ["arms"], frames: [{ front: true, hip: [60, 49], t: 0, foot: [54, 92], hand: [56, 26], elbow: [0, 1] }, { front: true, hip: [60, 49], t: 0, foot: [54, 92], hand: [26, 25], elbow: [0, 1] }] },
  rearFly: { label: "Rear delt fly (front view)", focus: ["arms"], props: [DB("hN"), DB("hF")], frames: [{ front: true, hip: [60, 49], t: 0, foot: [54, 92], hand: [55, 40], elbow: "out" }, { front: true, hip: [60, 49], t: 0, foot: [54, 92], hand: [26, 30], elbow: [0, 1] }] },
  chestFly: { label: "Chest fly (front view)", focus: ["arms"], frames: [{ front: true, hip: [60, 49], t: 0, foot: [54, 92], hand: [26, 28], elbow: [0, 1] }, { front: true, hip: [60, 49], t: 0, foot: [54, 92], hand: [57, 28], elbow: [-0.3, 1] }] },
  backExtension: { label: "Back extension", focus: ["torso"], props: [{ type: "line", pts: [[38, 92], [37, 87], [65, 55]] }, { type: "pad", at: "hip" }, { type: "pad", at: "aN" }], frames: [{ hip: [62, 52], t: 170, foot: [34, 84], toe: 200, knee: "down", hand: [65.5, 71.7], elbow: "front" }, { hip: [62, 52], t: 41, foot: [34, 84], toe: 200, knee: "down", hand: [75.1, 36.9], elbow: "front" }] },
  ankleRock: { label: "Knee-to-wall ankle rock", focus: ["legs"], props: [{ type: "wall", x: 86 }], frames: [{ hip: [58, 52], t: 2, foot: [72, 92], foot2: [44, 92], hand: [84, 36], elbow: "down" }, { hip: [64, 60], t: 8, foot: [72, 92], foot2: [44, 90], toe2: 108, hand: [84, 40], elbow: "down" }] },
};

// ---------- Which demo fits an exercise ----------
/** Ordered rules on the normalised name (guideKey: lower case, plural s dropped, "Warm-up:" and brackets removed). */
export const DEMO_RULES = [
  [/pistol/, "pistol"], [/wall sit/, "wallSit"], [/deep squat/, "deepSquat"], [/goblet/, "gobletSquat"], [/front squat/, "frontSquat"],
  [/barbell box squat|back squat|safety bar squat|belt squat|pause squat|overhead squat|^squat$/, "backSquat"],
  [/box squat/, "boxSquat"], [/squat jump|jump squat/, "airSquat"],
  [/bulgarian|rear foot elevated/, "bulgarian"], [/spiderman lunge|world greatest/, "worldsGreatest"],
  [/split squat|lunge/, "lunge"], [/squat/, "airSquat"],
  [/hip hinge drill|good morning/, "hinge"], [/romanian|stiff leg|\brdl\b|single leg hip hinge|single leg deadlift/, "rdl"],
  [/deadlift|trap bar/, "deadlift"], [/kettlebell swing/, "kbSwing"],
  [/hip thrust/, "hipThrust"], [/glute bridge|bridge hold|hip bridge/, "gluteBridge"],
  [/landmine/, "landmine"], [/dumbbell shoulder press|arnold|seated dumbbell press/, "dbOhp"],
  [/overhead press|shoulder press|military press|push press/, "ohp"],
  [/skull crusher|lying tricep/, "skullCrusher"], [/pushdown|push down/, "pushdown"], [/overhead (dumbbell |tricep )?extension|french press/, "overheadExt"],
  [/dumbbell (bench |floor |incline )?press|neutral grip dumbbell press|incline dumbbell press|dumbbell floor press/, "dbPress"],
  [/bench press|chest press|floor press/, "benchPress"],
  [/pike push/, "pike"], [/scapular push/, "scapPushUp"], [/push ?ups?\b|pushup/, "pushUp"],
  [/lat pulldown|pulldown|pull down/, "pulldown"], [/pull ?ups?\b|chin ?ups?\b|pullup|chinup/, "pullUp"],
  [/inverted row|doorframe row|towel row|ring row|body row|australian/, "invertedRow"], [/seated cable row|cable row|seated row/, "cableRow"],
  [/barbell row|pendlay/, "bbRow"], [/row$|row\b/, "row"],
  [/sliding leg curl|slider leg curl/, "slidingCurl"], [/nordic/, "nordic"], [/leg curl|hamstring curl/, "legCurl"], [/curl/, "curl"],
  [/lateral raise/, "lateralRaise"], [/wall slide/, "wallSlide"], [/calf raise/, "calfRaise"],
  [/leg press/, "legPress"], [/leg extension/, "legExtension"], [/\bdip\b|\bdips\b|ring dip|weighted dip/, "dip"],
  [/mountain climber/, "mountainClimber"], [/side plank/, "sidePlank"], [/plank/, "plank"], [/dead bug/, "deadBug"], [/bird dog/, "birdDog"],
  [/cat cow/, "catCow"], [/child pose/, "childPose"], [/hip flexor stretch|couch stretch|half kneeling hip/, "halfKneel"],
  [/superman/, "superman"], [/prone lat pull|prone y t w|reverse snow angel|prone swimmer/, "prone"],
  [/hanging knee raise|hanging leg raise|knee to elbow|toes to bar/, "hangingKneeRaise"], [/ab wheel|rollout/, "rollout"],
  [/walking knee hug|knee hug/, "kneeHug"], [/carry/, "carry"], [/leg swing/, "legSwing"], [/arm circle|shoulder car/, "armCircle"],
  [/ankle rock|knee to wall/, "ankleRock"], [/single leg balance|clock reach|tandem stance|single leg stand/, "balance"],
  [/open book|thoracic rotation|t spine rotation|quadruped rotation/, "tSpine"], [/thread the needle/, "threadNeedle"],
  [/90 90|hip switch|windshield/, "hip9090"], [/hamstring floss/, "hamstringFloss"], [/pallof/, "pallof"],
  [/face pull/, "facePull"], [/pull apart/, "pullApart"], [/rear delt|reverse fly|reverse pec deck/, "rearFly"],
  [/fly|pec deck|crossover/, "chestFly"], [/back extension|hyperextension|reverse hyper/, "backExtension"],
  [/\bjog|\brun\b|running|sprint|build up effort|stride/, "run"], [/walk|march/, "walk"],
];
const CARDIO_KEY = /cardio|zone 2|interval|finisher|cool down|pulse raise|build up|easy build|steady state/;
const MODALITY = [[/bike|cycl|spin/, "bike"], [/rower|rowing/, "rower"], [/jog|run|sprint/, "run"], [/walk|hike|treadmill|stair|incline/, "walk"]];

/** The demo id for an exercise name, or null when the app has no demo for it yet. */
export function demoIdFor(raw) {
  const s = String(raw || "");
  const target = warmupTarget(s);
  if (target) return demoIdFor(target);
  const key = guideKey(s);
  if (!key) return null;
  const single = /^\s*(?:tabata|emom(?:\s*\d+)?|amrap(?:\s*\d+)?|for time)\s*:\s*([^,]+)$/i.exec(s);
  if (single) return demoIdFor(single[1].replace(/\s+\d+\s*$/, ""));
  if (CARDIO_KEY.test(key)) {
    const mod = (/\(([^)]*)\)/.exec(s)?.[1] || "").toLowerCase();
    for (const [rx, id] of MODALITY) if (rx.test(mod)) return id;
    for (const [rx, id] of MODALITY) if (rx.test(key)) return id;
    if (/build up/.test(key)) return "run";
    return /cool down|pulse raise|easy walk/.test(key) ? "walk" : null;
  }
  for (const [rx, id] of DEMO_RULES) if (rx.test(key)) return id;
  return null;
}

// ---------- Drawing ----------
const r1 = n => Math.round(n * 10) / 10;
const pt = p => `${r1(p[0])} ${r1(p[1])}`;
const SEGMENTS = [ // [from, to, layer, group]
  ["shF", "eF", "far", "arms"], ["eF", "hF", "far", "arms"], ["hipF", "kF", "far", "legs"], ["kF", "aF", "far", "legs"], ["aF", "toeF", "far", "legs"],
  ["hipN", "kN", "near", "legs"], ["kN", "aN", "near", "legs"], ["aN", "toeN", "near", "legs"],
  ["sh", "neckTop", "body", "torso"],
  ["shN", "eN", "near", "arms"], ["eN", "hN", "near", "arms"],
];
const EASE = "0.42 0 0.58 1";

/** Keyframe timing: the loop goes through every frame and back to the first. */
export function loopOf(demo) {
  const n = demo.frames.length, w = demo.timing;
  let order, weights;
  if (n === 1) { order = [0]; weights = []; }
  else if (n === 2 && w?.length === 2) { order = [0, 1, 0]; weights = w; }
  else if (n === 2) { order = [0, 1, 1, 0, 0]; weights = w?.length === 4 ? w : [4, 1, 4, 1]; }
  else { order = [...demo.frames.keys(), 0]; weights = w?.length === n ? w : order.slice(1).map(() => 1); }
  const total = weights.reduce((a, b) => a + b, 0) || 1;
  let acc = 0;
  const keyTimes = [0, ...weights.map(x => Math.round(((acc += x) / total) * 1000) / 1000)];
  keyTimes[keyTimes.length - 1] = 1;
  return { order, keyTimes: keyTimes.join(";"), splines: order.slice(1).map(() => EASE).join(";") };
}

const COLORS = { near: "var(--text)", far: "var(--muted)", accent: "var(--accent)", prop: "var(--muted)", propFill: "var(--panel-2)", floor: "var(--line)" };

function animate(attr, values, loop, dur) {
  if (values.every(v => v === values[0])) return "";
  return `<animate attributeName="${attr}" values="${values.join(";")}" keyTimes="${loop.keyTimes}" calcMode="spline" keySplines="${loop.splines}" dur="${dur}s" repeatCount="indefinite"/>`;
}
function animTranslate(values, loop, dur) {
  if (values.every(v => v === values[0])) return "";
  return `<animateTransform attributeName="transform" type="translate" values="${values.join(";")}" keyTimes="${loop.keyTimes}" calcMode="spline" keySplines="${loop.splines}" dur="${dur}s" repeatCount="indefinite"/>`;
}

function propShape(p) {
  const S = `stroke="${COLORS.prop}" stroke-width="2" fill="${COLORS.propFill}"`;
  switch (p.type) {
    case "plate": return `<circle r="6.5" ${S}/><circle r="2" fill="${COLORS.prop}"/>`;
    case "db": return `<rect x="-7" y="-3.5" width="3.5" height="7" rx="1" ${S}/><rect x="3.5" y="-3.5" width="3.5" height="7" rx="1" ${S}/><line x1="-3.5" y1="0" x2="3.5" y2="0" stroke="${COLORS.prop}" stroke-width="2"/>`;
    case "kb": return `<path d="M-3 1 Q0 -4 3 1" stroke="${COLORS.prop}" stroke-width="2" fill="none"/><circle cy="6" r="5" ${S}/>`;
    case "wheel": return `<circle cy="1" r="5" ${S}/><circle cy="1" r="1.5" fill="${COLORS.prop}"/>`;
    case "pad": return `<circle r="3" ${S}/>`;
    case "sled": return `<rect x="-2" y="-11" width="4" height="22" rx="1" transform="rotate(${p.angle || 0})" ${S}/>`;
    default: return "";
  }
}
function staticProp(p) {
  const L = (x1, y1, x2, y2, w = 2) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${COLORS.prop}" stroke-width="${w}" stroke-linecap="round"/>`;
  const S = `stroke="${COLORS.prop}" stroke-width="2" fill="${COLORS.propFill}"`;
  switch (p.type) {
    case "bench": return `<rect x="${p.x}" y="${p.y}" width="${p.w}" height="4" rx="1.5" ${S}/>${L(p.x + 5, p.y + 4, p.x + 5, FLOOR)}${L(p.x + p.w - 5, p.y + 4, p.x + p.w - 5, FLOOR)}`;
    case "seat": return `<rect x="${p.x}" y="${p.y}" width="${p.w}" height="4" rx="1.5" ${S}/>${L(p.x + p.w / 2, p.y + 4, p.x + p.w / 2, FLOOR)}`;
    case "seatBack": return `${L(p.x1, p.y1, p.x2, p.y2, 4)}${L(p.x2, p.y2, p.x2 + 18, p.y2, 4)}${L(p.x2 + 9, p.y2, p.x2 + 9, FLOOR)}`;
    case "box": return `<rect x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" rx="1.5" ${S}/>`;
    case "wall": return `<rect x="${p.x}" y="-8" width="4" height="${FLOOR + 8}" fill="${COLORS.propFill}" stroke="none"/>${L(p.x, -8, p.x, FLOOR)}`;
    case "bar": return `${L(p.x, p.y, p.x + 18, p.y)}${L(p.x + 18, p.y, p.x + 18, FLOOR)}<circle cx="${p.x}" cy="${p.y}" r="2.4" fill="${COLORS.prop}"/>`;
    case "rail": return p.w ? `${L(p.x - p.w / 2, p.y, p.x + p.w / 2, p.y, 3)}<rect x="${p.x + p.w / 2 - 14}" y="${p.y - 18}" width="12" height="16" rx="2" ${S}/>` : `${L(p.x - 12, p.y, p.x + 12, p.y, 3)}${L(p.x + 10, p.y, p.x + 10, FLOOR)}`;
    case "line": return `<polyline points="${p.pts.map(q => q.join(",")).join(" ")}" stroke="${COLORS.prop}" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
    case "plate2": return `<rect x="${p.x}" y="${p.y - 16}" width="12" height="16" rx="1.5" ${S}/>`;
    case "bike": return `<circle cx="34" cy="80" r="11" stroke="${COLORS.prop}" stroke-width="2" fill="none"/><circle cx="94" cy="80" r="11" stroke="${COLORS.prop}" stroke-width="2" fill="none"/>${L(34, 80, 58, 80)}${L(58, 80, 46, 54)}${L(58, 80, 82, 50)}${L(82, 50, 94, 80)}${L(40, 52, 52, 52, 4)}${L(78, 44, 84, 44, 4)}<circle cx="58" cy="80" r="10" stroke="${COLORS.floor}" stroke-width="1.5" stroke-dasharray="2 3" fill="none"/>`;
    default: return "";
  }
}

/** The SVG for a demo. opts.frame draws one still frame instead of the loop; opts.label overrides the accessible name. */
export function demoSvg(id, opts = {}) {
  const demo = DEMOS[id];
  if (!demo) return "";
  const poses = demo.frames.map(solvePose);
  const still = Number.isInteger(opts.frame) || poses.length === 1;
  const loop = loopOf(demo), dur = demo.dur || 3;
  const order = still ? [Number.isInteger(opts.frame) ? Math.min(opts.frame, poses.length - 1) : 0] : loop.order;
  const seq = order.map(i => poses[i]);
  const focus = new Set(demo.focus || []);
  const colorOf = (layer, group) => (focus.has(group) ? COLORS.accent : layer === "far" ? COLORS.far : COLORS.near);
  const line = (a, b, layer, group, w) => {
    const v = k => seq.map(P => r1(P[k[0]][k[1]]));
    const attrs = `x1="${r1(seq[0][a][0])}" y1="${r1(seq[0][a][1])}" x2="${r1(seq[0][b][0])}" y2="${r1(seq[0][b][1])}"`;
    const anim = still ? "" : animate("x1", v([a, 0]), loop, dur) + animate("y1", v([a, 1]), loop, dur) + animate("x2", v([b, 0]), loop, dur) + animate("y2", v([b, 1]), loop, dur);
    return `<line class="d-${layer}" ${attrs} stroke="${colorOf(layer, group)}" stroke-width="${w}" stroke-linecap="round"${layer === "far" ? ' opacity=".7"' : ""}>${anim}</line>`;
  };
  const torsoD = P => `M${pt(P.hip)} Q${pt(P.spine)} ${pt(P.sh)}`;
  const torso = `<path d="${torsoD(seq[0])}" stroke="${focus.has("torso") ? COLORS.accent : COLORS.near}" stroke-width="5.5" stroke-linecap="round" fill="none">${still ? "" : animate("d", seq.map(torsoD), loop, dur)}</path>`;
  const head = `<circle cx="${r1(seq[0].headC[0])}" cy="${r1(seq[0].headC[1])}" r="${BONES.head}" fill="${COLORS.near}">${still ? "" : animate("cx", seq.map(P => r1(P.headC[0])), loop, dur) + animate("cy", seq.map(P => r1(P.headC[1])), loop, dur)}</circle>`;
  const front = !!demo.frames[0].front;
  const girdles = front ? line("shN", "shF", "body", "torso", 4.5) + line("hipN", "hipF", "body", "torso", 4.5) : "";
  const byLayer = layer => SEGMENTS.filter(s => s[2] === layer).map(([a, b, l, g]) => line(a, b, l, g, l === "body" ? 4 : 4.2)).join("");
  const props = demo.props || [];
  const fixed = props.filter(p => !p.at).map(staticProp).join("");
  const attached = props.filter(p => p.at && p.type !== "cable" && p.type !== "lever").map(p => {
    const where = P => { if (p.at !== "bar") return P[p.at]; const u = [(P.sh[0] - P.hip[0]) / BONES.torso, (P.sh[1] - P.hip[1]) / BONES.torso]; return [P.sh[0] - u[0] * 2 + u[1] * 3.5, P.sh[1] - u[1] * 2 - u[0] * 3.5]; };
    const vals = seq.map(P => pt(where(P)));
    return `<g transform="translate(${vals[0]})">${propShape(p)}${still ? "" : animTranslate(vals, loop, dur)}</g>`;
  }).join("");
  const cables = props.filter(p => p.type === "cable" || p.type === "lever").map(p => {
    const xs = seq.map(P => r1(P[p.at][0])), ys = seq.map(P => r1(P[p.at][1]));
    const lever = p.type === "lever";
    return `${lever ? "" : `<circle cx="${p.from[0]}" cy="${p.from[1]}" r="3" stroke="${COLORS.prop}" stroke-width="2" fill="${COLORS.propFill}"/>`}<line x1="${p.from[0]}" y1="${p.from[1]}" x2="${xs[0]}" y2="${ys[0]}" stroke="${COLORS.prop}" stroke-width="${lever ? 3.5 : 1.5}" stroke-linecap="round">${still ? "" : animate("x2", xs, loop, dur) + animate("y2", ys, loop, dur)}</line>${lever ? `<g transform="translate(${pt(seq[0][p.at])})">${propShape({ type: "plate" })}${still ? "" : animTranslate(seq.map(P => pt(P[p.at])), loop, dur)}</g>` : ""}`;
  }).join("");
  const floor = demo.floor === false ? "" : `<line x1="4" y1="${FLOOR + 1.5}" x2="116" y2="${FLOOR + 1.5}" stroke="${COLORS.floor}" stroke-width="2" stroke-linecap="round"/>`;
  const name = opts.label || demo.label;
  const cls = opts.cls ? ` ${opts.cls}` : "";
  return `<svg class="ex-demo-svg${cls}" viewBox="${VIEWBOX}" role="img" aria-label="${name.replace(/"/g, "&quot;")} demo"${opts.size ? ` width="${opts.size}" height="${Math.round(opts.size * 104 / 120)}"` : ""} xmlns="http://www.w3.org/2000/svg"><title>${name}</title>${floor}${fixed}${cables}${byLayer("far")}${torso}${girdles}${byLayer("body")}${head}${byLayer("near")}${attached}</svg>`;
}

/**
 * The demo block for an exercise sheet, or "" when there is none. Animated by default; reduced: true (the player's
 * device asks for less motion) shows the first and the key frame side by side instead.
 */
export function demoBlock(name, { reduced = false } = {}) {
  const id = demoIdFor(name);
  if (!id) return "";
  const d = DEMOS[id], n = d.frames.length;
  if (reduced && n > 1) {
    // A demo may mark its extreme frame (an out-and-back loop repeats a middle pose, so the middle index is not the
    // finish). Otherwise the second frame, or the middle of a cyclical motion, is shown.
    const key = n === 2 ? 1 : (d.finish ?? Math.floor(n / 2));
    const caption = n === 2 || d.finish != null ? "Finish" : "Middle";
    return `<figure class="ex-demo frames" data-demo="${id}"><div class="ex-demo-pair"><div>${demoSvg(id, { frame: 0, label: `${d.label}, start` })}<small>Start</small></div><div>${demoSvg(id, { frame: key, label: `${d.label}, ${caption.toLowerCase()}` })}<small>${caption}</small></div></div><figcaption>${d.label}</figcaption></figure>`;
  }
  return `<figure class="ex-demo" data-demo="${id}">${demoSvg(id)}<figcaption>${d.label}${n === 1 ? "" : " · demo loops"}</figcaption></figure>`;
}
