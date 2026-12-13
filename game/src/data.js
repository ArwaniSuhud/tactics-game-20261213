// data.js — every class, terrain kind and mission of Tidebound Banner, as plain tables.

export const COLS = 12;
export const ROWS = 9;
export const TILE = 64;

export const TERRAIN = {
  '.': { name: 'Meadow', cost: 1, def: 0, avoid: 0, color: '#5d7d46', color2: '#54703f' },
  'R': { name: 'Old road', cost: 1, def: 0, avoid: 0, color: '#9a855e', color2: '#8d7a55' },
  'F': { name: 'Pine forest', cost: 2, def: 2, avoid: 15, color: '#3c5c38', color2: '#355234' },
  'H': { name: 'High hill', cost: 2, def: 1, avoid: 5, color: '#7d7050', color2: '#726548' },
  '+': { name: 'Stone fort', cost: 1, def: 3, avoid: 10, color: '#6e7a86', color2: '#646f7a', heal: 4 },
  '~': { name: 'River', cost: Infinity, def: 0, avoid: 0, color: '#2b6ea8', color2: '#27679c' },
  '#': { name: 'Crag rock', cost: Infinity, def: 0, avoid: 0, color: '#555c63', color2: '#4c535a' },
};

// One row per class: stats, weapon reach [min,max], silhouette key for the renderer,
// and the signature ability each class brings to the banner.
export const CLASSES = {
  knight: { label: 'Knight', hp: 30, atk: 11, def: 6, move: 4, range: [1, 1], speed: 5, crit: 5,
    shape: 'shield', color: '#4c9be8', trim: '#dcebfb',
    ability: { name: 'Shield Slam', cd: 3, text: 'Strike that stuns: the target loses its next turn.' } },
  lancer: { label: 'Lancer', hp: 26, atk: 12, def: 4, move: 6, range: [1, 1], speed: 8, crit: 10,
    shape: 'lance', color: '#3ec6b8', trim: '#d8f6f2',
    ability: { name: 'Tide Charge', cd: 2, text: '+6 damage if you moved 3+ tiles this turn.' } },
  archer: { label: 'Archer', hp: 20, atk: 10, def: 2, move: 4, range: [2, 3], speed: 7, crit: 15,
    shape: 'bow', color: '#7ac74f', trim: '#eaf7dc',
    ability: { name: 'Piercing Shot', cd: 3, text: 'Arrow ignores terrain defence and cannot miss.' } },
  mage: { label: 'Ember Mage', hp: 18, atk: 13, def: 1, move: 4, range: [1, 2], speed: 6, crit: 10,
    shape: 'staff', color: '#b07fe8', trim: '#f0e2fd',
    ability: { name: 'Ember Nova', cd: 4, text: 'Blast a 3×3 area for 8 fire damage (allies too!).' } },
  cleric: { label: 'Cleric', hp: 21, atk: 7, def: 3, move: 4, range: [1, 2], speed: 6, crit: 5,
    shape: 'mace', color: '#f0e6c8', trim: '#b9832a',
    ability: { name: 'Mend', cd: 2, text: 'Heal an ally within 3 tiles for 12 HP.' } },
  rogue: { label: 'Rogue', hp: 22, atk: 10, def: 3, move: 5, range: [1, 1], speed: 10, crit: 25,
    shape: 'daggers', color: '#e8b64c', trim: '#3a2c10',
    ability: { name: 'Venom Edge', cd: 3, text: 'Strike that poisons: 4 damage at each round start, 3 rounds.' } },
  // Enemy kinds share the same stat shape so the rules never special-case a side.
  raider: { label: 'Raider', hp: 24, atk: 10, def: 3, move: 5, range: [1, 1], speed: 7, crit: 10,
    shape: 'axe', color: '#e4574c', trim: '#fbd9d5',
    ability: { name: 'Reckless Chop', cd: 3, text: '+4 damage, −20% to hit.' } },
  brute: { label: 'Brute', hp: 40, atk: 13, def: 5, move: 3, range: [1, 1], speed: 3, crit: 5,
    shape: 'club', color: '#c0392b', trim: '#f5c6c0',
    ability: { name: 'Ground Slam', cd: 4, text: 'Stuns the target on a hit.' } },
  hexer: { label: 'Hexer', hp: 18, atk: 12, def: 1, move: 4, range: [1, 2], speed: 6, crit: 10,
    shape: 'staff', color: '#d94f8e', trim: '#fbd7e8',
    ability: { name: 'Wither', cd: 3, text: 'Poisons the target.' } },
  slinger: { label: 'Slinger', hp: 19, atk: 9, def: 2, move: 5, range: [2, 3], speed: 9, crit: 15,
    shape: 'bow', color: '#e07b39', trim: '#fbe3cf',
    ability: { name: 'Piercing Shot', cd: 3, text: 'Stone ignores terrain defence.' } },
  warlord: { label: 'Warlord Vess', hp: 46, atk: 14, def: 6, move: 4, range: [1, 1], speed: 6, crit: 15,
    shape: 'shield', color: '#8e2434', trim: '#f3d27a',
    ability: { name: 'Shield Slam', cd: 3, text: 'Strike that stuns.' } },
};

const PARTY = [
  ['knight', 'Bram'], ['lancer', 'Sella'], ['archer', 'Wren'],
  ['mage', 'Odo'], ['cleric', 'Mira'], ['rogue', 'Fenn'],
];

export const MISSIONS = [
  {
    name: 'The Salt Ford',
    objective: 'Defeat every raider holding the ford. The river bends your line — cross at the road, or hold the fort and let them come.',
    map: [
      '..FF....FF..',
      '.F....~~..F.',
      '....H.~~....',
      '..F...~~.F..',
      'RRRRRRRRRRRR',
      '..F...~~....',
      '....+.~~.H..',
      '.F....~~..F.',
      '..FF....FF..',
    ],
    party: [[1, 4], [1, 3], [0, 5], [0, 3], [1, 5], [2, 4]],
    foes: [
      ['raider', 'Karg', 9, 4], ['raider', 'Dun', 10, 3], ['slinger', 'Pell', 11, 5],
      ['hexer', 'Moth', 10, 6], ['brute', 'Harg', 9, 5], ['raider', 'Siv', 11, 2],
    ],
  },
  {
    name: 'Pines of the Toll-King',
    objective: 'The toll-king\'s men ambush from the pines. Forest hides them and blunts your arrows — flank, or burn them out with Ember Nova.',
    map: [
      'FF..F....F.F',
      'F...FF..F...',
      '..H....##..F',
      '.F..FF.##...',
      '...F..+...FF',
      '.F....FF....',
      '..##..F..H..',
      '.F##....F.F.',
      'FF...F....FF',
    ],
    party: [[0, 4], [1, 4], [0, 3], [0, 5], [1, 5], [1, 3]],
    foes: [
      ['raider', 'Tollman Ivo', 8, 4], ['raider', 'Tollman Rue', 9, 3],
      ['slinger', 'Ash', 11, 2], ['slinger', 'Briar', 11, 6],
      ['hexer', 'Old Yew', 10, 4], ['brute', 'Stump', 8, 5], ['raider', 'Fen', 7, 6],
    ],
  },
  {
    name: 'Vess at the Banner Rock',
    objective: 'Warlord Vess holds the Banner Rock fort. Break her guard, watch her stun, and take the rock before your banner falls.',
    map: [
      '..F..##..F..',
      '.F...##...F.',
      '....H....H..',
      '..F..++..F..',
      '.H...++...H.',
      '..F..++..F..',
      '....H....H..',
      '.F...RR...F.',
      '..F..RR..F..',
    ],
    party: [[4, 8], [5, 8], [3, 7], [6, 8], [7, 7], [4, 7]],
    foes: [
      ['warlord', 'Vess', 5, 4], ['brute', 'Maw', 6, 5], ['raider', 'Karg', 4, 4],
      ['raider', 'Dun', 7, 4], ['hexer', 'Moth', 5, 2], ['slinger', 'Pell', 8, 3],
      ['slinger', 'Ash', 3, 3], ['raider', 'Siv', 6, 3],
    ],
  },
];

export function partyRoster() {
  return PARTY.map(([cls, name]) => ({ cls, name }));
}
