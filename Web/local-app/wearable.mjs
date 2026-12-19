// wearable.mjs — wearable support for a web app (no native iOS/Android build).
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. https://batesai.org · help@batesai.org
// What a PWA can do: (1) live heart rate from any BLE heart-rate strap/watch in broadcast mode (Web Bluetooth,
// Chrome/Edge/Android; Safari/iOS does not expose Web Bluetooth), (2) import an phone health / Fit /
// generic CSV export file. What it cannot do: read phone health stores or Fitbit/Garmin clouds directly —
// those need a native app or a server OAuth integration. Full notes: Docs/NUTRITION.md.

export const wearableSupport = () => ({
  bluetooth: typeof navigator !== "undefined" && !!navigator.bluetooth,
  fileImport: true,
  directSync: false, // no web API exists; a native shell would be required
});

/** Connect a standard BLE Heart Rate service (0x180D) device and stream bpm. Returns { disconnect } or throws. */
export async function connectHeartRate(onBpm) {
  if (!navigator.bluetooth) throw new Error("Web Bluetooth is not available in this browser. On iPhone, import a health export instead.");
  const device = await navigator.bluetooth.requestDevice({ filters: [{ services: ["heart_rate"] }] });
  const server = await device.gatt.connect();
  const service = await server.getPrimaryService("heart_rate");
  const ch = await service.getCharacteristic("heart_rate_measurement");
  await ch.startNotifications();
  const handler = e => {
    const v = e.target.value, flags = v.getUint8(0);
    onBpm(flags & 1 ? v.getUint16(1, true) : v.getUint8(1));
  };
  ch.addEventListener("characteristicvaluechanged", handler);
  return { name: device.name || "Heart rate device", disconnect: () => { try { ch.removeEventListener("characteristicvaluechanged", handler); device.gatt.disconnect(); } catch {} } };
}

/** Parse a generic wearable CSV: date,steps,resting_hr,sleep_hours,weight_kg (any subset, any order). */
export function parseWearableCsv(text) {
  const lines = String(text || "").trim().split(/\r?\n/);
  if (lines.length < 2) return [];
  const head = lines[0].split(",").map(h => h.trim().toLowerCase());
  const idx = names => names.map(n => head.indexOf(n)).find(i => i >= 0) ?? -1;
  const d = idx(["date", "day"]), st = idx(["steps", "step_count"]), hr = idx(["resting_hr", "resting heart rate", "hr"]),
    sl = idx(["sleep_hours", "sleep", "sleep_duration"]), w = idx(["weight_kg", "weight", "body_mass"]);
  const num = v => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : null; };
  return lines.slice(1).map(l => l.split(",")).filter(c => c[d]).map(c => ({
    date: c[d].trim().slice(0, 10), steps: st >= 0 ? num(c[st]) : null,
    restingHr: hr >= 0 ? num(c[hr]) : null, sleepHours: sl >= 0 ? num(c[sl]) : null, kg: w >= 0 ? num(c[w]) : null,
  })).filter(r => r.steps || r.restingHr || r.sleepHours || r.kg);
}

/** Parse an health export.xml: step count, resting heart rate, sleep analysis, body mass → per-day rows. */
export function parseAppleHealthXml(text) {
  const days = new Map();
  const row = date => days.get(date) || days.set(date, { date, steps: 0, restingHr: null, sleepHours: 0, kg: null }).get(date);
  for (const m of String(text || "").matchAll(/<Record[^>]*type="(HKQuantityTypeIdentifier(?:StepCount|RestingHeartRate|BodyMass)|HKCategoryTypeIdentifierSleepAnalysis)"[^>]*>/g)) {
    const tag = m[0], get = k => (tag.match(new RegExp(k + '="([^"]*)"')) || [])[1];
    const date = (get("startDate") || "").slice(0, 10), value = Number(get("value"));
    if (!date || !Number.isFinite(value)) continue;
    const r = row(date);
    if (tag.includes("StepCount")) r.steps += value;
    else if (tag.includes("RestingHeartRate")) r.restingHr = value;
    else if (tag.includes("BodyMass")) r.kg = value;
    else if (get("value")?.includes("Asleep")) {
      const mins = (Date.parse(get("endDate")) - Date.parse(get("startDate"))) / 60000;
      if (mins > 0) r.sleepHours = Math.round(((r.sleepHours || 0) + mins / 60) * 10) / 10;
    }
  }
  return [...days.values()].filter(r => r.steps || r.restingHr || r.sleepHours || r.kg)
    .map(r => ({ ...r, steps: r.steps || null, sleepHours: r.sleepHours || null })).sort((a, b) => a.date.localeCompare(b.date));
}
