// main.js — game state, turn flow, input and the DOM panels around the board.
// Rules maths lives in rules.js, enemy planning in ai.js, painting in render.js.

import { COLS, ROWS, TILE, CLASSES, MISSIONS, partyRoster } from './data.js';
import {
  makeUnit, reachableTiles, pathTo, targetsFrom, tilesInRange,
  forecast, unitAt, terrainAt, manhattan, mulberry32, key,
} from './rules.js';
import { planEnemyTurn } from './ai.js';
import { drawBoard, burst, floater } from './render.js';
import { sfx, setSoundEnabled, soundEnabled } from './audio.js';

const $ = (id) => document.getElementById(id);
const canvas = $('board');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');

const state = {
  map: MISSIONS[0].map, units: [], active: null, round: 1, missionIdx: 0,
  phase: 'title', particles: [], floaters: [], rng: mulberry32(7),
  abilityArmed: false, preMove: null, busy: false, over: false,
};
const view = { moveTiles: null, attackTiles: null, aoeTiles: null, path: null, hover: null, cursor: null };
let logLines = [];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const alive = (side) => state.units.filter((u) => u.hp > 0 && (!side || u.side === side));

// ---------------------------------------------------------------- missions
function startMission(idx, keepTitle = false) {
  const m = MISSIONS[idx];
  state.missionIdx = idx;
  state.map = m.map;
  state.round = 1;
  state.over = false;
  state.busy = false;
  state.particles = [];
  state.floaters = [];
  logLines = [];
  let id = 1;
  state.units = partyRoster().map((p, i) =>
    makeUnit(id++, 'player', p.cls, p.name, m.party[i][0], m.party[i][1]));
  for (const [cls, name, x, y] of m.foes) state.units.push(makeUnit(id++, 'enemy', cls, name, x, y));
  $('mission-label').textContent = `Mission ${idx + 1} · ${m.name}`;
  $('objective-text').textContent = m.objective;
  log(`⚑ ${m.name} — round 1. Fastest units act first.`);
  hideOverlay();
  if (!keepTitle) beginRound();
  refreshPanels();
}

function turnOrder() {
  return alive().sort((a, b) =>
    b.speed - a.speed || (a.side === b.side ? a.id - b.id : a.side === 'player' ? -1 : 1));
}

async function beginRound() {
  // Poison ticks and fort healing resolve at round start, in the open.
  for (const u of alive()) {
    if (u.poison > 0) {
      u.poison--;
      u.hp -= 4;
      floater(state, u.x, u.y, '☠ 4', '#9be15d');
      log(`☠ ${u.name} takes 4 poison damage.`);
      if (u.hp <= 0) kill(u, 'the venom');
    }
    const ground = terrainAt(state, u.x, u.y);
    if (u.hp > 0 && ground.heal && u.hp < u.maxHp) {
      u.hp = Math.min(u.maxHp, u.hp + ground.heal);
      floater(state, u.x, u.y, `+${ground.heal}`, '#8fe07a');
    }
    u.cd = Math.max(0, u.cd - 1);
    u.done = false;
    u.movedTiles = 0;
  }
  if (checkEnd()) return;
  nextTurn();
}

function nextTurn() {
  if (checkEnd()) return;
  const next = turnOrder().find((u) => !u.done);
  if (!next) {
    state.round++;
    showBanner(`ROUND ${state.round}`);
    log(`— Round ${state.round} —`);
    setTimeout(beginRound, SHOT ? 0 : 650);
    refreshPanels();
    return;
  }
  state.active = next;
  state.abilityArmed = false;
  state.preMove = null;
  view.path = null;
  view.aoeTiles = null;
  if (next.stunned) {
    next.stunned = false;
    next.done = true;
    floater(state, next.x, next.y, 'STUNNED', '#ffe27a', true);
    log(`✦ ${next.name} is stunned and loses the turn.`);
    refreshPanels();
    setTimeout(nextTurn, SHOT ? 0 : 750);
    return;
  }
  sfx.turn();
  if (next.side === 'enemy') {
    state.phase = 'enemy';
    view.moveTiles = null;
    view.attackTiles = null;
    setHint(`${next.name} (${CLASSES[next.cls].label}) is moving…`);
    refreshPanels();
    if (!SHOT) setTimeout(() => enemyAct(next), 620);
  } else {
    state.phase = 'move';
    view.moveTiles = reachableTiles(state, next);
    view.attackTiles = tilesInRange(next).filter((t) => {
      const u = unitAt(state, t.x, t.y);
      return u && u.side === 'enemy';
    });
    setHint(`${next.name}'s turn — click a blue tile to move, a red foe to strike now, or use ${CLASSES[next.cls].ability.name}.`);
    refreshPanels();
  }
}

function endTurn() {
  if (state.active) state.active.done = true;
  state.phase = 'anim';
  view.moveTiles = null;
  view.attackTiles = null;
  view.aoeTiles = null;
  view.path = null;
  refreshPanels();
  setTimeout(nextTurn, SHOT ? 0 : 420);
}

function checkEnd() {
  if (state.over) return true;
  if (!alive('enemy').length) { state.over = true; victory(); return true; }
  if (!alive('player').length) { state.over = true; defeat(); return true; }
  return false;
}

// ---------------------------------------------------------------- movement
async function animateMove(unit, path) {
  state.busy = true;
  sfx.move();
  for (let i = 1; i < path.length; i++) {
    const from = path[i - 1], to = path[i];
    const steps = 7;
    for (let s = 1; s <= steps; s++) {
      unit.px = from.x + ((to.x - from.x) * s) / steps;
      unit.py = from.y + ((to.y - from.y) * s) / steps - Math.sin((s / steps) * Math.PI) * 0.12;
      await sleep(16);
    }
    unit.x = to.x; unit.y = to.y; unit.px = to.x; unit.py = to.y;
    unit.movedTiles++;
  }
  state.busy = false;
}

async function playerMoveTo(x, y) {
  const unit = state.active;
  const reach = view.moveTiles;
  if (!reach || !reach.has(key(x, y)) || reach.get(key(x, y)).stop === false) return;
  state.preMove = { x: unit.x, y: unit.y };
  view.moveTiles = null;
  view.attackTiles = null;
  view.path = null;
  await animateMove(unit, pathTo(reach, x, y));
  state.phase = 'action';
  view.attackTiles = tilesInRange(unit).filter((t) => {
    const u = unitAt(state, t.x, t.y);
    return u && u.side === 'enemy';
  });
  const foes = targetsFrom(state, unit);
  setHint(foes.length
    ? `${unit.name} can strike — click a red foe, use an ability, or Wait.`
    : `No foe in reach. Use an ability or Wait (Undo takes the move back).`);
  refreshPanels();
}

// ---------------------------------------------------------------- combat
async function resolveAttack(attacker, defender, ability) {
  state.busy = true;
  view.moveTiles = null; view.attackTiles = null; view.aoeTiles = null; view.path = null;
  const f = forecast(state, attacker, defender, { ability });
  // lunge toward the defender
  const dx = Math.sign(defender.x - attacker.x), dy = Math.sign(defender.y - attacker.y);
  for (let s = 0; s < 5; s++) { attacker.lungeX = dx * s * 3; attacker.lungeY = dy * s * 3; await sleep(18); }
  sfx.swing();
  await sleep(90);
  attacker.lungeX = 0; attacker.lungeY = 0;

  const roll = state.rng() * 100;
  if (roll > f.hit) {
    sfx.miss();
    floater(state, defender.x, defender.y, 'MISS', '#cfd8e3', true);
    const why = terrainAt(state, defender.x, defender.y).avoid
      ? ` — ${terrainAt(state, defender.x, defender.y).name.toLowerCase()} cover (${f.hit}% to hit)`
      : ` (${f.hit}% to hit)`;
    log(`${attacker.name} misses ${defender.name}${why}.`);
  } else {
    const crit = state.rng() * 100 < f.crit;
    const dmg = crit ? Math.round(f.dmg * 1.6) : f.dmg;
    defender.hp -= dmg;
    defender.flash = 1;
    burst(state, defender.x, defender.y, crit ? '#ffd24c' : '#e4574c', crit ? 26 : 15);
    floater(state, defender.x, defender.y, crit ? `CRIT ${dmg}!` : `${dmg}`, crit ? '#ffd24c' : '#ffffff', crit);
    if (crit) sfx.crit(); else sfx.hit();
    log(`${attacker.name} hits ${defender.name} for ${dmg}${crit ? ' — critical!' : ''}${f.flank ? ' (flanking)' : ''}.`);
    if (ability) applyAbilityEffect(attacker, defender);
    if (defender.hp <= 0) kill(defender, attacker.name);
    setTimeout(() => { defender.flash = 0; }, 420);
  }
  if (ability) attacker.cd = CLASSES[attacker.cls].ability.cd;
  await sleep(430);

  // Counterattack: half strength, only if the defender still stands in reach.
  if (defender.hp > 0 && f.counter > 0 && !defender.stunned && roll <= f.hit) {
    const cdx = Math.sign(attacker.x - defender.x), cdy = Math.sign(attacker.y - defender.y);
    for (let s = 0; s < 4; s++) { defender.lungeX = cdx * s * 3; defender.lungeY = cdy * s * 3; await sleep(18); }
    defender.lungeX = 0; defender.lungeY = 0;
    attacker.hp -= f.counter;
    attacker.flash = 1;
    burst(state, attacker.x, attacker.y, '#e8b64c', 10);
    floater(state, attacker.x, attacker.y, `${f.counter}`, '#ffd9a0');
    sfx.hit();
    log(`${defender.name} counters ${attacker.name} for ${f.counter}.`);
    if (attacker.hp <= 0) kill(attacker, defender.name);
    setTimeout(() => { attacker.flash = 0; }, 420);
    await sleep(400);
  }
  state.busy = false;
  refreshPanels();
}

function applyAbilityEffect(attacker, defender) {
  const name = CLASSES[attacker.cls].ability.name;
  if (['knight', 'brute', 'warlord'].includes(attacker.cls)) {
    defender.stunned = true;
    floater(state, defender.x, defender.y, '✦ STUNNED', '#ffe27a');
    log(`✦ ${name}: ${defender.name} will lose its next turn.`);
  }
  if (['rogue', 'hexer'].includes(attacker.cls)) {
    defender.poison = 3;
    floater(state, defender.x, defender.y, '☠ POISONED', '#9be15d');
    log(`☠ ${name}: ${defender.name} is poisoned for 3 rounds.`);
    sfx.poison();
  }
}

async function resolveNova(mage, cx, cy) {
  state.busy = true;
  view.aoeTiles = null; view.moveTiles = null; view.attackTiles = null;
  sfx.nova();
  burst(state, cx, cy, '#ff9a3c', 46, 4.2);
  burst(state, cx, cy, '#ffd24c', 26, 2.6);
  floater(state, cx, cy, 'EMBER NOVA', '#ffb35c', true);
  log(`🔥 ${mage.name} unleashes Ember Nova!`);
  await sleep(320);
  for (const u of alive()) {
    if (Math.abs(u.x - cx) <= 1 && Math.abs(u.y - cy) <= 1 && u !== mage) {
      u.hp -= 8;
      u.flash = 1;
      floater(state, u.x, u.y, '8', '#ffb35c');
      log(`🔥 ${u.name} is caught in the blast for 8.`);
      if (u.hp <= 0) kill(u, 'the nova');
      setTimeout(() => { u.flash = 0; }, 420);
    }
  }
  mage.cd = CLASSES.mage.ability.cd;
  await sleep(460);
  state.busy = false;
  refreshPanels();
}

async function resolveHeal(cleric, ally) {
  state.busy = true;
  sfx.heal();
  burst(state, ally.x, ally.y, '#8fe07a', 20, 1.6);
  const healed = Math.min(12, ally.maxHp - ally.hp);
  ally.hp += healed;
  floater(state, ally.x, ally.y, `+${healed}`, '#8fe07a', true);
  log(`✚ ${cleric.name} mends ${ally.name} for ${healed} HP.`);
  cleric.cd = CLASSES.cleric.ability.cd;
  await sleep(480);
  state.busy = false;
  refreshPanels();
}

function kill(unit, by) {
  unit.hp = 0;
  burst(state, unit.x, unit.y, CLASSES[unit.cls].color, 30, 3);
  floater(state, unit.x, unit.y, 'FALLEN', '#e4574c', true);
  sfx.death();
  log(`💀 ${unit.name} falls to ${by}.`);
}

// ---------------------------------------------------------------- enemy AI turn
async function enemyAct(unit) {
  if (state.over || unit.hp <= 0) return;
  const plan = planEnemyTurn(state, unit);
  if (plan.moveTo.x !== unit.x || plan.moveTo.y !== unit.y) {
    const reach = reachableTiles(state, unit);
    await animateMove(unit, pathTo(reach, plan.moveTo.x, plan.moveTo.y));
    await sleep(180);
  }
  if (plan.target && plan.target.hp > 0) {
    if (plan.ability) log(`${unit.name} uses ${CLASSES[unit.cls].ability.name}!`);
    await resolveAttack(unit, plan.target, plan.ability);
  } else {
    log(`${unit.name} advances and holds.`);
    await sleep(260);
  }
  endTurn();
}

// ---------------------------------------------------------------- input
function tileFromEvent(e) {
  const r = canvas.getBoundingClientRect();
  const x = Math.floor(((e.clientX - r.left) / r.width) * COLS);
  const y = Math.floor(((e.clientY - r.top) / r.height) * ROWS);
  return { x: Math.max(0, Math.min(COLS - 1, x)), y: Math.max(0, Math.min(ROWS - 1, y)) };
}

async function clickTile(x, y) {
  if (state.busy || state.over || !state.active || state.active.side !== 'player') return;
  const unit = state.active;
  const clicked = unitAt(state, x, y);
  sfx.select();

  if (state.phase === 'aoe') { await resolveNova(unit, x, y); endTurn(); return; }
  if (state.phase === 'heal') {
    if (clicked && clicked.side === 'player' && manhattan(unit, clicked) <= 3 && clicked.hp < clicked.maxHp) {
      await resolveHeal(unit, clicked); endTurn();
    }
    return;
  }
  if (clicked && clicked.side === 'enemy' &&
      manhattan(unit, clicked) >= unit.range[0] && manhattan(unit, clicked) <= unit.range[1]) {
    await resolveAttack(unit, clicked, state.abilityArmed);
    endTurn();
    return;
  }
  if (state.phase === 'move' && view.moveTiles?.has(key(x, y))) {
    if (x === unit.x && y === unit.y) {
      state.phase = 'action';
      state.preMove = { x, y };
      view.moveTiles = null;
      setHint(`${unit.name} holds position — strike, use an ability, or Wait.`);
      refreshPanels();
    } else {
      await playerMoveTo(x, y);
    }
  }
}

canvas.addEventListener('click', (e) => { const t = tileFromEvent(e); clickTile(t.x, t.y); });
canvas.addEventListener('mousemove', (e) => {
  const t = tileFromEvent(e);
  view.hover = t;
  view.cursor = null;
  updateHover(t.x, t.y);
});
canvas.addEventListener('mouseleave', () => { view.hover = null; $('preview-card').className = ''; });

function updateHover(x, y) {
  const unit = state.active;
  view.path = null;
  if (state.phase === 'move' && view.moveTiles?.has(key(x, y)) &&
      view.moveTiles.get(key(x, y)).stop !== false) {
    view.path = pathTo(view.moveTiles, x, y);
  }
  if (state.phase === 'aoe') {
    view.aoeTiles = [];
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const tx = x + dx, ty = y + dy;
      if (tx >= 0 && ty >= 0 && tx < COLS && ty < ROWS) view.aoeTiles.push({ x: tx, y: ty });
    }
  }
  const hovered = unitAt(state, x, y);
  if (hovered) showUnitCard(hovered);
  else if (unit) showUnitCard(unit);

  const card = $('preview-card');
  if (unit && unit.side === 'player' && hovered && hovered.side === 'enemy' &&
      manhattan(unit, hovered) >= unit.range[0] && manhattan(unit, hovered) <= unit.range[1] &&
      (state.phase === 'move' || state.phase === 'action')) {
    const f = forecast(state, unit, hovered, { ability: state.abilityArmed });
    card.className = 'show';
    card.innerHTML =
      `<div class="pv-title">⚔ ${state.abilityArmed ? CLASSES[unit.cls].ability.name : 'Strike'} → ${hovered.name}</div>` +
      `Damage <b>${f.dmg}</b> · Hit <b>${f.hit}%</b> · Crit <b>${f.crit}%</b>` +
      (f.lethal ? `<br><b>☠ Lethal blow</b>` : '') +
      (f.counter ? `<br>Counter: <b>${f.counter}</b> back at ${unit.name}` : '<br>No counterattack') +
      (f.notes.length ? `<br>${f.notes.join(' · ')}` : '');
  } else if (hovered && hovered.side === 'enemy') {
    const ground = terrainAt(state, x, y);
    card.className = 'show';
    card.innerHTML = `<div class="pv-title">${hovered.name} · ${CLASSES[hovered.cls].label}</div>` +
      `HP <b>${hovered.hp}/${hovered.maxHp}</b> · ATK <b>${hovered.atk}</b> · DEF <b>${hovered.def}</b><br>` +
      `Reach ${hovered.range[0]}–${hovered.range[1]} · on ${ground.name.toLowerCase()}`;
  } else {
    card.className = '';
  }
}

document.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (k === 'h') { showHelp(); return; }
  if (state.busy || state.over) return;
  view.cursor = view.cursor || (state.active ? { x: state.active.x, y: state.active.y } : { x: 0, y: 0 });
  const c = view.cursor;
  if (k === 'arrowleft' || k === 'a') c.x = Math.max(0, c.x - 1);
  else if (k === 'arrowright' || k === 'd') c.x = Math.min(COLS - 1, c.x + 1);
  else if (k === 'arrowup' || k === 'w') c.y = Math.max(0, c.y - 1);
  else if (k === 'arrowdown' || k === 's') c.y = Math.min(ROWS - 1, c.y + 1);
  else if (k === 'enter') { clickTile(c.x, c.y); return; }
  else if (k === ' ' || k === 'e') { e.preventDefault(); waitTurn(); return; }
  else if (k === 'q') { armAbility(); return; }
  else if (k === 'escape') { cancelModes(); return; }
  else return;
  e.preventDefault();
  view.hover = { ...c };
  updateHover(c.x, c.y);
});

// ---------------------------------------------------------------- actions bar
function waitTurn() {
  if (state.busy || !state.active || state.active.side !== 'player') return;
  log(`${state.active.name} waits, banner held high.`);
  endTurn();
}

function armAbility() {
  const unit = state.active;
  if (state.busy || !unit || unit.side !== 'player' || unit.cd > 0) return;
  if (unit.cls === 'mage') {
    state.phase = 'aoe';
    view.moveTiles = null; view.attackTiles = null;
    setHint('Ember Nova — click the centre of the 3×3 blast. Allies burn too!');
  } else if (unit.cls === 'cleric') {
    state.phase = 'heal';
    view.moveTiles = null; view.attackTiles = null;
    view.aoeTiles = tilesInRange({ range: [0, 3], x: unit.x, y: unit.y })
      .filter((t) => { const u = unitAt(state, t.x, t.y); return u && u.side === 'player' && u.hp < u.maxHp; });
    setHint('Mend — click a wounded ally within 3 tiles.');
  } else {
    state.abilityArmed = !state.abilityArmed;
    setHint(state.abilityArmed
      ? `${CLASSES[unit.cls].ability.name} armed — click a foe in reach.`
      : 'Ability lowered.');
  }
  refreshPanels();
}

function cancelModes() {
  const unit = state.active;
  if (!unit || unit.side !== 'player' || state.busy) return;
  state.abilityArmed = false;
  if (state.phase === 'aoe' || state.phase === 'heal') {
    state.phase = state.preMove ? 'action' : 'move';
    view.aoeTiles = null;
    if (state.phase === 'move') view.moveTiles = reachableTiles(state, unit);
    setHint('Back to the plan.');
  }
  refreshPanels();
}

async function undoMove() {
  const unit = state.active;
  if (state.busy || !unit || !state.preMove || state.phase !== 'action') return;
  unit.x = state.preMove.x; unit.y = state.preMove.y;
  unit.px = unit.x; unit.py = unit.y;
  unit.movedTiles = 0;
  state.preMove = null;
  state.phase = 'move';
  view.moveTiles = reachableTiles(state, unit);
  view.attackTiles = tilesInRange(unit).filter((t) => unitAt(state, t.x, t.y)?.side === 'enemy');
  setHint(`${unit.name} steps back — choose again.`);
  refreshPanels();
}

function refreshPanels() {
  $('round-label').textContent = `Round ${state.round}`;
  if (state.active) showUnitCard(state.active);
  else if (alive('player')[0]) showUnitCard(alive('player')[0]);
  // turn order
  $('turn-order').innerHTML = turnOrder().map((u) =>
    `<div class="to-row ${u === state.active ? 'active' : ''} ${u.done ? 'done' : ''}">` +
    `<span class="dot" style="background:${CLASSES[u.cls].color}"></span>` +
    `<span>${u.name}</span><span class="spd">${CLASSES[u.cls].label} · SPD ${u.speed}</span></div>`).join('');
  $('forces').innerHTML =
    `<span class="f-blue">⚑ Banner</span> ${alive('player').length} standing<br>` +
    `<span class="f-red">☠ Foes</span> ${alive('enemy').length} remaining`;
  $('log').innerHTML = logLines.slice(-8).map((l) => `<div>${l}</div>`).join('');
  renderActions();
}

function showUnitCard(u) {
  const c = CLASSES[u.cls];
  const frac = Math.max(0, u.hp / u.maxHp);
  $('unit-card').innerHTML =
    `<div class="u-name" style="color:${c.color}">${u.name}</div>` +
    `<div class="u-class">${c.label} · ${u.side === 'player' ? 'Banner' : 'Foe'}${u.stunned ? ' · ✦ stunned' : ''}${u.poison ? ' · ☠ poisoned' : ''}</div>` +
    `<div class="hpbar ${frac <= 0.3 ? 'low' : ''}"><div style="width:${frac * 100}%"></div></div>` +
    `<div class="stat-grid">` +
    `<span>HP <b>${u.hp}/${u.maxHp}</b></span><span>ATK <b>${u.atk}</b></span><span>DEF <b>${u.def}</b></span>` +
    `<span>MOV <b>${u.move}</b></span><span>Reach <b>${u.range[0]}–${u.range[1]}</b></span><span>SPD <b>${u.speed}</b></span></div>` +
    `<div class="ability-line"><b>${c.ability.name}</b>${u.cd ? ` (ready in ${u.cd})` : ''} — ${c.ability.text}</div>`;
}

function renderActions() {
  const box = $('actions');
  const unit = state.active;
  if (!unit || unit.side !== 'player' || state.over || state.phase === 'title') { box.innerHTML = ''; return; }
  const c = CLASSES[unit.cls];
  box.innerHTML =
    `<button class="act-btn" id="act-ability" ${unit.cd > 0 || state.busy ? 'disabled' : ''}>` +
    `${state.abilityArmed ? '✦ ' : ''}${c.ability.name}${unit.cd ? ` (${unit.cd})` : ''} [Q]</button>` +
    (state.phase === 'action' && state.preMove ? `<button class="act-btn" id="act-undo">↩ Undo move</button>` : '') +
    `<button class="act-btn primary" id="act-wait">Wait [Space]</button>`;
  $('act-ability')?.addEventListener('click', armAbility);
  $('act-undo')?.addEventListener('click', undoMove);
  $('act-wait')?.addEventListener('click', waitTurn);
}

function setHint(text) { $('hint').textContent = text; }
function log(line) {
  logLines.push(line);
  $('log').innerHTML = logLines.slice(-8).map((l) => `<div>${l}</div>`).join('');
}

let bannerTimer = null;
function showBanner(text) {
  const b = $('banner');
  b.textContent = text;
  b.classList.remove('hidden');
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => b.classList.add('hidden'), 1100);
}

// ---------------------------------------------------------------- overlays
function showOverlay(html) {
  const o = $('overlay');
  o.innerHTML = html;
  o.classList.remove('hidden');
}
function hideOverlay() { $('overlay').classList.add('hidden'); }

function showTitle() {
  state.phase = 'title';
  showOverlay(
    `<h1>⚑ TIDEBOUND BANNER</h1>` +
    `<h3>A turn-based tactics tale of six heroes, three crossings, and one stubborn flag</h3>` +
    `<p>Units act in <b>speed order</b> — watch the turn list. Move on blue, strike on red, ` +
    `flank for +2 ATK, take the hill, hide in the pines, and preview every blow before you commit.</p>` +
    `<div class="mission-row">` +
    MISSIONS.map((m, i) =>
      `<button class="mission-card" data-mission="${i}"><b>${i + 1}. ${m.name}</b><span>${m.objective}</span></button>`).join('') +
    `</div>` +
    `<p style="font-size:13px;color:#b9ab8d">Mouse or WASD/arrows + Enter · Q ability · Space wait · H help</p>`);
  document.querySelectorAll('[data-mission]').forEach((btn) =>
    btn.addEventListener('click', () => { sfx.select(); startMission(Number(btn.dataset.mission)); }));
}

function showHelp() {
  showOverlay(
    `<h1 style="font-size:34px">How to command</h1>` +
    `<div class="cols"><div>` +
    `<b>Turn order</b> — fastest first, both sides mixed.<br>` +
    `<b>Move</b> — blue tiles; forest &amp; hill cost 2.<br>` +
    `<b>Strike</b> — red foes in reach; hover for the forecast.<br>` +
    `<b>Counter</b> — a surviving defender in reach hits back at half strength.<br>` +
    `<b>Flank</b> — ally on the far side: +2 ATK, +15% hit.</div><div>` +
    `<b>Abilities [Q]</b> — stun, poison, pierce, nova, mend, charge.<br>` +
    `<b>Terrain</b> — forest +2 DEF, hill +2 ATK, fort heals.<br>` +
    `<b>Undo</b> — take back a move before you act.<br>` +
    `<b>Keys</b> — WASD/arrows + Enter, Space wait, Esc cancel.<br>` +
    `<b>Win</b> — rout every foe on the map.</div></div>` +
    `<button class="big-btn" id="help-close">Back to battle</button>`);
  $('help-close').addEventListener('click', () => {
    if (state.phase === 'title') showTitle(); else hideOverlay();
  });
}

function victory() {
  sfx.victory();
  const last = state.missionIdx >= MISSIONS.length - 1;
  showBanner('VICTORY');
  setTimeout(() => showOverlay(
    `<h1>⚑ VICTORY</h1><h3>${MISSIONS[state.missionIdx].name} is yours — the banner still flies.</h3>` +
    `<p>Cleared in ${state.round} rounds with ${alive('player').length} of 6 heroes standing.</p>` +
    (last
      ? `<p style="margin-top:10px">The crossings are open and Vess is routed. The tide turns for the banner.</p>
         <button class="big-btn" id="ov-again">Play the campaign again</button>`
      : `<button class="big-btn" id="ov-next">Next mission: ${MISSIONS[state.missionIdx + 1].name}</button>`)),
    SHOT ? 0 : 900);
  setTimeout(() => {
    $('ov-next')?.addEventListener('click', () => startMission(state.missionIdx + 1));
    $('ov-again')?.addEventListener('click', () => startMission(0));
  }, SHOT ? 10 : 950);
  refreshPanels();
}

function defeat() {
  sfx.defeat();
  showBanner('THE BANNER FALLS');
  setTimeout(() => showOverlay(
    `<h1 style="color:#e4574c">☠ DEFEAT</h1><h3>The banner falls at ${MISSIONS[state.missionIdx].name}.</h3>` +
    `<p>Hold the fort, flank the brutes, and let Mira's Mend keep Bram standing.</p>` +
    `<button class="big-btn" id="ov-retry">Try the mission again</button>`), SHOT ? 0 : 900);
  setTimeout(() => $('ov-retry')?.addEventListener('click', () => startMission(state.missionIdx)),
    SHOT ? 10 : 950);
  refreshPanels();
}

$('btn-help').addEventListener('click', showHelp);
$('btn-restart').addEventListener('click', () => startMission(state.missionIdx));
$('btn-sound').addEventListener('click', (e) => {
  setSoundEnabled(!soundEnabled());
  e.target.textContent = soundEnabled() ? '♪ Sound on' : '♪ Sound off';
});

// ---------------------------------------------------------------- render loop
let lastTime = performance.now();
function frame(now) {
  const dt = Math.min(50, now - lastTime);
  lastTime = now;
  for (const p of state.particles) {
    p.x += p.vx; p.y += p.vy; p.vy += 0.05; p.life -= dt / 650;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
  for (const f of state.floaters) { f.y -= dt / 34; f.life -= dt / 1250; }
  state.floaters = state.floaters.filter((f) => f.life > 0);
  drawBoard(ctx, state, view, now);
  requestAnimationFrame(frame);
}

// ---------------------------------------------------------------- screenshot scenes
// ?shot=1..4 stages deterministic mid-battle moments (real game state, real renders)
// so the entry's screenshots show the game exactly as it plays.
function stageShot(n) {
  state.rng = mulberry32(1234);
  if (n === 4) { startMission(0, true); showTitle(); return; }
  if (n === 1) {
    startMission(0, true);
    const put = (name, x, y, hp) => { const u = state.units.find((v) => v.name === name); u.x = x; u.y = y; u.px = x; u.py = y; if (hp) u.hp = hp; return u; };
    put('Bram', 5, 4); put('Sella', 8, 4); put('Wren', 3, 5); put('Odo', 2, 4);
    put('Mira', 3, 3); put('Fenn', 5, 5);
    put('Karg', 7, 4, 17); put('Dun', 8, 3); put('Pell', 10, 5); put('Moth', 9, 6, 12);
    put('Harg', 8, 5, 31); put('Siv', 10, 2);
    state.round = 3;
    state.active = state.units.find((u) => u.name === 'Bram');
    state.phase = 'move';
    view.moveTiles = reachableTiles(state, state.active);
    view.attackTiles = tilesInRange(state.active).filter((t) => unitAt(state, t.x, t.y)?.side === 'enemy');
    view.hover = { x: 7, y: 4 };
    // Bram must be adjacent for a forecast: shift him next to Karg
    const bram = state.active; bram.x = 6; bram.px = 6; bram.y = 4; bram.py = 4;
    view.moveTiles = reachableTiles(state, bram);
    view.attackTiles = tilesInRange(bram).filter((t) => unitAt(state, t.x, t.y)?.side === 'enemy');
    view.path = pathTo(view.moveTiles, 6, 3);
    log('⚔ Sella flanks Karg — Bram can finish him.');
    log('☠ Moth is poisoned (2 rounds left).');
    state.units.find((u) => u.name === 'Moth').poison = 2;
    setHint("Bram's turn — blue tiles are his move, red is Karg in reach. Hover shows the forecast.");
    updateHover(7, 4);
  } else if (n === 2) {
    startMission(1, true);
    const put = (name, x, y, hp) => { const u = state.units.find((v) => v.name === name); u.x = x; u.y = y; u.px = x; u.py = y; if (hp) u.hp = hp; return u; };
    put('Bram', 5, 4, 22); put('Sella', 4, 5); put('Wren', 3, 3); put('Odo', 5, 3);
    put('Mira', 3, 5, 15); put('Fenn', 6, 6);
    put('Tollman Ivo', 7, 4, 19); put('Tollman Rue', 8, 3); put('Ash', 10, 2);
    put('Briar', 10, 6); put('Old Yew', 8, 4); put('Stump', 7, 5, 34); put('Fen', 6, 3, 14);
    state.round = 4;
    state.active = state.units.find((u) => u.name === 'Odo');
    state.phase = 'aoe';
    view.hover = { x: 7, y: 4 };
    updateHover(7, 4);
    burst(state, 7, 4, '#ff9a3c', 22, 2.2);
    log('🔥 Odo lines up Ember Nova on the toll-men.');
    setHint('Ember Nova — the 3×3 blast catches Ivo, Yew and Stump. Allies burn too!');
  } else if (n === 3) {
    startMission(2, true);
    const put = (name, x, y, hp) => { const u = state.units.find((v) => v.name === name); u.x = x; u.y = y; u.px = x; u.py = y; if (hp) u.hp = hp; return u; };
    put('Bram', 5, 6, 18); put('Sella', 7, 6); put('Wren', 3, 6); put('Odo', 4, 7);
    put('Mira', 6, 7, 13); put('Fenn', 4, 5);
    put('Vess', 5, 4, 29); put('Maw', 6, 5, 26); put('Karg', 4, 4, 6); put('Dun', 7, 4);
    put('Moth', 5, 2); put('Pell', 8, 3); put('Ash', 3, 3); put('Siv', 6, 3, 15);
    state.round = 6;
    state.active = state.units.find((u) => u.name === 'Fenn');
    state.phase = 'action';
    state.abilityArmed = true;
    view.attackTiles = tilesInRange(state.active).filter((t) => unitAt(state, t.x, t.y)?.side === 'enemy');
    view.hover = { x: 4, y: 4 };
    log('✦ Bram is stunned — Vess holds the Banner Rock.');
    log('⚔ Fenn slips behind the guard with Venom Edge ready.');
    setHint("Fenn's turn — Venom Edge armed. Karg (6 HP) is a lethal blow; Vess is next.");
    updateHover(4, 4);
  }
  refreshPanels();
  if (n === 1) updateHover(7, 4);
  if (n === 3) updateHover(4, 4);
}

if (SHOT) stageShot(Number(SHOT));
else { startMission(0, true); showTitle(); }
requestAnimationFrame(frame);
