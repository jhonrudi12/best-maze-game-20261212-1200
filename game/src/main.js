// main.js — Lanternfall game state and rules: movement with wall collision, warden AI,
// traps, keys and locked doors, boons, the timed & counted run, scoring and screens.
import { VIEW_W, VIEW_H, TILE, DEPTHS, DIFFICULTIES, depthConfig, POWERUPS } from './config.js';
import { buildLevel, isSolid, pathTo, revealAround, exploredFraction } from './world.js';
import { attachInput, takePressed, takeClick, moveVector, dashHeld, mouse } from './input.js';
import { drawWorld, drawHud, drawMenu, drawCampaign, drawHelp, drawPaused, drawComplete, drawGameOver, cameraFor, fmtTime } from './render.js';
import { initAudio, toggleMute, sfx } from './audio.js';
import { dailySeed } from './random.js';
import { parseShot, stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
attachInput(canvas, VIEW_W, VIEW_H);

function loadSave() {
  const blank = { unlocked: 1, stars: {}, bestTimes: {}, bestScore: 0, difficulty: 1 };
  try {
    const raw = localStorage.getItem('lanternfall-save-v1');
    if (raw) return { ...blank, ...JSON.parse(raw) };
  } catch { /* private mode etc. */ }
  return blank;
}
function storeSave() {
  try { localStorage.setItem('lanternfall-save-v1', JSON.stringify(G.save)); } catch { /* ignore */ }
}

const G = {
  screen: 'menu', time: 0, mode: 'campaign', depthIndex: 0,
  difficulty: 1, save: loadSave(),
  level: null, player: { x: 1.5, y: 1.5, angle: 0, moving: false, invuln: 0, lastTile: '1,1' },
  hearts: 4, maxHearts: 4, keysHeld: 0, score: 0, runTime: 0, steps: 0,
  lanternRadius: 4.7, compass: false, boots: false, crumbsUntil: -1, crumbPath: null,
  dashCharge: 1, dashTime: 0, clickPath: null, particles: [], floaters: [],
  toast: null, objective: '', shake: 0, hurtFlash: 0, mapBig: false,
  result: null, cam: { x: 0, y: 0 }, shotMode: 0, runSeed: '', pausedFrom: 'play',
  stepSoundAt: 0, lockedToastAt: -9,
};
G.difficulty = Math.min(2, Math.max(0, G.save.difficulty ?? 1));

function toast(text, color = '#ffe9a3', secs = 3.2) {
  G.toast = { text, color, until: G.time + secs };
}
function burst(x, y, color, count = 14, speed = 2.2) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2, v = (0.4 + Math.random()) * speed;
    G.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.6,
      life: 0.7, maxLife: 0.7, size: 2 + Math.random() * 3, color });
  }
}
function floater(x, y, text, color) {
  G.floaters.push({ x, y, text, color, life: 1.15 });
}

function startRun(mode, depthIndex, opts = {}) {
  G.mode = mode; G.depthIndex = depthIndex;
  const cfg = depthConfig(depthIndex, mode);
  G.runSeed = opts.seed || (mode === 'daily' ? dailySeed() + '-d' + depthIndex
    : 'lanternfall-' + mode + '-' + depthIndex + '-' + Math.floor(Math.random() * 1e9));
  G.level = buildLevel(cfg, G.runSeed);
  const diff = DIFFICULTIES[G.difficulty];
  G.maxHearts = diff.hearts; G.hearts = diff.hearts;
  G.lanternRadius = diff.lantern;
  G.keysHeld = 0; G.runTime = 0; G.steps = 0;
  if (opts.keepScore !== true) G.score = 0;
  G.compass = false; G.boots = false; G.crumbsUntil = -1; G.crumbPath = null;
  G.dashCharge = 1; G.dashTime = 0; G.clickPath = null;
  G.particles = []; G.floaters = []; G.shake = 0; G.hurtFlash = 0; G.result = null;
  G.player = { x: G.level.start.x + 0.5, y: G.level.start.y + 0.5, angle: 0.4, moving: false, invuln: 0, lastTile: '1,1' };
  revealAround(G.level, G.level.start.x, G.level.start.y, G.lanternRadius + 0.6);
  updateObjective();
  G.screen = opts.demo ? 'menu' : 'play';
  if (!opts.demo) toast('Depth ' + cfg.depth + ' — ' + cfg.name + ' · par ' + fmtTime(cfg.par), cfg.pal.name, 3.6);
}

function updateObjective() {
  const lvl = G.level;
  const locked = lvl.doors.filter(d => !d.open).length;
  const keysLeft = lvl.keys.filter(k => !k.taken).length;
  if (locked && G.keysHeld > 0) G.objective = 'Key in hand — open the locked door, then reach the EXIT';
  else if (locked && keysLeft) G.objective = 'Find a golden key (' + keysLeft + ' hidden) — then the EXIT';
  else if (locked) G.objective = 'Open the locked door and reach the EXIT';
  else G.objective = 'Reach the glowing EXIT portal — mind the wardens';
}

// ------------------------------------------------------------ movement
function collides(x, y) {
  const r = 0.30;
  const corners = [[x - r, y - r], [x + r, y - r], [x - r, y + r], [x + r, y + r]];
  return corners.some(([cx, cy]) => isSolid(G.level, Math.floor(cx), Math.floor(cy)));
}
function tryMove(dx, dy) {
  const p = G.player;
  if (!collides(p.x + dx, p.y)) p.x += dx;
  if (!collides(p.x, p.y + dy)) p.y += dy;
}

function hurt(source, kx = 0, ky = 0) {
  const p = G.player;
  if (p.invuln > 0 || G.screen !== 'play') return;
  G.hearts--; p.invuln = 1.4; G.shake = 0.7; G.hurtFlash = 1;
  burst(p.x, p.y, '#ff6b81', 18, 2.6);
  floater(p.x, p.y - 0.7, source + '  ♥-1', '#ff8fa3');
  sfx.hurt();
  if (kx || ky) { tryMove(kx * 0.9, ky * 0.9); }
  G.clickPath = null;
  if (G.hearts <= 0) {
    G.screen = 'gameover'; sfx.lose();
    G.save.bestScore = Math.max(G.save.bestScore, G.score); storeSave();
  } else toast(source + ' — ' + G.hearts + (G.hearts === 1 ? ' heart' : ' hearts') + ' left', '#ff8fa3', 2.4);
}

function lineOfSight(x0, y0, x1, y1) {
  const steps = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 4);
  for (let i = 1; i < steps; i++) {
    const x = x0 + (x1 - x0) * i / steps, y = y0 + (y1 - y0) * i / steps;
    if (isSolid(G.level, Math.floor(x), Math.floor(y))) return false;
  }
  return true;
}
function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return Math.abs(d);
}

// ------------------------------------------------------------ update
function updatePlayer(dt) {
  const p = G.player;
  p.invuln = Math.max(0, p.invuln - dt);
  G.dashCharge = Math.min(1, G.dashCharge + dt / 1.6);
  let mv = moveVector();
  if (mv.x || mv.y) G.clickPath = null;
  if ((!mv.x && !mv.y) && G.clickPath && G.clickPath.length) {
    const target = G.clickPath[0];
    const tx = target.x + 0.5, ty = target.y + 0.5;
    const dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy);
    if (d < 0.09) G.clickPath.shift();
    else mv = { x: dx / d, y: dy / d };
  }
  const dashing = dashHeld() && (mv.x || mv.y) && G.dashCharge >= 0.35;
  if (dashing && G.dashTime <= 0) { sfx.dash(); }
  G.dashTime = dashing ? 0.22 : Math.max(0, G.dashTime - dt);
  if (dashing) G.dashCharge = Math.max(0, G.dashCharge - dt * 2.4);
  const speed = (G.boots ? 4.7 : 4.15) * (dashing ? 1.85 : 1);
  p.moving = !!(mv.x || mv.y);
  if (p.moving) {
    p.angle = Math.atan2(mv.y, mv.x);
    tryMove(mv.x * speed * dt, mv.y * speed * dt);
    if (dashing) burst(p.x, p.y, '#57d7e8', 1, 0.5);
    if (G.time > G.stepSoundAt) { sfx.step(); G.stepSoundAt = G.time + (dashing ? 0.16 : 0.27); }
  }
  const tileKey = Math.floor(p.x) + ',' + Math.floor(p.y);
  if (tileKey !== p.lastTile) { p.lastTile = tileKey; G.steps++; }
  revealAround(G.level, Math.floor(p.x), Math.floor(p.y), G.lanternRadius + 0.4);
}

function updateSentinels(dt) {
  const p = G.player, diff = DIFFICULTIES[G.difficulty];
  for (const s of G.level.sentinels) {
    const dx = p.x - s.x, dy = p.y - s.y, dist = Math.hypot(dx, dy);
    const sees = dist < 4.6 && (dist < 1.15 || angleDiff(Math.atan2(dy, dx), s.angle) < 0.66)
      && lineOfSight(s.x, s.y, p.x, p.y);
    if (sees) {
      const wasCalm = s.state !== 'chase';
      s.alert = Math.min(1, s.alert + dt * (dist < 2 ? 2.6 : 1.5));
      if (s.alert >= 1 && s.state !== 'chase') {
        s.state = 'chase'; s.path = null;
        if (wasCalm) { sfx.alert(); toast('A warden has your scent — break its line of sight!', '#ff8fa3', 2.2); }
      }
    } else {
      s.alert = Math.max(0, s.alert - dt * 0.45);
      if (s.state === 'chase' && s.alert <= 0) { s.state = 'patrol'; s.path = null; }
    }
    // Pick a destination tile, then follow the BFS path centre to centre.
    s.repath = (s.repath || 0) - dt;
    if (!s.path || !s.path.length || s.repath <= 0) {
      let goal;
      if (s.state === 'chase') goal = { x: Math.floor(p.x), y: Math.floor(p.y) };
      else {
        const atFar = Math.hypot(s.x - (s.far.x + 0.5), s.y - (s.far.y + 0.5)) < 0.6;
        goal = atFar ? s.home : s.far;
      }
      s.path = pathTo(G.level, { x: Math.floor(s.x), y: Math.floor(s.y) }, goal) || [];
      if (s.path.length && s.path[0].x === Math.floor(s.x) && s.path[0].y === Math.floor(s.y)) s.path.shift();
      s.repath = s.state === 'chase' ? 0.45 : 2.5;
    }
    let speed = (s.state === 'chase' ? 2.85 : 1.55) * diff.sentinelSpeed * s.speedMul;
    if (s.alert > 0.05 && s.state !== 'chase') speed *= 0.35; // it pauses, sniffing
    if (s.path && s.path.length) {
      const t = s.path[0], tx = t.x + 0.5, ty = t.y + 0.5;
      const ddx = tx - s.x, ddy = ty - s.y, d = Math.hypot(ddx, ddy);
      if (d < 0.08) s.path.shift();
      else {
        const want = Math.atan2(ddy, ddx);
        let turn = want - s.angle;
        while (turn > Math.PI) turn -= Math.PI * 2;
        while (turn < -Math.PI) turn += Math.PI * 2;
        s.angle += Math.max(-3.4 * dt, Math.min(3.4 * dt, turn));
        s.x += Math.cos(want) * Math.min(d, speed * dt);
        s.y += Math.sin(want) * Math.min(d, speed * dt);
      }
    } else {
      s.angle += Math.sin(G.time * 0.8 + s.id * 2.1) * dt * 0.9; // idle sweep
    }
    if (dist < 0.62) hurt('Warden strike!', dx / (dist || 1), dy / (dist || 1));
  }
}

function updateTrapsAndPads(dt) {
  const p = G.player, ptx = Math.floor(p.x), pty = Math.floor(p.y);
  for (const trap of G.level.traps) {
    if (trap.kind === 'spikes') {
      const up = (Math.sin(G.time * 2.2 + trap.phase) + 1) / 2;
      if (up > 0.78 && trap.x === ptx && trap.y === pty) hurt('Spike plate!');
    } else {
      if (trap.state === 'idle' && trap.x === ptx && trap.y === pty) {
        trap.state = 'cracking'; trap.timer = 0.85; sfx.crumble();
        toast('The floor is crumbling — move!', '#ffb347', 1.6);
      } else if (trap.state === 'cracking') {
        trap.timer -= dt;
        if (trap.timer <= 0) {
          trap.state = 'fallen'; trap.timer = 5;
          burst(trap.x + 0.5, trap.y + 0.5, '#a9c2e0', 12, 1.6);
          if (trap.x === ptx && trap.y === pty) {
            hurt('The floor gave way!');
            p.x = G.level.start.x + 0.5; p.y = G.level.start.y + 0.5; // washed back to the steps
            toast('You wash back to the entrance steps', '#cfe6ff', 2.4);
          }
        }
      } else if (trap.state === 'fallen') {
        trap.timer -= dt;
        if (trap.timer <= 0) trap.state = 'idle';
      }
    }
  }
  for (const pad of G.level.teleports) {
    pad.cooldown = Math.max(0, pad.cooldown - dt);
    if (pad.x === ptx && pad.y === pty && pad.cooldown <= 0) {
      const other = G.level.teleports[pad.pair];
      burst(p.x, p.y, '#c99aff', 20, 2.4);
      p.x = other.x + 0.5; p.y = other.y + 0.5;
      pad.cooldown = 2; other.cooldown = 2;
      G.clickPath = null; sfx.teleport();
      burst(p.x, p.y, '#c99aff', 20, 2.4);
      toast('✦ The rune circle flings you elsewhere', '#ecd9ff', 2.2);
      revealAround(G.level, other.x, other.y, G.lanternRadius + 0.4);
    }
  }
}

function updatePickupsAndDoors() {
  const p = G.player, lvl = G.level;
  const near = (o, r = 0.62) => Math.hypot(p.x - (o.x + 0.5), p.y - (o.y + 0.5)) < r;
  for (const g of lvl.gems) if (!g.taken && near(g)) {
    g.taken = true; G.score += g.value; sfx.gem();
    burst(g.x + 0.5, g.y + 0.5, '#57d7e8', 10, 1.7);
    floater(g.x + 0.5, g.y, '+25 ◆', '#57d7e8');
  }
  for (const r of lvl.relics) if (!r.taken && near(r)) {
    r.taken = true; G.score += r.value; sfx.relic();
    burst(r.x + 0.5, r.y + 0.5, '#ff8fb3', 22, 2.4);
    floater(r.x + 0.5, r.y, 'RELIC +150', '#ffb3cd');
    toast('♛ Relic claimed (+150) — dead ends pay the curious', '#ffb3cd', 2.6);
  }
  for (const k of lvl.keys) if (!k.taken && near(k)) {
    k.taken = true; G.keysHeld++; sfx.key();
    burst(k.x + 0.5, k.y + 0.5, '#ffd94d', 18, 2.2);
    floater(k.x + 0.5, k.y, 'KEY', '#ffe27a');
    toast('Golden key taken — find the locked door', '#ffe27a', 2.8);
    updateObjective();
  }
  for (const pw of lvl.powerups) if (!pw.taken && near(pw)) {
    pw.taken = true; sfx.power();
    const info = POWERUPS[pw.kind];
    burst(pw.x + 0.5, pw.y + 0.5, info.color, 18, 2.2);
    if (pw.kind === 'lantern') G.lanternRadius = Math.min(7, G.lanternRadius + 1.1);
    if (pw.kind === 'compass') G.compass = true;
    if (pw.kind === 'boots') G.boots = true;
    if (pw.kind === 'heart') G.hearts = Math.min(G.maxHearts, G.hearts + 1);
    if (pw.kind === 'hourglass') G.runTime = Math.max(0, G.runTime - 8);
    if (pw.kind === 'scroll') {
      revealAround(lvl, Math.floor(p.x), Math.floor(p.y), 9);
      revealAround(lvl, lvl.exit.x, lvl.exit.y, 3);
    }
    if (pw.kind === 'crumbs') {
      G.crumbsUntil = G.time + 12;
      G.crumbPath = pathTo(lvl, { x: Math.floor(p.x), y: Math.floor(p.y) }, lvl.exit, true);
    }
    floater(pw.x + 0.5, pw.y, info.label, info.color);
    toast(info.label + ' — ' + info.hint, info.color, 3);
  }
  for (const d of lvl.doors) {
    if (d.open) continue;
    if (Math.hypot(p.x - (d.x + 0.5), p.y - (d.y + 0.5)) < 1.25) {
      if (G.keysHeld > 0) {
        d.open = true; G.keysHeld--; sfx.door(); G.shake = Math.max(G.shake, 0.35);
        burst(d.x + 0.5, d.y + 0.5, '#ffb347', 20, 2);
        floater(d.x + 0.5, d.y, 'DOOR OPEN', '#ffb347');
        toast('The locked door groans open', '#ffb347', 2.6);
        updateObjective();
      } else if (G.time - G.lockedToastAt > 3) {
        G.lockedToastAt = G.time; sfx.locked();
        toast('Locked — a golden key hides somewhere behind you', '#ffb347', 2.6);
      }
    }
  }
  // The way out
  if (Math.hypot(p.x - (lvl.exit.x + 0.5), p.y - (lvl.exit.y + 0.5)) < 0.55) finishLevel();
}

function finishLevel(opts = {}) {
  if (G.screen === 'complete' && !opts.staged) return;
  const lvl = G.level, cfg = lvl.cfg;
  const charted = exploredFraction(lvl);
  const gems = lvl.gems.filter(g => g.taken).length;
  const relics = lvl.relics.filter(r => r.taken).length;
  const timeBonus = Math.max(0, Math.round((cfg.par * 1.6 - G.runTime) * 4));
  const chartBonus = Math.round(charted * 300);
  const heartBonus = G.hearts * 60;
  const depthScore = Math.round((300 + timeBonus + chartBonus + heartBonus) * DIFFICULTIES[G.difficulty].scoreMul);
  G.score += depthScore;
  let stars = 1;
  if (G.runTime <= cfg.par) stars++;
  if (relics >= Math.min(1, lvl.relics.length) && charted >= 0.7) stars++;
  const campaignDone = G.mode === 'campaign' && G.depthIndex >= DEPTHS.length - 1;
  G.result = { time: G.runTime, steps: G.steps, charted, gems, relics, hearts: G.hearts, depthScore, stars, campaignDone };
  G.screen = 'complete';
  sfx.win();
  burst(lvl.exit.x + 0.5, lvl.exit.y + 0.5, '#57ffaa', 42, 3.2);
  burst(lvl.exit.x + 0.5, lvl.exit.y + 0.5, '#ffe27a', 30, 2.4);
  if (G.mode === 'campaign' && !opts.staged) {
    const d = G.depthIndex + 1;
    G.save.unlocked = Math.max(G.save.unlocked, Math.min(DEPTHS.length, d + 1));
    G.save.stars[d] = Math.max(G.save.stars[d] || 0, stars);
    if (!G.save.bestTimes[d] || G.runTime < G.save.bestTimes[d]) G.save.bestTimes[d] = G.runTime;
  }
  G.save.bestScore = Math.max(G.save.bestScore, G.score);
  storeSave();
}

function updatePlay(dt) {
  G.runTime += dt;
  updatePlayer(dt);
  if (G.screen !== 'play') return;
  updateSentinels(dt);
  if (G.screen !== 'play') return;
  updateTrapsAndPads(dt);
  updatePickupsAndDoors();
}

// ------------------------------------------------------------ buttons & screens
function buttonsFor(screen) {
  const cx = VIEW_W / 2;
  if (screen === 'menu') {
    const cont = Math.min(DEPTHS.length, G.save.unlocked);
    return [
      { id: 'continue', x: cx - 230, y: 196, w: 460, h: 62, label: '▶  DELVE — DEPTH ' + cont, sub: DEPTHS[cont - 1].name, size: 26 },
      { id: 'campaign', x: cx - 230, y: 270, w: 222, h: 56, label: 'CAMPAIGN MAP', sub: '12 depths · ★ stars' },
      { id: 'endless', x: cx + 8, y: 270, w: 222, h: 56, label: 'ENDLESS', sub: 'deeper and deeper' },
      { id: 'daily', x: cx - 230, y: 338, w: 222, h: 56, label: 'DAILY SEED', sub: 'same maze for everyone' },
      { id: 'help', x: cx + 8, y: 338, w: 222, h: 56, label: 'HOW TO DELVE', sub: 'keys, wardens, boons' },
      ...DIFFICULTIES.map((d, i) => ({
        id: 'diff' + i, x: cx - 345 + i * 235, y: 592, w: 220, h: 46,
        label: (G.difficulty === i ? '● ' : '○ ') + d.name, size: 19,
      })),
    ];
  }
  if (screen === 'campaign') return [{ id: 'back', x: cx - 130, y: 640, w: 260, h: 52, label: '← BACK' }];
  if (screen === 'help') return [{ id: 'back', x: cx - 130, y: 622, w: 260, h: 52, label: '← BACK' }];
  if (screen === 'paused') return [
    { id: 'resume', x: cx - 170, y: 300, w: 340, h: 54, label: '▶ RESUME' },
    { id: 'restart', x: cx - 170, y: 366, w: 340, h: 54, label: '↻ RESTART DEPTH' },
    { id: 'menu', x: cx - 170, y: 432, w: 340, h: 54, label: '⌂ MAIN MENU' },
  ];
  if (screen === 'complete') {
    const last = G.mode === 'campaign' && G.depthIndex >= DEPTHS.length - 1;
    return [
      { id: 'next', x: cx - 300, y: 618, w: 290, h: 56, label: last ? '⌂ TRIUMPH — MENU' : '▶ NEXT DEPTH', size: 22 },
      { id: 'menu', x: cx + 10, y: 618, w: 290, h: 56, label: '⌂ MAIN MENU', size: 22 },
    ];
  }
  if (screen === 'gameover') return [
    { id: 'retry', x: cx - 300, y: 420, w: 290, h: 56, label: '↻ TRY AGAIN', size: 22 },
    { id: 'menu', x: cx + 10, y: 420, w: 290, h: 56, label: '⌂ MAIN MENU', size: 22 },
  ];
  return [];
}

function pressButton(id) {
  initAudio(); sfx.click();
  if (id.startsWith('diff')) {
    G.difficulty = parseInt(id.slice(4), 10);
    G.save.difficulty = G.difficulty; storeSave();
    return;
  }
  switch (id) {
    case 'continue': startRun('campaign', Math.min(DEPTHS.length, G.save.unlocked) - 1); break;
    case 'campaign': G.screen = 'campaign'; break;
    case 'endless': startRun('endless', 0); break;
    case 'daily': startRun('daily', 5); break;
    case 'help': G.screen = 'help'; break;
    case 'back': case 'menu':
      G.screen = 'menu';
      if (!G.level || G.mode !== 'campaign') startRun('campaign', 2, { demo: true });
      break;
    case 'resume': G.screen = 'play'; break;
    case 'restart': case 'retry': startRun(G.mode, G.depthIndex); break;
    case 'next':
      if (G.mode === 'campaign' && G.depthIndex >= DEPTHS.length - 1) { G.screen = 'menu'; startRun('campaign', 2, { demo: true }); }
      else startRun(G.mode, G.depthIndex + 1, { keepScore: true });
      break;
  }
}

function handleClick(click) {
  if (!click) return;
  initAudio();
  if (G.screen === 'campaign') {
    for (let i = 0; i < DEPTHS.length; i++) {
      const col = i % 4, row = Math.floor(i / 4);
      const x = 90 + col * 282, y = 128 + row * 158;
      if (click.x >= x && click.x <= x + 258 && click.y >= y && click.y <= y + 138) {
        if (i + 1 <= G.save.unlocked) { sfx.click(); startRun('campaign', i); return; }
        toast('That depth is still locked', '#ffb347');
      }
    }
  }
  for (const b of buttonsFor(G.screen)) {
    if (click.x >= b.x && click.x <= b.x + b.w && click.y >= b.y && click.y <= b.y + b.h) {
      pressButton(b.id); return;
    }
  }
  if (G.screen === 'play') {
    // Click-to-move: pathfind to the clicked corridor tile.
    const wx = (click.x + G.cam.x) / TILE, wy = (click.y + G.cam.y) / TILE;
    const tx = Math.floor(wx), ty = Math.floor(wy);
    if (!isSolid(G.level, tx, ty)) {
      const path = pathTo(G.level, { x: Math.floor(G.player.x), y: Math.floor(G.player.y) }, { x: tx, y: ty });
      if (path && path.length > 1) { G.clickPath = path.slice(1); burst(tx + 0.5, ty + 0.5, '#8cdcff', 6, 1.2); }
      else if (!path) toast('No open route there — a locked door may bar the way', '#ffb347', 2.2);
    }
  }
}

function handleKeys() {
  for (const k of takePressed()) {
    initAudio();
    if (k === 'n') { const m = toggleMute(); toast(m ? 'Sound off' : 'Sound on', '#cfe6ff', 1.4); }
    if (G.screen === 'play') {
      if (k === 'p' || k === 'escape') G.screen = 'paused';
      if (k === 'm') G.mapBig = !G.mapBig;
      if (k === 'r') startRun(G.mode, G.depthIndex);
    } else if (G.screen === 'paused') {
      if (k === 'p' || k === 'escape' || k === 'enter') G.screen = 'play';
    } else if (G.screen === 'menu' && (k === 'enter' || k === ' ')) {
      pressButton('continue');
    } else if ((G.screen === 'help' || G.screen === 'campaign') && k === 'escape') {
      G.screen = 'menu';
    } else if (G.screen === 'complete' && k === 'enter') pressButton('next');
    else if (G.screen === 'gameover' && k === 'enter') pressButton('retry');
  }
}

// ------------------------------------------------------------ frame
let lastTs = performance.now();
function frame(ts) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.05, (ts - lastTs) / 1000);
  lastTs = ts;
  if (G.shotMode) dt = 0; // staged screenshots hold still
  G.time += dt;
  G.shake = Math.max(0, G.shake - dt * 2.2);
  G.hurtFlash = Math.max(0, G.hurtFlash - dt * 2.4);
  for (const pt of G.particles) { pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vy += 2.4 * dt; pt.life -= dt; }
  G.particles = G.particles.filter(pt => pt.life > 0);
  for (const f of G.floaters) { f.y -= dt * 0.55; f.life -= dt; }
  G.floaters = G.floaters.filter(f => f.life > 0);

  handleKeys();
  handleClick(takeClick());
  if (G.screen === 'play' && dt > 0) updatePlay(dt);

  const buttons = buttonsFor(G.screen);
  if (G.screen === 'menu') drawMenu(ctx, G, buttons, mouse);
  else if (G.screen === 'campaign') drawCampaign(ctx, G, buttons, mouse);
  else if (G.screen === 'help') drawHelp(ctx, G, buttons, mouse);
  else {
    G.cam = cameraFor(G);
    drawWorld(ctx, G, G.cam);
    drawHud(ctx, G);
    if (G.screen === 'paused') drawPaused(ctx, G, buttons, mouse);
    if (G.screen === 'complete') drawComplete(ctx, G, buttons, mouse);
    if (G.screen === 'gameover') drawGameOver(ctx, G, buttons, mouse);
  }
}

// Boot: demo maze behind the menu, or a staged screenshot.
startRun('campaign', 2, { seed: 'lanternfall-menu-demo', demo: true });
const shot = parseShot();
if (shot) stageShot(G, shot, { startRun, finishLevel });
// A handle for automated play-tests (state assertions, scripted keys still drive the game).
window.__lanternfall = { G, startRun, finishLevel, pressButton };
requestAnimationFrame(frame);
