// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
// Reports how many exercises have one of the app's own animated demos (Web/local-app/exercise-demos.mjs). https://batesai.org · help@batesai.org
//
//   node scripts/demo-coverage.mjs            prints coverage and the most-programmed moves that still have no demo
//   node scripts/demo-coverage.mjs --write    also rewrites the coverage block in Docs/EXERCISE_DEMOS.md
//
// "Programmed" coverage builds a spread of real programs (equipment x days x experience x priorities) and weights each
// exercise name by how often it appears, so it shows what players actually see. "Library" coverage is the share of the
// 876 exercises in exercise_library.json that map to a demo. Read-only unless --write is given.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as ED from "../Web/local-app/exercise-demos.mjs";
import * as PG from "../Web/local-app/program-generator.mjs";
import * as PM from "../Web/local-app/program-model.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const counts = new Map();
for (const equipment of ["Full Gym", "Home Gym", "Minimal", "Bodyweight"]) {
  for (const daysPerWeek of [2, 3, 4, 5, 6]) for (const trainingYears of [0, 1, 3, 6]) for (const shift of [0, 1, 2, 3]) {
    const a = { ...PG.defaultAnswers(), equipment, daysPerWeek, trainingYears, age: 35 };
    if (shift) a.priorities = [...PG.PRIORITY_IDS.slice(shift), ...PG.PRIORITY_IDS.slice(0, shift)];
    const t = { sessions: [], profile: {} };
    try { PM.buildFromAnswers(t, a); } catch { continue; }
    const prog = t.customProgram;
    if (!prog?.days) continue;
    for (let d = 0; d < prog.days.length; d++) for (let w = 1; w <= 4; w++) {
      for (const it of PM.dayPlan(prog, d, w)) { const n = it.baseName || it.name; counts.set(n, (counts.get(n) || 0) + 1); }
    }
  }
}
let total = 0, covered = 0;
const missing = [];
for (const [name, c] of counts) { total += c; if (ED.demoIdFor(name)) covered += c; else missing.push([name, c]); }
missing.sort((a, b) => b[1] - a[1]);

const lib = JSON.parse(fs.readFileSync(path.join(root, "Web/local-app/exercise_library.json"), "utf8")).exercises;
const libHit = lib.filter((e) => ED.demoIdFor(e.name)).length;
const pct = (a, b) => (b ? (100 * a / b).toFixed(1) : "0.0") + "%";

const lines = [
  "| Measure | Covered |",
  "| --- | --- |",
  `| Drawn demos | ${Object.keys(ED.DEMOS).length} |`,
  `| Programmed sets (weighted by how often they appear) | ${pct(covered, total)} of ${total} |`,
  `| Distinct programmed names | ${counts.size - missing.length} of ${counts.size} |`,
  `| Exercise library (876 names) | ${libHit} of ${lib.length} (${pct(libHit, lib.length)}) |`,
  "",
  "Most-programmed moves without a demo (draw these next):",
  "",
  ...(missing.length ? missing.slice(0, 15).map(([n, c]) => `- ${n} (${c})`) : ["- none"]),
];
const block = lines.join("\n");
console.log(block);

if (process.argv.includes("--write")) {
  const doc = path.join(root, "Docs/EXERCISE_DEMOS.md");
  const src = fs.readFileSync(doc, "utf8");
  const start = "<!-- coverage:start -->", end = "<!-- coverage:end -->";
  const i = src.indexOf(start), j = src.indexOf(end);
  if (i < 0 || j < 0) throw new Error("coverage markers missing in Docs/EXERCISE_DEMOS.md");
  fs.writeFileSync(doc, src.slice(0, i + start.length) + "\n" + block + "\n" + src.slice(j));
  console.log("\nUpdated Docs/EXERCISE_DEMOS.md");
}
