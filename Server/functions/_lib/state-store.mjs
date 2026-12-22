// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
// How an account save is kept in ef_state.data. D1 refuses a value over 2,000,000 bytes, which plain JSON reaches at about 750
// workouts, so a big save is gzipped ("gz1:" + base64) and a small one stays readable JSON. Every read goes through unpackState.
const MARK = "gz1:", PACK_OVER = 1_400_000;
const through = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());

export async function packState(state, over = PACK_OVER) {
  const text = JSON.stringify(state);
  if (text.length <= over) return text;
  const z = await through(new TextEncoder().encode(text), new CompressionStream("gzip"));
  let bin = "";
  for (let i = 0; i < z.length; i += 32768) bin += String.fromCharCode(...z.subarray(i, i + 32768));
  return MARK + btoa(bin);
}
/** The saved state, or null when there is none or it cannot be read. */
export async function unpackState(data) {
  if (typeof data !== "string" || !data) return null;
  if (!data.startsWith(MARK)) return JSON.parse(data);
  const bin = atob(data.slice(MARK.length)), z = Uint8Array.from(bin, c => c.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(await through(z, new DecompressionStream("gzip"))));
}
