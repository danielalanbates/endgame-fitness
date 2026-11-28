// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
const CACHE='endgame-local-v2.0.0-mac-port-1';
const BASE=new URL('./',self.location).pathname;
const FILES=['','index.html','style.css','app.mjs','core.mjs','views-train.mjs','views-community.mjs','local-game.mjs','game-rules.mjs','programs.mjs','tools.mjs','player-card.mjs','gym-party.mjs','waiver.mjs','seasons.mjs','talents.mjs','streaks.mjs','exercise_library.json','dragon-dark.webp','dragon-light.webp','dragon-checkered.webp','dragon-192.png','dragon-512.png','manifest.webmanifest','privacy.html'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES.map(f=>BASE+f)))));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('endgame-local-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==self.location.origin||!u.pathname.startsWith(BASE))return;e.respondWith(fetch(e.request).then(r=>{if(r.ok){const copy=r.clone();caches.open(CACHE).then(c=>c.put(e.request,copy));}return r;}).catch(()=>caches.match(e.request).then(r=>r||(e.request.mode==='navigate'?caches.match(BASE+'index.html'):Response.error()))));});
