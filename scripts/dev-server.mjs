// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
// The whole app on this machine, signed in without Google or Apple: static files, the real API code, an
// in-memory database and seeded test players. Binds to 127.0.0.1 only. Never expose or deploy it.
//
//   npm run dev            then open http://127.0.0.1:4318/dev and pick a player
//
// Two players at once: use two browser profiles (or two Playwright contexts) so each keeps its own cookie.
import http from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { onRequest, hash } from "../Server/functions/api/endgame/[[path]].js";
import { memoryD1 } from "../Server/dev/d1-sqlite.mjs";
import { ensureSchema } from "../Server/functions/_lib/migrate.mjs";

export const PLAYERS = ["ada", "bea", "cy"];
const ROOT = fileURLToPath(new URL("../", import.meta.url));
const WEB = join(ROOT, "Web", "local-app");
const SITE = "https://batesai.org";
const TYPES = { ".html": "text/html; charset=utf-8", ".mjs": "text/javascript", ".js": "text/javascript", ".css": "text/css",
  ".json": "application/json", ".png": "image/png", ".webp": "image/webp", ".webmanifest": "application/manifest+json" };

const safeReturn = (value) => (/^\/(?![/\\])/.test(value || "") ? value : "/endgamefitness/");

export async function startDevServer({ port = 4318, db = memoryD1() } = {}) {
  const schema = await ensureSchema(db);
  if (!schema.ok) throw new Error("Migration failed: " + schema.failed);

  async function signIn(player) {
    const token = "dev-" + player;
    db.raw.prepare("INSERT OR IGNORE INTO users(id,email,name) VALUES(?,?,?)").run("m-" + player, player + "@example.test", player[0].toUpperCase() + player.slice(1));
    db.raw.prepare("INSERT OR REPLACE INTO sessions(id,user_id,token_hash,expires_at) VALUES(?,?,?,?)").run("s-" + player, "m-" + player, await hash(token), Math.floor(Date.now() / 1000) + 86400);
    return token;
  }

  const server = http.createServer(async (req, res) => {
    const send = (status, headers, body) => { res.writeHead(status, { "Cache-Control": "no-store", ...headers }); res.end(body); };
    try {
      const local = `http://127.0.0.1:${server.address().port}`;
      // Reject other Host names so a web page cannot reach this server through DNS rebinding.
      if (!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(req.headers.host || "")) return send(403, {}, "Local use only");
      const url = new URL(req.url, local);
      const path = url.pathname;

      if (path === "/dev") {
        const back = encodeURIComponent(safeReturn(url.searchParams.get("return_to")));
        return send(200, { "Content-Type": TYPES[".html"] }, "<!doctype html><meta name=viewport content='width=device-width'><h1>Dev sign-in</h1>" +
          PLAYERS.map((p) => `<p><a href="/dev/login?as=${p}&return_to=${back}">Sign in as ${p}</a></p>`).join(""));
      }
      if (path === "/dev/login") {
        const player = url.searchParams.get("as");
        if (!PLAYERS.includes(player)) return send(404, {}, "Unknown test player");
        const token = await signIn(player);
        return send(302, { "Set-Cookie": `batesai_session=${token}; Path=/; HttpOnly; SameSite=Lax`, Location: safeReturn(url.searchParams.get("return_to")) });
      }
      if (/^\/api\/auth\/oauth\/(google|apple)$/.test(path))
        return send(302, { Location: "/dev?return_to=" + encodeURIComponent(safeReturn(url.searchParams.get("return_to"))) });
      if (path === "/api/auth/logout")
        return send(200, { "Set-Cookie": "batesai_session=; Path=/; Max-Age=0", "Content-Type": "application/json" }, "{}");

      if (path.startsWith("/api/endgame/")) {
        const chunks = [];
        let size = 0;
        for await (const chunk of req) {
          size += chunk.length;
          if (size > 3_000_000) return send(413, {}, "Too large");
          chunks.push(chunk);
        }
        const headers = new Headers();
        for (const [name, value] of Object.entries(req.headers)) if (typeof value === "string") headers.set(name, value);
        // The API only accepts writes from the real site; present this server's own pages as that origin.
        if (headers.get("origin") === local || headers.get("origin") === local.replace("127.0.0.1", "localhost")) headers.set("origin", SITE);
        const hasBody = !["GET", "HEAD"].includes(req.method);
        const response = await onRequest({
          env: { DB: db },
          params: { path: path.slice("/api/endgame/".length).split("/").filter(Boolean) },
          request: new Request(SITE + req.url, { method: req.method, headers, body: hasBody ? Buffer.concat(chunks) : undefined }),
        });
        return send(response.status, Object.fromEntries(response.headers), Buffer.from(await response.arrayBuffer()));
      }

      if (path === "/" || path === "/endgamefitness") return send(302, { Location: "/endgamefitness/" + url.search });
      if (path.startsWith("/endgamefitness/")) {
        let rel = decodeURIComponent(path.slice("/endgamefitness/".length)) || "index.html";
        const file = rel === "exercise_library.json" ? join(ROOT, "App", "Resources", rel) : resolve(WEB, rel);
        if (rel !== "exercise_library.json" && !file.startsWith(WEB + sep)) return send(404, {}, "Not found");
        return send(200, { "Content-Type": TYPES[extname(file)] || "application/octet-stream" }, await readFile(file));
      }
      return send(404, {}, "Not found");
    } catch (e) {
      if (e?.code === "ENOENT" || e?.code === "EISDIR") return send(404, {}, "Not found");
      console.error(e);
      return send(500, {}, "Dev server error");
    }
  });
  await new Promise((done, fail) => server.once("error", fail).listen(port, "127.0.0.1", done));
  const url = `http://127.0.0.1:${server.address().port}`;
  return { url, db, close: () => new Promise((done) => { server.closeAllConnections(); server.close(done); }) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { url } = await startDevServer({ port: Number(process.env.PORT || 4318) });
  console.log(`Endgame dev server: ${url}/dev  (test players: ${PLAYERS.join(", ")}; data is lost on exit)`);
}
