// Rendering: everything the eye sees, in world space (track, cars,
// particles) and in screen space (HUD, screens). One clear job:
// turn a race state into a frame, with no game logic inside.

import { VIEW, TRACK, COLORS, RACE } from './config.js';
import { SCREEN_TITLE, SCREEN_COUNTDOWN, SCREEN_RACE, SCREEN_PAUSED, SCREEN_RESULTS, positions, formatTime } from './race.js';
import { sampleAt } from './track.js';
import { makeRng, range } from './random.js';

const ZOOM = 1.05;

export function makeRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const grassTufts = [];
  {
    const rng = makeRng(777);
    for (let i = 0; i < 500; i += 1) {
      grassTufts.push({
        x: range(rng, -200, 3000),
        y: range(rng, -200, 2100),
        r: range(rng, 3, 9),
        shade: rng(),
      });
    }
  }

  function drawTrack(track) {
    const s = track.samples;
    const n = s.length;
    // Grass base.
    ctx.fillStyle = COLORS.grass;
    ctx.fillRect(-400, -400, 3600, 2800);
    for (const t of grassTufts) {
      ctx.fillStyle = t.shade < 0.5 ? COLORS.grassDark : COLORS.grassLight;
      ctx.globalAlpha = 0.5;
      ctx.beginPath();
      ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // Dirt runoff ring just outside the asphalt.
    ctx.strokeStyle = COLORS.dirt;
    ctx.lineWidth = TRACK.halfWidth * 2 + 34;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(s[0].x, s[0].y);
    for (let i = 1; i <= n; i += 1) ctx.lineTo(s[i % n].x, s[i % n].y);
    ctx.closePath();
    ctx.stroke();
    // Asphalt.
    ctx.strokeStyle = COLORS.asphalt;
    ctx.lineWidth = TRACK.halfWidth * 2;
    ctx.beginPath();
    ctx.moveTo(s[0].x, s[0].y);
    for (let i = 1; i <= n; i += 1) ctx.lineTo(s[i % n].x, s[i % n].y);
    ctx.closePath();
    ctx.stroke();
    // Centre dashes.
    ctx.strokeStyle = 'rgba(232,228,218,0.55)';
    ctx.lineWidth = 3;
    ctx.setLineDash([26, 34]);
    ctx.beginPath();
    ctx.moveTo(s[0].x, s[0].y);
    for (let i = 1; i <= n; i += 1) ctx.lineTo(s[i % n].x, s[i % n].y);
    ctx.closePath();
    ctx.stroke();
    ctx.setLineDash([]);
    // Red/white curbs on both edges, in blocks.
    for (let side = -1; side <= 1; side += 2) {
      for (let i = 0; i < n; i += 14) {
        const p = s[i];
        const q = s[(i + 7) % n];
        const ex = p.x + p.nx * side * TRACK.halfWidth;
        const ey = p.y + p.ny * side * TRACK.halfWidth;
        const fx = q.x + q.nx * side * TRACK.halfWidth;
        const fy = q.y + q.ny * side * TRACK.halfWidth;
        ctx.strokeStyle = (Math.floor(i / 14) % 2 === 0) ? COLORS.curbA : COLORS.curbB;
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo(ex, ey);
        ctx.lineTo(fx, fy);
        ctx.stroke();
      }
    }
    // Start/finish: a checkered band across the road at s = 0.
    const a = s[0];
    const cols = 8;
    for (let c = 0; c < cols; c += 1) {
      const f0 = -TRACK.halfWidth + (c * TRACK.halfWidth * 2) / cols;
      const f1 = -TRACK.halfWidth + ((c + 1) * TRACK.halfWidth * 2) / cols;
      ctx.fillStyle = c % 2 === 0 ? COLORS.startLine : '#1c1c1c';
      ctx.beginPath();
      ctx.moveTo(a.x + a.nx * f0 - a.tx * 10, a.y + a.ny * f0 - a.ty * 10);
      ctx.lineTo(a.x + a.nx * f1 - a.tx * 10, a.y + a.ny * f1 - a.ty * 10);
      ctx.lineTo(a.x + a.nx * f1 + a.tx * 10, a.y + a.ny * f1 + a.ty * 10);
      ctx.lineTo(a.x + a.nx * f0 + a.tx * 10, a.y + a.ny * f0 + a.ty * 10);
      ctx.closePath();
      ctx.fill();
    }
    // Boost pads: glowing chevrons on the straights.
    for (const pad of track.pads) {
      ctx.save();
      ctx.translate(pad.x, pad.y);
      ctx.rotate(pad.angle);
      ctx.fillStyle = 'rgba(255, 210, 62, 0.9)';
      for (let k = -1; k <= 1; k += 1) {
        ctx.beginPath();
        ctx.moveTo(-24 + k * 22, -26);
        ctx.lineTo(-8 + k * 22, 0);
        ctx.lineTo(-24 + k * 22, 26);
        ctx.lineTo(-14 + k * 22, 0);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
    // Scenery: trees and rocks, kept off the road by the builder.
    for (const item of track.scenery) {
      if (item.kind === 'tree') {
        ctx.fillStyle = 'rgba(0,0,0,0.25)';
        ctx.beginPath();
        ctx.arc(item.x + 5, item.y + 6, item.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = item.shade > 0.85 ? COLORS.tree : COLORS.treeShade;
        ctx.beginPath();
        ctx.arc(item.x, item.y, item.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.12)';
        ctx.beginPath();
        ctx.arc(item.x - item.size * 0.3, item.y - item.size * 0.3, item.size * 0.45, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = COLORS.rock;
        ctx.beginPath();
        ctx.arc(item.x, item.y, item.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawCar(car, isPlayer) {
    const spec = car.spec;
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.roundRect(-spec.len / 2 + 3, -spec.wid / 2 + 4, spec.len, spec.wid, 7);
    ctx.fill();
    // Body.
    ctx.fillStyle = spec.color;
    ctx.beginPath();
    ctx.roundRect(-spec.len / 2, -spec.wid / 2, spec.len, spec.wid, 7);
    ctx.fill();
    // Nose stripe and roof.
    ctx.fillStyle = spec.roof;
    ctx.fillRect(-spec.len * 0.18, -spec.wid / 2 + 3, spec.len * 0.36, spec.wid - 6);
    ctx.fillStyle = 'rgba(20,24,32,0.85)';
    ctx.fillRect(spec.len * 0.12, -spec.wid / 2 + 4, spec.len * 0.16, spec.wid - 8);
    // Spoiler and headlights.
    ctx.fillStyle = '#1c1c1c';
    ctx.fillRect(-spec.len / 2 - 2, -spec.wid / 2 - 1, 5, spec.wid + 2);
    ctx.fillStyle = '#fff6c9';
    ctx.fillRect(spec.len / 2 - 3, -spec.wid / 2 + 2, 3, 4);
    ctx.fillRect(spec.len / 2 - 3, spec.wid / 2 - 6, 3, 4);
    if (isPlayer) {
      // A white ring marks the player's car at a glance.
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-spec.len / 2 - 4, -spec.wid / 2 - 4, spec.len + 8, spec.wid + 8, 9);
      ctx.stroke();
    }
    ctx.restore();
    // Boost flame.
    if (car.boostLeft > 0) {
      ctx.save();
      ctx.translate(car.x - Math.cos(car.angle) * (spec.len / 2 + 8), car.y - Math.sin(car.angle) * (spec.len / 2 + 8));
      ctx.fillStyle = 'rgba(255,180,40,0.9)';
      ctx.beginPath();
      ctx.arc(0, 0, 9 + Math.random() * 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawParticles(race) {
    for (const p of race.particles) {
      const a = Math.max(0, p.life / p.max);
      if (p.kind === 'smoke') {
        ctx.fillStyle = `rgba(210,210,210,${0.45 * a})`;
      } else if (p.kind === 'dust') {
        ctx.fillStyle = `rgba(190,160,110,${0.6 * a})`;
      } else if (p.kind === 'spark') {
        ctx.fillStyle = `rgba(255,200,60,${0.9 * a})`;
      } else {
        ctx.fillStyle = `hsla(${p.hue}, 85%, 60%, ${0.95 * a})`;
      }
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (p.kind === 'smoke' ? (1.6 - a * 0.6) : 1), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawMinimap(race) {
    const w = 216;
    const h = 132;
    const x0 = 18;
    const y0 = VIEW.height - h - 16;
    const b = race.track.bounds;
    const sx = w / (b.maxX - b.minX + 120);
    const sy = h / (b.maxY - b.minY + 120);
    const k = Math.min(sx, sy);
    const ox = x0 + (w - (b.maxX - b.minX) * k) / 2 - b.minX * k;
    const oy = y0 + (h - (b.maxY - b.minY) * k) / 2 - b.minY * k;
    ctx.fillStyle = 'rgba(10,14,10,0.55)';
    ctx.beginPath();
    ctx.roundRect(x0 - 6, y0 - 6, w + 12, h + 12, 10);
    ctx.fill();
    ctx.strokeStyle = '#e8e4da';
    ctx.lineWidth = 5;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    const s = race.track.samples;
    ctx.moveTo(s[0].x * k + ox, s[0].y * k + oy);
    for (let i = 1; i <= s.length; i += 1) ctx.lineTo(s[i % s.length].x * k + ox, s[i % s.length].y * k + oy);
    ctx.closePath();
    ctx.stroke();
    for (const car of race.cars) {
      ctx.fillStyle = car.spec.color;
      ctx.beginPath();
      ctx.arc(car.x * k + ox, car.y * k + oy, car === race.player ? 6 : 4.5, 0, Math.PI * 2);
      ctx.fill();
      if (car === race.player) {
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
  }

  function text(str, x, y, size, color, align = 'left', weight = '700') {
    ctx.font = `${weight} ${size}px system-ui, sans-serif`;
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = color;
    ctx.fillText(str, x, y);
  }

  function drawHud(race) {
    const rank = positions(race);
    const player = race.player;
    const kmh = Math.round(player.speed * 0.36 * 2.4);
    // Top bar.
    ctx.fillStyle = 'rgba(10,14,10,0.6)';
    ctx.beginPath();
    ctx.roundRect(14, 12, 330, 58, 10);
    ctx.fill();
    text(`LAP ${Math.min(player.lap, RACE.laps)}/${RACE.laps}`, 30, 38, 24, COLORS.hud);
    text(`POS ${rank.get(player)} / ${race.cars.length}`, 30, 62, 20, COLORS.hudDim);
    ctx.fillStyle = 'rgba(10,14,10,0.6)';
    ctx.beginPath();
    ctx.roundRect(VIEW.width / 2 - 130, 12, 260, 58, 10);
    ctx.fill();
    text(formatTime(race.time), VIEW.width / 2, 40, 26, COLORS.hud, 'center');
    text(`BEST ${formatTime(player.bestLap)}`, VIEW.width / 2, 62, 16, COLORS.hudDim, 'center');
    // Speed, bottom right.
    ctx.fillStyle = 'rgba(10,14,10,0.6)';
    ctx.beginPath();
    ctx.roundRect(VIEW.width - 208, VIEW.height - 92, 194, 78, 10);
    ctx.fill();
    text(`${kmh}`, VIEW.width - 96, VIEW.height - 32, 44, COLORS.hud, 'center');
    text('km/h', VIEW.width - 30, VIEW.height - 32, 16, COLORS.hudDim, 'center');
    if (player.boostLeft > 0) {
      text('BOOST!', VIEW.width - 96, VIEW.height - 100, 20, '#ffd23e', 'center');
    } else if (player.boostCooldown > 0) {
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      ctx.fillRect(VIEW.width - 190, VIEW.height - 100, 158 * (1 - player.boostCooldown / 3), 6);
    }
    if (player.offTrack && race.screen === SCREEN_RACE) {
      text('OFF TRACK — SLOWING', VIEW.width / 2, VIEW.height - 110, 22, '#ffb020', 'center');
    }
    drawMinimap(race);
  }

  function panel(title, lines, footnote) {
    ctx.fillStyle = 'rgba(8,12,8,0.72)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    const w = 640;
    const h = 150 + lines.length * 34;
    const x = (VIEW.width - w) / 2;
    const y = (VIEW.height - h) / 2;
    ctx.fillStyle = 'rgba(16,22,16,0.92)';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 14);
    ctx.fill();
    ctx.strokeStyle = '#ff7a1a';
    ctx.lineWidth = 3;
    ctx.stroke();
    text(title, VIEW.width / 2, y + 58, 34, '#ffd23e', 'center');
    lines.forEach((line, i) => text(line, VIEW.width / 2, y + 108 + i * 34, 20, COLORS.hud, 'center', '400'));
    if (footnote) text(footnote, VIEW.width / 2, y + h - 22, 16, COLORS.hudDim, 'center', '400');
  }

  function drawTitle(race) {
    ctx.fillStyle = 'rgba(8,12,8,0.45)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    text('EMBER RIDGE RUSH', VIEW.width / 2, 150, 64, '#ffd23e', 'center');
    text('A sunset sprint around the ridge — 3 laps, 4 cars, 2 boost pads', VIEW.width / 2, 196, 22, COLORS.hud, 'center', '400');
    text('Arrows / WASD — drive      Space — handbrake drift', VIEW.width / 2, 268, 20, COLORS.hud, 'center', '400');
    text('P — pause      R — restart      M — mute', VIEW.width / 2, 300, 20, COLORS.hud, 'center', '400');
    text('Beat Vex, Juno and Pip to the line. Boost pads are gold.', VIEW.width / 2, 332, 20, COLORS.hudDim, 'center', '400');
    const blink = Math.floor(race.titlePan * 2) % 2 === 0;
    if (blink) text('PRESS ENTER TO RACE', VIEW.width / 2, 420, 30, COLORS.hud, 'center');
  }

  function drawCountdown(race) {
    const n = Math.ceil(race.countdownLeft / 1000);
    text(n > 0 ? String(n) : 'GO!', VIEW.width / 2, VIEW.height / 2 + 40, 120, '#ffd23e', 'center');
    text('Get ready…', VIEW.width / 2, VIEW.height / 2 + 110, 24, COLORS.hud, 'center', '400');
  }

  function drawResults(race) {
    const res = race.results;
    const lines = res.order.map((car, i) => {
      const t = car.finished ? formatTime(car.finishTime) : `${car.lap}/${RACE.laps} laps`;
      const best = car.bestLap === null ? '' : `   best ${formatTime(car.bestLap)}`;
      const you = car === race.player ? '  ← YOU' : '';
      return `${i + 1}. ${car.spec.name} — ${t}${best}${you}`;
    });
    const title = res.playerRank === 1 ? 'YOU WIN THE RIDGE!' : `FINISHED ${res.playerRank}${res.playerRank === 2 ? 'ND' : res.playerRank === 3 ? 'RD' : 'TH'}`;
    panel(title, lines, 'Press R to race again — Enter for a new grid');
  }

  function render(race, dt) {
    const player = race.player;
    // Camera: follow the player, or ride the racing line on the title
    // so the track itself is always in the frame behind the menu.
    let cx = race.camera.x;
    let cy = race.camera.y;
    if (race.screen === SCREEN_TITLE) {
      const at = sampleAt(race.track, race.titlePan * 260);
      cx = at.x;
      cy = at.y;
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = COLORS.grass;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.setTransform(ZOOM, 0, 0, ZOOM, VIEW.width / 2 - cx * ZOOM, VIEW.height / 2 - cy * ZOOM);
    drawTrack(race.track);
    drawParticles(race);
    // Rivals first so the player draws on top in a pack.
    const order = [...race.cars].sort((a, b) => (a === player ? 1 : b === player ? -1 : 0));
    for (const car of order) drawCar(car, car === player);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (race.screen !== SCREEN_TITLE) drawHud(race);
    if (race.screen === SCREEN_TITLE) drawTitle(race);
    else if (race.screen === SCREEN_COUNTDOWN) drawCountdown(race);
    else if (race.screen === SCREEN_PAUSED) {
      panel('PAUSED', ['Take a breath. The ridge waits.'], 'P to resume — R to restart');
    } else if (race.screen === SCREEN_RESULTS && race.results) drawResults(race);
  }

  return { render };
}
