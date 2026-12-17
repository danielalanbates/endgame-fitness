# Auto-finish, and timer sound that cannot fail silently (7.32.0)

Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org

Daniel, Dec 15, 2026: "The Tabata isn't doing any sounds." and "When a user finishes the last exercise of a workout, and all of them are either skipped or done, it should automatically advance to the next workout, and it should congratulate them."

## Finish by itself (`auto-finish.mjs`, `views-train.mjs`)

- An exercise is **resolved** when it was skipped or every set is done. A Tabata or AMRAP counts once it has been logged (they log the rounds done, not a fixed number of sets). Folding a card away does **not** count as done.
- The workout is **resolved** when every exercise is resolved and at least one set was done. All skipped with nothing done = nothing to save, so it does not finish by itself.
- After anything that can complete the last open exercise (`toggleSet`, a logged Tabata, Skip, a pain skip/swap, deleting the last open set) `autoFinishCheck()` shows a green bar fixed to the bottom of the screen ("🎉 Every exercise is done, saving your workout…") with **Not yet** and **Finish now**. It runs for 4 seconds, then calls the normal `finishWorkout`, so the quick after-workout check-in still comes first when it is on, then the summary.
- **Not yet** sets `a.noAutoFinish` for that workout (saved with it): the bar does not come back and the Finish button works as before. Undoing a set during the countdown cancels it (the timer re-checks before it fires). It also holds back while a sheet is open.
- Open warm-up drills count as open exercises: the player taps "Warm-ups done" or skips them, or presses Finish.
- The "Last exercise done. Tap Finish" note is no longer shown when the bar takes over (`afterSetRest`).
- **Next workout:** `nextWorkout(t, session)` gives the entry after the one just done: the next day of a days-on / days-off cycle (`rollingState().nextEntry`), else the next schedule entry, wrapping round. `finishSession` sets `ui.browseIdx` to it, so the Workouts page already shows it, and the summary says "Next workout: Thursday · Lower Body…". An unscheduled workout (empty, recovery) moves nothing.
- **Congratulation:** the summary opens with "🎉 Workout complete. Great work!" (plus "You did every planned set." when the plan was fully done), on top of the existing confetti and XP count-up. A skipped exercise is not reported as "left out".

## Timer sound (`sound.mjs`)

Findings from a real-browser check (Chromium, real `AudioContext`): the Tabata does ask for every beep and the context runs, so a silent Tabata comes from the phone or the saved profile, not from the timer logic. Three causes are now closed:

1. **A saved profile without the sound setting was silent.** Old profiles have no `restSound` value; the code treated that as off, while a new profile has it on. `soundOn(settings)` (`restSound !== false`) is now used by the rest timer, the Tabata, the exercise timers, their buttons and the Settings switch.
2. **iPhone silent switch.** Web Audio is muted while the ring/silent switch is on. `audioCtx()` now asks Safari for the "playback" audio session (`navigator.audioSession.type`, Safari 16.4+), and on older iPhones plays a silent looping clip made on the spot. It also resumes a context in the "interrupted" state (after a call).
3. **Failing silently.** `warnIfMuted` runs 0.7 s after a Tabata or exercise timer starts; if the audio context is still not running it says so in a notice ("The timer can't play sound right now… Tap a beep under 'What the beeps mean' to test it").

4. **Music (7.34.0).** Daniel: "if it is going to pause my now playing, tell it to resume when the sound effect is done." The "playback" session pauses other audio for good (W3C Audio Session note), and 7.32.0 held it, and the looping silent clip, for as long as the page was open. Now `playTones` takes the session only for the length of the beeps (`lease`) and hands it back `SESSION_TAIL_MS` (600 ms) after the last tone (`type = "auto"`, clip paused), which is what lets the music app resume. A fresh session starts its first tone `SESSION_LEAD_S` (0.12 s) late so the first milliseconds are not muted; opening the audio context in a tap takes nothing; the session is also handed back on `pagehide`. Beeps that overlap share one hold. The Settings caption under the sound switch says it. Tests: `tests/sound-session.test.mjs`. Considered and not used: `"transient-solo"` (the spec's "pause others, resume them after"); WebKit may map it to the ring-switch-muted category, which would bring the silent timer back, so it needs a real iPhone to try. A "let music keep playing under the beeps" setting (the `"ambient"` type: never pauses, but the silent switch mutes the beeps) is a possible follow-up.
5. **Music, why 7.34.0 did not work, and the fix (7.39.0).** Daniel, after a workout on his iPhone: "It still isn't resuming what was currently playing". Reading WebKit's source (main, 2026-12-16): `AudioSessionCocoa::tryToSetActiveInternal` deactivates with `setActive:NO withOptions:0`, never `NotifyOthersOnDeactivation`, so iOS never tells Music, Spotify or a podcast app it may resume; and `DOMAudioSession.cpp` maps `"playback"` → Playback (interrupts), `"transient"` and `"ambient"` → Ambient (mixes, silent switch mutes), `"transient-solo"` → SoloAmbient (interrupts, silent switch mutes), `"auto"` with only Web Audio → Ambient (`MediaSessionManagerCocoa.mm`). No category options such as DuckOthers are set. So a page that pauses someone's music can never restart it, and nothing in the page can change that (closing or suspending the AudioContext does not add the flag). The fix: by default beeps **mix** (`type = "ambient"`, no silent clip): the music never stops and the beeps play over it, at the usual volume (not ducked). Cost: with the silent switch on, beeps are silent. Settings → **"Beep even with the silent switch on (pauses your music)"** (`settings.beepOnSilent`, off by default) brings back item 4's behaviour for people who want that. `playTones(tones, settings)` / `audioCtx(settings)`; tests in `tests/sound-session.test.mjs`. Not checked on a real iPhone.

Not verifiable without a real phone: whether the silent-switch fix works on Daniel's iPhone. The next AI should ask him to try the Tabata with the switch on silent and report what the notice says.

Tests: `tests/auto-finish.test.mjs` (logic, sound default), e2e "tabata sound" ×2 and "auto-finish" ×2 (screenshots 60–62).

## Not done / ideas

- A visual flash on phase changes for people who cannot hear the beeps (the card colours already change).
- A setting to turn auto-finish off for good (today: "Not yet" per workout).
- (Done 7.34.0) The silent clip on older iPhones now plays only while a beep does.
- Real-phone check that a music app resumes after a beep (Apple Music, Spotify, podcasts differ); try `"transient-solo"` there.
