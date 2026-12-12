// render.js — all drawing: the lamplit maze, wardens with vision cones, HUD, minimap frame,
// menus over a live demo labyrinth, campaign chart, and end-of-run ledgers.
import { VIEW_W, VIEW_H, TILE, DEPTHS, DIFFICULTIES, POWERUPS } from './config.js';
import { WALL } from './maze-gen.js';
import { tileHash } from './random.js';
import { drawMinimap, roundRect } from './minimap.js';
import { exploredFraction } from './world.js';

export function fmtTime(sec) {
  sec = Math.max(0, sec);
  const m = Math.floor(sec / 60), s = Math.floor(sec % 60), t = Math.floor((sec % 1) * 10);
  return m + ':' + String(s).padStart(2, '0') + '.' + t;
}

function text(ctx, str, x, y, { size = 20, color = '#fff', align = 'left', bold = true, alpha = 1, font = 'Georgia, serif' } = {}) {
  ctx.save(); ctx.globalAlpha = alpha;
  ctx.font = (bold ? 'bold ' : '') + size + 'px ' + font;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0,0,0,0.75)'; ctx.shadowBlur = 4; ctx.shadowOffsetY = 2;
  ctx.fillStyle = color; ctx.fillText(str, x, y);
  ctx.restore();
}

function panel(ctx, x, y, w, h, fill = 'rgba(8,11,20,0.82)', stroke = 'rgba(255,226,122,0.45)') {
  ctx.save(); ctx.fillStyle = fill; roundRect(ctx, x, y, w, h, 12); ctx.fill();
  ctx.strokeStyle = stroke; ctx.lineWidth = 2; roundRect(ctx, x, y, w, h, 12); ctx.stroke(); ctx.restore();
}

// ---------------------------------------------------------------- world
export function cameraFor(G) {
  const lvl = G.level;
  const worldW = lvl.maze.w * TILE, worldH = lvl.maze.h * TILE;
  let cx = G.player.x * TILE - VIEW_W / 2 + 90; // bias left: minimap owns the right edge
  let cy = G.player.y * TILE - VIEW_H / 2;
  cx = worldW <= VIEW_W ? (worldW - VIEW_W) / 2 : Math.max(0, Math.min(worldW - VIEW_W, cx));
  cy = worldH <= VIEW_H ? (worldH - VIEW_H) / 2 : Math.max(0, Math.min(worldH - VIEW_H, cy));
  if (G.shake > 0) { cx += (Math.random() - 0.5) * G.shake * 14; cy += (Math.random() - 0.5) * G.shake * 14; }
  return { x: cx, y: cy };
}

export function drawWorld(ctx, G, cam, opts = {}) {
  const lvl = G.level, pal = lvl.cfg.pal, t = G.time;
  ctx.fillStyle = '#05070d'; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const x0 = Math.max(0, Math.floor(cam.x / TILE) - 1), x1 = Math.min(lvl.maze.w - 1, Math.ceil((cam.x + VIEW_W) / TILE) + 1);
  const y0 = Math.max(0, Math.floor(cam.y / TILE) - 1), y1 = Math.min(lvl.maze.h - 1, Math.ceil((cam.y + VIEW_H) / TILE) + 1);
  const sx = (tx) => tx * TILE - cam.x, sy = (ty) => ty * TILE - cam.y;

  // Floors with worn checker, cracks and pebbles; accent pools shimmer per biome.
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
    if (lvl.maze.tiles[ty * lvl.maze.w + tx] === WALL) continue;
    const px = sx(tx), py = sy(ty), h1 = tileHash(tx, ty, lvl.cfg.depth);
    ctx.fillStyle = (tx + ty) % 2 ? pal.floorA : pal.floorB;
    ctx.fillRect(px, py, TILE + 1, TILE + 1);
    ctx.strokeStyle = 'rgba(0,0,0,0.22)'; ctx.lineWidth = 1;
    ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
    if (h1 > 0.82) { // accent pool / moss / ember bed
      ctx.fillStyle = pal.accent; ctx.globalAlpha = 0.16 + 0.07 * Math.sin(t * 2 + h1 * 20);
      ctx.beginPath(); ctx.ellipse(px + TILE / 2, py + TILE / 2, TILE * 0.34, TILE * 0.2, h1 * 3, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
    }
    if (h1 < 0.3) {
      ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath();
      ctx.moveTo(px + 8 + h1 * 40, py + 10); ctx.lineTo(px + 20 + h1 * 30, py + 24); ctx.lineTo(px + 14 + h1 * 36, py + 38); ctx.stroke();
    }
    if (h1 > 0.45 && h1 < 0.6) {
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      ctx.beginPath(); ctx.arc(px + 12 + h1 * 30, py + 30 - h1 * 12, 2.4, 0, Math.PI * 2); ctx.fill();
    }
  }

  drawTrapsAndPads(ctx, G, sx, sy);
  drawExitPortal(ctx, G, sx, sy);
  drawPickups(ctx, G, sx, sy);
  drawDoors(ctx, G, sx, sy);

  // Walls: block with a lit top face so corridors read instantly.
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
    if (lvl.maze.tiles[ty * lvl.maze.w + tx] !== WALL) continue;
    const px = sx(tx), py = sy(ty), h1 = tileHash(tx, ty, 77);
    const belowFloor = ty + 1 < lvl.maze.h && lvl.maze.tiles[(ty + 1) * lvl.maze.w + tx] !== WALL;
    ctx.fillStyle = pal.wallDark; ctx.fillRect(px, py, TILE + 1, TILE + 1);
    ctx.fillStyle = pal.wall; ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - (belowFloor ? 12 : 4));
    ctx.fillStyle = pal.wallTop; ctx.fillRect(px + 2, py + 2, TILE - 4, 9);
    ctx.fillStyle = 'rgba(255,255,255,0.13)'; ctx.fillRect(px + 2, py + 2, TILE - 4, 3);
    if (belowFloor) { ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.fillRect(px, py + TILE - 9, TILE + 1, 9); }
    if (h1 > 0.86) { ctx.fillStyle = pal.accent; ctx.globalAlpha = 0.5; ctx.fillRect(px + 8 + h1 * 20, py + 16, 5, 5); ctx.globalAlpha = 1; }
    if (h1 < 0.16) {
      ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.beginPath();
      ctx.moveTo(px + 10 + h1 * 90, py + 12); ctx.lineTo(px + 16 + h1 * 70, py + 30); ctx.stroke();
    }
  }
  drawTorches(ctx, G, sx, sy);
  if (G.crumbsUntil > t && G.crumbPath) drawCrumbPath(ctx, G, sx, sy);
  if (G.clickPath && G.clickPath.length) drawClickPath(ctx, G, sx, sy);
  for (const s of lvl.sentinels) drawSentinel(ctx, G, s, sx, sy);
  if (!opts.hidePlayer) drawPlayer(ctx, G, sx, sy);
  drawParticles(ctx, G, cam);
  if (!opts.noFog) drawLanternFog(ctx, G, cam);
  drawVignette(ctx, G);
}

function drawTrapsAndPads(ctx, G, sx, sy) {
  const t = G.time;
  for (const trap of G.level.traps) {
    const px = sx(trap.x), py = sy(trap.y);
    if (px < -60 || py < -60 || px > VIEW_W + 60 || py > VIEW_H + 60) continue;
    if (trap.kind === 'spikes') {
      const up = (Math.sin(t * 2.2 + trap.phase) + 1) / 2; // 0 hidden .. 1 sprung
      ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(px + 5, py + 5, TILE - 10, TILE - 10);
      ctx.fillStyle = up > 0.72 ? '#e8ecf4' : '#8b93a5';
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
        const bx = px + 11 + i * 12, by = py + 34 - j * 4;
        const hh = 4 + up * 20;
        ctx.beginPath(); ctx.moveTo(bx - 4, by); ctx.lineTo(bx, by - hh); ctx.lineTo(bx + 4, by); ctx.closePath(); ctx.fill();
      }
      if (up > 0.72) text(ctx, '!', px + TILE / 2, py + 8, { size: 15, color: '#ff8f8f', align: 'center' });
    } else {
      const fallen = trap.state === 'fallen';
      ctx.fillStyle = fallen ? '#05070d' : 'rgba(0,0,0,0.28)';
      ctx.fillRect(px + 4, py + 4, TILE - 8, TILE - 8);
      ctx.strokeStyle = trap.state === 'cracking' ? '#ffb347' : 'rgba(255,255,255,0.25)';
      ctx.lineWidth = 2; ctx.beginPath();
      ctx.moveTo(px + 8, py + 12); ctx.lineTo(px + 22, py + 22); ctx.lineTo(px + 16, py + 36);
      ctx.moveTo(px + 38, py + 10); ctx.lineTo(px + 26, py + 24); ctx.lineTo(px + 36, py + 38); ctx.stroke();
    }
  }
  for (const pad of G.level.teleports) {
    const cx = sx(pad.x) + TILE / 2, cy = sy(pad.y) + TILE / 2;
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(t * 1.6);
    ctx.strokeStyle = '#c99aff'; ctx.lineWidth = 3;
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(0, 0, 15, i * 2.1, i * 2.1 + 1.4); ctx.stroke(); }
    ctx.restore();
    ctx.fillStyle = '#ecd9ff'; ctx.beginPath(); ctx.arc(cx, cy, 4, 0, Math.PI * 2); ctx.fill();
  }
}

function drawExitPortal(ctx, G, sx, sy) {
  const lvl = G.level, t = G.time;
  const cx = sx(lvl.exit.x) + TILE / 2, cy = sy(lvl.exit.y) + TILE / 2;
  const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, 74);
  glow.addColorStop(0, 'rgba(140,255,195,0.85)');
  glow.addColorStop(0.45, 'rgba(87,255,170,0.32)');
  glow.addColorStop(1, 'rgba(87,255,170,0)');
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(cx, cy, 74, 0, Math.PI * 2); ctx.fill();
  // Stone arch
  ctx.fillStyle = '#2c4258';
  ctx.fillRect(cx - 24, cy - 26, 9, 48); ctx.fillRect(cx + 15, cy - 26, 9, 48);
  ctx.fillRect(cx - 26, cy - 34, 52, 11);
  ctx.fillStyle = '#7fa3c4'; ctx.fillRect(cx - 26, cy - 34, 52, 4);
  // Swirling doorway
  ctx.save(); ctx.beginPath(); ctx.ellipse(cx, cy, 15, 24, 0, 0, Math.PI * 2); ctx.clip();
  const grad = ctx.createLinearGradient(cx, cy - 26, cx, cy + 26);
  grad.addColorStop(0, '#eafff2'); grad.addColorStop(0.5, '#57ffaa'); grad.addColorStop(1, '#0d7a4a');
  ctx.fillStyle = grad; ctx.fillRect(cx - 16, cy - 26, 32, 52);
  ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 2.5;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.ellipse(cx, cy, 5 + i * 4.5, 9 + i * 6, Math.sin(t * 2.4 + i) * 0.5, t * 2 + i * 2, t * 2 + i * 2 + 3.6);
    ctx.stroke();
  }
  ctx.restore();
  // Floating marker so the way out reads at a glance, even shrunk.
  const bob = Math.sin(t * 3) * 4;
  ctx.fillStyle = '#57ffaa';
  ctx.beginPath(); ctx.moveTo(cx, cy - 44 + bob); ctx.lineTo(cx - 10, cy - 60 + bob); ctx.lineTo(cx + 10, cy - 60 + bob); ctx.closePath(); ctx.fill();
  text(ctx, 'EXIT', cx, cy - 74 + bob, { size: 19, color: '#8dffc4', align: 'center' });
}

function drawPickups(ctx, G, sx, sy) {
  const t = G.time, lvl = G.level;
  for (const g of lvl.gems) {
    if (g.taken) continue;
    const cx = sx(g.x) + TILE / 2, cy = sy(g.y) + TILE / 2 + Math.sin(t * 3 + g.x) * 2.5;
    ctx.fillStyle = 'rgba(87,215,232,0.25)'; ctx.beginPath(); ctx.arc(cx, cy, 13, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#57d7e8';
    ctx.beginPath(); ctx.moveTo(cx, cy - 10); ctx.lineTo(cx + 7, cy); ctx.lineTo(cx, cy + 10); ctx.lineTo(cx - 7, cy); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e8fbff'; ctx.beginPath(); ctx.moveTo(cx, cy - 10); ctx.lineTo(cx + 7, cy); ctx.lineTo(cx, cy); ctx.closePath(); ctx.fill();
  }
  for (const r of lvl.relics) {
    if (r.taken) continue;
    const cx = sx(r.x) + TILE / 2, cy = sy(r.y) + TILE / 2 + Math.sin(t * 2.2 + r.y) * 3;
    ctx.fillStyle = 'rgba(255,143,179,0.28)'; ctx.beginPath(); ctx.arc(cx, cy, 17, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#ffd94d'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(cx, cy - 3, 8, Math.PI * 0.15, Math.PI * 0.85, true); ctx.stroke();
    ctx.fillStyle = '#ff8fb3';
    ctx.beginPath(); ctx.moveTo(cx - 9, cy + 2); ctx.lineTo(cx + 9, cy + 2); ctx.lineTo(cx + 5, cy + 12); ctx.lineTo(cx - 5, cy + 12); ctx.closePath(); ctx.fill();
    text(ctx, 'RELIC', cx, cy + 24, { size: 11, color: '#ffb3cd', align: 'center' });
  }
  for (const k of lvl.keys) {
    if (k.taken) continue;
    const cx = sx(k.x) + TILE / 2, cy = sy(k.y) + TILE / 2 + Math.sin(t * 3.4 + k.x * 2) * 3;
    ctx.fillStyle = 'rgba(255,217,77,0.30)'; ctx.beginPath(); ctx.arc(cx, cy, 16, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#ffd94d'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(cx - 6, cy - 4, 6.5, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx - 1, cy + 1); ctx.lineTo(cx + 11, cy + 11); ctx.stroke();
    ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(cx + 6, cy + 6); ctx.lineTo(cx + 11, cy + 2); ctx.moveTo(cx + 10, cy + 10); ctx.lineTo(cx + 15, cy + 6); ctx.stroke();
    text(ctx, 'KEY', cx, cy + 25, { size: 12, color: '#ffe27a', align: 'center' });
  }
  for (const p of lvl.powerups) {
    if (p.taken) continue;
    const info = POWERUPS[p.kind];
    const cx = sx(p.x) + TILE / 2, cy = sy(p.y) + TILE / 2 + Math.sin(t * 2.6 + p.x + p.y) * 2.5;
    ctx.fillStyle = info.color; ctx.globalAlpha = 0.22;
    ctx.beginPath(); ctx.arc(cx, cy, 17, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
    ctx.fillStyle = '#10182b'; roundRect(ctx, cx - 13, cy - 13, 26, 26, 7); ctx.fill();
    ctx.strokeStyle = info.color; ctx.lineWidth = 2.5; roundRect(ctx, cx - 13, cy - 13, 26, 26, 7); ctx.stroke();
    const glyph = { lantern: '☀', compass: '✦', crumbs: '∴', scroll: '▤', heart: '♥', hourglass: '⧗', boots: '»' }[p.kind] || '✦';
    text(ctx, glyph, cx, cy + 1, { size: 18, color: info.color, align: 'center' });
  }
}

function drawDoors(ctx, G, sx, sy) {
  for (const d of G.level.doors) {
    const px = sx(d.x), py = sy(d.y);
    if (d.open) {
      ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(px + 3, py + 3, 8, TILE - 6); ctx.fillRect(px + TILE - 11, py + 3, 8, TILE - 6);
      continue;
    }
    ctx.fillStyle = '#4a3220'; ctx.fillRect(px + 2, py + 1, TILE - 4, TILE - 2);
    ctx.fillStyle = '#6e4a2e';
    for (let i = 0; i < 4; i++) ctx.fillRect(px + 5 + i * 10, py + 3, 7, TILE - 6);
    ctx.fillStyle = '#2e2a33'; ctx.fillRect(px + 2, py + 9, TILE - 4, 6); ctx.fillRect(px + 2, py + TILE - 15, TILE - 4, 6);
    ctx.fillStyle = '#ffd94d'; ctx.beginPath(); ctx.arc(px + TILE / 2, py + TILE / 2, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#4a3220'; ctx.beginPath(); ctx.arc(px + TILE / 2, py + TILE / 2 - 2, 3.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(px + TILE / 2 - 1.8, py + TILE / 2, 3.6, 6);
    text(ctx, 'LOCKED', px + TILE / 2, py - 9, { size: 12, color: '#ffb347', align: 'center' });
  }
}

function drawTorches(ctx, G, sx, sy) {
  const t = G.time;
  for (const torch of G.level.torches) {
    const cx = sx(torch.x) + TILE / 2, cy = sy(torch.y) + TILE / 2;
    if (cx < -40 || cy < -40 || cx > VIEW_W + 40 || cy > VIEW_H + 40) continue;
    const flick = Math.sin(t * 11 + torch.phase * 7) * 0.16 + Math.sin(t * 23 + torch.phase) * 0.08;
    const glow = ctx.createRadialGradient(cx, cy - 6, 2, cx, cy - 6, 58);
    glow.addColorStop(0, 'rgba(255,180,80,0.4)'); glow.addColorStop(1, 'rgba(255,140,40,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(cx, cy - 6, 58, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#3a2a1a'; ctx.fillRect(cx - 2.5, cy - 2, 5, 13);
    ctx.fillStyle = '#ffb347';
    ctx.beginPath(); ctx.ellipse(cx, cy - 9, 6 + flick * 6, 10 + flick * 8, flick * 0.6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffe9a3';
    ctx.beginPath(); ctx.ellipse(cx, cy - 7, 3, 5.5, 0, 0, Math.PI * 2); ctx.fill();
  }
}

function drawCrumbPath(ctx, G, sx, sy) {
  const t = G.time;
  G.crumbPath.forEach((p, i) => {
    if (i % 2) return;
    const cx = sx(p.x) + TILE / 2, cy = sy(p.y) + TILE / 2;
    const a = 0.45 + 0.4 * Math.sin(t * 6 - i * 0.55);
    ctx.fillStyle = 'rgba(255,233,163,' + Math.max(0.12, a) + ')';
    ctx.beginPath(); ctx.arc(cx, cy, 4.2, 0, Math.PI * 2); ctx.fill();
  });
}

function drawClickPath(ctx, G, sx, sy) {
  ctx.fillStyle = 'rgba(140,220,255,0.75)';
  for (const p of G.clickPath) {
    ctx.beginPath(); ctx.arc(sx(p.x) + TILE / 2, sy(p.y) + TILE / 2, 3.4, 0, Math.PI * 2); ctx.fill();
  }
}

function drawSentinel(ctx, G, s, sx, sy) {
  const cx = s.x * TILE - (sx(0) * -1) - 0; // placeholder replaced below
  const px = sx(s.x - 0.5) + TILE / 2, py = sy(s.y - 0.5) + TILE / 2;
  void cx;
  const t = G.time;
  // Vision cone first, under the body.
  const range = 4.6 * TILE, spread = 0.62;
  const grad = ctx.createRadialGradient(px, py, 8, px, py, range);
  const alert = s.state === 'chase';
  grad.addColorStop(0, alert ? 'rgba(255,80,80,0.34)' : 'rgba(255,190,90,0.22)');
  grad.addColorStop(1, 'rgba(255,160,60,0)');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.moveTo(px, py);
  ctx.arc(px, py, range, s.angle - spread, s.angle + spread); ctx.closePath(); ctx.fill();
  // Shadow + tattered cloak body, hovering.
  const hover = Math.sin(t * 3 + s.id * 2) * 3;
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath(); ctx.ellipse(px, py + 17, 15, 5.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = alert ? '#4a1626' : '#232038';
  ctx.beginPath();
  ctx.moveTo(px, py - 22 + hover);
  ctx.quadraticCurveTo(px + 17, py - 14 + hover, px + 14, py + 14 + hover);
  for (let i = 0; i < 4; i++) ctx.lineTo(px + 9 - i * 6, py + 8 + ((i % 2) ? 7 : 0) + hover);
  ctx.quadraticCurveTo(px - 17, py - 14 + hover, px, py - 22 + hover);
  ctx.fill();
  ctx.strokeStyle = alert ? '#ff6b81' : '#8b96cc'; ctx.lineWidth = 2; ctx.stroke();
  // Hood + burning eyes, aimed along facing.
  ctx.fillStyle = '#0d0b1c';
  ctx.beginPath(); ctx.ellipse(px, py - 11 + hover, 10.5, 11.5, 0, 0, Math.PI * 2); ctx.fill();
  const ex = Math.cos(s.angle) * 3.5, ey = Math.sin(s.angle) * 2.5;
  ctx.fillStyle = alert ? '#ff4757' : '#ffb347';
  for (const side of [-1, 1]) {
    ctx.beginPath(); ctx.arc(px + ex + side * 4.4, py - 11 + hover + ey, alert ? 3 : 2.5, 0, Math.PI * 2); ctx.fill();
  }
  if (s.alert > 0.05 && s.state !== 'chase') {
    ctx.fillStyle = 'rgba(0,0,0,0.55)'; roundRect(ctx, px - 15, py - 44 + hover, 30, 6, 3); ctx.fill();
    ctx.fillStyle = '#ffb347'; roundRect(ctx, px - 14, py - 43 + hover, 28 * Math.min(1, s.alert), 4, 2); ctx.fill();
    text(ctx, '?', px, py - 54 + hover, { size: 17, color: '#ffb347', align: 'center' });
  }
  if (alert) text(ctx, '!', px, py - 46 + hover, { size: 24, color: '#ff4757', align: 'center' });
}

function drawPlayer(ctx, G, sx, sy) {
  const p = G.player, t = G.time;
  const px = sx(p.x - 0.5) + TILE / 2, py = sy(p.y - 0.5) + TILE / 2;
  if (p.invuln > 0 && Math.floor(t * 14) % 2 === 0) ctx.globalAlpha = 0.45;
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath(); ctx.ellipse(px, py + 16, 14, 5, 0, 0, Math.PI * 2); ctx.fill();
  const bob = p.moving ? Math.abs(Math.sin(t * 11)) * 3 : Math.sin(t * 2.4) * 1.2;
  // Cloak
  ctx.fillStyle = '#14635e';
  ctx.beginPath();
  ctx.moveTo(px, py - 20 - bob);
  ctx.quadraticCurveTo(px + 15, py - 10 - bob, px + 12, py + 15 - bob);
  ctx.quadraticCurveTo(px, py + 19 - bob, px - 12, py + 15 - bob);
  ctx.quadraticCurveTo(px - 15, py - 10 - bob, px, py - 20 - bob);
  ctx.fill();
  ctx.strokeStyle = '#2fa8a0'; ctx.lineWidth = 2; ctx.stroke();
  // Hood + face
  ctx.fillStyle = '#0d4a46';
  ctx.beginPath(); ctx.ellipse(px, py - 13 - bob, 10, 11, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f2c99a';
  ctx.beginPath(); ctx.ellipse(px, py - 11 - bob, 6.6, 7.4, 0, 0, Math.PI * 2); ctx.fill();
  const ex = Math.cos(p.angle) * 2.2, ey = Math.sin(p.angle) * 1.6;
  ctx.fillStyle = '#1c2433';
  ctx.beginPath(); ctx.arc(px - 2.6 + ex, py - 12 - bob + ey, 1.5, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(px + 2.6 + ex, py - 12 - bob + ey, 1.5, 0, Math.PI * 2); ctx.fill();
  // Scarf
  ctx.fillStyle = '#ffb347'; ctx.fillRect(px - 8, py - 4 - bob, 16, 5);
  // Lantern arm, swung toward facing
  const lx = px + Math.cos(p.angle) * 17, ly = py + 4 + Math.sin(p.angle) * 10 - bob;
  ctx.strokeStyle = '#0d4a46'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(px, py + 2 - bob); ctx.lineTo(lx, ly); ctx.stroke();
  const flick = 0.85 + Math.sin(t * 13) * 0.12;
  const glow = ctx.createRadialGradient(lx, ly, 2, lx, ly, 46 * flick);
  glow.addColorStop(0, 'rgba(255,220,130,0.75)'); glow.addColorStop(1, 'rgba(255,180,80,0)');
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(lx, ly, 46 * flick, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#2e2a33'; roundRect(ctx, lx - 6, ly - 8, 12, 16, 3); ctx.fill();
  ctx.fillStyle = '#ffe9a3'; roundRect(ctx, lx - 3.5, ly - 5, 7, 10, 2); ctx.fill();
  ctx.strokeStyle = '#ffd94d'; ctx.lineWidth = 2; roundRect(ctx, lx - 6, ly - 8, 12, 16, 3); ctx.stroke();
  ctx.globalAlpha = 1;
  // Compass needle to the exit
  if (G.compass) {
    const dx = (G.level.exit.x + 0.5) - p.x, dy = (G.level.exit.y + 0.5) - p.y;
    const a = Math.atan2(dy, dx);
    ctx.save(); ctx.translate(px, py - 40 - bob); ctx.rotate(a);
    ctx.fillStyle = '#57ffaa';
    ctx.beginPath(); ctx.moveTo(13, 0); ctx.lineTo(-6, -6); ctx.lineTo(-3, 0); ctx.lineTo(-6, 6); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
}

function drawParticles(ctx, G, cam) {
  for (const pt of G.particles) {
    ctx.globalAlpha = Math.max(0, Math.min(1, pt.life / pt.maxLife));
    ctx.fillStyle = pt.color;
    ctx.beginPath(); ctx.arc(pt.x * TILE - cam.x, pt.y * TILE - cam.y, pt.size, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const f of G.floaters) {
    text(ctx, f.text, f.x * TILE - cam.x, f.y * TILE - cam.y, { size: 19, color: f.color, align: 'center', alpha: Math.min(1, f.life) });
  }
}

function drawLanternFog(ctx, G, cam) {
  const p = G.player, pal = G.level.cfg.pal;
  const px = p.x * TILE - cam.x, py = p.y * TILE - cam.y;
  const radius = G.lanternRadius * TILE * (0.97 + Math.sin(G.time * 7) * 0.02);
  const grad = ctx.createRadialGradient(px, py, radius * 0.25, px, py, radius);
  grad.addColorStop(0, pal.fog + '0)');
  grad.addColorStop(0.55, pal.fog + '0.05)');
  grad.addColorStop(0.82, pal.fog + '0.38)');
  grad.addColorStop(1, pal.fog + '0.72)');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Torch pools punch small holes in the dark (additive glow).
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (const torch of G.level.torches) {
    const cx = (torch.x + 0.5) * TILE - cam.x, cy = (torch.y + 0.5) * TILE - cam.y;
    if (cx < -90 || cy < -90 || cx > VIEW_W + 90 || cy > VIEW_H + 90) continue;
    const g2 = ctx.createRadialGradient(cx, cy, 2, cx, cy, 66);
    g2.addColorStop(0, 'rgba(255,170,80,0.20)'); g2.addColorStop(1, 'rgba(255,140,40,0)');
    ctx.fillStyle = g2; ctx.beginPath(); ctx.arc(cx, cy, 66, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function drawVignette(ctx, G) {
  const grad = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.42, VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.95);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(0,0,0,' + (G.hurtFlash > 0 ? 0.45 : 0.34) + ')');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  if (G.hurtFlash > 0) {
    ctx.fillStyle = 'rgba(255,40,60,' + (G.hurtFlash * 0.22) + ')';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
}

// ---------------------------------------------------------------- HUD
export function drawHud(ctx, G) {
  const lvl = G.level, cfg = lvl.cfg;
  // Top-left: depth + objective
  panel(ctx, 14, 12, 430, 86);
  text(ctx, 'DEPTH ' + cfg.depth + ' — ' + cfg.name, 30, 38, { size: 23, color: cfg.pal.name });
  text(ctx, G.objective, 30, 70, { size: 16.5, color: '#e8f2ff', bold: false });
  // Top-centre: the timed, counted run
  panel(ctx, 462, 12, 356, 86);
  text(ctx, 'TIME ' + fmtTime(G.runTime), 562, 38, { size: 28, color: '#ffffff', align: 'center' });
  text(ctx, 'par ' + fmtTime(cfg.par), 562, 72, { size: 16, color: G.runTime <= cfg.par ? '#8dffc4' : '#ffb3b3', align: 'center' });
  text(ctx, 'STEPS ' + G.steps, 728, 38, { size: 23, color: '#cfe6ff', align: 'center' });
  text(ctx, 'SCORE ' + G.score, 728, 72, { size: 18, color: '#ffe27a', align: 'center' });
  // Hearts, keys, gems under the objective
  panel(ctx, 14, 108, 430, 52);
  for (let i = 0; i < G.maxHearts; i++)
    text(ctx, i < G.hearts ? '♥' : '♡', 38 + i * 30, 135, { size: 27, color: i < G.hearts ? '#ff6b81' : '#5a6478', align: 'center' });
  const keysHeld = G.keysHeld, keysTotal = lvl.keys.length;
  text(ctx, 'KEYS ' + keysHeld + ' / ' + keysTotal, 186, 135, { size: 20, color: '#ffd94d' });
  const gemsGot = lvl.gems.filter(g => g.taken).length;
  text(ctx, '◆ ' + gemsGot + '/' + lvl.gems.length, 322, 135, { size: 20, color: '#57d7e8' });
  const relicsGot = lvl.relics.filter(r => r.taken).length;
  if (lvl.relics.length) text(ctx, '♛ ' + relicsGot + '/' + lvl.relics.length, 392, 135, { size: 20, color: '#ff8fb3' });
  // Dash meter + active boons
  panel(ctx, 14, VIEW_H - 64, 372, 50);
  text(ctx, 'DASH', 30, VIEW_H - 39, { size: 16, color: '#cfe6ff' });
  ctx.fillStyle = 'rgba(255,255,255,0.15)'; roundRect(ctx, 88, VIEW_H - 47, 130, 15, 7); ctx.fill();
  ctx.fillStyle = G.dashCharge >= 1 ? '#57ffaa' : '#57d7e8';
  roundRect(ctx, 88, VIEW_H - 47, 130 * Math.min(1, G.dashCharge), 15, 7); ctx.fill();
  const boons = [];
  if (G.compass) boons.push('✦ compass');
  if (G.boots) boons.push('» swift');
  if (G.crumbsUntil > G.time) boons.push('∴ ' + Math.ceil(G.crumbsUntil - G.time) + 's');
  text(ctx, boons.join('  ') || 'shift = dash', 228, VIEW_H - 39, { size: 15, color: '#ffe9a3' });
  // Minimap (fills as you explore)
  const mapW = G.mapBig ? 430 : 300, mapH = G.mapBig ? 330 : 232;
  drawMinimap(ctx, lvl, G.player, {
    x: VIEW_W - mapW - 14, y: 12, w: mapW, h: mapH,
    compass: G.compass, time: G.time, fraction: exploredFraction(lvl),
  });
  // Toast message
  if (G.screen === 'play' && G.toast && G.toast.until > G.time) {
    const a = Math.min(1, (G.toast.until - G.time) / 0.4);
    ctx.save(); ctx.globalAlpha = a;
    panel(ctx, VIEW_W / 2 - 330, VIEW_H - 118, 660, 54, 'rgba(10,14,26,0.92)');
    text(ctx, G.toast.text, VIEW_W / 2, VIEW_H - 91, { size: 21, color: G.toast.color || '#ffe9a3', align: 'center' });
    ctx.restore();
  }
  // Controls hint, first seconds of a depth
  if (G.runTime < 9 && G.screen === 'play')
    text(ctx, 'WASD / arrows move · click a corridor to walk there · SHIFT dash · M map · P pause',
      VIEW_W / 2 - 90, VIEW_H - 24, { size: 16, color: 'rgba(220,235,255,0.85)', align: 'center', bold: false });
}

// ---------------------------------------------------------------- screens
export function drawButton(ctx, b, mouse) {
  const hover = mouse.x >= b.x && mouse.x <= b.x + b.w && mouse.y >= b.y && mouse.y <= b.y + b.h;
  ctx.save();
  ctx.fillStyle = hover ? 'rgba(38,58,86,0.96)' : 'rgba(13,20,36,0.92)';
  roundRect(ctx, b.x, b.y, b.w, b.h, 12); ctx.fill();
  ctx.strokeStyle = hover ? '#ffe27a' : 'rgba(255,226,122,0.55)';
  ctx.lineWidth = hover ? 3 : 2; roundRect(ctx, b.x, b.y, b.w, b.h, 12); ctx.stroke();
  text(ctx, b.label, b.x + b.w / 2, b.y + b.h / 2 - (b.sub ? 11 : 0), { size: b.size || 23, color: hover ? '#fff6d8' : '#f2e9d0', align: 'center' });
  if (b.sub) text(ctx, b.sub, b.x + b.w / 2, b.y + b.h / 2 + 17, { size: 15, color: '#a9c2e0', align: 'center', bold: false });
  ctx.restore();
  return hover;
}

export function drawMenu(ctx, G, buttons, mouse) {
  // Live demo maze behind, dimmed.
  const cam = { x: (Math.sin(G.time * 0.07) * 0.5 + 0.5) * Math.max(0, G.level.maze.w * TILE - VIEW_W),
                y: (Math.cos(G.time * 0.05) * 0.5 + 0.5) * Math.max(0, G.level.maze.h * TILE - VIEW_H) };
  drawWorld(ctx, G, cam, { hidePlayer: true, noFog: true });
  ctx.fillStyle = 'rgba(5,8,16,0.58)'; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Title block
  text(ctx, '✦  L A N T E R N F A L L  ✦', VIEW_W / 2, 86, { size: 64, color: '#ffe9a3', align: 'center' });
  text(ctx, 'The Sunken Labyrinth', VIEW_W / 2, 134, { size: 30, color: '#bfe9ff', align: 'center', bold: false });
  text(ctx, 'Twelve depths. One lantern. A map that fills as you dare.', VIEW_W / 2, 170,
    { size: 19, color: '#e8f2ff', align: 'center', bold: false });
  for (const b of buttons) drawButton(ctx, b, mouse);
  // Difficulty row label + progress summary
  text(ctx, 'DIFFICULTY', VIEW_W / 2, 578, { size: 15, color: '#8fa8c8', align: 'center' });
  const diff = DIFFICULTIES[G.difficulty];
  text(ctx, diff.blurb, VIEW_W / 2, 648, { size: 17, color: '#cfe6ff', align: 'center', bold: false });
  const stars = Object.values(G.save.stars).reduce((a, b) => a + b, 0);
  text(ctx, 'Campaign: depth ' + Math.min(12, G.save.unlocked) + ' of 12 reached · ★ ' + stars + ' / 36 · best score ' + G.save.bestScore,
    VIEW_W / 2, 682, { size: 17, color: '#ffe27a', align: 'center' });
  text(ctx, 'WASD + mouse · timed & counted · N sound', 24, VIEW_H - 20,
    { size: 14, color: 'rgba(200,220,245,0.75)', bold: false });
}

export function drawCampaign(ctx, G, buttons, mouse) {
  ctx.fillStyle = '#070b16'; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  text(ctx, 'THE DESCENT — TWELVE DEPTHS', VIEW_W / 2, 58, { size: 38, color: '#ffe9a3', align: 'center' });
  text(ctx, 'Pick an unlocked depth. Stars reward speed, relics and a well-charted map.', VIEW_W / 2, 94,
    { size: 18, color: '#cfe6ff', align: 'center', bold: false });
  DEPTHS.forEach((d, i) => {
    const col = i % 4, row = Math.floor(i / 4);
    const x = 90 + col * 282, y = 128 + row * 158, w = 258, h = 138;
    const unlocked = i + 1 <= G.save.unlocked;
    const hover = mouse.x >= x && mouse.x <= x + w && mouse.y >= y && mouse.y <= y + h;
    panel(ctx, x, y, w, h, unlocked ? 'rgba(16,24,42,0.95)' : 'rgba(10,13,22,0.9)',
      hover && unlocked ? '#ffe27a' : 'rgba(255,226,122,0.35)');
    ctx.fillStyle = d.pal.wallTop; ctx.fillRect(x + 14, y + 14, 34, 34);
    ctx.fillStyle = d.pal.accent; ctx.beginPath(); ctx.arc(x + 31, y + 31, 8, 0, Math.PI * 2); ctx.fill();
    text(ctx, 'DEPTH ' + (i + 1), x + 60, y + 26, { size: 16, color: '#8fa8c8' });
    text(ctx, unlocked ? d.name : '???', x + 60, y + 50, { size: 19, color: unlocked ? d.pal.name : '#5a6478' });
    text(ctx, d.biome + ' · ' + d.cols + '×' + d.rows, x + 16, y + 82, { size: 15, color: '#a9c2e0', bold: false });
    const stars = G.save.stars[i + 1] || 0;
    text(ctx, unlocked ? '★'.repeat(stars) + '☆'.repeat(3 - stars) : '🔒 locked', x + 16, y + 112,
      { size: 20, color: stars ? '#ffd94d' : '#8fa8c8' });
    const best = G.save.bestTimes[i + 1];
    if (best) text(ctx, 'best ' + fmtTime(best), x + w - 16, y + 112, { size: 16, color: '#8dffc4', align: 'right' });
  });
  for (const b of buttons) drawButton(ctx, b, mouse);
}

export function drawHelp(ctx, G, buttons, mouse) {
  ctx.fillStyle = '#070b16'; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, 190, 60, 900, 540);
  text(ctx, 'HOW TO DELVE', VIEW_W / 2, 104, { size: 38, color: '#ffe9a3', align: 'center' });
  const lines = [
    ['Move', 'WASD / arrow keys — or click any corridor and walk there'],
    ['Dash', 'SHIFT or SPACE (watch the meter; dashing past a warden is loud)'],
    ['Goal', 'Find the glowing EXIT portal. Locked doors need golden keys'],
    ['Map', 'The surveyor’s map fills as your lantern reveals tiles (M = bigger)'],
    ['Wardens', 'Sentinels patrol with vision cones. Break line of sight to lose them'],
    ['Traps', 'Spike plates cycle up and down; cracked floors crumble underfoot'],
    ['Boons', 'Lantern, compass, star crumbs, scrolls, hearts, hours, swift boots'],
    ['Scoring', 'Gems, relics, charted %, hearts left and beating par all pay'],
    ['Stars', '★ finish · ★ beat par · ★ relics + 70% charted'],
    ['Modes', 'Campaign (12 depths) · Endless descent · Daily seed, same for all'],
  ];
  lines.forEach(([k, v], i) => {
    text(ctx, k, 270, 156 + i * 42, { size: 20, color: '#ffd94d' });
    text(ctx, v, 420, 156 + i * 42, { size: 19, color: '#e8f2ff', bold: false });
  });
  for (const b of buttons) drawButton(ctx, b, mouse);
}

export function drawPaused(ctx, G, buttons, mouse) {
  ctx.fillStyle = 'rgba(4,6,12,0.72)'; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, VIEW_W / 2 - 240, 170, 480, 380);
  text(ctx, 'PAUSED', VIEW_W / 2, 224, { size: 44, color: '#ffe9a3', align: 'center' });
  text(ctx, G.level.cfg.name + ' · ' + fmtTime(G.runTime) + ' · ' + G.steps + ' steps',
    VIEW_W / 2, 268, { size: 18, color: '#cfe6ff', align: 'center', bold: false });
  for (const b of buttons) drawButton(ctx, b, mouse);
}

export function drawComplete(ctx, G, buttons, mouse) {
  const r = G.result;
  ctx.fillStyle = 'rgba(4,10,8,0.55)'; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, VIEW_W / 2 - 350, 92, 700, 500, 'rgba(8,16,14,0.94)', 'rgba(87,255,170,0.6)');
  text(ctx, r.campaignDone ? '✦ THE LABYRINTH IS YOURS ✦' : 'DEPTH CLEARED!', VIEW_W / 2, 146,
    { size: 42, color: '#8dffc4', align: 'center' });
  text(ctx, G.level.cfg.name + ' · ' + DIFFICULTIES[G.difficulty].name, VIEW_W / 2, 188,
    { size: 19, color: '#cfe6ff', align: 'center', bold: false });
  text(ctx, '★'.repeat(r.stars) + '☆'.repeat(3 - r.stars), VIEW_W / 2, 232, { size: 46, color: '#ffd94d', align: 'center' });
  const rows = [
    ['Time', fmtTime(r.time) + '   (par ' + fmtTime(G.level.cfg.par) + (r.time <= G.level.cfg.par ? ' — beaten!)' : ')')],
    ['Steps counted', String(r.steps)],
    ['Map charted', Math.round(r.charted * 100) + '%'],
    ['Gems / relics', r.gems + ' ◆ · ' + r.relics + ' ♛'],
    ['Hearts remaining', '♥'.repeat(Math.max(0, r.hearts)) || '—'],
    ['Depth score', '+' + r.depthScore],
    ['Total score', String(G.score)],
  ];
  rows.forEach(([k, v], i) => {
    text(ctx, k, VIEW_W / 2 - 260, 286 + i * 38, { size: 20, color: '#a9c2e0', bold: false });
    text(ctx, v, VIEW_W / 2 + 260, 286 + i * 38, { size: 21, color: '#ffffff', align: 'right' });
  });
  for (const b of buttons) drawButton(ctx, b, mouse);
}

export function drawGameOver(ctx, G, buttons, mouse) {
  ctx.fillStyle = 'rgba(12,4,8,0.68)'; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, VIEW_W / 2 - 330, 150, 660, 420, 'rgba(18,8,12,0.94)', 'rgba(255,107,129,0.55)');
  text(ctx, 'THE DARK KEEPS YOU', VIEW_W / 2, 216, { size: 44, color: '#ff8fa3', align: 'center' });
  text(ctx, 'Your lantern gutters out in ' + G.level.cfg.name + '.', VIEW_W / 2, 262,
    { size: 19, color: '#e8d8dc', align: 'center', bold: false });
  text(ctx, 'Survived ' + fmtTime(G.runTime) + ' · ' + G.steps + ' steps · ' +
    Math.round(exploredFraction(G.level) * 100) + '% charted · score ' + G.score,
    VIEW_W / 2, 306, { size: 20, color: '#ffe9a3', align: 'center' });
  text(ctx, 'The maze reshuffles. The map in your head does not.', VIEW_W / 2, 344,
    { size: 17, color: '#a9c2e0', align: 'center', bold: false });
  for (const b of buttons) drawButton(ctx, b, mouse);
}
