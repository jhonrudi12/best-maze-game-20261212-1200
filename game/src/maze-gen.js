// maze-gen.js — procedural labyrinth generation: recursive backtracker, braiding for loops,
// then expansion to a tile grid the renderer and collision code share.
import { makeRng } from './random.js';

export const WALL = 1;
export const FLOOR = 0;

// Generate cell walls. Each cell: {x,y,walls:{n,e,s,w},visited}
export function generateCells(cols, rows, rng) {
  const cells = [];
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++)
    cells.push({ x, y, walls: { n: true, e: true, s: true, w: true }, visited: false });
  const at = (x, y) => (x < 0 || y < 0 || x >= cols || y >= rows) ? null : cells[y * cols + x];
  const dirs = [
    { dx: 0, dy: -1, wall: 'n', opp: 's' }, { dx: 1, dy: 0, wall: 'e', opp: 'w' },
    { dx: 0, dy: 1, wall: 's', opp: 'n' }, { dx: -1, dy: 0, wall: 'w', opp: 'e' },
  ];
  const stack = [cells[0]];
  cells[0].visited = true;
  while (stack.length) {
    const cur = stack[stack.length - 1];
    const options = dirs
      .map(d => ({ d, cell: at(cur.x + d.dx, cur.y + d.dy) }))
      .filter(o => o.cell && !o.cell.visited);
    if (!options.length) { stack.pop(); continue; }
    const { d, cell } = options[Math.floor(rng.next() * options.length)];
    cur.walls[d.wall] = false;
    cell.walls[d.opp] = false;
    cell.visited = true;
    stack.push(cell);
  }
  return { cells, at };
}

// Knock through extra walls so the maze has loops: wrong turns cost time, not a full backtrack,
// and sentinels can circle behind you. Dead ends are braided first (they become ring routes).
export function braidMaze(cells, at, cols, rows, amount, rng) {
  const deadEnds = cells.filter(c => Object.values(c.walls).filter(Boolean).length === 3);
  rng.shuffle(deadEnds);
  let opened = 0;
  const target = Math.floor(cells.length * amount);
  const tryOpen = (c) => {
    const options = [];
    if (c.walls.n && at(c.x, c.y - 1)) options.push(['n', at(c.x, c.y - 1), 's']);
    if (c.walls.e && at(c.x + 1, c.y)) options.push(['e', at(c.x + 1, c.y), 'w']);
    if (c.walls.s && at(c.x, c.y + 1)) options.push(['s', at(c.x, c.y + 1), 'n']);
    if (c.walls.w && at(c.x - 1, c.y)) options.push(['w', at(c.x - 1, c.y), 'e']);
    if (!options.length) return false;
    const [wall, other, opp] = options[Math.floor(rng.next() * options.length)];
    c.walls[wall] = false; other.walls[opp] = false;
    return true;
  };
  for (const c of deadEnds) { if (opened >= target) break; if (tryOpen(c)) opened++; }
  let guard = 0;
  while (opened < target && guard++ < cells.length * 4) {
    if (tryOpen(cells[Math.floor(rng.next() * cells.length)])) opened++;
  }
  return opened;
}

// Expand cells to tiles: cell (x,y) centre is tile (2x+1, 2y+1); passages carve the tile between.
export function cellsToTiles(cells, cols, rows) {
  const w = cols * 2 + 1, h = rows * 2 + 1;
  const tiles = new Uint8Array(w * h).fill(WALL);
  const set = (x, y, v) => { tiles[y * w + x] = v; };
  for (const c of cells) {
    const tx = c.x * 2 + 1, ty = c.y * 2 + 1;
    set(tx, ty, FLOOR);
    if (!c.walls.e) set(tx + 1, ty, FLOOR);
    if (!c.walls.s) set(tx, ty + 1, FLOOR);
    if (!c.walls.w) set(tx - 1, ty, FLOOR);
    if (!c.walls.n) set(tx, ty - 1, FLOOR);
  }
  return { tiles, w, h };
}

export function generateMaze(cols, rows, braid, seed) {
  const rng = makeRng(seed);
  const { cells, at } = generateCells(cols, rows, rng);
  const loops = braidMaze(cells, at, cols, rows, braid, rng);
  const grid = cellsToTiles(cells, cols, rows);
  return { ...grid, cells, cols, rows, loops, rng };
}

// Breadth-first distances / path over floor tiles. blocked(x,y) marks extra solid tiles (doors).
export function bfsPath(grid, start, goal, blocked = null) {
  const { tiles, w, h } = grid;
  const key = (x, y) => y * w + x;
  const prev = new Int32Array(w * h).fill(-2);
  const queue = [key(start.x, start.y)];
  prev[queue[0]] = -1;
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head], cx = cur % w, cy = (cur / w) | 0;
    if (cx === goal.x && cy === goal.y) break;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx, ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const nk = key(nx, ny);
      if (prev[nk] !== -2 || tiles[nk] === WALL) continue;
      if (blocked && blocked(nx, ny) && !(nx === goal.x && ny === goal.y)) continue;
      prev[nk] = cur; queue.push(nk);
    }
  }
  const goalKey = key(goal.x, goal.y);
  if (prev[goalKey] === -2) return null;
  const path = [];
  for (let k = goalKey; k !== -1; k = prev[k]) path.push({ x: k % w, y: (k / w) | 0 });
  return path.reverse();
}

export function bfsDistances(grid, start, blocked = null) {
  const { tiles, w, h } = grid;
  const dist = new Int32Array(w * h).fill(-1);
  const queue = [start.y * w + start.x];
  dist[queue[0]] = 0;
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head], cx = cur % w, cy = (cur / w) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx, ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const nk = ny * w + nx;
      if (dist[nk] !== -1 || tiles[nk] === WALL) continue;
      if (blocked && blocked(nx, ny)) continue;
      dist[nk] = dist[cur] + 1; queue.push(nk);
    }
  }
  return dist;
}

export function floorTiles(grid) {
  const out = [];
  for (let y = 0; y < grid.h; y++) for (let x = 0; x < grid.w; x++)
    if (grid.tiles[y * grid.w + x] === FLOOR) out.push({ x, y });
  return out;
}

export function deadEndTiles(grid) {
  return floorTiles(grid).filter(({ x, y }) => {
    let open = 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]])
      if (grid.tiles[(y + dy) * grid.w + (x + dx)] === FLOOR) open++;
    return open === 1;
  });
}
