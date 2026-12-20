// A module that calls another module's export without importing it only fails when that line runs: the Add Exercise
// search did exactly that (iconizeHtml) and never filtered. No bundler or linter here, so this looks for it.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const dir = new URL("../", import.meta.url);
const files = readdirSync(dir).filter(f => f.endsWith(".mjs"));
/** Source without comments, strings and template text (the ${} code inside templates stays). */
function code(src) {
  let out = "", i = 0;
  const stack = [];
  const template = () => {
    while (i < src.length) {
      if (src[i] === "\\") { i += 2; continue; }
      if (src[i] === "`") { i++; return; }
      if (src[i] === "$" && src[i + 1] === "{") { i += 2; stack.push(0); out += " "; return; }
      i++;
    }
  };
  while (i < src.length) {
    const c = src[i], n = src[i + 1];
    if (c === "/" && n === "/") { while (i < src.length && src[i] !== "\n") i++; continue; }
    if (c === "/" && n === "*") { i = src.indexOf("*/", i + 2) + 2; continue; }
    if (c === '"' || c === "'") { i++; while (i < src.length && src[i] !== c) i += src[i] === "\\" ? 2 : 1; i++; out += '""'; continue; }
    if (c === "/" && /(^|[=(,:;!&|?{}\[\n]|return)\s*$/.test(out.slice(-12))) { // a regular expression
      i++; let cls = false;
      while (i < src.length && (cls || src[i] !== "/")) { if (src[i] === "\\") i++; else if (src[i] === "[") cls = true; else if (src[i] === "]") cls = false; i++; }
      i++; out += "0"; continue;
    }
    if (c === "`") { i++; out += '""'; template(); continue; }
    if (c === "{" && stack.length) stack[stack.length - 1]++;
    if (c === "}" && stack.length) { if (stack.at(-1) === 0) { stack.pop(); i++; out += " "; template(); continue; } stack[stack.length - 1]--; }
    out += c; i++;
  }
  return out;
}

test("every call to another module's export is imported", () => {
  const sources = Object.fromEntries(files.map(f => [f, code(readFileSync(new URL(f, dir), "utf8"))]));
  const exported = new Set();
  for (const src of Object.values(sources)) for (const m of src.matchAll(/\bexport\s+(?:async\s+)?(?:function\*?|const|let|class)\s+([A-Za-z_$][\w$]*)/g)) exported.add(m[1]);
  assert.ok(exported.has("iconizeHtml") && exported.size > 100);
  const missing = [];
  for (const [file, src] of Object.entries(sources)) {
    for (const name of exported) {
      const word = name.replace(/\$/g, "\\$");
      if (!new RegExp(`(?<![\\w$.])${word}\\(`).test(src)) continue;
      const known = [
        `import\\s*\\{[^}]*(?<![\\w$])${word}(?![\\w$])[^}]*\\}`, // imported
        `(?:function\\*?|const|let|var|class)\\s+${word}(?![\\w$])`, // declared here
        `(?:const|let|var)\\s*[\\{\\[][^=;]*(?<![\\w$])${word}(?![\\w$])[^=;]*[\\}\\]]\\s*=`, // taken apart
        `(?:const|let|var)\\s[^;]*,\\s*${word}\\s*=`, // second name in one declaration
        `(?:^|[\\n{,])\\s*(?:async\\s+)?${word}\\([^()]*(?:\\([^()]*\\))?[^()]*\\)\\s*\\{`, // a method of that name
        `\\([^()]*(?<![\\w$.])${word}(?![\\w$(])[^()]*\\)\\s*(?:=>|\\{)`, // a parameter
        `(?<![\\w$.])${word}\\s*=>`,
      ];
      if (!known.some(k => new RegExp(k).test(src))) missing.push(`${file}: ${name}`);
    }
  }
  assert.deepEqual(missing, []);
});
