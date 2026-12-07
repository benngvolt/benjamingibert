// Mode « Mountain », pensé pour les batteries : une montagne qui tourne lentement sur elle-même, avec son envers (une
// seconde montagne qui pend dessous), dessinée par ses courbes de niveau et sa silhouette. Les courbes d'altitude du
// sommet vibrent sur les sons graves, celles qui descendent vers la base sur les aigus. Les versants cachés masquent
// les lignes qui passent derrière. Comme les autres rendus, c'est une fonction pure du temps `t` (rotation comprise).
// (Identifiant du modèle : « bunch », son ancien nom, gardé pour les visuels déjà enregistrés.)

import { paintBase } from './backdrop';

const SEG = 144;   // directions autour du sommet
const TOP = 40;    // anneaux du maillage, du sommet au bord
const BOTTOM = 28; // du bord à la pointe du dessous

const hexToRgb = (hex) => {
  const v = parseInt(hex.replace('#', ''), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
};
const rgb = (c) => `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;
const rgba = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${Math.max(0, Math.min(1, a)).toFixed(3)})`;
const blend = (a, b, f) => a.map((v, i) => v + (b[i] - v) * f);

// Chaque son (hauteur MIDI) du morceau, du plus grave au plus aigu, reçoit sa place entre le sommet (0) et la base (1).
// Les places sont réparties par rang : avec trois sons (grosse caisse, caisse claire, charleston), chacun a sa zone.
export function mountainSounds(groups, notes) {
  const set = new Set();
  for (const n of notes) if (groups[n.g].visible) set.add(n.pitch);
  const pitches = [...set].sort((a, b) => a - b);
  return new Map(pitches.map((p, i) => [p, pitches.length > 1 ? i / (pitches.length - 1) : 0]));
}

/* ---------- Le relief ---------- */

const lattice = (x, y, seed) => {
  const h = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453;
  return h - Math.floor(h);
};
function noise(x, y, seed) {
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const fx = x - x0, fy = y - y0;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = lattice(x0, y0, seed), b = lattice(x0 + 1, y0, seed), c = lattice(x0, y0 + 1, seed), d = lattice(x0 + 1, y0 + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
// Bruit « à crêtes » : des arêtes vives plutôt que des bosses molles. Résultat entre 0 et 1.
function ridged(x, y, seed) {
  let sum = 0, amp = 0.5, total = 0;
  for (let o = 0; o < 3; o++) {
    const n = 1 - Math.abs(2 * noise(x, y, seed + o * 19) - 1);
    sum += amp * n * n;
    total += amp;
    amp *= 0.46;
    [x, y] = [1.7 * x - 1.15 * y + 3.1, 1.15 * x + 1.7 * y + 1.7]; // plus fin, et tourné
  }
  return sum / total;
}

const turn = (a) => Math.atan2(Math.sin(a), Math.cos(a)); // écart d'angle ramené entre -π et π

// La montagne au repos : un maillage polaire de points [x, y, z] (z vers le haut, en unités du rayon).
// Rangée 0 = sommet, rangée TOP = bord, rangée TOP + BOTTOM = pointe du dessous.
function terrain(rough, relief, under, seed) {
  const rnd = (i) => lattice(i, 7, seed * 53 + 11);

  // Les grandes arêtes qui descendent du sommet, chacune un peu sinueuse.
  const crests = Array.from({ length: 5 }, (_, j) => ({
    angle: (j / 5) * Math.PI * 2 + (rnd(j) - 0.5) * 0.8,
    weight: 0.55 + 0.45 * rnd(10 + j),
    width: 0.38 + 0.3 * rnd(20 + j),
    phase: rnd(30 + j) * 7,
  }));
  const spur = (a, s) => crests.reduce((best, c) => {
    const off = Math.abs(turn(a - c.angle - 0.32 * s * Math.sin(5 * s + c.phase)));
    return Math.max(best, c.weight * Math.pow(Math.max(0, 1 - off / c.width), 1.3));
  }, 0);

  // Sommets secondaires (dessus) et pics renversés (dessous).
  const summits = (count, base, minDist, maxDist, minH, maxH) => Array.from({ length: count }, (_, j) => {
    const a = (j / count) * Math.PI * 2 + rnd(base + j) * 1.6;
    const d = minDist + (maxDist - minDist) * rnd(base + 10 + j);
    return { x: d * Math.cos(a), y: d * Math.sin(a), h: minH + (maxH - minH) * rnd(base + 20 + j), r: 0.2 + 0.14 * rnd(base + 30 + j) };
  });
  const above = summits(3, 100, 0.4, 0.66, 0.2, 0.38);
  const below = summits(4, 200, 0.16, 0.62, 0.3, 0.7);
  const peaks = (list, x, y) => list.reduce((sum, p) => sum + p.h * Math.pow(Math.max(0, 1 - Math.hypot(x - p.x, y - p.y) / p.r), 1.2), 0);

  const outline = (a) => 1 + rough * (
    0.13 * Math.sin(2 * a + rnd(40) * 7) + 0.08 * Math.sin(3 * a + rnd(41) * 7) + 0.05 * Math.sin(7 * a + rnd(42) * 7)
    + 0.16 * (spur(a, 1) - 0.35)
  );
  const rim = (a) => rough * 0.2 * (ridged(2.1 * Math.cos(a) + 9, 2.1 * Math.sin(a) + 9, seed + 5) - 0.5);

  const point = (a, s, z) => {
    const r = s * outline(a);
    return [r * Math.cos(a), r * Math.sin(a), z];
  };

  const rows = [];
  for (let i = 0; i <= TOP; i++) {
    const s = i / TOP;
    rows.push(Array.from({ length: SEG }, (_, j) => {
      const a = (j / SEG) * Math.PI * 2;
      const u = s * Math.cos(a), v = s * Math.sin(a);
      const flank = Math.pow(1 - s, 1.55); // versants concaves : une pointe, pas un dôme
      const accidents = 0.5 * spur(a, s) * Math.sqrt(s) * (1 - s)
        + peaks(above, u, v)
        + 0.52 * (ridged(2.8 * u + 4, 2.8 * v + 4, seed) - 0.42) * Math.min(1, 0.2 + 2.4 * s)
        + 0.16 * Math.max(0, 1 - s / 0.16);
      return point(a, s, relief * (flank + rough * accidents * (1 - Math.pow(s, 4)) + rim(a) * Math.pow(s, 3)));
    }));
  }
  for (let k = 1; k <= BOTTOM; k++) {
    const s = 1 - k / BOTTOM;
    rows.push(Array.from({ length: SEG }, (_, j) => {
      const a = (j / SEG) * Math.PI * 2;
      const u = s * Math.cos(a), v = s * Math.sin(a);
      const hull = 0.72 * Math.pow(1 - Math.pow(s, 1.6), 1.1);
      const accidents = peaks(below, u, v)
        + 0.62 * (ridged(3 * u + 21, 3 * v + 21, seed + 2) - 0.42)
        + 0.3 * spur(a + 0.6, s) * Math.sqrt(s) * (1 - s);
      const depth = under * (hull + rough * accidents * (1 - Math.pow(s, 4)));
      return point(a, s, relief * (rim(a) * Math.pow(s, 3) - depth));
    }));
  }
  return rows;
}

// Les courbes de niveau : on coupe chaque triangle du maillage par des plans horizontaux. Un segment est gardé avec,
// pour chaque bout, sa position puis son angle et sa distance à l'axe (qui servent à le faire vibrer).
function slice(rows, from, to, levels) {
  const out = levels.map(() => []);
  const end = (p, q, z) => {
    const f = (z - p[2]) / (q[2] - p[2]);
    const x = p[0] + (q[0] - p[0]) * f, y = p[1] + (q[1] - p[1]) * f;
    return [x, y, z, Math.atan2(y, x), Math.hypot(x, y)];
  };
  const cut = (a, b, c) => {
    const lo = Math.min(a[2], b[2], c[2]), hi = Math.max(a[2], b[2], c[2]);
    levels.forEach((z, l) => {
      if (z < lo || z >= hi) return;
      const ends = [];
      for (const [p, q] of [[a, b], [b, c], [c, a]]) if ((p[2] > z) !== (q[2] > z)) ends.push(end(p, q, z));
      if (ends.length === 2) out[l].push(...ends[0], ...ends[1]);
    });
  };
  for (let i = from; i < to; i++) {
    for (let j = 0; j < SEG; j++) {
      const k = (j + 1) % SEG;
      cut(rows[i][j], rows[i][k], rows[i + 1][k]);
      cut(rows[i][j], rows[i + 1][k], rows[i + 1][j]);
    }
  }
  return out.map((segments) => Float32Array.from(segments));
}

function build(rings, rough, relief, under, seed) {
  const rows = terrain(rough, relief, under, seed);
  let high = -Infinity, low = Infinity;
  for (const row of rows) for (const p of row) { high = Math.max(high, p[2]); low = Math.min(low, p[2]); }
  // Dessus : de la courbe 1 (sous la pointe) à la courbe `rings` (au pied), resserrées vers le bas des versants.
  const up = Array.from({ length: rings }, (_, i) => high * Math.pow(1 - (i + 1) / (rings + 0.35), 1.4));
  const count = under > 0 ? Math.round(rings * 0.65) : 0;
  const down = Array.from({ length: count }, (_, i) => (low * (i + 0.6)) / (count + 0.4));
  return { rows, high, low, up: slice(rows, 0, TOP, up), down: slice(rows, TOP, TOP + BOTTOM, down) };
}

/* ---------- Lignes cachées ---------- */

// On note en mémoire, à basse résolution, la profondeur de la surface visible ; chaque trait n'est ensuite tracé que
// là où rien ne passe devant lui.
const CELL = 3; // pixels du canvas par case

function depthMap(cache, W, H) {
  const gw = Math.ceil(W / CELL), gh = Math.ceil(H / CELL);
  if (!cache.zbuf || cache.zbuf.length !== gw * gh) cache.zbuf = new Float32Array(gw * gh);
  const buf = cache.zbuf.fill(-1e9);
  const triangle = (p, q, r) => {
    const x0 = p.x / CELL, y0 = p.y / CELL, x1 = q.x / CELL, y1 = q.y / CELL, x2 = r.x / CELL, y2 = r.y / CELL;
    const area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
    if (!area) return;
    const minX = Math.max(0, Math.floor(Math.min(x0, x1, x2))), maxX = Math.min(gw - 1, Math.ceil(Math.max(x0, x1, x2)));
    const minY = Math.max(0, Math.floor(Math.min(y0, y1, y2))), maxY = Math.min(gh - 1, Math.ceil(Math.max(y0, y1, y2)));
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const px = x + 0.5, py = y + 0.5;
        const w0 = ((x1 - px) * (y2 - py) - (x2 - px) * (y1 - py)) / area;
        const w1 = ((x2 - px) * (y0 - py) - (x0 - px) * (y2 - py)) / area;
        const w2 = 1 - w0 - w1;
        if (w0 < -0.01 || w1 < -0.01 || w2 < -0.01) continue;
        const z = w0 * p.depth + w1 * q.depth + w2 * r.depth;
        if (z > buf[y * gw + x]) buf[y * gw + x] = z;
      }
    }
  };
  // Un point (posé sur la surface) est visible s'il n'est derrière aucune des cases voisines.
  const visible = (x, y, depth) => {
    const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL);
    let behind = 1e9;
    for (let j = cy - 1; j <= cy + 1; j++) {
      for (let i = cx - 1; i <= cx + 1; i++) {
        const v = i >= 0 && j >= 0 && i < gw && j < gh ? buf[j * gw + i] : -1e9;
        if (v < behind) behind = v;
      }
    }
    return depth >= behind - 0.03;
  };
  return { triangle, visible };
}

/* ---------- Le rendu ---------- */

export function renderMountain(ctx, W, H, state, cache) {
  const {
    groups, notes, t,
    style = 'line', rings = 22, rough = 0.85, relief = 1, under = 0.7, seed = 1, size = 1, tilt = 11, spin = 8,
    line = 1, band = 0.07, vibration = 1, decay = 0.5, gain = 1.2, trackColors = false, color = '#ffd39a',
  } = state;
  const wire = style === 'wire';

  const geoKey = [rings, rough, relief, under, seed].join('|');
  if (cache.geoKey !== geoKey) { cache.geo = build(rings, rough, relief, under, seed); cache.geoKey = geoKey; }
  const { rows, high, low, up, down } = cache.geo;
  const soundKey = [notes.length, groups.map((g) => (g.visible ? 1 : 0)).join('')].join('|');
  if (cache.soundKey !== soundKey || cache.notes !== notes) {
    cache.sounds = mountainSounds(groups, notes);
    cache.soundKey = soundKey; cache.notes = notes;
  }

  // --- Excitation de chaque courbe à l'instant t (1 = près du sommet, `rings` = au pied) ---
  const level = new Float32Array(rings + 1), age = new Float32Array(rings + 1);
  const tint = new Array(rings + 1);
  const sigma = Math.max(0.55, band * rings);
  const base = hexToRgb(color);
  for (const n of notes) {
    if (n.time > t) break;
    const g = groups[n.g]; if (!g.visible) continue;
    const since = t - n.time;
    if (since > decay * 5) continue;
    const env = (0.5 + 0.5 * n.vel / 127) * Math.min(1, since / 0.012) * Math.exp(-since / decay);
    if (env < 0.012) continue;
    const target = 1 + cache.sounds.get(n.pitch) * (rings - 1);
    for (let i = 1; i <= rings; i++) {
      const e = env * Math.exp(-(((i - target) / sigma) ** 2));
      if (e > level[i] && e > 0.012) { level[i] = e; age[i] = since; tint[i] = trackColors ? hexToRgb(g.color) : base; }
    }
  }

  // --- Rotation, inclinaison, légère perspective ---
  const R = 0.37 * Math.min(W, H) * size;
  const yaw = (t * spin * Math.PI) / 180;
  const el = (tilt * Math.PI) / 180;
  const cy0 = Math.cos(yaw), sy0 = Math.sin(yaw), ce = Math.cos(el), se = Math.sin(el);
  const zMid = (high + low) / 2;
  const F = 5;
  const project = (x, y, z) => {
    const X = x * cy0 - y * sy0, Y = x * sy0 + y * cy0, Z = z - zMid;
    const depth = Z * se - Y * ce;
    const p = (F / (F - depth)) * R;
    return { x: W / 2 + X * p, y: H / 2 - (Z * ce + Y * se) * p, depth, X, Y, Z };
  };
  const pts = rows.map((row) => row.map(([x, y, z]) => project(x, y, z)));

  // --- Versants tournés vers nous : ils portent la silhouette et masquent ce qui est derrière ---
  const bands = rows.length - 1;
  if (!cache.facing) cache.facing = new Uint8Array(bands * SEG);
  const facing = cache.facing;
  const map = depthMap(cache, W, H);
  for (let i = 0; i < bands; i++) {
    for (let j = 0; j < SEG; j++) {
      const k = (j + 1) % SEG;
      const a = pts[i][j], b = pts[i][k], c = pts[i + 1][k], d = pts[i + 1][j];
      const ux = c.X - a.X, uy = c.Y - a.Y, uz = c.Z - a.Z, vx = d.X - b.X, vy = d.Y - b.Y, vz = d.Z - b.Z;
      let ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      if (i < TOP ? nz < 0 : nz > 0) { ny = -ny; nz = -nz; } // normale vers l'extérieur
      facing[i * SEG + j] = -ny * ce + nz * se > 0 ? 1 : 0;
      if (facing[i * SEG + j]) { map.triangle(a, b, c); map.triangle(a, c, d); }
    }
  }

  // Ajoute un segment au tracé « devant » ou « derrière ».
  const add = (front, back, p, q, from = p, to = q) => {
    const path = map.visible((p.x + q.x) / 2, (p.y + q.y) / 2, (p.depth + q.depth) / 2) ? front : back;
    path.moveTo(from.x, from.y); path.lineTo(to.x, to.y);
  };

  // --- Courbes de niveau ---
  const amp = 0.036 * vibration;
  const curve = (segments, i) => {
    const front = new Path2D(), back = new Path2D();
    const e = i ? level[i] : 0;
    const waves = 7 + Math.round((i / rings) * 13);
    const phase = e ? Math.sin(Math.PI * 2 * 8 * age[i]) : 0, pump = e ? Math.cos(Math.PI * 2 * 6 * age[i]) : 0;
    const shaken = (o) => { // la courbe vibre : une onde stationnaire le long du contour, et une légère pulsation
      const w = Math.sin(segments[o + 3] * waves + i) * phase;
      const k = 1 + (e * amp * (w + 0.5 * pump)) / Math.max(0.15, segments[o + 4]);
      return project(segments[o] * k, segments[o + 1] * k, segments[o + 2] + e * amp * (w + 0.6 * pump) * 1.3);
    };
    for (let o = 0; o < segments.length; o += 10) {
      const p = project(segments[o], segments[o + 1], segments[o + 2]);
      const q = project(segments[o + 5], segments[o + 6], segments[o + 7]);
      if (e) add(front, back, p, q, shaken(o), shaken(o + 5)); // visibilité jugée sur la position au repos
      else add(front, back, p, q);
    }
    return { front, back };
  };

  const unit = Math.min(W, H) / 1080;
  const lw = Math.max(1, 1.3 * unit * line);
  const gray = (v) => rgb([v, v, v]);
  const curves = [
    ...down.map((segments) => ({ ...curve(segments, 0), color: gray(105), width: lw * 0.85 })),
    ...up.map((segments, l) => {
      const i = l + 1, e = level[i];
      const rest = 185 - 55 * (i / rings);
      const B = e ? 1 - Math.exp(-gain * e * 2.2) : 0;
      return {
        ...curve(segments, i), B, i,
        color: B ? rgb(blend([rest, rest, rest], blend(tint[i], [255, 255, 255], 0.25), B)) : gray(rest),
        width: lw * (1 + 1.6 * B),
      };
    }),
  ];

  // --- Silhouette : les arêtes entre un versant visible et un versant caché ---
  const ridge = new Path2D(), hidden = new Path2D();
  for (let i = 0; i < bands; i++) {
    for (let j = 0; j < SEG; j++) {
      const here = facing[i * SEG + j];
      if (i && facing[(i - 1) * SEG + j] !== here) add(ridge, hidden, pts[i][j], pts[i][(j + 1) % SEG]);
      if (facing[i * SEG + ((j + SEG - 1) % SEG)] !== here) add(ridge, hidden, pts[i][j], pts[i + 1][j]);
    }
  }

  ctx.save();
  ctx.globalAlpha = 1; ctx.shadowBlur = 0;
  ctx.globalCompositeOperation = 'source-over';
  paintBase(ctx, W, H, state);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';

  if (wire) { // les méridiens, du sommet à la pointe basse, en transparence derrière
    const front = new Path2D(), back = new Path2D();
    for (let j = 0; j < SEG; j += 6) {
      for (let i = 0; i < bands; i++) add(front, back, pts[i][j], pts[i + 1][j]);
    }
    ctx.strokeStyle = gray(150); ctx.lineWidth = Math.max(1, lw * 0.7);
    ctx.globalAlpha = 0.2; ctx.stroke(back);
    ctx.globalAlpha = 0.42; ctx.stroke(front);
    ctx.globalAlpha = 1;
  }
  for (const c of curves) {
    ctx.strokeStyle = c.color; ctx.lineWidth = c.width;
    if (wire) { ctx.globalAlpha = 0.4; ctx.stroke(c.back); ctx.globalAlpha = 1; }
    ctx.stroke(c.front);
  }
  ctx.strokeStyle = gray(205); ctx.lineWidth = lw * 1.15; ctx.stroke(ridge);

  // --- Halo des courbes qui vibrent, dessiné en petit puis agrandi : doux et rapide ---
  const lit = curves.filter((c) => c.B);
  if (lit.length) {
    const k = 0.25;
    const glow = cache.glow || (cache.glow = document.createElement('canvas'));
    if (glow.width !== Math.ceil(W * k) || glow.height !== Math.ceil(H * k)) { glow.width = Math.ceil(W * k); glow.height = Math.ceil(H * k); }
    const g = glow.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, glow.width, glow.height);
    g.setTransform(k, 0, 0, k, 0, 0);
    g.globalCompositeOperation = 'lighter';
    g.lineJoin = 'round'; g.lineCap = 'round';
    for (const c of lit) {
      for (const [w, a] of [[16, 0.09], [7, 0.2]]) {
        g.strokeStyle = rgba(tint[c.i], a * c.B); g.lineWidth = lw * w; g.stroke(c.front);
      }
    }
    ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(glow, 0, 0, W, H);
  }
  ctx.restore();
}
