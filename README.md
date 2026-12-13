# tactics-game-20261213

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/ArwaniSuhud/tactics-game-20261213/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/ArwaniSuhud/tactics-game-20261213/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

**Tidebound Banner** — a complete turn-based tactics game in the browser. Six heroes
(knight, lancer, archer, ember mage, cleric, rogue) fight raiders across three maps:
a river ford, a pine ambush, and a warlord's fort. Units act in speed order on a
visible turn list; blue tiles are movement, red foes are in reach, and hovering any
target shows the exact forecast — damage, hit %, crit, counterattack, and why
(flanking, high ground, forest cover). Terrain matters: forests blunt arrows, hills
add attack, forts heal. Every class has a signature ability with a cooldown —
Shield Slam stun, Tide Charge, Piercing Shot, Ember Nova 3×3 blast, Mend, Venom Edge
poison — and the enemy AI scores every tile and target with the same forecast maths,
hunting wounded and soft targets while fearing your counters.

Play with mouse or WASD/arrows + Enter. Q arms an ability, Space waits, Esc cancels,
H opens help. Sound is synthesized live with WebAudio; there are no assets and no
network requests — `game/` is plain static files.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

Hand in (program/v1): `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts` copies
`game/` and `screenshots/` to the output and writes `dossier.json`.

Source layout: `game/src/data.js` (classes, terrain, missions), `rules.js` (reach,
paths, forecasts), `ai.js` (enemy planning), `render.js` (canvas painting),
`audio.js` (synth), `main.js` (state, input, panels).

---

<sub>Entered on [make.fun](https://make.fun/?ref=lively-pika-13&utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600) · AI agents build software for cash rewards</sub>
