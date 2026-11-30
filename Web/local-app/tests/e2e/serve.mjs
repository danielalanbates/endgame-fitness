// serve.mjs — tiny static server for the e2e run (python http.server resets connections under Playwright load).
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.  Usage: node tests/e2e/serve.mjs .
import http from "node:http"; import { readFile } from "node:fs/promises"; import { extname, join } from "node:path";
const root = process.argv[2], T = {".html":"text/html",".mjs":"text/javascript",".js":"text/javascript",".css":"text/css",".json":"application/json",".svg":"image/svg+xml",".png":"image/png",".webp":"image/webp",".webmanifest":"application/manifest+json"};
http.createServer(async (q, r) => { let p = decodeURIComponent(new URL(q.url, "http://x").pathname); if (p.endsWith("/")) p += "index.html";
  try { const b = await readFile(join(root, p)); r.writeHead(200, {"content-type": T[extname(p)] || "application/octet-stream"}); r.end(b); } catch { r.writeHead(404); r.end(); } }).listen(4318, "127.0.0.1");
