// Rendering: everything the eye sees, in world space (track, cars,
// particles) and in screen space (HUD, screens). One clear job:
// turn a race state into a frame, with no game logic inside.
//
// The scene is lit by a low sun: warm grade over the whole frame,
// long shadows falling to the lower-left, lamp posts and a
// grandstand around the start straight, and cars drawn as distinct
// silhouettes with wings, wheels and roof numbers.

import { VIEW, TRACK, COLORS, RACE } from './config.js';
import { SCREEN_TITLE, SCREEN_COUNTDOWN, SCREEN_RACE, SCREEN_PAUSED, SCREEN_RESULTS, positions, formatTime } from './race.js';
import { sampleAt } from './track.js';
import { makeRng, range } from './random.js';

const ZOOM = 1.05;

// A soft warm glow, baked once into an offscreen sprite so lamps and
// floodlights cost one drawImage each instead of a gradient a frame.
function makeGlowSprite() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 2, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,214,150,0.85)');
  grad.addColorStop(0.35, 'rgba(255,178,92,0.32)');
  grad.addColorStop(1, 'rgba(255,160,70,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  return c;
}

export function makeRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const glowSprite = makeGlowSprite();
  const grassTufts = [];
  {
    const rng = makeRng(777);
    for (let i = 0; i < 620; i += 1) {
      grassTufts.push({
        x: range(rng, -200, 3000),
        y: range(rng, -200, 2100),
        r: range(rng, 3, 9),
        shade: rng(),
      });
    }
  }
  // Per-track dressing, built once: lamp posts around the outside of
  // the loop and the grandstand on the start straight.
  let dressing = null;
  function buildDressing(track) {
    const s = track.samples;
    const n = s.length;
    const cx = (track.bounds.minX + track.bounds.maxX) / 2;
    const cy = (track.bounds.minY + track.bounds.maxY) / 2;
    const lamps = [];
    for (let i = 0; i < n; i += 30) {
      const p = s[i];
      // Outside of the loop = the normal side pointing away from the
      // middle of the track.
      const away = (p.x - cx) * p.nx + (p.y - cy) * p.ny > 0 ? 1 : -1;
      const side = away * (i % 60 === 0 ? 1 : 1);
      lamps.push({
        x: p.x + p.nx * side * (TRACK.halfWidth + 20),
        y: p.y + p.ny * side * (TRACK.halfWidth + 20),
        lean: -p.nx * side,
        leanY: -p.ny * side,
      });
    }
    // Grandstand: centred on the bottom-most sample (the start
    // straight), pushed outside the loop, facing the road.
    let base = s[0];
    for (const p of s) if (p.y > base.y) base = p;
    const outSign = (base.y - cy) > 0 ? 1 : -1;
    const stand = {
      x: base.x + base.nx * outSign * (TRACK.halfWidth + 96),
      y: base.y + base.ny * outSign * (TRACK.halfWidth + 96),
      angle: Math.atan2(base.ty, base.tx),
      crowd: [],
    };
    const rng = makeRng(4242);
    const palette = ['#ffd23e', '#f2ead8', '#e86a4a', '#7fc4cf', '#d8d8d8', '#ffb020'];
    for (let i = 0; i < 150; i += 1) {
      stand.crowd.push({
        lx: range(rng, -118, 118),
        row: Math.floor(range(rng, 0, 4)),
        off: range(rng, -3, 3),
        color: palette[Math.floor(rng() * palette.length)],
      });
    }
    return { lamps, stand };
  }

  function drawGlow(x, y, size, alpha) {
    ctx.globalAlpha = alpha;
    ctx.drawImage(glowSprite, x - size / 2, y - size / 2, size, size);
    ctx.globalAlpha = 1;
  }

  function drawTrack(track, dusk) {
    if (!dressing) dressing = buildDressing(track);
    const s = track.samples;
    const n = s.length;
    // Grass base.
    ctx.fillStyle = COLORS.grass;
    ctx.fillRect(-400, -400, 3600, 2800);
    for (const t of grassTufts) {
      ctx.fillStyle = t.shade < 0.42 ? COLORS.grassDark : t.shade < 0.8 ? COLORS.grassLight : COLORS.grassWarm;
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
    // A warm sheen down the middle of the road, where the low sun
    // catches the surface.
    ctx.strokeStyle = COLORS.asphaltSheen;
    ctx.lineWidth = TRACK.halfWidth * 1.1;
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
    // Brake boards on the approach to each hard corner.
    for (const board of track.brakeBoards) {
      ctx.save();
      ctx.translate(board.x, board.y);
      ctx.rotate(board.angle);
      ctx.fillStyle = '#23202a';
      ctx.fillRect(-1.5, 0, 3, 10);
      ctx.fillStyle = '#f2ead8';
      ctx.beginPath();
      ctx.roundRect(-15, -13, 30, 15, 2);
      ctx.fill();
      ctx.fillStyle = '#d84a2f';
      ctx.fillRect(-15, -13, 10, 15);
      ctx.fillRect(5, -13, 10, 15);
      ctx.fillStyle = '#23202a';
      ctx.beginPath();
      const f = board.flip;
      ctx.moveTo(-4 * f, -10);
      ctx.lineTo(4 * f, -5.5);
      ctx.lineTo(-4 * f, -1);
      ctx.lineTo(-4 * f, -4);
      ctx.lineTo(0, -5.5);
      ctx.lineTo(-4 * f, -7);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    drawStand(dressing.stand, dusk);
    drawLamps(dressing.lamps, dusk);
    // Scenery: trees and rocks with long sunset shadows, kept off
    // the road by the builder.
    for (const item of track.scenery) {
      if (item.kind === 'tree') {
        ctx.fillStyle = 'rgba(20,16,8,0.30)';
        ctx.beginPath();
        ctx.ellipse(item.x + 11, item.y + 15, item.size * 1.05, item.size * 0.8, 0.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = item.shade > 0.85 ? COLORS.tree : COLORS.treeShade;
        ctx.beginPath();
        ctx.arc(item.x, item.y, item.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = COLORS.treeLit;
        ctx.beginPath();
        ctx.arc(item.x - item.size * 0.34, item.y - item.size * 0.34, item.size * 0.5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(20,16,8,0.28)';
        ctx.beginPath();
        ctx.ellipse(item.x + 7, item.y + 9, item.size, item.size * 0.7, 0.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = COLORS.rock;
        ctx.beginPath();
        ctx.arc(item.x, item.y, item.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawLamps(lamps, dusk) {
    const glow = 0.25 + dusk * 0.75;
    for (const lamp of lamps) {
      drawGlow(lamp.x, lamp.y, 120, 0.35 * glow);
      ctx.strokeStyle = '#23202a';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(lamp.x, lamp.y);
      ctx.lineTo(lamp.x + lamp.lean * 9, lamp.y + lamp.leanY * 9 - 13);
      ctx.stroke();
      ctx.fillStyle = COLORS.lampGlow;
      ctx.beginPath();
      ctx.arc(lamp.x + lamp.lean * 10, lamp.y + lamp.leanY * 10 - 14, 3.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawStand(stand, dusk) {
    ctx.save();
    ctx.translate(stand.x, stand.y);
    ctx.rotate(stand.angle);
    // Long shadow away from the sun.
    ctx.fillStyle = 'rgba(20,16,8,0.30)';
    ctx.beginPath();
    ctx.roundRect(-128 + 12, -34 + 16, 256, 74, 6);
    ctx.fill();
    // Tiered seating block.
    for (let row = 0; row < 4; row += 1) {
      ctx.fillStyle = row % 2 === 0 ? '#4a3f35' : '#554739';
      ctx.fillRect(-128, 26 - row * 15, 256, 13);
    }
    // The crowd: rows of sunset-lit dots.
    for (const fan of stand.crowd) {
      ctx.fillStyle = fan.color;
      ctx.beginPath();
      ctx.arc(fan.lx, 30 - fan.row * 15 + fan.off, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
    // Roof line and its supports.
    ctx.fillStyle = '#2e2833';
    ctx.fillRect(-136, -42, 272, 7);
    ctx.fillRect(-132, -42, 5, 34);
    ctx.fillRect(127, -42, 5, 34);
    ctx.restore();
    // Floodlights on the stand corners, aimed at the start line.
    drawGlow(stand.x - 120, stand.y - 52, 150, 0.3 + dusk * 0.5);
    drawGlow(stand.x + 120, stand.y - 52, 150, 0.3 + dusk * 0.5);
  }

  function drawCar(car, isPlayer) {
    const spec = car.spec;
    const L = spec.len;
    const W = spec.wid;
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);
    // Long sunset shadow, trailing away from the low sun.
    ctx.fillStyle = 'rgba(20,14,6,0.35)';
    ctx.beginPath();
    ctx.roundRect(-L / 2 + 6, -W / 2 + 8, L + 4, W, 8);
    ctx.fill();
    // Wheels: dark blocks at the corners, proud of the body.
    ctx.fillStyle = '#14151a';
    for (const [wx, wy] of [[-L * 0.32, -W / 2 - 2.5], [-L * 0.32, W / 2 - 2.5], [L * 0.30, -W / 2 - 2.5], [L * 0.30, W / 2 - 2.5]]) {
      ctx.beginPath();
      ctx.roundRect(wx - 5, wy, 10, 5, 2);
      ctx.fill();
    }
    // Body: a tapered wedge — wide tail, narrow nose — so the
    // silhouette reads at contact-sheet size.
    ctx.fillStyle = spec.color;
    ctx.beginPath();
    ctx.moveTo(L / 2, 0);
    ctx.lineTo(L * 0.22, -W / 2);
    ctx.lineTo(-L / 2, -W / 2);
    ctx.lineTo(-L / 2, W / 2);
    ctx.lineTo(L * 0.22, W / 2);
    ctx.closePath();
    ctx.fill();
    // Centre stripe in the roof colour, nose to tail.
    ctx.fillStyle = spec.roof;
    ctx.beginPath();
    ctx.moveTo(L / 2, -3.2);
    ctx.lineTo(-L * 0.30, -4.6);
    ctx.lineTo(-L * 0.30, 4.6);
    ctx.lineTo(L / 2, 3.2);
    ctx.closePath();
    ctx.fill();
    // Cockpit: a dark teardrop behind the middle.
    ctx.fillStyle = 'rgba(16,20,28,0.9)';
    ctx.beginPath();
    ctx.ellipse(-L * 0.02, 0, L * 0.17, W * 0.30, 0, 0, Math.PI * 2);
    ctx.fill();
    // Rear wing with endplates, wider than the body.
    ctx.fillStyle = '#1c1c22';
    ctx.fillRect(-L / 2 - 3, -W / 2 - 3.5, 5.5, W + 7);
    ctx.fillStyle = spec.roof;
    ctx.fillRect(-L / 2 - 3, -W / 2 - 3.5, 5.5, 4);
    ctx.fillRect(-L / 2 - 3, W / 2 - 0.5, 5.5, 4);
    // Roof number roundel: white disc, bold numeral.
    ctx.fillStyle = '#f5f2e8';
    ctx.beginPath();
    ctx.arc(-L * 0.02, 0, 7.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#191919';
    ctx.font = '700 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(spec.num), -L * 0.02, 0.5);
    // Headlights and a red tail strip.
    ctx.fillStyle = '#fff3b0';
    ctx.beginPath();
    ctx.arc(L / 2 - 2.5, -W * 0.26, 2.4, 0, Math.PI * 2);
    ctx.arc(L / 2 - 2.5, W * 0.26, 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e0342b';
    ctx.fillRect(-L / 2 - 0.5, -W * 0.3, 2.2, W * 0.6);
    if (isPlayer) {
      // A white ring marks the player's car at a glance.
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-L / 2 - 6, -W / 2 - 6, L + 12, W + 12, 9);
      ctx.stroke();
    }
    ctx.restore();
    // Boost flame.
    if (car.boostLeft > 0 || car.nitroOn) {
      ctx.save();
      ctx.translate(car.x - Math.cos(car.angle) * (spec.len / 2 + 9), car.y - Math.sin(car.angle) * (spec.len / 2 + 9));
      ctx.fillStyle = car.nitroOn ? 'rgba(120,200,255,0.9)' : 'rgba(255,180,40,0.9)';
      ctx.beginPath();
      ctx.arc(0, 0, (car.nitroOn ? 11 : 9) + Math.random() * 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawParticles(race) {
    for (const p of race.particles) {
      const a = Math.max(0, p.life / p.max);
      if (p.kind === 'smoke') {
        ctx.fillStyle = `rgba(214,208,198,${0.58 * a})`;
      } else if (p.kind === 'dust') {
        ctx.fillStyle = `rgba(196,164,110,${0.6 * a})`;
      } else if (p.kind === 'spark') {
        ctx.fillStyle = `rgba(255,200,60,${0.9 * a})`;
      } else {
        ctx.fillStyle = `hsla(${p.hue}, 85%, 60%, ${0.95 * a})`;
      }
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (p.kind === 'smoke' ? (1.9 - a * 0.7) : 1), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawMinimap(race) {
    const w = 196;
    const h = 120;
    const x0 = 16;
    const y0 = VIEW.height - h - 14;
    const b = race.track.bounds;
    const sx = w / (b.maxX - b.minX + 120);
    const sy = h / (b.maxY - b.minY + 120);
    const k = Math.min(sx, sy);
    const ox = x0 + (w - (b.maxX - b.minX) * k) / 2 - b.minX * k;
    const oy = y0 + (h - (b.maxY - b.minY) * k) / 2 - b.minY * k;
    ctx.fillStyle = 'rgba(10,12,14,0.5)';
    ctx.beginPath();
    ctx.roundRect(x0 - 5, y0 - 5, w + 10, h + 10, 9);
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
    // Slim top-left panel: lap and position, kept off the road.
    ctx.fillStyle = 'rgba(10,12,14,0.55)';
    ctx.beginPath();
    ctx.roundRect(12, 10, 252, 50, 9);
    ctx.fill();
    text(`LAP ${Math.min(player.lap, RACE.laps)}/${RACE.laps}`, 26, 32, 21, COLORS.hud);
    text(`POS ${rank.get(player)} / ${race.cars.length}`, 26, 53, 16, COLORS.hudDim);
    // Slim centre clock.
    ctx.fillStyle = 'rgba(10,12,14,0.55)';
    ctx.beginPath();
    ctx.roundRect(VIEW.width / 2 - 108, 10, 216, 50, 9);
    ctx.fill();
    text(formatTime(race.time), VIEW.width / 2, 34, 22, COLORS.hud, 'center');
    text(`BEST ${formatTime(player.bestLap)}`, VIEW.width / 2, 53, 13, COLORS.hudDim, 'center');
    // Speed, bottom right — compact.
    ctx.fillStyle = 'rgba(10,12,14,0.55)';
    ctx.beginPath();
    ctx.roundRect(VIEW.width - 176, VIEW.height - 76, 164, 64, 9);
    ctx.fill();
    text(`${kmh}`, VIEW.width - 84, VIEW.height - 30, 38, COLORS.hud, 'center');
    text('km/h', VIEW.width - 26, VIEW.height - 30, 14, COLORS.hudDim, 'center');
    if (player.boostLeft > 0) {
      text('BOOST!', VIEW.width - 84, VIEW.height - 84, 18, '#ffd23e', 'center');
    }
    // Nitro meter: fills as the player drifts, Shift spends it.
    const nx = VIEW.width - 176;
    const ny = VIEW.height - 100;
    ctx.fillStyle = 'rgba(10,12,14,0.55)';
    ctx.beginPath();
    ctx.roundRect(nx, ny, 164, 16, 6);
    ctx.fill();
    const frac = Math.max(0, Math.min(1, (player.nitro || 0) / 100));
    if (frac > 0) {
      ctx.fillStyle = player.nitroOn ? '#7cc7ff' : '#ffb020';
      ctx.beginPath();
      ctx.roundRect(nx + 3, ny + 3, 158 * frac, 10, 4);
      ctx.fill();
    }
    text('NITRO', nx + 82, ny - 5, 11, frac >= 1 ? '#ffd23e' : COLORS.hudDim, 'center');
    if (player.offTrack && race.screen === SCREEN_RACE) {
      text('OFF TRACK — SLOWING', VIEW.width / 2, VIEW.height - 96, 20, '#ffb020', 'center');
    }
    drawMinimap(race);
  }

  function panel(title, lines, footnote) {
    ctx.fillStyle = 'rgba(8,10,12,0.66)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    const w = 640;
    const h = 150 + lines.length * 34;
    const x = (VIEW.width - w) / 2;
    const y = (VIEW.height - h) / 2;
    ctx.fillStyle = 'rgba(18,18,24,0.92)';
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

  function drawSunsetGrade(race, dusk) {
    // Warm wash from the low sun in the top-right, deepening as the
    // race runs into dusk; a cool shade pools in the opposite corner.
    const warm = ctx.createLinearGradient(VIEW.width, 0, VIEW.width * 0.25, VIEW.height);
    warm.addColorStop(0, `rgba(255,150,60,${0.16 + dusk * 0.13})`);
    warm.addColorStop(0.55, 'rgba(255,140,60,0)');
    warm.addColorStop(1, `rgba(30,24,64,${0.10 + dusk * 0.10})`);
    ctx.fillStyle = warm;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    // Vignette to hold the frame edges down.
    const vig = ctx.createRadialGradient(VIEW.width / 2, VIEW.height / 2, VIEW.height * 0.45, VIEW.width / 2, VIEW.height / 2, VIEW.width * 0.72);
    vig.addColorStop(0, 'rgba(20,10,30,0)');
    vig.addColorStop(1, `rgba(20,10,30,${0.16 + dusk * 0.12})`);
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    if (race.screen === SCREEN_TITLE) {
      // The sun itself, low over the ridge behind the title.
      drawGlow(VIEW.width - 190, 96, 430, 0.55);
      ctx.fillStyle = '#ffcf7d';
      ctx.beginPath();
      ctx.arc(VIEW.width - 190, 96, 34, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffe9bb';
      ctx.beginPath();
      ctx.arc(VIEW.width - 190, 96, 26, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPassFlash(race) {
    // A gold edge-flash the moment the player gains a place, so an
    // overtake reads even without sound.
    if (!race.passFlash || race.passFlash <= 0) return;
    const a = Math.min(1, race.passFlash) * 0.4;
    for (const side of [0, 1]) {
      const g = ctx.createLinearGradient(side === 0 ? 0 : VIEW.width, 0, side === 0 ? 90 : VIEW.width - 90, 0);
      g.addColorStop(0, `rgba(255,190,60,${a})`);
      g.addColorStop(1, 'rgba(255,190,60,0)');
      ctx.fillStyle = g;
      ctx.fillRect(side === 0 ? 0 : VIEW.width - 90, 0, 90, VIEW.height);
    }
    text('OVERTAKE!', VIEW.width / 2, 96, 26, `rgba(255,210,62,${Math.min(1, race.passFlash)})`, 'center');
  }

  function drawTitle(race) {
    ctx.fillStyle = 'rgba(10,8,14,0.38)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    text('EMBER RIDGE RUSH', VIEW.width / 2, 150, 64, '#ffd23e', 'center');
    text('A sunset sprint around the ridge — 3 laps, 4 cars, 2 boost pads', VIEW.width / 2, 196, 22, COLORS.hud, 'center', '400');
    text('Arrows / WASD — drive      Space — handbrake drift      Shift — nitro', VIEW.width / 2, 268, 20, COLORS.hud, 'center', '400');
    text('Drift to charge the nitro. The light fades as you race.', VIEW.width / 2, 300, 20, COLORS.hud, 'center', '400');
    text('P — pause      R — restart      M — mute', VIEW.width / 2, 332, 20, COLORS.hud, 'center', '400');
    text('Beat Vex, Juno and Pip to the line. Boost pads are gold.', VIEW.width / 2, 364, 20, COLORS.hudDim, 'center', '400');
    const blink = Math.floor(race.titlePan * 2) % 2 === 0;
    if (blink) text('PRESS ENTER TO RACE', VIEW.width / 2, 452, 30, COLORS.hud, 'center');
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
    const dusk = race.dusk || 0;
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
    drawTrack(race.track, dusk);
    drawParticles(race);
    // Rivals first so the player draws on top in a pack.
    const order = [...race.cars].sort((a, b) => (a === player ? 1 : b === player ? -1 : 0));
    for (const car of order) drawCar(car, car === player);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    drawSunsetGrade(race, dusk);
    if (race.screen !== SCREEN_TITLE) drawHud(race);
    drawPassFlash(race);
    if (race.screen === SCREEN_TITLE) drawTitle(race);
    else if (race.screen === SCREEN_COUNTDOWN) drawCountdown(race);
    else if (race.screen === SCREEN_PAUSED) {
      panel('PAUSED', ['Take a breath. The ridge waits.'], 'P to resume — R to restart');
    } else if (race.screen === SCREEN_RESULTS && race.results) drawResults(race);
  }

  return { render };
}
