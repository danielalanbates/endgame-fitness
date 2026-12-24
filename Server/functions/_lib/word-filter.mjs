// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
// Words that may not appear in text other players see: a chosen name, a group's name, a group's motto.
// The words themselves are not written here: each is kept as a number worked out from it (wordHash), so this public file
// holds no slurs. To add one, run wordHash("theword") in Node and add the result to the right list.
// A short list on purpose. It stops the plain cases; Report covers what a list cannot (Docs/MODERATION.md).

/** A 53-bit number from a string (cyrb53), written in base 36. Not a secret: only a way to avoid printing the word. */
export function wordHash(text) {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

// Refused anywhere inside a word, by length. Only strings that do not turn up inside ordinary names and words.
const INSIDE = {
  4: new Set(["106r7itickk", "1h6nic63gax", "1nd90z9zb3h", "61bwtvncft"]),
  5: new Set(["1bynkd1flav", "2an9oh2fhrj", "8tk65ndp9f", "9zy0f9ln7d", "aig6n3b61m", "gf9je1ghl6", "kbvrrpg6in", "kwspx68jy8", "z54obeiw0a"]),
  6: new Set(["12t7ucwkuup", "146wu35qxj8", "1aj488857gv", "1glpjhf0wi8", "1nw285y8gkv", "1stcheg892i", "29krqq48gq9", "9yrqgeteak", "dpduq1zzsd", "y6yrei4xy3"]),
  7: new Set(["273hyu9homr", "2f76wtvgk8c", "4cx0eejus2", "4vihcjkp3o", "8kietdcp6d", "bcq7rgsvq6", "jsvtjsi7ha", "nfbfdvsr9d"]),
  8: new Set(["10dil41zwj9", "10p6jl9uqw1", "1gkgsb63gii", "1rsh6iefdc4", "218iowy41ig", "21d2cthf9zw", "9gm17gmmt2", "a65nk374br", "b6v41ufl3k", "gte5d6sbj1"]),
  9: new Set(["d73tjl5mjq"]),
  10: new Set(["1k4owwp0grt", "87fmn7vpwl"]),
  12: new Set(["dy1zqhj4q4"]),
};
// Refused only as a whole word: these are also parts of real names and everyday words.
const WHOLE = new Set([
  "10da5rueo0s", "112bj1hct37", "12oicjyf6g8", "145pqvup0mz", "16guocmzaja", "16xp3io8zkw", "1d3j3e4iwkb", "1g3gklhfzsy",
  "1hdkilt85fn", "1j4cjrxpbv", "1m7pfd8r5zu", "1mvk3ss0qf8", "1pum35w2w1u", "1qxdn7wo2vb", "1unv6ue37qd", "1v0ws67p0rh",
  "1w7j4jspwmd", "1wtjuzfpddk", "203f4cis43s", "2974rs2qyq2", "2bfho0lj1lc", "2cf1i5yq0dm", "2ee9ciyusof", "2wk0mcnck",
  "516py8b7ai", "6nk3yk2ogk", "6p5z66zvox", "8d8lhzbuf9", "cc31stapha", "ecoq9ir6mz", "eivvf1uaii", "gtfktyd0of",
  "hq4sj0ly6b", "jz9hmt64bl", "ktdy0yozki", "l3o2bo7cep", "o26wh2jrbz", "qy8l26i3k", "s9kkwtvcwe", "soe6bnaddz",
  "t7anx8yn7j", "vj8caog8v1", "w3g2hkyjfd", "wfb1igeg4v",
]);

const LOOKALIKE = { 0: "o", 1: "i", 3: "e", 4: "a", 5: "s", 7: "t", "@": "a", $: "s", "!": "i" };
/** Lower case, accents off, look-alike digits and signs read as the letters they stand for, split into words of letters. */
const words = (text) => String(text ?? "").normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase()
  .replace(/[013457@$!]/g, (c) => LOOKALIKE[c]).split(/[^a-z]+/).filter(Boolean);
function hit(word) {
  if (WHOLE.has(wordHash(word))) return true;
  for (const [size, set] of Object.entries(INSIDE)) {
    const n = Number(size);
    for (let i = 0; i + n <= word.length; i++) if (set.has(wordHash(word.slice(i, i + n)))) return true;
  }
  return false;
}
/** Is there a refused word in this text? Letters spaced out one or two at a time ("a b c") are read together as well. */
export function refused(text) {
  const list = words(text);
  let run = "";
  for (const w of [...list, ""]) {
    if (w && hit(w)) return true;
    if (w && w.length <= 2) { run += w; continue; }
    if (run.length > 2 && hit(run)) return true;
    run = "";
  }
  return false;
}
