// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
// One static page per goal (plus the index and sitemap) so people searching for a goal can find it (7.88.0).
// Everything on a page comes from the app itself: the goal catalog and the real program generator. build-web.mjs
// writes them into build/web/goals/; no JavaScript is needed to read them.
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { NOT_A_PRO } from "../Web/local-app/waiver.mjs";

const APP = new URL("../Web/local-app/", import.meta.url);
const SITE = "https://endgamefitness.app/";
const SAMPLE = { level: "beginner", days: 4, minutes: 60, gear: "Full Gym" };
const WHEN = Date.UTC(2026, 11, 21, 12); // a fixed date, so a rebuild with no changes gives the same pages

const short = s => (s.length <= 155 ? s : s.slice(0, s.lastIndexOf(" ", 152)) + "…");

/** One benchmark at one level (0-3) in words, or "" when it asks nothing there. */
export function benchmarkLine(b, level) {
  if (b.informational) return "";
  if (b.rel) return `${b.label}: ${b.rel[0][level]}× body weight for men, ${b.rel[1][level]}× for women`;
  if (b.sexBy) return b.sexBy[0][level] ? `${b.label}: ${b.sexBy[0][level]} for men, ${b.sexBy[1][level]} for women` : "";
  const n = b.by?.[level];
  if (!n) return "";
  if (b.kind === "skill") return b.label;
  return `${b.label}: ${n}${b.unit === "min" ? " min" : ""}`;
}

/** { "goals/run-5k.html": html, "goals/index.html": html, "sitemap.xml": xml } */
export async function goalPages() {
  const load = name => import(new URL(name, APP));
  const [GL, { GOAL_TREE, LEVELS }, landing, { icon, iconizeHtml }, { esc }, { dragonSprite }] = await Promise.all(
    ["goals.mjs", "goal-catalog.mjs", "views-landing.mjs", "icons.mjs", "core.mjs", "dragon-sprites.mjs"].map(load));
  const areaDragon = id => ({ running: "run", strength: "lift", physique: "flex", bodycomp: "flex", functional: "fight", endurance: "ride", combat: "fight", sports: "run", outdoors: "run", mobility: "stretch", health: "stretch", tactical: "fight" }[id] || "lift");
  const hash = async name => createHash("sha256").update(await readFile(new URL(name, APP))).digest("hex").slice(0, 8);
  const css = `<link rel="stylesheet" href="../style.css?v=css-${await hash("style.css")}"><link rel="stylesheet" href="../landing.css?v=css-${await hash("landing.css")}">`;
  const areaOf = g => GL.pathTo(g.id)[0];
  const goalsIn = area => GL.PURSUIT_GOALS.filter(g => areaOf(g).id === area.id);
  const json = data => `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, "\\u003c")}</script>`;
  const crumbs = list => json({ "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: list.map(([name, path], i) => ({ "@type": "ListItem", position: i + 1, name, item: SITE + path })) });

  const shell = ({ path, title, description, data, cta, body }) => iconizeHtml(`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="#0A0C0B">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${SITE}${path}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Endgame Fitness">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${SITE}${path}">
<meta property="og:image" content="${SITE}og.jpg">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="../dragon-logo.webp">
${css}
${data}
</head>
<body>
<main class="lp lp-static">
<nav class="lp-nav" aria-label="Site"><div class="lp-wrap"><a class="lp-brand" href="../"><img src="../dragon-logo.webp" alt="" width="34" height="44"><b>Endgame Fitness</b></a>
<div class="lp-links"><a href="./">All goals</a><a href="../">Home</a></div>
<div class="lp-nav-cta"><a class="lp-btn primary sm" href="${cta}">Start free</a></div></div></nav>
${body}
<footer class="lp-foot"><div class="lp-wrap"><p>© 2026 Daniel Bates / Bates LLC. All rights reserved.</p><nav aria-label="Footer"><a href="../">Home</a><a href="./">All goals</a><a href="../terms.html">Terms of use</a><a href="../privacy.html">Privacy and data</a><a href="mailto:help@batesai.org">help@batesai.org</a><a href="https://batesai.org" rel="noopener">batesai.org</a></nav><small>${NOT_A_PRO}</small></div></footer>
</main>
</body>
</html>
`);

  const section = (head, sub, body, cls = "") => `<section class="lp-sec ${cls}"><div class="lp-wrap"><header class="lp-sec-head"><h2>${head}</h2>${sub ? `<p>${sub}</p>` : ""}</header>${body}</div></section>`;
  const pages = {};

  for (const goal of GL.PURSUIT_GOALS) {
    const area = areaOf(goal), path = `goals/${goal.id}`, start = `../#goal=${goal.id}`;
    const plan = landing.previewPlan({ ...SAMPLE, goal: goal.id }, WHEN);
    const levels = LEVELS.map((level, i) => {
      const lines = GL.benchmarksFor(goal.id, level.id).map(b => benchmarkLine(b, i)).filter(Boolean);
      return `<div class="lp-card"><h4>Level ${i + 1} · ${esc(level.name)}</h4><ul>${lines.map(l => `<li>${esc(l)}</li>`).join("")}</ul></div>`;
    }).join("");
    const related = goalsIn(area).filter(g => g.id !== goal.id);
    pages[path + ".html"] = shell({
      path, cta: start,
      title: `${goal.name}: free custom training program | Endgame Fitness`,
      description: short(`${goal.blurb} A free program built around your days, time, equipment and injuries, with four levels to earn.`),
      data: crumbs([["Endgame Fitness", ""], ["Goals", "goals/"], [goal.name, path]]),
      body: `<header class="lp-hero lp-goal-hero"><div class="lp-wrap">
<p class="lp-crumbs"><a href="./">Goals</a> ${icon("arrow", { size: 14 })} ${esc(area.name)}</p>
<div class="lp-goal-dragon">${dragonSprite(areaDragon(area.id), `${esc(area.name)} dragon`)}</div>
<h1>${esc(goal.name)}</h1>
<p class="lp-lead">${esc(goal.blurb)} Endgame builds the program for it around your days, your time, your equipment and your injuries, then adjusts as you train.</p>
<div class="lp-cta"><a class="lp-btn primary lg" href="${start}">Program this for me ${icon("arrow")}</a></div>
<p class="lp-fine">Free for life for beta members. No card, no account needed to start.</p>
</div></header>
${section("An example first week", `Built by the app's own generator for a new lifter with ${SAMPLE.days} days, ${SAMPLE.minutes} minutes and a full gym. Yours is built from your answers.`, `<div class="lp-week">${landing.weekHtml(plan, { actions: false })}</div>`, "alt")}
${section("Four levels to earn", "Everyone starts at level 1. Meet the targets and the next level, and your program, step up.", `<div class="lp-levels">${levels}</div><p class="lp-honesty">${esc(GL.GOAL_HONESTY)}</p>`)}
${related.length ? section(`More ${esc(area.name.toLowerCase())} goals`, "", `<ul class="lp-related">${related.map(g => `<li><a href="./${g.id}">${esc(g.name)}</a></li>`).join("")}</ul>`, "alt") : ""}
<section class="lp-final"><div class="lp-wrap"><h2>Your first session is a few questions away</h2><div class="lp-cta"><a class="lp-btn primary lg" href="${start}">Program this for me ${icon("arrow")}</a></div></div></section>`,
    });
  }

  pages["goals/index.html"] = shell({
    path: "goals/", cta: "../",
    title: `${GL.PURSUIT_GOALS.length} training goals, each with a free custom program | Endgame Fitness`,
    description: "Running, strength, muscle, fat loss, sports, mobility, healthy aging, tactical tests and more. Pick a goal and get the program for it, free.",
    data: crumbs([["Endgame Fitness", ""], ["Goals", "goals/"]]),
    body: `<header class="lp-hero lp-goal-hero"><div class="lp-wrap"><h1>Pick your endgame</h1>
<p class="lp-lead">${GL.PURSUIT_GOALS.length} goals, each with four levels and a program built around you. Open one to see what it trains.</p></div></header>
${GOAL_TREE.map((area, i) => section(esc(area.name), "", `<div class="lp-goal-dragon sm">${dragonSprite(areaDragon(area.id), `${esc(area.name)} dragon`)}</div><ul class="lp-related">${goalsIn(area).map(g => `<li><a href="./${g.id}">${esc(g.name)}</a></li>`).join("")}</ul>`, i % 2 ? "alt" : "")).join("\n")}`,
  });

  pages["sitemap.xml"] = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${["", "goals/", ...GL.PURSUIT_GOALS.map(g => `goals/${g.id}`)].map(p => `  <url><loc>${SITE}${p}</loc></url>`).join("\n")}
</urlset>
`;
  return pages;
}
