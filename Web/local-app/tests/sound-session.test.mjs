// sound-session.test.mjs — a beep holds the phone's audio session only while it plays, so the player's music can resume after it.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
//
// Daniel, 2026-12-16: "if it is going to pause my now playing, tell it to resume when the sound effect is done."
// 7.32.0 asked Safari for the "playback" audio session when a timer started and never gave it back, and "playback" pauses other audio
// for good (W3C Audio Session note). Now `playTones` takes the session for the length of the tones and hands it back (type "auto")
// SESSION_TAIL_MS after the last one. Real music apps resuming needs a real phone; these tests cover the page's half.
// 7.39.0 ("It still isn't resuming what was currently playing"): WebKit hands the session back without telling other apps they may
// resume, so a paused song stays paused whatever the page does. By default beeps now MIX with the music ("ambient": never paused);
// the old hold-and-hand-back way is only used with Settings → "Beep even with the silent switch on" (LOUD below).
import test, { mock } from "node:test";
import assert from "node:assert/strict";

const types = [];
let session;
const osc = () => ({ type: "", frequency: { value: 0 }, connect() {}, start(at) { this.at = at; }, stop() {} });
class FakeCtx {
  constructor() { this.state = "running"; this.currentTime = 10; this.destination = {}; FakeCtx.made = (FakeCtx.made || 0) + 1; }
  resume() { this.state = "running"; return Promise.resolve(); }
  createOscillator() { const o = osc(); (FakeCtx.oscs ||= []).push(o); return o; }
  createGain() { return { connect() {}, gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} } }; }
}
function installPhone({ audioSession = true, ua = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)" } = {}) {
  types.length = 0; FakeCtx.oscs = [];
  session = { _type: "auto", get type() { return this._type; }, set type(v) { this._type = v; types.push(v); } };
  Object.defineProperty(globalThis, "navigator", { value: { userAgent: ua, ...(audioSession ? { audioSession: session } : {}) }, configurable: true, writable: true });
  globalThis.AudioContext = FakeCtx;
}
const S = await import("../sound.mjs");
test.afterEach(() => S.endSession());
const beep = (len = 0.2) => [{ hz: 880, at: 0, len }];
const LOUD = { beepOnSilent: true, restSound: true }, MIX = { restSound: true };

test("by default a beep mixes with the player's music: the session is \"ambient\" and never \"playback\"", () => {
  mock.timers.enable({ apis: ["setTimeout", "Date"] });
  try {
    installPhone();
    S.audioCtx(MIX);
    S.playTones(beep(0.2), MIX);
    S.playTones(beep(0.2), MIX);
    mock.timers.tick(5000);
    assert.equal(session.type, "ambient", "WebKit maps ambient to the iPhone Ambient category, which mixes with Music, Spotify and podcasts");
    assert.ok(!types.includes("playback"), "never asks for playback, which pauses the music and cannot restart it");
    assert.equal(S.sessionHeld(), false); assert.equal(S.mixing(), true);
    assert.deepEqual(types, ["ambient"], "set once, not flapping per beep");
  } finally { mock.timers.reset(); }
});

test("a page with no saved choice mixes, and switching the setting off again goes back to mixing", () => {
  mock.timers.enable({ apis: ["setTimeout", "Date"] });
  try {
    installPhone();
    S.playTones(beep(), {}); // an older profile: no beepOnSilent value
    assert.equal(session.type, "ambient");
    S.playTones(beep(), LOUD);
    assert.equal(session.type, "playback");
    S.playTones(beep(), MIX);
    assert.equal(session.type, "ambient", "the held session is handed back and the page mixes again");
    assert.equal(S.sessionHeld(), false);
  } finally { mock.timers.reset(); }
});

test("older iPhones, mixing: the silent clip is never played (an <audio> element would pause the music)", async () => {
  const events = [], prevAudio = globalThis.Audio;
  globalThis.Audio = class { constructor() { events.push("new"); this.paused = true; } setAttribute() {} play() { events.push("play"); return Promise.resolve(); } pause() { events.push("pause"); } };
  try {
    installPhone({ audioSession: false });
    S.audioCtx(MIX); S.playTones(beep(), MIX);
    await Promise.resolve();
    assert.deepEqual(events, []);
  } finally { globalThis.Audio = prevAudio; }
});

test("the screens pass the player's settings to every timer sound, and Settings explains the choice", async () => {
  const fs = await import("node:fs"), read = f => fs.readFileSync(new URL(f, import.meta.url), "utf8");
  assert.match(read("../views-work.mjs"), /playTones\(c\.tones, s\)/);
  assert.match(read("../views-tabata.mjs"), /playTones\(c\.tones, s\)/);
  assert.match(read("../views-train.mjs"), /playTones\(al\.tones, s\)/);
  const app = read("../app.mjs");
  assert.match(app, /"beepOnSilent", "Beep even with the silent switch on/);
  assert.match(app, /iPhone does not let a web app restart another app's audio/);
});

test("the session is taken when a beep plays and handed back a moment after it ends", () => {
  mock.timers.enable({ apis: ["setTimeout", "Date"] });
  try {
    installPhone();
    assert.equal(S.sessionHeld(), false);
    S.playTones(beep(0.2), LOUD);
    assert.equal(session.type, "playback", "held while the beep plays, so the silent switch does not mute it");
    assert.equal(S.sessionHeld(), true);
    mock.timers.tick(250 + S.SESSION_TAIL_MS - 50);
    assert.equal(session.type, "playback", "still held until the tail has passed");
    mock.timers.tick(200);
    assert.equal(session.type, "auto", "handed back, so the music can resume");
    assert.equal(S.sessionHeld(), false);
  } finally { mock.timers.reset(); }
});

test("opening the audio context in a tap does not take the session (only a beep does)", () => {
  installPhone();
  S.audioCtx(LOUD);
  assert.deepEqual(types, [], "starting a timer must not pause the music");
  assert.equal(S.sessionHeld(), false);
});

test("a second beep inside the tail extends the hold; the session is handed back once, after the last beep", () => {
  mock.timers.enable({ apis: ["setTimeout", "Date"] });
  try {
    installPhone();
    S.playTones(beep(0.2), LOUD);
    mock.timers.tick(400);
    S.playTones([{ hz: 660, at: 0, len: 0.5 }], LOUD);
    mock.timers.tick(S.SESSION_TAIL_MS + 200);
    assert.equal(session.type, "playback", "the first beep's release time passed, but the second beep keeps it");
    mock.timers.tick(1000);
    assert.equal(session.type, "auto");
    assert.deepEqual(types, ["playback", "auto"], "taken once, given back once: no flapping between beeps that overlap");
  } finally { mock.timers.reset(); }
});

test("a fresh session starts the tones a moment late; a held one does not", () => {
  mock.timers.enable({ apis: ["setTimeout", "Date"] });
  try {
    installPhone();
    S.playTones(beep(), LOUD);
    const first = FakeCtx.oscs.at(-1).at;
    S.playTones(beep(), LOUD);
    const second = FakeCtx.oscs.at(-1).at;
    assert.ok(Math.abs(first - (10 + S.SESSION_LEAD_S)) < 1e-9, `first tone waits for the session (${first})`);
    assert.equal(second, 10, "the session is already held, so no delay");
  } finally { mock.timers.reset(); }
});

test("older iPhones (no audio session API), beep on silent: the silent clip plays only while a beep does", async () => {
  mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const events = [], prevAudio = globalThis.Audio;
  globalThis.Audio = class { constructor() { this.paused = true; this.loop = false; } setAttribute() {} play() { this.paused = false; events.push("play"); return Promise.resolve(); } pause() { this.paused = true; events.push("pause"); } };
  try {
    installPhone({ audioSession: false });
    S.audioCtx(LOUD); // a tap: the clip is started once to unlock it, then stopped
    await Promise.resolve(); await Promise.resolve();
    assert.equal(events.at(-1), "pause", "not left playing after the tap");
    S.playTones(beep(0.2), LOUD);
    assert.equal(events.at(-1), "play", "plays while the beep does");
    mock.timers.tick(S.SESSION_TAIL_MS + 500);
    assert.equal(events.at(-1), "pause", "stopped after the beep, so the music can resume");
  } finally { globalThis.Audio = prevAudio; mock.timers.reset(); }
});

test("a browser with no audio session API and no iPhone does nothing special and never throws", () => {
  mock.timers.enable({ apis: ["setTimeout", "Date"] });
  try {
    installPhone({ audioSession: false, ua: "Mozilla/5.0 (X11; Linux x86_64)" });
    assert.doesNotThrow(() => S.playTones(beep()));
    mock.timers.tick(2000);
    assert.equal(S.sessionHeld(), false);
  } finally { mock.timers.reset(); }
});
