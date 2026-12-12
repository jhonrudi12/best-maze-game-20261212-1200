// world.js — turns a generated maze into a playable depth: exit, locked doors with keys placed
// on reachable branches, sentinels, traps, relics and powerups, all placed by BFS distance.
import { generateMaze, bfsPath, bfsDistances, floorTiles, deadEndTiles, FLOOR, WALL } from './maze-gen.js';
import { makeRng } from './random.js';

const keyOf = (x, y) => x + ',' + y;

export function buildLevel(cfg, seedText) {
  const maze = generateMaze(cfg.cols, cfg.rows, cfg.braid, seedText);
  const rng = makeRng(seedText + ':place');
  const start = { x: 1, y: 1 };
  const distFromStart = bfsDistances(maze, start);
  // Exit: the farthest cell centre from the start — the way out is always worth finding.
  let exit = { x: maze.w - 2, y: maze.h - 2 }, best = -1;
  for (let y = 1; y < maze.h; y += 2) for (let x = 1; x < maze.w; x += 2) {
    const d = distFromStart[y * maze.w + x];
    if (d > best) { best = d; exit = { x, y }; }
  }
  const solution = bfsPath(maze, start, exit) || [start, exit];
  const used = new Set([keyOf(start.x, start.y), keyOf(exit.x, exit.y)]);
  const claim = (p) => { used.add(keyOf(p.x, p.y)); return p; };
  const free = (p) => !used.has(keyOf(p.x, p.y));

  // Locked doors sit ON the solution path; each key hides in the region reachable before its
  // door (doors placed in order, earlier doors treated as open once their key is held), so a
  // depth is always solvable and the key hunt is a real detour, never a soft-lock.
  const doors = [], keys = [];
  const doorTiles = new Set();
  for (let i = 0; i < cfg.keys; i++) {
    const frac = (i + 1) / (cfg.keys + 1);
    let idx = Math.floor(solution.length * frac);
    while (idx < solution.length - 2 && !free(solution[idx])) idx++;
    if (idx >= solution.length - 2) break;
    const door = claim({ ...solution[idx] });
    doors.push({ ...door, open: false, id: i });
    doorTiles.add(keyOf(door.x, door.y));
    // Region reachable with THIS door shut (earlier doors open): the key must live there.
    const blocked = (x, y) => keyOf(x, y) === keyOf(door.x, door.y);
    const reach = bfsDistances(maze, start, blocked);
    const candidates = deadEndTiles(maze)
      .filter(p => free(p) && reach[p.y * maze.w + p.x] > 6)
      .sort((a, b) => reach[b.y * maze.w + b.x] - reach[a.y * maze.w + a.x]);
    const pool = candidates.slice(0, Math.max(3, candidates.length >> 1));
    const keySpot = pool.length ? pool[Math.floor(rng.next() * pool.length)]
      : floorTiles(maze).find(p => free(p) && reach[p.y * maze.w + p.x] > 8);
    if (keySpot) keys.push({ ...claim({ ...keySpot }), taken: false, id: i });
    else { doors.pop(); doorTiles.delete(keyOf(door.x, door.y)); }
  }

  const dist = bfsDistances(maze, start);
  const farFloor = (minDist) => floorTiles(maze)
    .filter(p => free(p) && dist[p.y * maze.w + p.x] >= minDist);
  const scatter = (count, minDist, spacing = 3) => {
    const pool = rng.shuffle(farFloor(minDist).slice());
    const picked = [];
    for (const p of pool) {
      if (picked.length >= count) break;
      if (picked.some(q => Math.abs(q.x - p.x) + Math.abs(q.y - p.y) < spacing)) continue;
      picked.push(claim({ ...p }));
    }
    return picked;
  };

  // Sentinels patrol between two far-apart floor tiles; vision cones make routes a timing game.
  const sentinels = scatter(cfg.sentinels, 14, 8).map((p, i) => {
    const d2 = bfsDistances(maze, p);
    let far = p, bd = -1;
    for (const q of floorTiles(maze)) {
      const d = d2[q.y * maze.w + q.x];
      if (d > bd && d < 26) { bd = d; far = q; }
    }
    return { x: p.x + 0.5, y: p.y + 0.5, home: p, far, path: null, pathIdx: 0,
      angle: rng.range(0, Math.PI * 2), state: 'patrol', alert: 0, speedMul: rng.range(0.9, 1.12), id: i };
  });

  // Traps: spike plates on corridors, crumbling floors, and one teleport pair in deeper levels.
  const trapSpots = scatter(cfg.traps, 8, 4);
  const traps = trapSpots.map((p, i) => ({
    ...p, kind: i % 3 === 2 ? 'crumble' : 'spikes',
    phase: rng.range(0, Math.PI * 2), state: 'idle', timer: 0,
  }));
  let teleports = [];
  if (cfg.depth >= 3) {
    const pair = scatter(2, 16, 14);
    if (pair.length === 2) teleports = pair.map((p, i) => ({ ...p, pair: 1 - i, cooldown: 0 }));
  }

  // Relics first: they reward dead-end detours, so they claim the best hiding spots
  // before gems scatter over them. Fall back to far floor if dead ends run out.
  const relicSpots = deadEndTiles(maze).filter(p => free(p) && dist[p.y * maze.w + p.x] > 10);
  rng.shuffle(relicSpots);
  const relics = relicSpots.slice(0, 2).map(p => ({ ...claim({ ...p }), taken: false, value: 150 }));
  if (relics.length < 2) {
    for (const p of scatter(2 - relics.length, 16, 8)) relics.push({ ...p, taken: false, value: 150 });
  }
  const gems = scatter(cfg.gems, 5, 3).map(p => ({ ...p, taken: false, value: 25 }));

  const powerKinds = ['lantern', 'compass', 'crumbs', 'scroll', 'hourglass', 'boots', 'heart'];
  rng.shuffle(powerKinds);
  const powerups = scatter(Math.min(4, 2 + Math.floor(cfg.depth / 3)), 9, 6)
    .map((p, i) => ({ ...p, kind: powerKinds[i % powerKinds.length], taken: false }));

  // Torches dress wall tiles that face a corridor.
  const torches = [];
  for (let y = 1; y < maze.h - 1; y++) for (let x = 1; x < maze.w - 1; x++) {
    if (maze.tiles[y * maze.w + x] !== WALL) continue;
    const facesFloor = [[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dy]) => maze.tiles[(y+dy)*maze.w+(x+dx)] === FLOOR);
    if (facesFloor && rng.chance(0.055)) torches.push({ x, y, phase: rng.range(0, 9) });
  }

  return {
    cfg, maze, start, exit, solution, doors, keys, sentinels, traps, teleports,
    gems, relics, powerups, torches,
    explored: new Uint8Array(maze.w * maze.h),
    seedText,
  };
}

export function isSolid(level, tx, ty) {
  const { maze } = level;
  if (tx < 0 || ty < 0 || tx >= maze.w || ty >= maze.h) return true;
  if (maze.tiles[ty * maze.w + tx] === WALL) return true;
  return level.doors.some(d => !d.open && d.x === tx && d.y === ty);
}

export function pathTo(level, from, to, ignoreDoors = false) {
  const blocked = ignoreDoors ? null
    : (x, y) => level.doors.some(d => !d.open && d.x === x && d.y === y);
  return bfsPath(level.maze, from, to, blocked);
}

export function revealAround(level, cx, cy, radius) {
  const { maze, explored } = level;
  const r = Math.ceil(radius);
  let newly = 0;
  for (let y = Math.max(0, cy - r); y <= Math.min(maze.h - 1, cy + r); y++)
    for (let x = Math.max(0, cx - r); x <= Math.min(maze.w - 1, cx + r); x++) {
      if ((x - cx) ** 2 + (y - cy) ** 2 > radius * radius) continue;
      const k = y * maze.w + x;
      if (!explored[k]) { explored[k] = 1; newly++; }
    }
  return newly;
}

export function exploredFraction(level) {
  let seen = 0, total = 0;
  for (let i = 0; i < level.maze.tiles.length; i++) {
    if (level.maze.tiles[i] === FLOOR) { total++; if (level.explored[i]) seen++; }
  }
  return total ? seen / total : 0;
}
