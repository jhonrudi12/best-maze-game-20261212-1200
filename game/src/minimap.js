// minimap.js — the surveyor's map: it fills in tile by tile as the lantern reveals the maze,
// marks doors, keys you have seen, and (with a compass) the glowing way out.
import { WALL } from './maze-gen.js';

export function drawMinimap(ctx, level, player, opts) {
  const { x, y, w, h, compass, time } = opts;
  const pal = level.cfg.pal;
  const { maze, explored } = level;
  ctx.save();
  // Panel
  ctx.fillStyle = 'rgba(8,11,20,0.88)';
  roundRect(ctx, x, y, w, h + 34, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(255,226,122,0.55)'; ctx.lineWidth = 2;
  roundRect(ctx, x, y, w, h + 34, 12); ctx.stroke();
  ctx.fillStyle = '#ffe27a';
  ctx.font = 'bold 17px Georgia, serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText('SURVEYOR’S MAP', x + 14, y + 18);
  ctx.textAlign = 'right'; ctx.fillStyle = '#cfe6ff'; ctx.font = 'bold 16px Georgia, serif';
  ctx.fillText(Math.round(opts.fraction * 100) + '% charted', x + w - 12, y + 18);

  const scale = Math.min((w - 16) / maze.w, (h - 8) / maze.h);
  const ox = x + (w - maze.w * scale) / 2, oy = y + 34 + (h - maze.h * scale) / 2;
  // Unexplored parchment
  ctx.fillStyle = '#131a2a';
  ctx.fillRect(ox, oy, maze.w * scale, maze.h * scale);
  for (let ty = 0; ty < maze.h; ty++) for (let tx = 0; tx < maze.w; tx++) {
    const k = ty * maze.w + tx;
    if (!explored[k]) continue;
    ctx.fillStyle = maze.tiles[k] === WALL ? pal.wallDark : pal.floorA;
    if (maze.tiles[k] !== WALL) ctx.fillStyle = '#8fa8c8';
    ctx.fillRect(ox + tx * scale, oy + ty * scale, Math.ceil(scale), Math.ceil(scale));
  }
  const dot = (tx, ty, color, r = 4) => {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(ox + (tx + 0.5) * scale, oy + (ty + 0.5) * scale, r, 0, Math.PI * 2); ctx.fill();
  };
  // Doors and seen keys
  for (const d of level.doors) if (explored[d.y * maze.w + d.x]) dot(d.x, d.y, d.open ? '#5c7a5c' : '#ff9e57', 4.5);
  for (const k of level.keys) if (!k.taken && explored[k.y * maze.w + k.x]) dot(k.x, k.y, '#ffd94d', 4.5);
  for (const r of level.relics) if (!r.taken && explored[r.y * maze.w + r.x]) dot(r.x, r.y, '#ff8fb3', 4);
  // Exit: shown once charted, or always with the compass — pulsing so the eye finds it.
  const exitSeen = explored[level.exit.y * maze.w + level.exit.x];
  if (exitSeen || compass) {
    const pulse = 5 + Math.sin(time * 5) * 1.6;
    dot(level.exit.x, level.exit.y, 'rgba(87,255,170,0.35)', pulse + 5);
    dot(level.exit.x, level.exit.y, '#57ffaa', pulse);
    ctx.fillStyle = '#57ffaa'; ctx.font = 'bold 13px Georgia, serif'; ctx.textAlign = 'center';
    const labelX = Math.max(x + 24, Math.min(x + w - 24, ox + (level.exit.x + 0.5) * scale));
    const labelY = Math.max(y + 46, oy + (level.exit.y + 0.5) * scale - 13);
    ctx.fillText('EXIT', labelX, labelY);
  }
  // Player arrow
  const px = ox + player.x * scale, py = oy + player.y * scale;
  ctx.save(); ctx.translate(px, py); ctx.rotate(player.angle);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.moveTo(8, 0); ctx.lineTo(-5, -5); ctx.lineTo(-3, 0); ctx.lineTo(-5, 5); ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1;
  ctx.strokeRect(ox, oy, maze.w * scale, maze.h * scale);
  ctx.restore();
  return { ox, oy, scale };
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
