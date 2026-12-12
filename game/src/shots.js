// shots.js — deterministic screenshot staging (?shot=1..4). Each stage uses the game's own
// level builder and renderer with a fixed seed, so screenshots are real renders of real play.
import { revealAround } from './world.js';

export function parseShot() {
  try {
    const q = new URLSearchParams(location.search);
    const n = parseInt(q.get('shot') || '0', 10);
    return n >= 1 && n <= 4 ? n : 0;
  } catch { return 0; }
}

function walkReveal(G, fraction) {
  // Reveal along the true solution so the map looks honestly charted mid-run.
  const sol = G.level.solution;
  const upto = Math.floor(sol.length * fraction);
  for (let i = 0; i < upto; i += 2) revealAround(G.level, sol[i].x, sol[i].y, 4.3);
  const spot = sol[Math.max(0, upto - 1)] || G.level.start;
  G.player.x = spot.x + 0.5; G.player.y = spot.y + 0.5;
  const ahead = sol[Math.min(sol.length - 1, upto + 3)] || spot;
  G.player.angle = Math.atan2(ahead.y - spot.y, ahead.x - spot.x);
  revealAround(G.level, spot.x, spot.y, 5);
}

export function stageShot(G, shot, api) {
  G.shotMode = shot;
  if (shot === 1) {
    api.startRun('campaign', 2, { seed: 'lanternfall-shot-menu', demo: true });
    G.screen = 'menu';
    G.time = 14; // pleasing demo-camera angle
    G.save.unlocked = Math.max(G.save.unlocked, 5);
    G.save.stars = { 1: 3, 2: 2, 3: 2, 4: 1 };
    G.save.bestScore = Math.max(G.save.bestScore, 4820);
    return;
  }
  if (shot === 2) {
    api.startRun('campaign', 2, { seed: 'lanternfall-shot-play' }); // Ember Archive
    walkReveal(G, 0.52);
    G.runTime = 47.3; G.steps = 186; G.score = 640; G.hearts = 4;
    G.compass = true;
    const key = G.level.keys.find(k => !k.taken);
    if (key) { key.taken = true; G.keysHeld = 1; }
    G.level.gems.slice(0, 4).forEach(g => { g.taken = true; });
    G.objective = 'Key in hand — open the locked door, then reach the EXIT';
    G.toast = { text: 'Golden key taken — the locked door awaits', until: G.time + 999, color: '#ffe27a' };
    // A warden down the corridor for drama, facing the player.
    const s = G.level.sentinels[0];
    if (s) {
      const sol = G.level.solution;
      const idx = Math.min(sol.length - 1, Math.floor(sol.length * 0.52) + 6);
      s.x = sol[idx].x + 0.5; s.y = sol[idx].y + 0.5;
      s.angle = Math.atan2(G.player.y - s.y, G.player.x - s.x);
      s.state = 'patrol'; s.alert = 0.55;
    }
    return;
  }
  if (shot === 3) {
    api.startRun('campaign', 7, { seed: 'lanternfall-shot-deep' }); // Thornmother's Court
    walkReveal(G, 0.68);
    { // step back from the locked door so player and door both read clearly
      const sol = G.level.solution;
      const back = sol[Math.max(0, Math.floor(sol.length * 0.68) - 4)];
      G.player.x = back.x + 0.5; G.player.y = back.y + 0.5;
    }
    G.runTime = 96.8; G.steps = 342; G.score = 1985; G.hearts = 3; G.compass = true; G.boots = true;
    G.level.gems.slice(0, 6).forEach(g => { g.taken = true; });
    if (G.level.relics[0]) G.level.relics[0].taken = true;
    G.objective = 'Two wardens hunt these halls — reach the EXIT';
    G.toast = { text: '♛ Relic claimed (+150) — a warden has your scent!', until: G.time + 999, color: '#ffb3cd' };
    // Stage wardens near the player with cones visible.
    G.level.sentinels.slice(0, 2).forEach((s, i) => {
      const sol = G.level.solution;
      const idx = Math.max(0, Math.min(sol.length - 1, Math.floor(sol.length * 0.68) + (i === 0 ? 8 : -10)));
      s.x = sol[idx].x + 0.5; s.y = sol[idx].y + 0.5;
      s.angle = Math.atan2(G.player.y - s.y, G.player.x - s.x) + (i ? 0.5 : 0);
      s.state = i === 0 ? 'chase' : 'patrol'; s.alert = i === 0 ? 1 : 0.4;
    });
    // Crumb path glittering toward the exit.
    G.crumbsUntil = G.time + 9;
    G.crumbPath = G.level.solution.slice(Math.floor(G.level.solution.length * 0.68));
    return;
  }
  if (shot === 4) {
    api.startRun('campaign', 5, { seed: 'lanternfall-shot-win' }); // Cinderdeep Forge
    walkReveal(G, 1.0);
    G.player.x = G.level.exit.x + 0.5; G.player.y = G.level.exit.y + 0.5;
    revealAround(G.level, G.level.exit.x, G.level.exit.y, 6);
    G.runTime = 88.4; G.steps = 291; G.score = 2740; G.hearts = 4; G.compass = true;
    G.level.gems.slice(0, 8).forEach(g => { g.taken = true; });
    G.level.relics.forEach(r => { r.taken = true; });
    G.level.keys.forEach(k => { k.taken = true; });
    G.level.doors.forEach(d => { d.open = true; });
    G.objective = 'The way out is open — depth cleared!';
    api.finishLevel({ staged: true });
    // Keep the victory ledger over the portal scene.
    G.screen = 'complete';
  }
}
