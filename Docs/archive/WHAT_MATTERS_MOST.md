# Archived: "What matters most?" (priority ranking in Build Your Program)

**Restored 2026-12-18 in 7.63.0** as "Set my own priorities", the alternative to following a goal (Daniel: "the user has to pick between a goal or customizing it themselves"). Live code: `prioritiesStep`, `pfRank` and the drag block in `views-programming.mjs`, with Forge icons in place of the emoji below. This page keeps the 7.17.0 version for reference.

Archived 2026-12-12 (Endgame Fitness 7.18.0). Daniel: "Build your program no longer needs the what matters most
functions. You can archive that."

## Why it went
The goal now sets the priorities (`goals.mjs` `applyGoalToAnswers` puts the goal's priorities first), so ranking them by hand
in Build Your Program was a second, competing question. `answers.priorities` still exists and still drives the engine
(`program-generator.mjs`, `program-model.mjs`); only the ranking screen was removed. Players with no goal keep a default order.

## To bring it back
Paste `prioritiesStep` back into `Web/local-app/views-programming.mjs`, call `${prioritiesStep(s.a)}` first in `builderSheet`,
restore the `pfRank` action and the drag-to-rank block, restore the `.rank-*` CSS (and update the `?v=css-` hash in
`index.html` and `sw.js`), and restore the two browser tests that used it (priority order changes the program; touch-drag).

## prioritiesStep (views-programming.mjs)
```js
export function prioritiesStep(a) {
  return `<h2>🎯 What matters most?</h2><p class="muted">Drag the ⠿ handle or use the arrows to rank. <b>Your top 3 shape your program most</b>: exercise choice, reps, weekly sets and the mesocycle.</p>
  <ol class="rank-list" data-rank-list aria-label="Priorities, most important first">${a.priorities.map((id, i) => { const p = label(id); return `<li class="rank-item ${i < 3 ? "top" : ""}" data-rank="${i}" data-id="${id}">
    <button type="button" class="rank-handle" data-rank-handle="${i}" aria-label="Reorder ${esc(p.label)}, position ${i + 1} of ${a.priorities.length}. Drag, or press the up and down arrow keys.">⠿</button>
    <span class="rank-n">${i + 1}</span><span class="rank-ic" aria-hidden="true">${p.icon}</span><b>${esc(p.label)}</b>
    <span class="rank-btns"><button class="btn sm" data-act="pfRank" data-i="${i}" data-d="-1" ${i === 0 ? "disabled" : ""} aria-label="Move ${esc(p.label)} up">▲</button><button class="btn sm" data-act="pfRank" data-i="${i}" data-d="1" ${i === a.priorities.length - 1 ? "disabled" : ""} aria-label="Move ${esc(p.label)} down">▼</button></span></li>`; }).join("")}</ol>`;
}
```

## pfRank action
```js
  pfRank(el) { const a = form(); move(a.priorities, Number(el.dataset.i), Number(el.dataset.i) + Number(el.dataset.d)); a.ranked = true; render(); },
```

## Drag-to-rank (pointer events + arrow keys)
```js
// ---------- Drag-to-rank: pointer events (mouse, pen and touch) on the ⠿ handle, plus arrow keys ----------
if (globalThis.document && !globalThis.__rankDrag) {
  globalThis.__rankDrag = true;
  let drag = null;
  const commit = () => {
    const order = [...drag.list.querySelectorAll("[data-rank]")].map(x => x.dataset.id), moved = drag.moved;
    drag.li.classList.remove("dragging"); drag = null;
    const a = form();
    if (moved && a) { a.priorities = order; a.ranked = true; }
    render();
  };
  document.addEventListener("pointerdown", e => {
    const h = e.target.closest?.("[data-rank-handle]");
    if (!h || e.button > 0) return;
    const li = h.closest("[data-rank]");
    e.preventDefault();
    drag = { li, list: li.parentElement, id: e.pointerId, moved: false };
    li.classList.add("dragging");
    try { h.setPointerCapture(e.pointerId); } catch {}
  });
  document.addEventListener("pointermove", e => {
    if (!drag || e.pointerId !== drag.id) return;
    e.preventDefault();
    const over = [...drag.list.querySelectorAll("[data-rank]")].find(x => { if (x === drag.li) return false; const r = x.getBoundingClientRect(); return e.clientY >= r.top && e.clientY <= r.bottom; });
    if (!over) return;
    const r = over.getBoundingClientRect(), ref = e.clientY > r.top + r.height / 2 ? over.nextElementSibling : over;
    if (ref !== drag.li && ref !== drag.li.nextElementSibling) { drag.list.insertBefore(drag.li, ref); drag.moved = true; }
    else if (ref === null && drag.list.lastElementChild !== drag.li) { drag.list.appendChild(drag.li); drag.moved = true; }
  }, { passive: false });
  const end = e => { if (drag && e.pointerId === drag.id) commit(); };
  document.addEventListener("pointerup", end);
  document.addEventListener("pointercancel", end);
  document.addEventListener("keydown", e => {
    const h = e.target.closest?.("[data-rank-handle]");
    if (!h || !["ArrowUp", "ArrowDown"].includes(e.key)) return;
    e.preventDefault();
    const a = form(), i = Number(h.dataset.rankHandle), j = i + (e.key === "ArrowUp" ? -1 : 1);
    if (!a || j < 0 || j >= a.priorities.length) return;
    move(a.priorities, i, j); a.ranked = true; render();
    document.querySelector(`[data-rank-handle="${j}"]`)?.focus();
  });
}
```

## CSS (style.css)
```css
.rank-list { list-style: none; padding: 0; margin: 8px 0; display: grid; gap: 6px; }
.rank-item { display: flex; align-items: center; gap: 8px; padding: 6px 8px; border-radius: 12px; background: rgb(148 102 237 / .1); min-height: 48px; }
.rank-item.top { background: rgb(148 102 237 / .2); }
.rank-item.dragging { opacity: .6; outline: 2px dashed var(--purple); }
.rank-handle { flex: none; width: 36px; min-height: 44px; border: 0; border-radius: 8px; background: transparent; color: var(--muted); font-size: 1.2rem; cursor: grab; touch-action: none; user-select: none; -webkit-user-select: none; }
.rank-handle:focus-visible { outline: 2px solid var(--purple); }
.rank-ic { flex: none; }
.rank-item b { flex: 1; min-width: 0; }
.rank-n { width: 24px; height: 24px; border-radius: 50%; display: grid; place-items: center; background: var(--purple); color: #fff; font-weight: 700; font-size: .85rem; flex: none; }
.rank-btns { display: flex; gap: 4px; flex: none; } .rank-btns .btn { min-width: 40px; min-height: 40px; }
```
