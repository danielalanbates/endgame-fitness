// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
// The two answers a request can get that are the caller's doing. Anything else that is thrown is ours: it is logged
// and answered with a reference, never with its own words.

/** The request cannot be done as asked (400). The message is shown to the player, so it is written for them. */
export class BadRequest extends Error {
  constructor(message) { super(message); this.status = 400; }
}
/** The account has done this too often for now (429). */
export class TooMany extends Error {
  constructor(message) { super(message); this.status = 429; }
}
/** Runs a check written for both the app and the server (it throws a plain Error): what it refuses is a bad request. */
export function checked(fn, ...args) {
  try { return fn(...args); }
  catch (e) { throw e instanceof TypeError || e instanceof RangeError ? new BadRequest("Invalid request data.") : new BadRequest(e?.message || "Invalid request data."); }
}
