import { hash01 } from './renderFrame';

// Mode « Bunch », pensé pour les batteries : une roche qui tourne lentement sur elle-même, dessinée par ses courbes
// de niveau. Les courbes centrales (le sommet) vibrent sur les sons graves, les courbes externes (vers la base) sur
// les aigus. La roche est une surface 3D fermée : les faces cachées masquent les lignes qui passent derrière.
// Comme les autres rendus, c'est une fonction pure du temps `t` (rotation comprise).

const SEG = 96;   // points par courbe
const UNDER = 5;  // courbes du dessous, qui ferment le volume (elles ne réagissent pas aux notes)

const hexToRgb = (hex) => {
  const v = parseInt(hex.replace('#', ''), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
};
const rgb = (c) => `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;
const rgba = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${Math.max(0, Math.min(1, a)).toFixed(3)})`;
const blend = (a, b, f) => a.map((v, i) => v + (b[i] - v) * f);

// Chaque son (hauteur MIDI) du morceau, du plus grave au plus aigu, reçoit sa place entre le centre (0) et le bord (1).
// Les places sont réparties par rang : avec trois sons (grosse caisse, caisse claire, charleston), chacun a sa zone.
export function bunchSounds(groups, notes) {
  const set = new Set();
  for (const n of notes) if (groups[n.g].visible) set.add(n.pitch);
  const pitches = [...set].sort((a, b) => a - b);
  return new Map(pitches.map((p, i) => [p, pitches.length > 1 ? i / (pitches.length - 1) : 0]));
}

// La roche au repos : points [x, y, z] (z vers le haut), en unités du rayon. Rangée 0 = sommet, rangée `rings` =
// base, puis le dessous jusqu'à la pointe basse.
function rock(rings, rough, relief, under, seed) {
  const rnd = (i) => hash01(i + 1, seed * 53 + 11);
  const harmonics = [[2, 0.17], [3, 0.12], [5, 0.07], [8, 0.035]];
  const radius = (a, s, o) => {
    let k = 1;
    harmonics.forEach(([h, amp], i) => { k += rough * amp * Math.sin(h * a + rnd(o + i) * 7 + (rnd(o + 10 + i) - 0.5) * 4.5 * s); });
    return s * k;
  };
  // Un second sommet, décentré : la roche n'est pas un cône.
  const ba = rnd(40) * Math.PI * 2, br = 0.3 + 0.2 * rnd(41);
  const height = (a, s, x, y) => {
    const bump = Math.exp(-((x - br * Math.cos(ba)) ** 2 + (y - br * Math.sin(ba)) ** 2) / 0.07);
    const ridges = 0.24 * Math.sin(3 * a + rnd(42) * 7 + 2 * s) + 0.13 * Math.sin(6 * a + rnd(43) * 7 + 7 * s) + 0.07 * Math.sin(11 * a + rnd(44) * 7);
    return relief * (1 - Math.pow(s, 1.5) + rough * (ridges * s * (1 - s) * 1.8 + 0.28 * bump * (1 - s)));
  };
  const rows = [];
  for (let i = 0; i <= rings; i++) {
    const s = i / rings;
    const row = [];
    for (let j = 0; j < SEG; j++) {
      const a = (j / SEG) * Math.PI * 2;
      const r = radius(a, s, 0);
      const x = r * Math.cos(a), y = r * Math.sin(a);
      row.push([x, y, i === 0 ? relief * (1 + rough * 0.05) : height(a, s, x, y)]);
    }
    rows.push(row);
  }
  const rim = rows[rings];
  for (let k = 1; k <= UNDER; k++) {
    const s = 1 - k / UNDER;
    rows.push(rim.map(([x, y, z], j) => {
      const a = (j / SEG) * Math.PI * 2;
      const wobble = 1 + rough * 0.14 * Math.sin(4 * a + rnd(50 + k) * 7) * (1 - s);
      return [x * s * wobble, y * s * wobble, z * s - under * relief * (1 - s * s) * (1 + rough * 0.12 * Math.sin(3 * a + rnd(60) * 7) * s)];
    }));
  }
  return rows;
}

// Lignes cachées : plutôt que de peindre des milliers de petites faces à chaque image, on note en mémoire, à basse
// résolution, la profondeur de la surface visible ; chaque courbe est ensuite tracée d'un seul trait, en sautant les
// morceaux qui passent derrière.
const CELL = 3; // pixels du canvas par case

function depthMap(cache, W, H, faces) {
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
  for (const f of faces) if (f.facing) { triangle(f.a, f.b, f.c); triangle(f.a, f.c, f.d); }
  // Un point (posé sur la surface) est visible s'il n'est derrière aucune des cases voisines.
  return (x, y, depth) => {
    const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL);
    let behind = 1e9;
    for (let j = cy - 1; j <= cy + 1; j++) {
      for (let i = cx - 1; i <= cx + 1; i++) {
        const v = i >= 0 && j >= 0 && i < gw && j < gh ? buf[j * gw + i] : -1e9;
        if (v < behind) behind = v;
      }
    }
    return depth >= behind - 0.025;
  };
}

export function renderBunch(ctx, W, H, state, cache) {
  const {
    groups, notes, t,
    style = 'line', rings = 18, rough = 0.65, relief = 0.8, under = 0.45, seed = 1, size = 1, tilt = 52, spin = 8,
    line = 1, band = 0.07, vibration = 1, decay = 0.5, gain = 1.2, trackColors = false, color = '#ffd39a',
  } = state;

  const geoKey = [rings, rough, relief, under, seed].join('|');
  if (cache.geoKey !== geoKey) { cache.rows = rock(rings, rough, relief, under, seed); cache.geoKey = geoKey; }
  const rows = cache.rows;
  const soundKey = [notes.length, groups.map((g) => (g.visible ? 1 : 0)).join('')].join('|');
  if (cache.soundKey !== soundKey || cache.notes !== notes) {
    cache.sounds = bunchSounds(groups, notes);
    cache.soundKey = soundKey; cache.notes = notes;
  }

  // --- Excitation de chaque courbe à l'instant t ---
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
  const R = 0.4 * Math.min(W, H) * size;
  const yaw = (t * spin * Math.PI) / 180;
  const el = (tilt * Math.PI) / 180;
  const cy0 = Math.cos(yaw), sy0 = Math.sin(yaw), ce = Math.cos(el), se = Math.sin(el);
  const zMid = (relief * (1 - under)) / 2;
  const F = 4.2;
  const amp = 0.036 * vibration;
  const pts = rows.map((row, i) => {
    const e = i <= rings ? level[i] : 0;
    const waves = 7 + Math.round((i / rings) * 13);
    const phase = e ? Math.sin(Math.PI * 2 * 8 * age[i]) : 0, pump = e ? Math.cos(Math.PI * 2 * 6 * age[i]) : 0;
    return row.map(([x, y, z], j) => {
      if (e) { // la courbe vibre : une onde stationnaire le long du contour, et une légère pulsation
        const w = Math.sin((j / SEG) * Math.PI * 2 * waves + i) * phase;
        const k = 1 + (e * amp * (w + 0.5 * pump)) / Math.max(0.15, i / rings);
        x *= k; y *= k; z += e * amp * (w + 0.6 * pump) * 1.3;
      }
      const X = x * cy0 - y * sy0, Y = x * sy0 + y * cy0, Z = z - zMid;
      const depth = Z * se - Y * ce;
      const p = (F / (F - depth)) * R;
      return { x: W / 2 + X * p, y: H / 2 - (Z * ce + Y * se) * p, depth, X, Y, Z };
    });
  });

  // --- Faces visibles, de la plus lointaine à la plus proche ---
  const faces = [];
  const light = [-0.45, -0.35, 0.82];
  for (let i = 0; i < rows.length - 1; i++) {
    const top = i < rings;
    for (let j = 0; j < SEG; j++) {
      const k = (j + 1) % SEG;
      const a = pts[i][j], b = pts[i][k], c = pts[i + 1][k], d = pts[i + 1][j];
      const ux = c.X - a.X, uy = c.Y - a.Y, uz = c.Z - a.Z, vx = d.X - b.X, vy = d.Y - b.Y, vz = d.Z - b.Z;
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      if (top ? nz < 0 : nz > 0) { nx = -nx; ny = -ny; nz = -nz; } // normale vers l'extérieur
      const facing = -ny * ce + nz * se > 0;
      const len = Math.hypot(nx, ny, nz) || 1;
      faces.push({
        i, a, b, c, d, facing, depth: a.depth + b.depth + c.depth + d.depth,
        lambert: Math.max(0, (nx * light[0] + ny * light[1] + nz * light[2]) / len),
      });
    }
  }
  const unit = Math.min(W, H) / 1080;
  const lw = Math.max(1, 1.4 * unit * line);
  // Couleur et épaisseur d'une courbe : gris au repos, couleur de la lueur quand elle vibre.
  const looks = rows.map((_, i) => {
    const rest = i <= rings ? 190 - 60 * (i / rings) : 78;
    const e = i <= rings ? level[i] : 0;
    const B = e ? 1 - Math.exp(-gain * e * 2.2) : 0;
    return { B, color: e ? rgb(blend([rest, rest, rest], blend(tint[i], [255, 255, 255], 0.25), B)) : rgb([rest, rest, rest]), width: lw * (1 + 1.6 * B) };
  });

  ctx.save();
  ctx.globalAlpha = 1; ctx.shadowBlur = 0;
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';

  if (style === 'volume') {
    faces.sort((p, q) => p.depth - q.depth);
    ctx.lineWidth = 1;
    for (const f of faces) {
      if (!f.facing) continue;
      const v = 9 + 50 * f.lambert * f.lambert;
      ctx.fillStyle = ctx.strokeStyle = rgb([v, v, v * 1.08]);
      ctx.beginPath();
      ctx.moveTo(f.a.x, f.a.y); ctx.lineTo(f.b.x, f.b.y); ctx.lineTo(f.c.x, f.c.y); ctx.lineTo(f.d.x, f.d.y);
      ctx.closePath(); ctx.fill(); ctx.stroke(); // le contour évite les liserés entre faces
    }
  }

  // --- Les courbes : pour chacune, ce qui est devant et, en filaire, ce qui est derrière ---
  const visible = depthMap(cache, W, H, faces);
  const curves = [];
  for (let i = 1; i < rows.length - 1; i++) {
    const front = new Path2D(), back = new Path2D();
    let penFront = false, penBack = false;
    for (let j = 0; j < SEG; j++) {
      const p = pts[i][j], q = pts[i][(j + 1) % SEG];
      const seen = visible((p.x + q.x) / 2, (p.y + q.y) / 2, (p.depth + q.depth) / 2);
      const path = seen ? front : back;
      if (seen ? !penFront : !penBack) path.moveTo(p.x, p.y);
      path.lineTo(q.x, q.y);
      penFront = seen; penBack = !seen;
    }
    curves.push({ i, front, back });
  }
  if (style === 'wire') { // les méridiens, du sommet à la pointe basse, en transparence derrière
    const front = new Path2D(), back = new Path2D();
    for (let j = 0; j < SEG; j += 4) {
      for (let i = 0; i < rows.length - 1; i++) {
        const p = pts[i][j], q = pts[i + 1][j];
        const path = visible((p.x + q.x) / 2, (p.y + q.y) / 2, (p.depth + q.depth) / 2) ? front : back;
        path.moveTo(p.x, p.y); path.lineTo(q.x, q.y);
      }
    }
    ctx.strokeStyle = rgb([150, 150, 150]); ctx.lineWidth = Math.max(1, lw * 0.7);
    ctx.globalAlpha = 0.22; ctx.stroke(back);
    ctx.globalAlpha = 0.45; ctx.stroke(front);
    ctx.globalAlpha = 1;
  }
  for (const c of curves) {
    ctx.strokeStyle = looks[c.i].color; ctx.lineWidth = looks[c.i].width;
    if (style === 'wire') { ctx.globalAlpha = 0.45; ctx.stroke(c.back); ctx.globalAlpha = 1; }
    ctx.stroke(c.front);
  }

  // --- Halo des courbes qui vibrent, dessiné en petit puis agrandi : doux et rapide ---
  const lit = curves.filter((c) => c.i <= rings && looks[c.i].B);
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
      const B = looks[c.i].B;
      for (const [w, a] of [[16, 0.09], [7, 0.2]]) {
        g.strokeStyle = rgba(tint[c.i], a * B); g.lineWidth = lw * w; g.stroke(c.front);
      }
    }
    ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(glow, 0, 0, W, H);
  }
  ctx.restore();
}
