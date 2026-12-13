// ai.js — enemy planning. Scores every reachable tile against every target it could
// strike from there, using the same forecast the player's preview shows.

import { reachableTiles, targetsFrom, forecast, terrainAt, manhattan } from './rules.js';

// Returns { moveTo:{x,y}, target:unit|null, ability:bool, score }
export function planEnemyTurn(state, unit) {
  const reach = reachableTiles(state, unit);
  const prey = state.units.filter((u) => u.hp > 0 && u.side !== unit.side);
  let best = null;

  const consider = (plan) => {
    if (!best || plan.score > best.score) best = plan;
  };

  for (const node of reach.values()) {
    if (node.stop === false) continue;
    const ground = terrainAt(state, node.x, node.y);
    const shelter = ground.def * 1.6 + ground.avoid * 0.06 + (ground.heal ? 3 : 0);
    const targets = targetsFrom(state, unit, node.x, node.y);

    for (const target of targets) {
      for (const ability of [false, true]) {
        if (ability && unit.cd > 0) continue;
        if (ability && unit.cls === 'mage') continue; // foes have no nova caster
        const f = forecast(state, unit, target, { ability, fromX: node.x, fromY: node.y });
        const expected = (f.dmg * f.hit) / 100;
        let score = expected * 2 + shelter - node.cost * 0.15;
        if (f.lethal && f.hit >= 70) score += 26;               // finish the wounded
        if (target.cls === 'cleric' || target.cls === 'mage') score += 5; // hunt soft targets
        if (f.flank) score += 4;
        score -= f.counter * 0.9;                                // fear the counter
        if (ability) score += abilityValue(unit, target);
        consider({ moveTo: { x: node.x, y: node.y }, target, ability, score });
      }
    }

    if (!targets.length) {
      // No strike from here: close the distance, preferring cover on the way.
      const nearest = Math.min(...prey.map((p) => manhattan(node, p)));
      const score = -nearest * 2.2 + shelter - node.cost * 0.1;
      consider({ moveTo: { x: node.x, y: node.y }, target: null, ability: false, score });
    }
  }

  // A hexer with a wounded ally nearby sometimes withers the healthiest hero instead
  // of chasing a kill it cannot reach — handled implicitly by poison value below.
  return best || { moveTo: { x: unit.x, y: unit.y }, target: null, ability: false, score: 0 };
}

function abilityValue(unit, target) {
  switch (unit.cls) {
    case 'brute': case 'warlord': case 'knight': return target.stunned ? -4 : 9; // stun
    case 'hexer': case 'rogue': return target.poison > 0 ? -3 : 7;               // poison
    case 'raider': return 2;
    case 'slinger': case 'archer': return 3;
    case 'lancer': return unit.movedTiles >= 3 ? 6 : -2;
    default: return 0;
  }
}
