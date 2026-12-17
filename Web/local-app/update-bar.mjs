// update-bar.mjs — the "A new version is ready" prompt.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
//
// Before 7.38.0 the bar sat inside the flex row of .shell, so on a phone it was squeezed into a thin purple
// column beside the page, and its "Reload" button means nothing in an app installed on the home screen
// (there is no browser reload there). Daniel (2026-12-16): "The reload button should be different for mobile versions."
//
// Now (style.css, .updatebar):
// - Phones and small screens (the bottom-tab layout): a card that floats just above the tab bar, a full-width
//   "Update" button at least 48 px tall for a thumb, and "Not now" to hide it. Timers sit at the top of the
//   page, so the card never covers them.
// - Big screens (the sidebar layout): a small card at the top right with "Reload", out of the page flow.
// - Never during a workout: the prompt waits until the workout is finished, and a new service worker taking
//   over mid-workout no longer reloads the page by itself (it shows the prompt once the workout is done).

/** True while reloading would interrupt something: a workout in progress (its timers included) or a running Tabata. */
export function updateBusy(t, ui) {
  return !!(t?.active || ui?.tabata?.running);
}

/** Whether the prompt shows now: an update is ready, the player hasn't said "Not now", and nothing would be interrupted. */
export function showUpdateBar(ui, t) {
  return !!ui?.updateReady && !ui.updateDismissed && !updateBusy(t, ui);
}

/** The prompt's markup. Phones see "Update", big screens "Reload" (CSS picks one); both run the same action. */
export function updateBarHtml() {
  return `<div class="updatebar" role="status" aria-live="polite">`
    + `<span class="ub-text"><b>A new version is ready.</b><small class="ub-sub">Takes a second. Your workouts are saved.</small></span>`
    + `<span class="ub-btns"><button class="btn ub-later" data-act="dismissUpdate">Not now</button>`
    + `<button class="btn primary ub-go" data-act="reloadApp"><span class="ub-phone">Update</span><span class="ub-desk">Reload</span></button></span></div>`;
}
