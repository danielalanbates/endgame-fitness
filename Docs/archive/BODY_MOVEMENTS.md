# Archived: "Body movements" / "Any stiff joints?" questions

Archived 2026-12-12 (Endgame Fitness 7.19.0). Daniel: "Replace body movements with Injuries".

Injuries ("Any injuries or sore spots?", `answers.injuries`) are asked in onboarding's profile step, in Build Your Program and in
the goal confirm sheet. The stiff-joint questions (shoulders, hips, ankles, upper back) are no longer asked anywhere.
`answers.rom` / `romAnswered` and the engine's mobility targeting (`program-generator.mjs` `romAreas`, `program-model.mjs`
"Range of motion" line) are untouched: saved answers still count, new players simply have none.

## To bring it back
Restore `romStep` and `pfRom` in `views-programming.mjs`, add `"rom"` back to `stepIds` in `app.mjs` (onboarding last step),
call `${romStep(s.a)}` in the builder, and restore the sheet block and `gsRom` in `views-goal-setup.mjs`.

## romStep (views-programming.mjs)
```js
/** Range-of-motion screen (WORLD_CLASS_GAPS Objective 4): tick restricted areas, mobility work targets them first. */
export function romStep(a) {
  const r = a.rom || {};
  return `<h2>🦵 Any stiff joints?</h2><p class="muted">Optional — tick areas that feel restricted and mobility work targets them first. Leave empty if everything moves well.</p>
  <div class="chips" role="group" aria-label="Restricted areas">${PG.ROM_AREAS.map(([id, label]) => `<button class="chip ${r[id] === "fail" ? "on" : ""}" data-act="pfRom" data-k="${id}" aria-pressed="${r[id] === "fail"}">${label}</button>`).join("")}</div>`;
}
```

## pfRom action
```js
  pfRom(el) { const a = form(), k = el.dataset.k; a.rom = { ...(a.rom || {}) }; a.rom[k] = a.rom[k] === "fail" ? null : "fail"; a.romAnswered = true; render(); },
```

## Goal sheet block (views-goal-setup.mjs; action gsRom toggles d.rom[k])
```html
  <h3>Body movements</h3><p class="caption">Tick any area that feels stiff or restricted. Mobility work targets those first. Leave empty if everything moves well.</p>
  <div class="chips" role="group" aria-label="Restricted areas">${PG.ROM_AREAS.map(([id, label]) => `<button type="button" class="chip ${d.rom[id] === "fail" ? "on" : ""}" data-act="gsRom" data-k="${id}" aria-pressed="${d.rom[id] === "fail"}">${esc(label)}</button>`).join("")}</div>
```
