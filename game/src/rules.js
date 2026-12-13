// rules.js — the pure tactics maths: reach, paths, line of sight and combat forecasts.
// Nothing here touches the DOM, so the AI and the damage preview share one truth.

import { COLS, ROWS, TERRAIN, CLASSES } from './data.js';

export const key = (x, y) => x + ',' + y;
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
export const manhattan = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

export function terrainAt(state, x, y) {
  return TERRAIN[state.map[y][x]];
}

export function unitAt(state, x, y) {
  return state.units.find((u) => u.hp > 0 && u.x === x && u.y === y) || null;
}

export function makeUnit(id, side, cls, name, x, y) {
  const c = CLASSES[cls];
  return {
    id, side, cls, name, x, y,
    hp: c.hp, maxHp: c.hp, atk: c.atk, def: c.def,
    move: c.move, range: c.range, speed: c.speed, crit: c.crit,
    cd: 0, poison: 0, stunned: false, movedTiles: 0, done: false,
    px: x, py: y, flash: 0, lungeX: 0, lungeY: 0,
  };
}

// Dijkstra over terrain costs. Enemies block passage; allies may be passed through
// but not stopped on. Returns Map key -> {x, y, cost, from}.
export function reachableTiles(state, unit) {
  const seen = new Map();
  const start = { x: unit.x, y: unit.y, cost: 0, from: null };
  seen.set(key(unit.x, unit.y), start);
  const frontier = [start];
  while (frontier.length) {
    frontier.sort((a, b) => a.cost - b.cost);
    const cur = frontier.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = cur.x + dx, y = cur.y + dy;
      if (!inBounds(x, y)) continue;
      const step = terrainAt(state, x, y).cost;
      if (!Number.isFinite(step)) continue;
      const occupant = unitAt(state, x, y);
      if (occupant && occupant.side !== unit.side) continue;
      const cost = cur.cost + step;
      if (cost > unit.move) continue;
      const old = seen.get(key(x, y));
      if (old && old.cost <= cost) continue;
      const node = { x, y, cost, from: key(cur.x, cur.y) };
      seen.set(key(x, y), node);
      frontier.push(node);
    }
  }
  // Tiles occupied by an ally may be passed through (they stay as path links)
  // but are not legal stops; the mover's own tile is.
  for (const node of seen.values()) {
    const occupant = unitAt(state, node.x, node.y);
    node.stop = !occupant || occupant === unit;
  }
  return seen;
}

export function pathTo(reach, x, y) {
  const path = [];
  let node = reach.get(key(x, y));
  while (node) {
    path.unshift({ x: node.x, y: node.y });
    node = node.from ? reach.get(node.from) || pathNodeFallback(reach, node.from) : null;
  }
  return path;
}

// A passed-through ally tile was deleted from the stop set but still links the path;
// keep its coordinates by parsing the key.
function pathNodeFallback(reach, k) {
  const [x, y] = k.split(',').map(Number);
  return { x, y, from: null, orphan: true };
}

export function tilesInRange(unit, fromX = unit.x, fromY = unit.y) {
  const [lo, hi] = unit.range;
  const out = [];
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const d = Math.abs(x - fromX) + Math.abs(y - fromY);
      if (d >= lo && d <= hi) out.push({ x, y });
    }
  }
  return out;
}

export function targetsFrom(state, unit, fromX = unit.x, fromY = unit.y) {
  return state.units.filter((u) =>
    u.hp > 0 && u.side !== unit.side &&
    manhattan({ x: fromX, y: fromY }, u) >= unit.range[0] &&
    manhattan({ x: fromX, y: fromY }, u) <= unit.range[1]);
}

// Flanking: an ally of the attacker standing on the far side of the defender.
export function isFlanking(state, attacker, defender, fromX = attacker.x, fromY = attacker.y) {
  const dx = Math.sign(defender.x - fromX), dy = Math.sign(defender.y - fromY);
  if (Math.abs(defender.x - fromX) + Math.abs(defender.y - fromY) !== 1) return false;
  const far = unitAt(state, defender.x + dx, defender.y + dy);
  return !!far && far.side === attacker.side && far !== attacker;
}

// The one forecast both the preview panel and the resolver use.
// opts: { ability: bool, fromX, fromY } — ability tweaks per class live here.
export function forecast(state, attacker, defender, opts = {}) {
  const fromX = opts.fromX ?? attacker.x;
  const fromY = opts.fromY ?? attacker.y;
  const ground = terrainAt(state, defender.x, defender.y);
  const high = state.map[fromY][fromX] === 'H' && state.map[defender.y][defender.x] !== 'H';
  const flank = isFlanking(state, attacker, defender, fromX, fromY);
  let atk = attacker.atk + (high ? 2 : 0) + (flank ? 2 : 0);
  let hit = 88 - ground.avoid + (flank ? 15 : 0) + (high ? 5 : 0);
  let pierce = false;
  if (opts.ability) {
    if (attacker.cls === 'lancer' && attacker.movedTiles >= 3) atk += 6;
    if (attacker.cls === 'raider') { atk += 4; hit -= 20; }
    if (attacker.cls === 'archer' || attacker.cls === 'slinger') { pierce = true; hit = 100; }
  }
  const guard = defender.def + (pierce ? 0 : ground.def);
  const dmg = Math.max(1, atk - guard);
  hit = Math.max(30, Math.min(100, hit));
  const dist = Math.abs(defender.x - fromX) + Math.abs(defender.y - fromY);
  const canCounter = defender.hp > dmg * hit / 100 &&
    dist >= defender.range[0] && dist <= defender.range[1] && !defender.stunned;
  return {
    dmg, hit, crit: attacker.crit, flank, high, pierce,
    counter: canCounter ? Math.max(1, Math.floor((defender.atk - attacker.def) / 2)) : 0,
    lethal: dmg >= defender.hp,
    notes: [
      flank ? 'Flanking +2 ATK, +15% hit' : null,
      high ? 'High ground +2 ATK' : null,
      ground.def && !pierce ? `${ground.name} +${ground.def} DEF` : null,
      pierce ? 'Piercing: ignores terrain' : null,
    ].filter(Boolean),
  };
}

// Seeded RNG so screenshot scenes and replays are deterministic.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
