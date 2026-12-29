// keys.mjs — keyboard handling for the whole app (7.89.0).
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
//
// The rules: a search box filters and Enter never picks for you (the arrows move into the results); Enter saves or
// continues a form; a redraw keeps your place; an open panel keeps the keyboard until it closes.
import { firstPickIndex } from "./core.mjs";

/** The button Enter presses, by the name of the box being typed in. */
export const ENTER_ACTIONS = {
  nutGrams: "nutSearch", cfName: "nutCustom", cfNums: "nutCustom", weightKg: "nutWeigh",
  wlb: "logWeighin", pinEntry: "unlock", pin: "savePlayer", pname: "savePlayer", heroName: "saveProfile", bio: "saveProfile",
  friendCode: "addFriend", groupCode: "joinGroup", ogroupCode: "oJoinGroup", ckNote: "ckPostSave", painNote: "savePain",
  edNewEx: "edAddEx", coachMsg: "coachSend", visibleName: "visibleNameSave",
};
export function enterAction(el) {
  const d = el?.dataset || {};
  if (d.results) return d.enter || null; // a search box only runs its own search
  if (ENTER_ACTIONS[el?.name]) return ENTER_ACTIONS[el.name];
  if (d.ob) return "obNext";
  if (d.input === "needVal") return "needSave";
  return null;
}

/** Workout number boxes: Enter goes to the next one, like a spreadsheet. */
const SET_FIELDS = 'input[data-change^="set"]:not([data-change="setting"]), input[data-change="amrapExtra"], input[data-change="tabataReps"]';
/** Boxes that save as you leave them, which can redraw the page under the control you are moving to. */
const SAVES_ON_LEAVE = "input[data-change], input[data-ob], input[data-nut-setting], textarea[data-change]";
const touch = () => !!globalThis.matchMedia?.("(pointer: coarse)")?.matches;

// ---------- Redraws wait until the keyboard or finger has landed ----------
let holding = false, held = false, repaint = () => {}, timer = null;
const hold = () => { clearTimeout(timer); holding = true; };
const release = (wait = 0) => { clearTimeout(timer); timer = setTimeout(() => { holding = false; if (held) { held = false; repaint(); } }, wait); };
/** Asked by the renderer: true means "not yet", and the redraw follows on release. */
export function holdPaint() {
  if (holding) { held = true; return true; }
  held = false;
  return false;
}

// ---------- A redraw keeps your place ----------
const IDENTITY = ["name", "data-act", "data-change", "data-input", "data-ob", "data-k", "data-field", "data-ei", "data-si", "data-id", "data-v", "data-i", "data-tab", "data-meal", "data-mode", "data-rank-handle"];
const quoted = v => `"${String(v).replace(/["\\]/g, "\\$&")}"`;
/** A selector that finds the same control in the next drawing, or null when nothing marks it. */
export function focusSelector(el) {
  if (!el?.getAttribute) return null;
  const marks = IDENTITY.filter(a => el.getAttribute(a) !== null).map(a => `[${a}=${quoted(el.getAttribute(a))}]`);
  if (!marks.length) return null;
  if (el.type === "radio") marks.push(`[value=${quoted(el.value)}]`);
  return el.tagName.toLowerCase() + marks.join("");
}
function remember(root) {
  const el = root.ownerDocument.activeElement, sel = el && root.contains(el) ? focusSelector(el) : null;
  if (!sel) return null;
  let start = null, end = null;
  try { start = el.selectionStart; end = el.selectionEnd; } catch {}
  return { sel, index: [...root.querySelectorAll(sel)].indexOf(el), start, end };
}
function find(root, mark) {
  const all = mark ? root.querySelectorAll(mark.sel) : [];
  return all[mark?.index] || all[0] || null;
}
function land(el, mark) {
  if (!el) return false;
  el.focus({ preventScroll: true });
  if (mark?.start != null) try { el.setSelectionRange(mark.start, mark.end); } catch {}
  return true;
}

// ---------- A redraw the player did not ask for keeps what they typed ----------
// Some fields are only read when a button is pressed (a name, an invite code, "DELETE"). A redraw that happens by itself,
// say when a sync finishes, would put their starting text back, and the button would then send that instead.
const READ_ON_PRESS = el => el.getAttribute("data-change") === null && el.getAttribute("data-input") === null && el.getAttribute("data-ob") === null;
const NOT_TYPED = new Set(["file", "hidden", "button", "submit", "reset", "image"]);
const ticked = el => el.type === "checkbox" || el.type === "radio";
/** [what it holds, what the app drew it with] */
const stateOf = el => ticked(el) ? [el.checked, el.defaultChecked]
  : el.tagName === "SELECT" ? [el.value, ([...el.options].find(o => o.defaultSelected) || el.options[0])?.value ?? ""]
    : [el.value, el.defaultValue];
/** Every such field the player has changed: [{ sel, index, now, was }]. */
export function typedFields(root) {
  const out = [];
  for (const el of root.querySelectorAll("input, textarea, select")) {
    if (NOT_TYPED.has(el.type) || !READ_ON_PRESS(el)) continue;
    const [now, was] = stateOf(el), sel = now !== was ? focusSelector(el) : null;
    if (sel) out.push({ sel, index: [...root.querySelectorAll(sel)].indexOf(el), now, was });
  }
  return out;
}
/** Puts each one back in the new drawing, unless the app itself now draws that field with something else. */
export function restoreTyped(root, fields) {
  for (const f of fields) {
    const all = root.querySelectorAll(f.sel), el = all[f.index] || null;
    if (!el) continue;
    const [now, was] = stateOf(el);
    if (now !== was || was !== f.was) continue;
    if (ticked(el)) el.checked = f.now; else el.value = f.now;
  }
}

// ---------- Panels ----------
let panelName = null, opener = null;
const openPanel = doc => doc.querySelector(".sheet-wrap, .alert-wrap");
const FOCUSABLE = 'button, a[href], input:not([type="hidden"]):not([hidden]), select, textarea, summary, label.btn, [tabindex]:not([tabindex="-1"])';
const reachable = box => [...box.querySelectorAll(FOCUSABLE)].filter(e => !e.disabled && e.getClientRects().length);

/** Wraps one redraw: keeps focus where it was, moves it into a panel that just opened, and back when it closes. */
export function keepPlace(root, sheetName, draw) {
  const mark = remember(root), inside = !!openPanel(root.ownerDocument)?.contains(root.ownerDocument.activeElement);
  draw();
  root.querySelectorAll("label.btn").forEach(l => { l.tabIndex = 0; }); // "Import…" buttons are labels: reachable too
  const name = sheetName || null;
  if (name !== panelName) {
    const box = openPanel(root.ownerDocument);
    if (name && box) {
      if (!panelName) opener = mark;
      const panel = box.querySelector(".sheet, .alert") || box;
      panel.tabIndex = -1;
      land((!touch() && box.querySelector("[autofocus]")) || panel); // phones: no keyboard popping up by itself
    } else if (!name) { land(find(root, opener), opener); opener = null; }
    panelName = name;
    return;
  }
  if (root.contains(root.ownerDocument.activeElement)) return;
  if (land(find(root, mark), mark) || !inside) return;
  const panel = openPanel(root.ownerDocument)?.querySelector(".sheet, .alert"); // the control is gone: stay in the panel
  if (panel) { panel.tabIndex = -1; land(panel); }
}

// ---------- Keys ----------
const resultButtons = (doc, id) => [...(doc.getElementById(id)?.querySelectorAll("button") || [])].filter(b => !b.disabled);
/** Clicks the nearest button with this action, looking outward from the box. */
function press(from, act) {
  for (let n = from.parentElement; n; n = n.parentElement) {
    const b = n.querySelector(`[data-act="${act}"]`);
    if (b) { b.click(); return true; }
  }
  return false;
}
/** One key press. True when it was dealt with here. */
export function onSmartKey(e, doc = globalThis.document) {
  const t = e.target;
  if (!t?.matches || e.isComposing || e.metaKey || e.ctrlKey || e.altKey) return false;
  const done = () => { e.preventDefault(); e.stopPropagation(); return true; };

  if (e.key === "Tab") {
    if (t.matches(SAVES_ON_LEAVE)) { hold(); release(); }
    const box = openPanel(doc), list = box ? reachable(box) : [];
    if (!list.length) return false;
    const edge = e.shiftKey ? list[0] : list.at(-1);
    if (t !== edge && box.contains(t) && !t.matches(".sheet, .alert")) return false;
    (e.shiftKey ? list.at(-1) : list[0]).focus();
    return done();
  }

  if (t.matches("input[data-results]")) { // a search box
    if (e.key === "Enter") {
      if (t.dataset.enter) press(t, t.dataset.enter);
      else if (touch()) t.blur(); // put the phone keyboard away so the results show
      return done();
    }
    if (e.key === "ArrowDown") {
      const rows = resultButtons(doc, t.dataset.results), i = firstPickIndex(rows.map(b => b.dataset.id || b.dataset.name || ""));
      if (i < 0) return false;
      rows[i].focus();
      return done();
    }
    if (e.key === "Escape" && t.value) { // first Esc clears the search, the next one closes the panel
      t.value = "";
      t.dispatchEvent(new t.ownerDocument.defaultView.Event("input", { bubbles: true }));
      return done();
    }
    return false;
  }

  const search = [...doc.querySelectorAll("input[data-results]")].find(i => doc.getElementById(i.dataset.results)?.contains(t));
  // ...but not when typing in the row's own quantity box or unit picker: those live inside the results too, and
  // stealing their keystrokes (Backspace included) is what kept kicking the player back to the search box.
  if (search && !/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) { // on a result
    const rows = resultButtons(doc, search.dataset.results), i = rows.indexOf(t);
    if (e.key === "ArrowDown") { rows[Math.min(rows.length - 1, i + 1)]?.focus(); return done(); }
    if (e.key === "ArrowUp") { (i > 0 ? rows[i - 1] : search).focus(); return done(); }
    if ((e.key.length === 1 && e.key !== " ") || e.key === "Backspace") search.focus(); // keep typing
    return false;
  }

  if ((e.key === "Enter" || e.key === " ") && t.matches("label.btn")) { t.querySelector("input")?.click(); return done(); }

  if (e.key !== "Enter" || e.shiftKey || !t.matches("input, textarea") || ["checkbox", "radio", "file", "button", "submit"].includes(t.type)) return false;
  const act = enterAction(t);
  if (act) { done(); press(t, act); return true; }
  if (t.matches(SET_FIELDS)) {
    const list = [...doc.querySelectorAll(SET_FIELDS)].filter(x => x.getClientRects().length), next = list[list.indexOf(t) + 1];
    hold();
    if (next) { next.focus(); next.select?.(); } else t.blur();
    release();
    return done();
  }
  return false;
}

export function initKeys(redraw, doc = globalThis.document) {
  repaint = redraw;
  if (!doc?.addEventListener) return;
  doc.addEventListener("keydown", e => onSmartKey(e, doc), true);
  // Tapping or clicking from a box that saves onto a button: don't redraw the button away before the click lands.
  doc.addEventListener("pointerdown", e => { const a = doc.activeElement; if (a?.matches?.(SAVES_ON_LEAVE) && e.target !== a) hold(); }, true);
  // On a touch screen the box is left (and saves) only after the finger lifts, so wait for the click before redrawing.
  doc.addEventListener("pointerup", () => { if (holding) release(400); }, true);
  doc.addEventListener("pointercancel", () => { if (holding) release(); }, true);
  doc.addEventListener("click", () => { if (holding) { holding = false; release(); } }, true);
}
