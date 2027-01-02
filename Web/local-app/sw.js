// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
// Offline at the gym (7.58.0): every file is saved when the app installs. Normally each file comes from the network first
// (so an update is never missed) and the saved copy is the fallback. If opening the app takes longer than SLOW_MS (a gym with
// one bar of signal), the saved copy opens instead and the rest of that page load uses saved files only, so old and new files
// never mix. Saved data lives in localStorage, never in these caches: clearing a cache (launch-guard "Load the newest version")
// never loses a workout. Background timer alerts: notificationclick brings the app back (native.mjs shows the notifications).
// The big food table (foods-usda.json, 1.7 MB) is saved with each release and always read from that saved copy first, so a
// food search never waits on the network for it and works offline.
const CACHE='endgame-local-v8.55.0-limited-css-35d422f5';
const BASE=new URL('./',self.location).pathname;
const SLOW_MS=4000, OFFLINE_WINDOW_MS=60000;
const FILES=['','index.html','theme-boot.js','landing.css?v=css-0a4bf4dd','views-landing.mjs','share.mjs','thinking.mjs','why.mjs','tempo.mjs','fatigue-limiters.mjs','endgame-countdown.mjs','athlete-percentiles.mjs','diet.mjs','diet-goals.mjs','diet-dates.mjs','diet-constants.mjs','diet-units.mjs','diet-targets.mjs','diet-safety.mjs','diet-phases.mjs','diet-energy.mjs','diet-trend.mjs','diet-body.mjs','diet-rules.mjs','diet-week.mjs','diet-food-search.mjs','diet-adherence.mjs','foods-simple.mjs','food-junk.mjs','foods-usda.json','keys.mjs','style.css?v=css-35d422f5','app.mjs','launch-guard.mjs','core.mjs','views-train.mjs','views-community.mjs','shadow-rivals.mjs','local-game.mjs','pain-rules.mjs','micro-cycle.mjs','account-sync.mjs','game-rules.mjs','plan-text.mjs','tools.mjs','avatar.mjs','waiver.mjs','test-mode.mjs','friend-row.mjs','day-swipe.mjs','weight-chips.mjs','chart-tip.mjs','wk-outline.mjs','seasons.mjs','streaks.mjs','smart-coach.mjs','smart-planner.mjs','program-generator.mjs','program-model.mjs','views-programming.mjs','views-game.mjs','lifetime-quests.mjs','safety-gear.mjs','learning.mjs','gymnastics.mjs','joints.mjs','engine.mjs','legacy-movement-ids.mjs','science.mjs','social.mjs','exercise-guides.mjs','coach-summary.mjs','views-coach.mjs','goal-catalog.mjs','goals.mjs','goal-plan.mjs','strongman.mjs','checkins.mjs','rest-timer.mjs','scroll-anchor.mjs','pain-plan.mjs','views-pain.mjs','views-rehab.mjs','rehab.mjs','tabata-timer.mjs','sound.mjs','views-tabata.mjs','celebrate.mjs','cardio-modality.mjs','work-timer.mjs','views-work.mjs','rolling.mjs','away.mjs','sides.mjs','effort.mjs','auto-finish.mjs','manual-credit.mjs','workout-exit.mjs', 'calendar.mjs','charts.mjs','progress.mjs','views-progress.mjs','setup.mjs','bodyweight.mjs','ramp.mjs','pain-skip.mjs','pain-hold.mjs','coach-notes.mjs','rest-day.mjs','today-card.mjs','update-bar.mjs','move-swap.mjs','ladders.mjs','variants.mjs','speed-guide.mjs','body-angle.mjs','skip-reasons.mjs','skip-workout.mjs','views-skip.mjs','short-on-time.mjs','limited-equipment.mjs','joy.mjs','views-checkin.mjs','views-goals.mjs','views-goal-setup.mjs','exercise-demos.mjs','dragon-sprites.mjs','nutrition-sync.mjs','nutrition.mjs','food-swaps.mjs','progress-save.mjs','views-nutrition.mjs','wearable.mjs','exercise_library.json','dragon-logo.webp','dragon-train.webp','dragon-plan.webp','dragon-progress.webp','dragon-nutrition.webp','dragon-community.webp','dragon-perfect.webp','dragon-drift.webp','dragon-dark.webp','dragon-light.webp','dragon-checkered.webp','dragon-192.png','dragon-512.png','manifest.webmanifest','privacy.html','terms.html','icons.mjs','theme.mjs','cardio-log.mjs','font-display-700.woff2','font-display-800.woff2','font-text-400.woff2','font-text-500.woff2','font-text-600.woff2','font-text-700.woff2','native.mjs','app-icon-192.png','app-icon-512.png','app-icon-maskable-192.png','app-icon-maskable-512.png','apple-touch-icon.png'];
let savedUntil=0; // while Date.now() < savedUntil, this page load is running on saved files
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(CACHE).then(c=>Promise.all(FILES.map(f=>fetch(BASE+f,{cache:'no-store'}).then(r=>{if(!r.ok)throw Error(f);return c.put(BASE+f,r);})))));});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('endgame-local-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
const saved=(req,nav)=>caches.match(req,{ignoreSearch:true}).then(r=>r||(nav?caches.match(BASE+'index.html').then(x=>x||caches.match(BASE)):undefined));
const network=e=>fetch(e.request,{cache:'no-store'}).then(r=>{if(r.ok){const copy=r.clone();caches.open(CACHE).then(c=>c.put(e.request,copy));}return r;});
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==self.location.origin||!u.pathname.startsWith(BASE)||u.pathname.startsWith('/api/')||u.pathname.startsWith(BASE+'goals/'))return;
  const nav=e.request.mode==='navigate';
  if(!nav){
    if(Date.now()<savedUntil||u.pathname===BASE+'foods-usda.json'){e.respondWith(saved(e.request,false).then(r=>r||network(e)));return;}
    e.respondWith(network(e).catch(()=>saved(e.request,false).then(r=>r||Response.error())));return;
  }
  e.respondWith(new Promise(resolve=>{let done=false;
    const finish=r=>{if(!done&&r){done=true;resolve(r);}};
    const useSaved=()=>saved(e.request,true).then(r=>{if(r&&!done)savedUntil=Date.now()+OFFLINE_WINDOW_MS;finish(r);return r;});
    const slow=setTimeout(useSaved,SLOW_MS);
    network(e).then(r=>{clearTimeout(slow);if(!done)savedUntil=0;finish(r);},()=>{clearTimeout(slow);useSaved().then(r=>{if(!r)finish(Response.error());});});
  }));
});
self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(cs=>{const c=cs.find(x=>new URL(x.url).pathname.startsWith(BASE));return c?c.focus():self.clients.openWindow(BASE);}));});
