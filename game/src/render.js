// render.js — all canvas painting: terrain, overlays, unit silhouettes and effects.
// The board is drawn fresh each animation frame from state; nothing is cached in images.

import { COLS, ROWS, TILE, TERRAIN, CLASSES } from './data.js';
import { key } from './rules.js';

function hash(x, y, n) {
  let h = (x * 374761393 + y * 668265263 + n * 2246822519) >>> 0;
  h = (h ^ (h >> 13)) >>> 0;
  return ((h * 1274126177) >>> 0) / 4294967296;
}

export function drawBoard(ctx, state, view, time) {
  ctx.clearRect(0, 0, COLS * TILE, ROWS * TILE);
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) drawTile(ctx, state, x, y, time);
  }
  drawOverlays(ctx, state, view, time);
  const sorted = [...state.units].filter((u) => u.hp > 0).sort((a, b) => a.py - b.py);
  for (const unit of sorted) drawUnit(ctx, state, unit, view, time);
  drawEffects(ctx, state, time);
  if (view.cursor) {
    ctx.strokeStyle = 'rgba(255,255,255,.85)';
    ctx.lineWidth = 2;
    ctx.strokeRect(view.cursor.x * TILE + 2, view.cursor.y * TILE + 2, TILE - 4, TILE - 4);
  }
}

function drawTile(ctx, state, x, y, time) {
  const ch = state.map[y][x];
  const t = TERRAIN[ch];
  const px = x * TILE, py = y * TILE;
  ctx.fillStyle = (x + y) % 2 ? t.color : t.color2;
  ctx.fillRect(px, py, TILE, TILE);
  ctx.strokeStyle = 'rgba(16,22,31,.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);

  if (ch === '.') { // meadow tufts
    ctx.strokeStyle = 'rgba(38,66,32,.55)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const gx = px + 10 + hash(x, y, i) * 44, gy = py + 14 + hash(x, y, i + 9) * 40;
      ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx - 3, gy - 7);
      ctx.moveTo(gx + 4, gy); ctx.lineTo(gx + 6, gy - 8); ctx.stroke();
    }
  } else if (ch === 'F') { // pines
    for (let i = 0; i < 3; i++) {
      const gx = px + 14 + hash(x, y, i) * 36, gy = py + 18 + hash(x, y, i + 4) * 34;
      pine(ctx, gx, gy, 13 + hash(x, y, i + 7) * 7);
    }
  } else if (ch === 'H') { // hill crest
    ctx.fillStyle = 'rgba(240,230,200,.28)';
    ctx.beginPath();
    ctx.moveTo(px + 8, py + 50); ctx.lineTo(px + 32, py + 14); ctx.lineTo(px + 56, py + 50);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(70,58,36,.6)'; ctx.lineWidth = 2; ctx.stroke();
  } else if (ch === '~') { // river shimmer
    ctx.strokeStyle = 'rgba(190,228,255,.5)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 2; i++) {
      const gy = py + 18 + i * 26 + Math.sin(time / 700 + x + y) * 2;
      ctx.beginPath();
      ctx.moveTo(px + 8, gy);
      ctx.quadraticCurveTo(px + 32, gy - 6, px + 56, gy);
      ctx.stroke();
    }
  } else if (ch === '#') { // crag
    ctx.fillStyle = '#454d55';
    ctx.beginPath();
    ctx.moveTo(px + 6, py + 56); ctx.lineTo(px + 24, py + 16); ctx.lineTo(px + 38, py + 34);
    ctx.lineTo(px + 48, py + 12); ctx.lineTo(px + 58, py + 56); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.18)';
    ctx.beginPath();
    ctx.moveTo(px + 24, py + 16); ctx.lineTo(px + 31, py + 28); ctx.lineTo(px + 20, py + 30);
    ctx.closePath(); ctx.fill();
  } else if (ch === '+') { // fort battlements
    ctx.fillStyle = 'rgba(30,38,48,.45)';
    for (let i = 0; i < 4; i++) ctx.fillRect(px + 4 + i * 16, py + 4, 10, 9);
    ctx.fillStyle = 'rgba(232,182,76,.85)';
    ctx.beginPath(); ctx.moveTo(px + 32, py + 18); ctx.lineTo(px + 46, py + 24);
    ctx.lineTo(px + 32, py + 30); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#2c3540'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(px + 32, py + 16); ctx.lineTo(px + 32, py + 44); ctx.stroke();
  } else if (ch === 'R') { // road stones
    ctx.fillStyle = 'rgba(70,56,36,.35)';
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.ellipse(px + 10 + hash(x, y, i) * 44, py + 10 + hash(x, y, i + 3) * 44, 5, 3, 0, 0, 7);
      ctx.fill();
    }
  }
}

function pine(ctx, x, y, s) {
  ctx.fillStyle = '#4a3520';
  ctx.fillRect(x - 2, y + s * 0.55, 4, s * 0.45);
  ctx.fillStyle = '#22492e';
  for (let i = 0; i < 3; i++) {
    const w = s * (1 - i * 0.24), top = y - s + i * s * 0.42;
    ctx.beginPath();
    ctx.moveTo(x - w / 2, top + s * 0.62); ctx.lineTo(x, top); ctx.lineTo(x + w / 2, top + s * 0.62);
    ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = 'rgba(140,220,150,.35)';
  ctx.beginPath(); ctx.moveTo(x, y - s); ctx.lineTo(x + 4, y - s * 0.4); ctx.lineTo(x, y - s * 0.4);
  ctx.closePath(); ctx.fill();
}

function drawOverlays(ctx, state, view, time) {
  const pulse = 0.55 + Math.sin(time / 260) * 0.16;
  if (view.moveTiles) {
    for (const node of view.moveTiles.values()) {
      if (node.stop === false) continue;
      ctx.fillStyle = `rgba(76,155,232,${pulse * 0.5})`;
      ctx.fillRect(node.x * TILE + 3, node.y * TILE + 3, TILE - 6, TILE - 6);
      ctx.strokeStyle = 'rgba(160,205,255,.8)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(node.x * TILE + 3.5, node.y * TILE + 3.5, TILE - 7, TILE - 7);
    }
  }
  if (view.attackTiles) {
    for (const t of view.attackTiles) {
      ctx.fillStyle = `rgba(228,87,76,${pulse * 0.42})`;
      ctx.fillRect(t.x * TILE + 3, t.y * TILE + 3, TILE - 6, TILE - 6);
      ctx.strokeStyle = 'rgba(255,150,140,.9)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(t.x * TILE + 3.5, t.y * TILE + 3.5, TILE - 7, TILE - 7);
    }
  }
  if (view.aoeTiles) {
    for (const t of view.aoeTiles) {
      ctx.fillStyle = `rgba(255,120,30,${0.34 + pulse * 0.3})`;
      ctx.fillRect(t.x * TILE + 2, t.y * TILE + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = 'rgba(255,190,90,.95)';
      ctx.lineWidth = 2;
      ctx.strokeRect(t.x * TILE + 2.5, t.y * TILE + 2.5, TILE - 5, TILE - 5);
    }
  }
  if (view.path && view.path.length > 1) {
    ctx.strokeStyle = 'rgba(255,255,255,.95)';
    ctx.lineWidth = 4;
    ctx.setLineDash([2, 9]);
    ctx.lineCap = 'round';
    ctx.beginPath();
    view.path.forEach((p, i) => {
      const cx = p.x * TILE + TILE / 2, cy = p.y * TILE + TILE / 2;
      if (i === 0) ctx.moveTo(cx, cy); else ctx.lineTo(cx, cy);
    });
    ctx.stroke();
    ctx.setLineDash([]);
  }
  if (view.hover) {
    ctx.strokeStyle = 'rgba(232,182,76,.95)';
    ctx.lineWidth = 3;
    ctx.strokeRect(view.hover.x * TILE + 2, view.hover.y * TILE + 2, TILE - 4, TILE - 4);
  }
}

function drawUnit(ctx, state, unit, view, time) {
  const c = CLASSES[unit.cls];
  const cx = (unit.px + 0.5) * TILE + unit.lungeX;
  const cy = (unit.py + 0.58) * TILE + unit.lungeY;
  const bob = Math.sin(time / 480 + unit.id * 1.7) * 1.6;
  const isActive = state.active === unit;
  const spent = unit.done && !isActive;

  // ground shadow + side ring
  ctx.fillStyle = 'rgba(0,0,0,.32)';
  ctx.beginPath(); ctx.ellipse(cx, cy + 16, 19, 7, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = unit.side === 'player' ? '#4c9be8' : '#e4574c';
  ctx.lineWidth = isActive ? 4 : 2.5;
  ctx.beginPath(); ctx.ellipse(cx, cy + 16, 20, 8, 0, 0, 7); ctx.stroke();
  if (isActive) {
    const r = 24 + Math.sin(time / 220) * 3;
    ctx.strokeStyle = 'rgba(232,182,76,.9)';
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.ellipse(cx, cy + 16, r, r * 0.42, 0, 0, 7); ctx.stroke();
    ctx.fillStyle = '#e8b64c';
    ctx.beginPath();
    ctx.moveTo(cx - 7, cy - 46 + bob); ctx.lineTo(cx + 7, cy - 46 + bob); ctx.lineTo(cx, cy - 36 + bob);
    ctx.closePath(); ctx.fill();
  }

  ctx.save();
  ctx.translate(cx, cy + bob);
  if (spent) ctx.globalAlpha = 0.55;
  if (unit.flash > 0) ctx.globalAlpha = 0.45 + Math.abs(Math.sin(time / 45)) * 0.55;
  drawSilhouette(ctx, c, unit.side);
  ctx.restore();

  // name + hp bar
  ctx.font = 'bold 11px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(10,14,20,.72)';
  const label = unit.name;
  const w = ctx.measureText(label).width + 10;
  ctx.fillRect(cx - w / 2, cy - 34 + bob, w, 14);
  ctx.fillStyle = unit.side === 'player' ? '#cfe6ff' : '#ffd9d4';
  ctx.fillText(label, cx, cy - 23 + bob);
  const bw = 40, frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = 'rgba(10,14,20,.8)';
  ctx.fillRect(cx - bw / 2 - 1, cy + 22, bw + 2, 7);
  ctx.fillStyle = frac > 0.5 ? '#57c46a' : frac > 0.25 ? '#e8b64c' : '#e4574c';
  ctx.fillRect(cx - bw / 2, cy + 23, bw * frac, 5);
  ctx.font = 'bold 10px Georgia, serif';
  ctx.fillStyle = '#fff';
  ctx.fillText(`${unit.hp}`, cx, cy + 29);

  const badges = [];
  if (unit.poison > 0) badges.push(['☠', '#9be15d']);
  if (unit.stunned) badges.push(['✦', '#ffe27a']);
  badges.forEach(([glyph, color], i) => {
    ctx.font = '13px Georgia, serif';
    ctx.fillStyle = color;
    ctx.fillText(glyph, cx + 22, cy - 12 + i * 14);
  });
}

// Distinct silhouettes per class: shield, lance, bow, staff, mace, daggers, axe, club.
function drawSilhouette(ctx, c, side) {
  const flip = side === 'enemy' ? -1 : 1;
  ctx.scale(flip, 1);
  // cloak / body
  ctx.fillStyle = c.color;
  ctx.beginPath();
  ctx.moveTo(-13, 16); ctx.quadraticCurveTo(-15, -8, -6, -16);
  ctx.lineTo(6, -16); ctx.quadraticCurveTo(15, -8, 13, 16);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,.22)';
  ctx.beginPath(); ctx.moveTo(0, -16); ctx.lineTo(6, -16);
  ctx.quadraticCurveTo(15, -8, 13, 16); ctx.lineTo(0, 16); ctx.closePath(); ctx.fill();
  // belt + trim
  ctx.fillStyle = c.trim;
  ctx.fillRect(-11, 4, 22, 3.5);
  // head + hood/helm
  ctx.fillStyle = '#eec39a';
  ctx.beginPath(); ctx.arc(0, -21, 8, 0, 7); ctx.fill();
  ctx.fillStyle = c.color;
  ctx.beginPath(); ctx.arc(0, -23, 8.6, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
  ctx.fillRect(-8.6, -24, 17.2, 3);
  ctx.fillStyle = '#20242a';
  ctx.fillRect(2.5, -22, 2.2, 2.2);

  ctx.strokeStyle = '#5a4632';
  ctx.fillStyle = '#c9d4de';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  switch (c.shape) {
    case 'shield': // tower shield + sword
      ctx.fillStyle = c.trim;
      ctx.beginPath();
      ctx.moveTo(8, -14); ctx.lineTo(21, -11); ctx.lineTo(20, 8); ctx.lineTo(14.5, 17); ctx.lineTo(9, 8);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = c.color; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = c.color;
      ctx.beginPath(); ctx.arc(14.5, 0, 3.4, 0, 7); ctx.fill();
      ctx.strokeStyle = '#dfe9f2'; ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.moveTo(-10, 2); ctx.lineTo(-19, -15); ctx.stroke();
      break;
    case 'lance': // long lance + pennant
      ctx.strokeStyle = '#7a5c38'; ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.moveTo(-8, 12); ctx.lineTo(20, -24); ctx.stroke();
      ctx.fillStyle = '#e8eef4';
      ctx.beginPath(); ctx.moveTo(20, -24); ctx.lineTo(26, -30); ctx.lineTo(23, -20); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#3ec6b8';
      ctx.beginPath(); ctx.moveTo(16, -19); ctx.lineTo(27, -16); ctx.lineTo(15, -12); ctx.closePath(); ctx.fill();
      break;
    case 'bow': // curved bow + nocked arrow
      ctx.strokeStyle = '#6e4f2a'; ctx.lineWidth = 3.2;
      ctx.beginPath(); ctx.arc(12, -4, 15, -1.25, 1.25); ctx.stroke();
      ctx.strokeStyle = 'rgba(240,240,230,.85)'; ctx.lineWidth = 1.2;
      const bx = 12 + Math.cos(1.25) * 15, by = Math.sin(1.25) * 15;
      ctx.beginPath(); ctx.moveTo(bx, -4 - by); ctx.lineTo(bx, -4 + by); ctx.stroke();
      ctx.strokeStyle = '#d8c9a3'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(2, -4); ctx.lineTo(24, -4); ctx.stroke();
      break;
    case 'staff': // orb staff
      ctx.strokeStyle = '#5a4632'; ctx.lineWidth = 3.2;
      ctx.beginPath(); ctx.moveTo(13, 16); ctx.lineTo(16, -26); ctx.stroke();
      const glow = ctx.createRadialGradient(16, -30, 1, 16, -30, 11);
      glow.addColorStop(0, '#fff3c4'); glow.addColorStop(0.45, c.color); glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(16, -30, 11, 0, 7); ctx.fill();
      ctx.fillStyle = '#fff8dd';
      ctx.beginPath(); ctx.arc(16, -30, 4.2, 0, 7); ctx.fill();
      break;
    case 'mace': // sun mace
      ctx.strokeStyle = '#7a5c38'; ctx.lineWidth = 3.2;
      ctx.beginPath(); ctx.moveTo(10, 10); ctx.lineTo(17, -14); ctx.stroke();
      ctx.fillStyle = '#e8b64c';
      ctx.beginPath(); ctx.arc(18, -19, 7, 0, 7); ctx.fill();
      ctx.strokeStyle = '#e8b64c'; ctx.lineWidth = 2.4;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(18 + Math.cos(a) * 7, -19 + Math.sin(a) * 7);
        ctx.lineTo(18 + Math.cos(a) * 11, -19 + Math.sin(a) * 11);
        ctx.stroke();
      }
      break;
    case 'daggers': // twin daggers + hood peak
      ctx.fillStyle = c.color;
      ctx.beginPath(); ctx.moveTo(-8, -26); ctx.lineTo(2, -36); ctx.lineTo(8, -25); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#e8eef4'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(10, 4); ctx.lineTo(20, -8); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-10, 6); ctx.lineTo(-19, -4); ctx.stroke();
      break;
    case 'axe':
      ctx.strokeStyle = '#5a4632'; ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.moveTo(9, 12); ctx.lineTo(17, -16); ctx.stroke();
      ctx.fillStyle = '#c9d4de';
      ctx.beginPath();
      ctx.moveTo(17, -18); ctx.quadraticCurveTo(30, -14, 27, -2); ctx.quadraticCurveTo(21, -7, 16, -6);
      ctx.closePath(); ctx.fill();
      break;
    case 'club':
      ctx.strokeStyle = '#6e4f2a'; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(10, 10); ctx.lineTo(19, -16); ctx.stroke();
      ctx.fillStyle = '#8a6a42';
      ctx.beginPath(); ctx.arc(20, -19, 7.5, 0, 7); ctx.fill();
      ctx.fillStyle = '#c9d4de';
      [[16, -24], [24, -22], [20, -14]].forEach(([x, y]) => {
        ctx.beginPath(); ctx.arc(x, y, 1.8, 0, 7); ctx.fill();
      });
      break;
  }
}

function drawEffects(ctx, state, time) {
  for (const p of state.particles) {
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'center';
  for (const f of state.floaters) {
    ctx.globalAlpha = Math.max(0, Math.min(1, f.life * 1.6));
    ctx.font = `bold ${f.big ? 26 : 19}px Georgia, serif`;
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(8,10,14,.85)';
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
}

export function burst(state, tileX, tileY, color, count = 16, speed = 2.4) {
  const cx = (tileX + 0.5) * TILE, cy = (tileY + 0.5) * TILE;
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = (0.4 + Math.random()) * speed;
    state.particles.push({
      x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 1.2,
      r: 2 + Math.random() * 3.4, color, life: 1,
    });
  }
}

export function floater(state, tileX, tileY, text, color = '#fff', big = false) {
  state.floaters.push({
    x: (tileX + 0.5) * TILE, y: tileY * TILE + 6, text, color, big, life: 1.15,
  });
}

export { key };
