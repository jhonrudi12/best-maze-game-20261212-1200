// config.js — campaign depths, biomes, difficulty and tuning for Lanternfall.
export const VIEW_W = 1280;
export const VIEW_H = 720;
export const TILE = 46;

export const DIFFICULTIES = [
  { id: 'wanderer', name: 'WANDERER', hearts: 5, sentinelSpeed: 0.72, lantern: 6.6, scoreMul: 1,
    blurb: 'Five hearts, a wide lantern, slow wardens.' },
  { id: 'delver', name: 'DELVER', hearts: 4, sentinelSpeed: 1.0, lantern: 5.9, scoreMul: 1.5,
    blurb: 'The intended descent. Four hearts.' },
  { id: 'nightmare', name: 'NIGHTMARE', hearts: 3, sentinelSpeed: 1.28, lantern: 5.1, scoreMul: 2.25,
    blurb: 'Three hearts, a guttering flame, hungry dark.' },
];

// Twelve hand-tuned depths. cols/rows are maze cells; the tile grid is 2n+1.
export const DEPTHS = [
  { name: 'The Drowned Steps', biome: 'flooded marble', cols: 11, rows: 8, keys: 1, sentinels: 0, traps: 2, gems: 6, braid: 0.10, par: 55,
    pal: { floorA:'#233447', floorB:'#1c2b3d', wall:'#4d6a86', wallTop:'#7fa3c4', wallDark:'#2c4258', accent:'#57d7e8', glow:'#aef3ff', fog:'rgba(4,10,20,', name:'#bfe9ff' } },
  { name: 'Mosslight Hollow', biome: 'root-choked green', cols: 12, rows: 9, keys: 1, sentinels: 1, traps: 3, gems: 7, braid: 0.12, par: 70,
    pal: { floorA:'#24382a', floorB:'#1d2f24', wall:'#4c6b4a', wallTop:'#82a874', wallDark:'#2c4630', accent:'#9fe870', glow:'#e4ffb0', fog:'rgba(4,14,8,', name:'#d8ffb8' } },
  { name: 'The Ember Archive', biome: 'burnt library', cols: 13, rows: 9, keys: 1, sentinels: 1, traps: 4, gems: 8, braid: 0.12, par: 80,
    pal: { floorA:'#3a2a22', floorB:'#2f211b', wall:'#6e4a34', wallTop:'#a9764f', wallDark:'#472e20', accent:'#ffb347', glow:'#ffe3a3', fog:'rgba(16,7,3,', name:'#ffd9a0' } },
  { name: 'Violet Undercroft', biome: 'amethyst crypt', cols: 14, rows: 10, keys: 2, sentinels: 1, traps: 5, gems: 8, braid: 0.14, par: 95,
    pal: { floorA:'#2e2440', floorB:'#251d34', wall:'#5b4a82', wallTop:'#8f78c2', wallDark:'#3a2f58', accent:'#c99aff', glow:'#ecd9ff', fog:'rgba(10,5,20,', name:'#e2ccff' } },
  { name: 'The Salt Catacombs', biome: 'white bone halls', cols: 15, rows: 10, keys: 2, sentinels: 2, traps: 5, gems: 9, braid: 0.14, par: 105,
    pal: { floorA:'#3d3a33', floorB:'#322f2a', wall:'#7d7668', wallTop:'#b8b0a0', wallDark:'#504a40', accent:'#f2e3b3', glow:'#fff6d8', fog:'rgba(14,12,8,', name:'#fff0c4' } },
  { name: 'Cinderdeep Forge', biome: 'molten works', cols: 16, rows: 11, keys: 2, sentinels: 2, traps: 7, gems: 9, braid: 0.15, par: 115,
    pal: { floorA:'#38211d', floorB:'#2c1a17', wall:'#6e3a2e', wallTop:'#a85f45', wallDark:'#46241c', accent:'#ff7a3c', glow:'#ffc46b', fog:'rgba(18,5,3,', name:'#ffc49a' } },
  { name: 'The Frozen Reliquary', biome: 'glacier shrine', cols: 17, rows: 11, keys: 2, sentinels: 2, traps: 7, gems: 10, braid: 0.15, par: 125,
    pal: { floorA:'#26394a', floorB:'#1f2f3e', wall:'#5d84a3', wallTop:'#a8d4f2', wallDark:'#38566e', accent:'#8fe8ff', glow:'#e8fbff', fog:'rgba(5,12,22,', name:'#d6f4ff' } },
  { name: 'Thornmother’s Court', biome: 'bramble palace', cols: 18, rows: 12, keys: 2, sentinels: 3, traps: 8, gems: 10, braid: 0.16, par: 140,
    pal: { floorA:'#2c3320', floorB:'#232a1a', wall:'#5c6e3a', wallTop:'#93a85c', wallDark:'#3c4a26', accent:'#ff8fb3', glow:'#ffd3e2', fog:'rgba(8,12,4,', name:'#f4ffc0' } },
  { name: 'The Gilded Oubliette', biome: 'treasure prison', cols: 19, rows: 12, keys: 3, sentinels: 3, traps: 9, gems: 12, braid: 0.16, par: 155,
    pal: { floorA:'#3a3120', floorB:'#2f281a', wall:'#77643a', wallTop:'#b89b5c', wallDark:'#4e4126', accent:'#ffd94d', glow:'#fff0a3', fog:'rgba(16,12,3,', name:'#ffe9a3' } },
  { name: 'Abyssal Observatory', biome: 'starless deep', cols: 20, rows: 13, keys: 3, sentinels: 3, traps: 10, gems: 12, braid: 0.17, par: 170,
    pal: { floorA:'#1d2a44', floorB:'#172238', wall:'#3f5a8a', wallTop:'#6f93c9', wallDark:'#283c5e', accent:'#7ab8ff', glow:'#cfe6ff', fog:'rgba(3,6,18,', name:'#c4dcff' } },
  { name: 'The Hollow Crown', biome: 'ruined throne maze', cols: 21, rows: 14, keys: 3, sentinels: 4, traps: 11, gems: 13, braid: 0.18, par: 190,
    pal: { floorA:'#35262e', floorB:'#2a1e25', wall:'#6e4658', wallTop:'#a87088', wallDark:'#472c3a', accent:'#ff9ec4', glow:'#ffd9e8', fog:'rgba(16,5,10,', name:'#ffd0e0' } },
  { name: 'Heart of the Labyrinth', biome: 'the first maze', cols: 23, rows: 15, keys: 3, sentinels: 4, traps: 13, gems: 15, braid: 0.18, par: 220,
    pal: { floorA:'#2a2f4a', floorB:'#21253c', wall:'#565f96', wallTop:'#8b96cc', wallDark:'#363d66', accent:'#ffe27a', glow:'#fff6c9', fog:'rgba(5,6,20,', name:'#fff2b8' } },
];

export function depthConfig(index, mode) {
  if (mode === 'campaign' && index < DEPTHS.length) return { ...DEPTHS[index], depth: index + 1 };
  // Endless / daily: keep growing past the campaign table, cycling biomes.
  const base = DEPTHS[index % DEPTHS.length];
  const over = Math.max(0, index - DEPTHS.length + 1);
  return {
    ...base, depth: index + 1,
    name: mode === 'daily' ? 'The Daily Descent' : base.name + ' — Deeper',
    cols: Math.min(30, base.cols + over), rows: Math.min(20, base.rows + Math.floor(over / 2)),
    keys: Math.min(4, base.keys + (over > 2 ? 1 : 0)),
    sentinels: Math.min(6, base.sentinels + Math.floor(over / 2)),
    traps: base.traps + over, gems: base.gems + over,
    par: base.par + over * 18,
  };
}

export const POWERUPS = {
  lantern:  { label: 'Sun Lantern',    color: '#ffd94d', hint: 'Lantern radius grows' },
  compass:  { label: 'Exit Compass',   color: '#57d7e8', hint: 'The exit is always marked' },
  crumbs:   { label: 'Star Crumbs',    color: '#ffe9a3', hint: 'The true path glitters for 12s' },
  scroll:   { label: 'Surveyor Scroll',color: '#c99aff', hint: 'A wide swath of map is revealed' },
  heart:    { label: 'Ember Heart',    color: '#ff6b81', hint: 'Restore one heart' },
  hourglass:{ label: 'Borrowed Hour',  color: '#9fe870', hint: 'Eight seconds fall off the clock' },
  boots:    { label: 'Swift Boots',    color: '#ffb347', hint: 'Move faster, dash further' },
};
