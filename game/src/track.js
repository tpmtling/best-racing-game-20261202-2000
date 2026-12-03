// The track: a closed loop baked from control points into evenly
// spaced samples, plus everything a race needs to measure progress
// along it (nearest sample, lap gates, boost pads, scenery).

import { TRACK, BOOST } from './config.js';
import { makeRng, range } from './random.js';

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

// Bake the loop: walk the Catmull-Rom spline and keep a sample about
// every TRACK.sampleStep pixels, with tangent, cumulative length and
// a left-hand normal for each one.
export function buildTrack() {
  const pts = TRACK.controlPoints;
  const n = pts.length;
  const raw = [];
  const stepsPerSpan = 24;
  for (let i = 0; i < n; i += 1) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let k = 0; k < stepsPerSpan; k += 1) {
      raw.push(catmullRom(p0, p1, p2, p3, k / stepsPerSpan));
    }
  }
  const samples = [];
  let acc = 0;
  for (let i = 0; i < raw.length; i += 1) {
    const a = raw[i];
    const b = raw[(i + 1) % raw.length];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const seg = Math.hypot(dx, dy);
    if (acc + seg < TRACK.sampleStep && samples.length > 0) {
      acc += seg;
      continue;
    }
    acc = 0;
    samples.push({ x: a[0], y: a[1], s: 0, tx: 0, ty: 0, nx: 0, ny: 0 });
  }
  const count = samples.length;
  let length = 0;
  for (let i = 0; i < count; i += 1) {
    const a = samples[i];
    const b = samples[(i + 1) % count];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const seg = Math.hypot(dx, dy);
    a.s = length;
    length += seg;
    const inv = seg > 0 ? 1 / seg : 0;
    a.tx = dx * inv;
    a.ty = dy * inv;
    a.nx = -a.ty;
    a.ny = a.tx;
  }
  // Bounds of the whole loop, for the camera and the backdrop.
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const s of samples) {
    minX = Math.min(minX, s.x);
    minY = Math.min(minY, s.y);
    maxX = Math.max(maxX, s.x);
    maxY = Math.max(maxY, s.y);
  }
  const track = {
    samples,
    count,
    length,
    bounds: { minX, minY, maxX, maxY },
    pads: BOOST.pads.map((p) => {
      const at = sampleAt(trackLike(samples, length), p.s * length);
      return { x: at.x + at.nx * p.off, y: at.y + at.ny * p.off, angle: Math.atan2(at.ty, at.tx) };
    }),
    scenery: scatterScenery(samples, length),
    brakeBoards: findBrakeBoards(samples, length),
  };
  return track;
}

// Brake boards: where the road ahead bends hard, a real circuit
// plants striped boards on the outside of the corner so a driver
// can pick a braking point. Find the corners by heading change over
// the next stretch, then plant three boards on the approach.
function findBrakeBoards(samples, length) {
  const count = samples.length;
  const ahead = 18;
  const turnAt = (i) => {
    const a = samples[(i + count) % count];
    const b = samples[(i + ahead) % count];
    let d = Math.atan2(b.ty, b.tx) - Math.atan2(a.ty, a.tx);
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
  };
  const boards = [];
  let i = 0;
  while (i < count) {
    const t = turnAt(i);
    if (Math.abs(t) > 0.42) {
      // Walk to the peak of this corner, then plant the boards.
      let peak = i;
      let peakVal = Math.abs(t);
      let j = i;
      while (j < count && Math.abs(turnAt(j)) > 0.30) {
        if (Math.abs(turnAt(j)) > peakVal) {
          peakVal = Math.abs(turnAt(j));
          peak = j;
        }
        j += 3;
      }
      const corner = samples[peak];
      // The inside of the bend is toward the chord midpoint; the
      // boards stand on the opposite side.
      const pA = samples[(peak - 15 + count) % count];
      const pB = samples[(peak + 15) % count];
      let ix = (pA.x + pB.x) / 2 - corner.x;
      let iy = (pA.y + pB.y) / 2 - corner.y;
      const il = Math.hypot(ix, iy) || 1;
      ix /= il;
      iy /= il;
      for (const back of [190, 128, 68]) {
        const at = samples[(peak - Math.round(back / TRACK.sampleStep) + count * 2) % count];
        boards.push({
          x: at.x - ix * (TRACK.halfWidth + 15),
          y: at.y - iy * (TRACK.halfWidth + 15),
          angle: Math.atan2(at.ty, at.tx),
          flip: turnAt(peak) > 0 ? 1 : -1,
        });
      }
      i = j + 40;
    } else {
      i += 3;
    }
  }
  return boards;
}

// Small helper so pads can be placed while the track object is still
// being assembled.
function trackLike(samples, length) {
  return { samples, count: samples.length, length };
}

export function sampleAt(track, s) {
  const wrapped = ((s % track.length) + track.length) % track.length;
  let lo = 0;
  let hi = track.count - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (track.samples[mid].s <= wrapped) lo = mid;
    else hi = mid - 1;
  }
  const a = track.samples[lo];
  const b = track.samples[(lo + 1) % track.count];
  const span = (b.s - a.s + track.length) % track.length || 1;
  const f = ((wrapped - a.s + track.length) % track.length) / span;
  return {
    x: a.x + (b.x - a.x) * f,
    y: a.y + (b.y - a.y) * f,
    tx: a.tx,
    ty: a.ty,
    nx: a.nx,
    ny: a.ny,
    index: lo,
  };
}

// Nearest sample to a point, starting the search from a previous
// index so a car moving at speed never jumps to the wrong side of
// the loop. Returns { index, s, lateral, dist } where lateral is
// signed distance from the centreline (positive = left of travel).
export function nearestSample(track, x, y, hintIndex) {
  const count = track.count;
  let best = hintIndex % count;
  let bestD = Infinity;
  // Search a window around the hint; a car cannot teleport further
  // than this in one step.
  for (let k = -40; k <= 40; k += 1) {
    const i = (hintIndex + k + count * 2) % count;
    const s = track.samples[i];
    const dx = x - s.x;
    const dy = y - s.y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  // If the hint was stale (a respawn, a big jump), fall back to a
  // full scan so the answer is still right.
  if (bestD > 400 * 400) {
    for (let i = 0; i < count; i += 1) {
      const s = track.samples[i];
      const dx = x - s.x;
      const dy = y - s.y;
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
  }
  const s = track.samples[best];
  const dx = x - s.x;
  const dy = y - s.y;
  return { index: best, s: s.s, lateral: dx * s.nx + dy * s.ny, dist: Math.sqrt(bestD) };
}

// Trees and rocks scattered off the asphalt, deterministic per seed,
// kept clear of the track so nothing blocks the racing line.
function scatterScenery(samples, length) {
  const rng = makeRng(20261202);
  const items = [];
  const bounds = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  for (const s of samples) {
    bounds.minX = Math.min(bounds.minX, s.x);
    bounds.minY = Math.min(bounds.minY, s.y);
    bounds.maxX = Math.max(bounds.maxX, s.x);
    bounds.maxY = Math.max(bounds.maxY, s.y);
  }
  const margin = 140;
  for (let tries = 0; tries < 900 && items.length < 150; tries += 1) {
    const x = range(rng, bounds.minX - margin, bounds.maxX + margin);
    const y = range(rng, bounds.minY - margin, bounds.maxY + margin);
    // Keep it off the road: at least a car length clear of the edge.
    let clear = true;
    for (let i = 0; i < samples.length; i += 23) {
      const s = samples[i];
      const dx = x - s.x;
      const dy = y - s.y;
      if (dx * dx + dy * dy < (TRACK.halfWidth + 52) * (TRACK.halfWidth + 52)) {
        clear = false;
        break;
      }
    }
    if (!clear) continue;
    const r = rng();
    items.push({
      x,
      y,
      kind: r < 0.72 ? 'tree' : 'rock',
      size: r < 0.72 ? range(rng, 13, 24) : range(rng, 8, 16),
      shade: range(rng, 0.75, 1),
    });
  }
  return items;
}
