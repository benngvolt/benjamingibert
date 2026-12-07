// Mode « Gemstones » : une pierre unique par note différente, dessinée en blanc (fêlures, veines, agate, coquille…),
// sur fond noir, photo ou vidéo. Une pierre s'agite et s'éclaire quand sa note joue.
// Chaque pierre est dessinée une fois dans son propre calque transparent, puis seulement déplacée : l'animation
// reste légère. Comme les autres moteurs, le résultat ne dépend que du temps et des réglages (aperçu = export).
import { paintBase } from './backdrop';
import { constellationPitches } from './renderConstellation';

const TAU = Math.PI * 2;

// Générateur pseudo-aléatoire reproductible (mulberry32).
function random(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next.between = (lo, hi) => lo + (hi - lo) * next();
  next.pick = (list) => list[Math.floor(next() * list.length)];
  next.shuffle = (list) => {
    const out = [...list];
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(next() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  };
  return next;
}

const canvasOf = (w, h) => {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return c;
};

function trace(ctx, points, close = true) {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  if (close) ctx.closePath();
}

const dot = (ctx, x, y, r) => { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); };

// ---------- Silhouettes ----------

// Contour d'une pierre de demi-largeur `a` et demi-hauteur `b` : une forme de base, des bosses, un bord irrégulier.
function silhouette(R, kind, a, b) {
  const N = 180;
  const power = { oval: 2, disc: 2, slab: 5.5, tile: 3.5, rock: 2.5 }[kind];
  const lump = { oval: 0.04, disc: 0.015, slab: 0.03, tile: 0.035, rock: 0.1 }[kind];
  const waves = [2, 3, 5, 8].map((k) => ({ k, amp: (lump * R.between(0.4, 1.4)) / Math.sqrt(k - 1), phase: R.between(0, TAU) }));
  // Une roche a des facettes : quelques sommets francs, reliés presque droit.
  const facets = kind === 'rock' ? Array.from({ length: 11 }, () => R.between(0.84, 1.08)) : null;
  let grain = 0;
  return Array.from({ length: N }, (_, i) => {
    const t = (i / N) * TAU;
    const c = Math.cos(t), s = Math.sin(t);
    let k = 1 + waves.reduce((sum, w) => sum + w.amp * Math.sin(w.k * t + w.phase), 0);
    if (facets) {
      const f = (i / N) * facets.length, j = Math.floor(f);
      k *= facets[j] + (facets[(j + 1) % facets.length] - facets[j]) * (f - j);
    }
    grain = grain * 0.4 + R.between(-0.012, 0.012); // le tremblé d'une impression
    k = Math.min(1.08, k + grain);
    return [a * k * Math.sign(c) * Math.abs(c) ** (2 / power), b * k * Math.sign(s) * Math.abs(s) ** (2 / power)];
  });
}

// ---------- Matières : tracées à l'intérieur de la silhouette ----------

// Réseau de fêlures : les frontières d'un pavage de Voronoï, un peu déformé.
function cracks(ctx, R, a, b, u) {
  const step = u * R.between(0.3, 0.42);
  const seeds = [];
  for (let y = -b - step; y <= b + step; y += step) {
    for (let x = -a - step; x <= a + step; x += step) seeds.push([x + R.between(-0.4, 0.4) * step, y + R.between(-0.4, 0.4) * step]);
  }
  const p1 = R.between(0, TAU), p2 = R.between(0, TAU);
  const warp = ([x, y]) => [x + u * 0.05 * Math.sin((y / u) * 7 + p1), y + u * 0.05 * Math.sin((x / u) * 6 + p2)];
  ctx.lineWidth = u * 0.034;
  for (const [sx, sy] of seeds) {
    let cell = [[sx - step * 2, sy - step * 2], [sx + step * 2, sy - step * 2], [sx + step * 2, sy + step * 2], [sx - step * 2, sy + step * 2]];
    for (const [ox, oy] of seeds) {
      const dx = ox - sx, dy = oy - sy, d2 = dx * dx + dy * dy;
      if (!d2 || d2 > step * step * 9) continue;
      const side = ([x, y]) => (x - sx) * dx + (y - sy) * dy - d2 / 2; // > 0 : plus près de l'autre germe
      const kept = [];
      cell.forEach((p, i) => {
        const q = cell[(i + 1) % cell.length];
        const sp = side(p), sq = side(q);
        if (sp <= 0) kept.push(p);
        if (sp * sq < 0) kept.push([p[0] + ((q[0] - p[0]) * sp) / (sp - sq), p[1] + ((q[1] - p[1]) * sp) / (sp - sq)]);
      });
      cell = kept;
    }
    const edge = [];
    cell.forEach((p, i) => {
      const q = cell[(i + 1) % cell.length];
      for (let k = 0; k < 5; k++) edge.push(warp([p[0] + ((q[0] - p[0]) * k) / 5, p[1] + ((q[1] - p[1]) * k) / 5]));
    });
    trace(ctx, edge);
    ctx.stroke();
  }
}

// Fil du bois ou de l'ardoise : des stries presque verticales.
function grain(ctx, R, a, b, u) {
  for (let i = 0; i < 200; i++) {
    const x = R.between(-a, a), y = R.between(-b * 1.2, b), len = R.between(0.12, 1.1) * b, phase = R.between(0, TAU);
    ctx.lineWidth = u * R.between(0.005, 0.022);
    ctx.globalAlpha = R.between(0.35, 1);
    ctx.beginPath();
    for (let k = 0; k <= 10; k++) {
      const yy = y + (len * k) / 10;
      const xx = x + Math.sin((yy / u) * 5 + phase) * u * 0.018;
      if (k) ctx.lineTo(xx, yy); else ctx.moveTo(xx, yy);
    }
    ctx.stroke();
  }
}

// Agate : des anneaux ondulés autour d'un cœur décentré, semés de perles.
function agate(ctx, R, a, b, u) {
  const fx = R.between(-0.35, 0.35) * a, fy = R.between(-0.35, 0.35) * b;
  const p1 = R.between(0, TAU), p2 = R.between(0, TAU), lobes = 3 + Math.floor(R() * 3);
  const reach = Math.hypot(a, b) * 1.3;
  for (let k = 1, r = u * 0.1; r < reach; k++, r += u * R.between(0.08, 0.17)) {
    const at = (t) => {
      const w = r * (1 + 0.16 * Math.sin(lobes * t + p1 + k * 0.25) + 0.07 * Math.sin(9 * t + p2 + k));
      return [fx + w * Math.cos(t), fy + w * Math.sin(t)];
    };
    if (R() < 0.22) {
      const beads = Math.ceil((TAU * r) / (u * 0.1));
      for (let i = 0; i < beads; i++) dot(ctx, ...at((i / beads) * TAU), u * R.between(0.012, 0.03));
    } else {
      ctx.lineWidth = u * R.between(0.008, 0.05);
      trace(ctx, Array.from({ length: 90 }, (_, i) => at((i / 90) * TAU)));
      ctx.stroke();
    }
  }
}

// Strates : des veines qui coulent en biais.
function strata(ctx, R, a, b, u) {
  ctx.rotate(R.between(-1, 1));
  const reach = Math.hypot(a, b) * 1.2, phase = R.between(0, TAU), freq = R.between(2, 4);
  for (let y = -reach; y < reach; y += u * R.between(0.07, 0.19)) {
    ctx.lineWidth = u * (R() < 0.15 ? R.between(0.06, 0.1) : R.between(0.008, 0.032));
    const bend = R.between(0.07, 0.16);
    ctx.beginPath();
    for (let i = 0; i <= 50; i++) {
      const x = -reach + (reach * 2 * i) / 50;
      const yy = y + u * bend * Math.sin((x / u) * freq + phase + (y / u) * 1.7) + u * 0.04 * Math.sin((x / u) * 9 + y);
      if (i) ctx.lineTo(x, yy); else ctx.moveTo(x, yy);
    }
    ctx.stroke();
  }
}

// Grès : une pluie de points et quelques inclusions cerclées.
function speckle(ctx, R, a, b, u) {
  for (let i = 0; i < 650; i++) dot(ctx, R.between(-a, a), R.between(-b, b), u * (0.006 + R() ** 3 * 0.05));
  for (let i = 0; i < 6; i++) {
    const x = R.between(-0.8, 0.8) * a, y = R.between(-0.8, 0.8) * b, r = u * R.between(0.08, 0.2);
    ctx.lineWidth = u * 0.03;
    ctx.beginPath(); ctx.ellipse(x, y, r, r * R.between(0.6, 1), R.between(0, TAU), 0, TAU); ctx.stroke();
    dot(ctx, x, y, r * 0.3);
  }
}

// Coquille : des côtes qui rayonnent depuis la charnière, coupées de stries de croissance.
function shell(ctx, R, a, b, u) {
  ctx.rotate(R.between(-Math.PI, Math.PI));
  const py = Math.max(a, b) * 1.1, ribs = 11 + Math.floor(R() * 8);
  for (let i = 0; i <= ribs; i++) {
    const t = -Math.PI / 2 + ((i / ribs) - 0.5) * 2.3;
    const reach = py * 2.4, half = u * R.between(0.012, 0.035);
    trace(ctx, [[0, py], [Math.cos(t) * reach - half * 2, py + Math.sin(t) * reach], [Math.cos(t) * reach + half * 2, py + Math.sin(t) * reach]]);
    ctx.fill();
  }
  for (let r = u * 0.35; r < py * 2.2; r += u * R.between(0.12, 0.3)) {
    ctx.lineWidth = u * R.between(0.008, 0.02);
    ctx.beginPath(); ctx.arc(0, py, r, -Math.PI * 0.9, -Math.PI * 0.1); ctx.stroke();
  }
}

// Ammonite : une spirale cloisonnée.
function ammonite(ctx, R, a, b, u) {
  ctx.translate(R.between(-0.15, 0.15) * a, R.between(-0.15, 0.15) * b);
  ctx.rotate(R.between(0, TAU));
  const growth = 0.17, end = TAU * 4.2, outer = Math.max(a, b) * 1.1;
  const radius = (t) => outer * Math.exp(growth * (t - end));
  const at = (t, r) => [r * Math.cos(t), r * Math.sin(t)];
  for (let t = TAU; t < end; t += 0.12) {
    ctx.lineWidth = Math.max(u * 0.008, radius(t) * 0.07);
    ctx.beginPath(); ctx.moveTo(...at(t, radius(t))); ctx.lineTo(...at(t + 0.13, radius(t + 0.13))); ctx.stroke();
  }
  for (let t = TAU * 1.4; t < end; t += R.between(0.2, 0.32)) {
    ctx.lineWidth = Math.max(u * 0.007, radius(t) * 0.035);
    ctx.beginPath();
    ctx.moveTo(...at(t, radius(t - TAU) * 1.06));
    ctx.quadraticCurveTo(...at(t + 0.28, radius(t) * 0.8), ...at(t + 0.08, radius(t) * 0.94));
    ctx.stroke();
  }
}

// Pierre ajourée : de larges fenêtres claires entre des ponts d'encre.
function openwork(ctx, R, a, b, u) {
  const count = 5 + Math.floor(R() * 3), from = R.between(0, TAU);
  for (let i = 0; i < count; i++) {
    const t = from + (i / count) * TAU, wide = (Math.PI / count) * R.between(0.62, 0.8);
    const points = [];
    const edge = (angle, k) => points.push([Math.cos(angle) * a * k, Math.sin(angle) * b * k]);
    for (let j = 0; j <= 8; j++) edge(t - wide + (wide * 2 * j) / 8, 0.8 + R.between(-0.04, 0.04));
    for (let j = 8; j >= 0; j--) edge(t - wide * 0.55 + (wide * 1.1 * j) / 8, 0.46 + R.between(-0.06, 0.05));
    trace(ctx, points);
    ctx.fill();
  }
  ctx.lineWidth = u * 0.025;
  ctx.beginPath(); ctx.ellipse(0, 0, a * 0.9, b * 0.9, 0, 0, TAU); ctx.stroke();
  // Le cœur : un œil d'agate.
  for (const k of [0.34, 0.23, 0.12]) {
    ctx.lineWidth = u * R.between(0.01, 0.03);
    ctx.beginPath(); ctx.ellipse(0, 0, a * k, b * k, R.between(-0.3, 0.3), 0, TAU); ctx.stroke();
  }
  for (let i = 0; i < 14; i++) {
    const t = (i / 14) * TAU;
    dot(ctx, Math.cos(t) * a * 0.285, Math.sin(t) * b * 0.285, u * R.between(0.012, 0.022));
  }
}

const MATTERS = { cracks, grain, agate, strata, speckle, shell, ammonite, openwork };
const MATTER_NAMES = [...Object.keys(MATTERS), 'cluster'];

// ---------- Corps d'une pierre ----------

// La face : la pierre efface ce qui est dessous, puis pose sa matière, un grain et son contour. Le reste est vide :
// le noir (ou la photo, la vidéo) se voit à travers.
function face(ctx, R, points, matter, a, b, color) {
  const u = Math.min(a, b);
  const specks = (count) => {
    for (let i = 0; i < count; i++) dot(ctx, R.between(-a, a), R.between(-b, b), u * R.between(0.004, 0.012));
  };
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.fillStyle = color; ctx.strokeStyle = color;
  trace(ctx, points);
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.clip();
  ctx.save();
  MATTERS[matter](ctx, R, a, b, u);
  ctx.restore();
  // Une marge nue sépare la matière du contour, et quelques piqûres l'usent.
  ctx.globalCompositeOperation = 'destination-out';
  trace(ctx, points);
  ctx.lineWidth = u * (matter === 'openwork' ? 0.17 : 0.11);
  ctx.stroke();
  specks(170);
  ctx.globalCompositeOperation = 'source-over';
  specks(85);
  ctx.restore();

  trace(ctx, points);
  ctx.lineWidth = u * 0.032;
  ctx.stroke();
}

// La tranche : la silhouette prolongée de côté, rendue par des hachures fines.
function flank(target, R, points, a, b, depth, color) {
  const u = Math.min(a, b);
  const layer = canvasOf(target.canvas.width, target.canvas.height);
  const ctx = layer.getContext('2d');
  ctx.setTransform(target.getTransform());
  ctx.fillStyle = color; ctx.strokeStyle = color;
  for (let i = 1; i <= 24; i++) {
    ctx.save();
    ctx.translate((depth[0] * i) / 24, (depth[1] * i) / 24);
    trace(ctx, points);
    ctx.fill();
    ctx.restore();
  }
  // Ne garder de ce volume que les hachures.
  ctx.globalCompositeOperation = 'source-in';
  ctx.lineWidth = u * 0.012;
  ctx.beginPath();
  const reach = (a + b) * 1.5;
  for (let x = -reach; x < reach; x += u * R.between(0.04, 0.085)) {
    ctx.moveTo(x, -b * 1.4);
    ctx.lineTo(x + b * 1.4, b * 1.4);
  }
  ctx.stroke();
  ctx.globalCompositeOperation = 'source-over';
  ctx.lineWidth = u * 0.018;
  ctx.translate(...depth);
  trace(ctx, points);
  ctx.stroke();

  target.save();
  target.setTransform(1, 0, 0, 1, 0, 0);
  target.globalAlpha = 0.6;
  target.drawImage(layer, 0, 0);
  target.restore();
}

// Une couronne de galets et de coquillages autour d'un noyau. Renvoie leurs contours.
function cluster(ctx, R, a, b, color, relief) {
  const count = 9 + Math.floor(R() * 3), from = R.between(0, TAU);
  const u = Math.min(a, b);
  const pieces = Array.from({ length: count }, (_, i) => {
    const t = from + (i / count) * TAU;
    return { x: Math.cos(t) * a * 0.72, y: Math.sin(t) * b * 0.72, r: u * R.between(0.21, 0.3), turn: t + R.between(-0.5, 0.5) };
  });
  pieces.push({ x: 0, y: 0, r: u * 0.46, turn: R.between(0, TAU) });
  return pieces.map((p) => {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.turn);
    const ry = p.r * R.between(0.65, 1);
    const points = silhouette(R, R.pick(['oval', 'rock', 'tile']), p.r, ry);
    if (relief > 0) {
      ctx.save();
      ctx.translate(p.r * 0.16 * relief, p.r * 0.14 * relief);
      trace(ctx, points);
      ctx.globalAlpha = 0.5; ctx.strokeStyle = color; ctx.lineWidth = u * 0.016; ctx.stroke();
      ctx.restore();
    }
    face(ctx, R, points, R.pick(['shell', 'grain', 'speckle', 'strata']), p.r, ry, color);
    ctx.restore();
    const cos = Math.cos(p.turn), sin = Math.sin(p.turn);
    return points.map(([x, y]) => [p.x + x * cos - y * sin, p.y + x * sin + y * cos]);
  });
}

// Le halo d'une pierre qui joue : son dessin teinté, entouré d'une lueur.
function glowSheet(sprite, color, radius) {
  const tint = canvasOf(sprite.width, sprite.height);
  const t = tint.getContext('2d');
  t.drawImage(sprite, 0, 0);
  t.globalCompositeOperation = 'source-in';
  t.fillStyle = color;
  t.fillRect(0, 0, tint.width, tint.height);
  const margin = Math.ceil(radius * 2);
  const sheet = canvasOf(sprite.width + margin * 2, sprite.height + margin * 2);
  const g = sheet.getContext('2d');
  g.shadowColor = color;
  g.shadowBlur = radius;
  g.drawImage(tint, margin, margin);
  g.drawImage(tint, margin, margin); // deux passes : un halo plus franc
  return sheet;
}

// ---------- Disposition ----------

// Découpe le cadre en autant de cases qu'il y a de notes, en coupant toujours une grande case sur sa longueur.
function partition(R, count, width, height) {
  const cells = [{ x: 0, y: 0, w: width, h: height }];
  while (cells.length < count) {
    let pick = 0, score = 0;
    cells.forEach((c, i) => {
      const s = c.w * c.h * R.between(0.6, 1.4);
      if (s > score) { score = s; pick = i; }
    });
    const c = cells[pick];
    const cut = R.between(0.32, 0.68);
    const tall = c.h > c.w * R.between(0.8, 1.25); // pas toujours dans le même sens
    cells.splice(pick, 1,
      { ...c, ...(tall ? { h: c.h * cut } : { w: c.w * cut }) },
      tall ? { ...c, y: c.y + c.h * cut, h: c.h * (1 - cut) } : { ...c, x: c.x + c.w * cut, w: c.w * (1 - cut) });
  }
  return cells;
}

// Fabrique les pierres : une par note, les plus grosses pour les plus graves.
function build(W, H, pitches, { seed, gap, relief, stroke }) {
  const R = random(seed * 7919 + 13);
  const margin = Math.min(W, H) * 0.04;
  const width = W - margin * 2, height = H - margin * 2;
  // Le découpage ne dépend que des proportions du cadre : aperçu et export se composent pareil.
  const cells = partition(R, pitches.length, 1000 * (width / height), 1000)
    .sort((p, q) => q.w * q.h - p.w * p.h);
  const matters = R.shuffle(MATTER_NAMES);
  const k = height / 1000;

  return pitches.map((pitch, i) => {
    const S = random(seed * 1009 + pitch * 7717 + i);
    const cell = cells[i];
    const room = Math.max(0.4, 1.04 - gap); // serrées, sans que les traits voisins se croisent
    let a = (cell.w * k * room) / 2, b = (cell.h * k * room) / 2;
    a = Math.min(a, b * 1.9);
    b = Math.min(b, a * 1.9);
    const matter = matters[i % matters.length];
    let kind = S.pick(['oval', 'rock', 'tile', 'slab', 'rock', 'oval']);
    if (matter === 'openwork') kind = S.pick(['disc', 'tile', 'oval']);
    if (matter === 'grain') kind = S.pick(['slab', 'tile', 'rock']);
    if (matter === 'ammonite') kind = S.pick(['disc', 'oval', 'rock']);
    if (kind === 'disc') a = b = Math.min(a, b);

    const depthSide = S() < 0.5 ? -1 : 1;
    const depth = [depthSide * a * 0.2 * relief, b * S.between(0.02, 0.12) * relief];
    // La tranche prend sa place sur la largeur de la pierre, pas sur la case voisine.
    const faceA = a - Math.abs(depth[0]) / 2, faceB = b - Math.abs(depth[1]) / 2;
    const pad = Math.min(a, b) * 0.2 + 2;
    const sprite = canvasOf((a + pad) * 2, (b + pad) * 2);
    const ctx = sprite.getContext('2d');
    ctx.translate(sprite.width / 2 - depth[0] / 2, sprite.height / 2 - depth[1] / 2);

    let outlines;
    if (matter === 'cluster') {
      outlines = cluster(ctx, S, faceA * 0.98, faceB * 0.98, stroke, relief);
    } else {
      const points = silhouette(S, kind, faceA * 0.95, faceB * 0.95);
      if (relief > 0) flank(ctx, S, points, faceA, faceB, depth, stroke);
      face(ctx, S, points, matter, faceA * 0.95, faceB * 0.95, stroke);
      outlines = [points];
    }
    // La surface de la pierre, pour masquer ses voisines quand elle passe devant.
    const shape = new Path2D();
    for (const points of outlines) {
      points.forEach(([x, y], j) => (j ? shape.lineTo(x, y) : shape.moveTo(x, y)));
      shape.closePath();
    }

    return {
      pitch,
      x: margin + (cell.x + cell.w * S.between(0.46, 0.54)) * k,
      y: margin + (cell.y + cell.h * S.between(0.46, 0.54)) * k,
      size: Math.min(a, b),
      rest: S.between(-0.22, 0.22),
      way: S() < 0.5 ? -1 : 1,
      speed: S.between(0.85, 1.2),
      sprite,
      shape,
      dx: -depth[0] / 2,
      dy: -depth[1] / 2,
      glows: new Map(),
    };
  });
}

export function renderGemstones(ctx, W, H, state, cache) {
  const {
    groups, notes, t,
    seed = 1, gap = 0.04, relief = 1, stroke = '#ffffff', shade = 0,
    motion = 1, life = 0.9, gain = 1.2, color = '#ffd39a', trackColors = false,
  } = state;
  ctx.globalAlpha = 1; ctx.shadowBlur = 0; ctx.globalCompositeOperation = 'source-over';
  const base = paintBase(ctx, W, H, state);

  const pitches = constellationPitches(groups, notes);
  if (!pitches.length) return;
  const key = [W, H, seed, gap, relief, stroke, pitches.join(',')].join('|');
  if (cache.key !== key) {
    cache.stones = build(W, H, pitches, { seed, gap, relief, stroke });
    cache.key = key;
  }

  // La dernière frappe de chaque note, et son éclat à l'instant t.
  const hits = new Map();
  for (const n of notes) {
    if (n.time > t) break;
    const g = groups[n.g];
    if (!g.visible || t - n.end > life * 4) continue;
    hits.set(n.pitch, { note: n, group: g });
  }

  const posed = cache.stones.map((stone) => {
    const hit = hits.get(stone.pitch);
    if (!hit) return { stone, light: 0 };
    const { note, group } = hit;
    const age = t - note.time;
    const force = 0.6 + (0.4 * note.vel) / 127;
    const held = t <= note.end;
    const fade = held ? 1 : Math.exp(-(t - note.end) / (life * 0.5));
    // Un coup sec qui retombe, puis un léger balancement tant que la note tient.
    const swing = (Math.exp(-age / (life * 0.45)) + (held ? 0.22 : 0.22 * fade)) * force * motion;
    const phase = age * TAU * 5.2 * stone.speed;
    return {
      stone,
      color: trackColors ? group.color : color,
      light: force * fade * (0.7 + 0.3 * Math.exp(-age / 0.2)),
      turn: Math.sin(phase) * 0.12 * swing * stone.way,
      hop: -Math.abs(Math.sin(phase * 0.5)) * stone.size * 0.12 * swing,
      grow: 1 + 0.1 * force * motion * Math.exp(-age / 0.16),
    };
  });

  // Les pierres qui jouent passent devant leurs voisines.
  posed.sort((p, q) => (p.light > 0.01) - (q.light > 0.01));
  for (const { stone, color: tint, light, turn = 0, hop = 0, grow = 1 } of posed) {
    const { sprite, shape } = stone;
    const playing = light > 0.01;
    ctx.save();
    ctx.translate(stone.x, stone.y + hop);
    ctx.rotate(stone.rest + turn);
    ctx.scale(grow, grow);
    if (playing) {
      // Reposer le fond sous la pierre : les traits des voisines ne la traversent pas.
      ctx.save();
      ctx.translate(stone.dx, stone.dy);
      ctx.clip(shape);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      if (base) ctx.drawImage(base, 0, 0);
      else { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); }
      ctx.restore();
    }
    if (shade > 0) {
      ctx.save();
      ctx.translate(stone.dx, stone.dy);
      ctx.globalAlpha = shade;
      ctx.fillStyle = '#000';
      ctx.fill(shape);
      ctx.restore();
    }
    ctx.globalAlpha = playing ? 1 : 0.82;
    ctx.drawImage(sprite, -sprite.width / 2, -sprite.height / 2);
    if (playing && gain > 0) {
      let glow = stone.glows.get(tint);
      if (!glow) { glow = glowSheet(sprite, tint, stone.size * 0.12); stone.glows.set(tint, glow); }
      ctx.globalAlpha = Math.min(1, light * gain);
      ctx.drawImage(glow, -glow.width / 2, -glow.height / 2);
      if (light * gain > 1) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = Math.min(1, light * gain - 1);
        ctx.drawImage(glow, -glow.width / 2, -glow.height / 2);
      }
    }
    ctx.restore();
  }
}
