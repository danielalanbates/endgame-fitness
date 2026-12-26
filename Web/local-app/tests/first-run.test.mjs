// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
// Guided first-run setup (7.62.0): a step header with "why we ask", a skip path after the waiver that builds a starter
// plan, a Home card to finish setup later, and a dismissible "Save your progress" card for device-only players.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as PG from "../program-generator.mjs";
import * as PM from "../program-model.mjs";
import * as GL from "../goals.mjs";

const read = f => readFileSync(new URL("../" + f, import.meta.url), "utf8");
const app = read("app.mjs"), prog = read("views-programming.mjs"), css = read("style.css");

test("every onboarding step has a title and a line saying what it is for, shown as Step N of M", () => {
  const ids = /const stepIds = o => \[([^\]]+)\]/.exec(app)[1].match(/"(\w+)"/g).map(s => s.slice(1, -1));
  const info = /const STEP_INFO = \{([\s\S]*?)\n\};/.exec(app)[1];
  for (const id of ids) assert.match(info, new RegExp(`\\b${id}: \\["[^"]+", "[^"]+"\\]`), `${id} has no step info`);
  assert.match(app, /Step \$\{o\.step \+ 1\} of \$\{ids\.length\} · /);
  assert.match(app, /class="ob-why">\$\{esc\(why\)\}/);
  for (const cls of [".ob-head", ".ob-step", ".ob-why", ".ob-skip"]) assert.ok(css.includes(cls), `${cls} is styled`);
  assert.doesNotMatch(css.slice(css.indexOf("/* Guided first-run setup")), /#[0-9a-f]{3,8}\b|rgb\(/i, "setup styles use theme tokens only");
});

test("skip is offered only after the waiver is accepted, never on the waiver or the last step", () => {
  assert.match(app, /const canSkip = o\.waiver && o\.step > 0 && id !== "profile"/);
  const skip = /obSkip\(\) \{([\s\S]*?)\n  \},/.exec(app)[1];
  assert.match(skip, /if \(!o\.waiver\) return;/, "the action itself refuses without the waiver");
  assert.match(skip, /finishOnboarding\(\{ skipped: true \}\)/);
  assert.match(skip, /o\.goalSkipped = true/);
});

test("the starter plan a skip builds is a real program (defaults: age 30, beginner, chosen equipment)", () => {
  for (const equipment of ["Full Gym", "Bodyweight"]) {
    const o = { ...PG.defaultAnswers(), units: "imperial", age: 30, weight: "170", goalSkipped: true, experience: "Beginner", equipment, trainingYears: PM.yearsFor("Beginner") };
    const t = { sessions: [], profile: {} };
    PM.buildFromAnswers(t, { ...GL.applyGoalToAnswers(o, null), goalConfirmed: null });
    assert.ok(t.customProgram?.days?.length > 0, `${equipment}: a program with training days`);
    assert.ok(t.schedule?.length > 0, `${equipment}: a schedule to follow`);
  }
});

test("Finish your setup shows after a skip and clears on a rebuild or dismiss; existing players are never sent back through setup", () => {
  assert.match(app, /if \(skipped\) t\.setupSkipped = true; else delete t\.setupSkipped;/);
  assert.match(app, /const finish = t\.setupSkipped \?/);
  assert.match(app, /dismissSetup\(\) \{ delete T\(\)\.setupSkipped;/);
  assert.match(prog, /delete t\.setupSkipped; \/\/ a rebuild/);
  assert.equal((app.match(/\$\{setupBanner\(\)\}/g) || []).length, 2, "both Home layouts show the banner");
  assert.match(app, /const setupBanner = \(\) => firstBanner\(\[\.\.\.setupCards\(\), reviewCard\(\), goalPromptCard\(\)\]\)/, "one banner at a time, the setup cards first (8.16.0)");
  assert.match(app, /else if \(!L\.game\(store, p\.id\)\.onboarded\) ui\.stage = /, "setup runs only for players who have not finished it");
});

test("Save your progress is for device-only players with training logged, links Google sign-in, and can be dismissed", () => {
  assert.match(app, /const save = !ui\.user && store\.deviceOnly && !store\.saveHintDismissed && t\.sessions\.length > 0/);
  assert.match(app, /\$\{signInUrl\("google"\)\}">Sign In with Google/, "save card signs in from wherever the app is served");
  assert.match(app, /dismissSaveHint\(\) \{ store\.saveHintDismissed = true;/);
});

test("the real-device check is documented and linked from the release steps", () => {
  const rd = readFileSync(new URL("../../../Docs/REAL_DEVICE_CHECK.md", import.meta.url), "utf8");
  const handoff = readFileSync(new URL("../../../HANDOFF_MUSE.md", import.meta.url), "utf8");
  const shots = readFileSync(new URL("../../../scripts/release-screenshots.mjs", import.meta.url), "utf8");
  const pkg = readFileSync(new URL("../../../package.json", import.meta.url), "utf8");
  assert.match(rd, /release-screenshots\.mjs/);
  assert.match(rd, /390 × 844[\s\S]*1440 × 900/);
  assert.match(handoff, /Docs\/REAL_DEVICE_CHECK\.md/);
  assert.match(shots, /Copyright © 2026 Daniel Bates/);
  assert.doesNotMatch(pkg, /playwright/i, "Playwright stays out of the repo's dependencies");
});
