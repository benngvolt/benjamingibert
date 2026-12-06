import { hash01 } from './renderFrame';
import { holeLayout } from './renderFlute';

// Mode « Pebbles » : un xylophone de cailloux. Une pierre-lamelle horizontale par note distincte du morceau, la plus
// grande en bas (grave), la plus petite en haut (aiguë), chacune avec sa propre forme. Quand sa note est jouée, la
// pierre vibre doucement et s'illumine. Les formes sont des tracés SVG (`d`) : le canvas les dessine avec Path2D, et
// `pebblesSVG` écrit les mêmes dans un fichier .svg. Comme les autres rendus, c'est une fonction pure du temps `t`.
// Deux styles : « line » (dessin technique : traits seuls, courbes de niveau) et « volume » (pierres ombrées).
// Les pierres peuvent être centrées ou alignées à gauche / à droite, avec en option les noms de notes cotés.

const hexToRgb = (hex) => {
  const v = parseInt(hex.replace('#', ''), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
};
const mix = (c, k) => c.map((v) => v + (255 - v) * k);
const rgba = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${Math.max(0, Math.min(1, a)).toFixed(3)})`;
const lerp = (a, b, f) => a + (b - a) * f;
const f1 = (v) => (Math.round(v * 10) / 10).toString();

// Courbe lisse (Catmull-Rom) passant par les points, écrite en tracé SVG.
function smoothPath(pts, closed) {
  const n = pts.length;
  const at = (i) => pts[closed ? (i + n) % n : Math.max(0, Math.min(n - 1, i))];
  let d = `M${f1(pts[0][0])} ${f1(pts[0][1])}`;
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
    d += `C${f1(p1[0] + (p2[0] - p0[0]) / 6)} ${f1(p1[1] + (p2[1] - p0[1]) / 6)} ${f1(p2[0] - (p3[0] - p1[0]) / 6)} ${f1(p2[1] - (p3[1] - p1[1]) / 6)} ${f1(p2[0])} ${f1(p2[1])}`;
  }
  return closed ? d + 'Z' : d;
}

// Le contour d'une pierre, centré sur (0, 0), occupant exactement `w` × `h` : la gradation des tailles reste nette
// quelle que soit l'irrégularité. `rnd(i)` donne les tirages propres à cette pierre.
function stoneOutline(w, h, irregular, rnd) {
  const power = 2 + (rnd(1) - 0.3) * 2 * irregular; // bouts pointus, ovales ou presque carrés
  const taper = (rnd(2) - 0.5) * 0.7 * irregular; // un bout plus épais que l'autre
  const bend = (rnd(3) - 0.5) * 0.6 * irregular;  // légère courbure
  const top = 1 + (rnd(4) - 0.5) * 0.5 * irregular;
  const bottom = 1 + (rnd(5) - 0.5) * 0.5 * irregular;
  const flat = rnd(6) * Math.PI * 2;              // un méplat quelque part, comme une cassure usée
  const N = 22;
  const pts = [];
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2 + (rnd(20 + i) - 0.5) * 0.12 * irregular;
    const c = Math.cos(a), s = Math.sin(a);
    const noise = 1 + irregular * (
      0.05 * Math.sin(2 * a + rnd(7) * 7) + 0.085 * Math.sin(3 * a + rnd(8) * 7) + 0.045 * Math.sin(5 * a + rnd(9) * 7)
      + 0.07 * (rnd(50 + i) - 0.5)
      - 0.17 * Math.pow(Math.max(0, Math.cos(a - flat)), 6)
    );
    const x = Math.sign(c) * Math.pow(Math.abs(c), 2 / power) * noise;
    let y = Math.sign(s) * Math.pow(Math.abs(s), 2 / power) * noise;
    // Bosses et creux propres au dessus et au dessous : c'est ce qui donne à chaque pierre sa silhouette.
    const side = y < 0 ? 0 : 1;
    const hump = 1 + irregular * 0.34 * Math.sin(x * (1.6 + 3.4 * rnd(13 + side * 2)) + rnd(14 + side * 2) * 7);
    y = y * hump * (side ? bottom : top) * (1 + taper * x) + bend * (x * x - 0.45);
    pts.push([x, y]);
  }
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  return pts.map(([x, y]) => [((x - x0) / (x1 - x0) - 0.5) * w, ((y - y0) / (y1 - y0) - 0.5) * h]);
}

// Veines et grains : quelques traits très discrets, découpés à la forme de la pierre.
function stoneVeins(w, h, rnd) {
  const veins = [];
  const count = 1 + Math.floor(rnd(100) * 3);
  for (let v = 0; v < count; v++) {
    const x = (rnd(101 + v * 5) - 0.5) * w * 0.8;
    const lean = (rnd(102 + v * 5) - 0.5) * h * 1.6;
    veins.push(smoothPath([
      [x - lean, -h * 0.6],
      [x - lean * 0.3 + (rnd(103 + v * 5) - 0.5) * h * 0.5, -h * 0.15],
      [x + lean * 0.35 + (rnd(104 + v * 5) - 0.5) * h * 0.5, h * 0.2],
      [x + lean, h * 0.6],
    ], false));
  }
  const specks = [];
  for (let i = 0; i < 9; i++) {
    specks.push([(rnd(140 + i) - 0.5) * w * 0.8, (rnd(160 + i) - 0.5) * h * 0.65, Math.max(0.6, h * 0.012 * (0.5 + 1.5 * rnd(180 + i)))]);
  }
  return { veins, specks };
}

// L'arête : le haut du contour, rabattu vers le milieu. Elle sépare la face éclairée de la tranche.
function stoneRidge(outline, rnd) {
  const upper = outline.filter((p) => p[1] < 0).sort((a, b) => a[0] - b[0]);
  const k = 0.2 + 0.35 * rnd(190);
  return smoothPath(upper.map(([x, y]) => [x * 0.94, y * k]), false);
}

// Position et forme de toutes les pierres, `count` allant du grave (indice 0, en bas) à l'aigu.
export function pebbleLayout(W, H, count, settings) {
  const {
    lowLength = 0.74, highRatio = 0.36, thickness = 1, spacing = 0.2, irregular = 0.65, sway = 0.3, seed = 1, align = 'center',
  } = settings;
  const maxLen = lowLength * Math.min(W, H * 0.75);
  const f = (k) => (count > 1 ? k / (count - 1) : 0.5);
  const weight = (k) => lerp(1, 0.58, f(k));
  let total = 0;
  for (let k = 0; k < count; k++) total += weight(k);
  const unit = (H * 0.9) / Math.max(total, 5);
  const crowd = Math.max(0, Math.min(1, (count - 24) / 40)); // beaucoup de pierres : plus d'air entre elles
  const gapShare = 0.06 + 0.45 * spacing + 0.24 * crowd;
  // Le jitter de longueur reste plus petit que l'écart entre deux voisines : l'ordre grave → aigu est toujours lisible.
  const step = count > 1 ? (1 - highRatio) / (count - 1) : 0;
  const stones = [];
  for (let k = 0; k < count; k++) {
    const rnd = (i) => hash01(k + 1, seed * 97 + i * 13);
    const len = maxLen * (lerp(1, highRatio, f(k)) + (rnd(0) - 0.5) * step * 0.6 * irregular);
    const slot = unit * weight(k);
    const h = Math.min(slot * (1 - gapShare), len * 0.3) * thickness * (1 + (rnd(15) - 0.5) * 0.3 * irregular);
    const gap = Math.min(slot * gapShare, h * 0.9 + 2);
    const outline = stoneOutline(len, h, irregular, rnd);
    stones.push({
      k, len, h, gap,
      x: W / 2 + (rnd(10) - 0.5) * maxLen * 0.14 * sway,
      tilt: align === 'center' ? (rnd(11) - 0.5) * 0.06 * irregular : 0,
      summit: [(rnd(16) - 0.5) * 0.7, (rnd(17) - 0.5) * 0.6], // vers où se resserrent les courbes de niveau
      shade: rnd(12),
      d: smoothPath(outline, true),
      ridge: stoneRidge(outline, rnd),
      ...stoneVeins(len, h, rnd),
    });
  }
  const stack = stones.reduce((a, s, i) => a + s.h + (i < count - 1 ? s.gap : 0), 0);
  // Alignement : les bords (gauches ou droits) tombent exactement sur une même verticale, le bloc restant centré.
  const longest = stones.reduce((a, s) => Math.max(a, s.len), 0);
  let y = (H + stack) / 2;
  for (const s of stones) {
    if (align === 'left') s.x = (W - longest) / 2 + s.len / 2;
    else if (align === 'right') s.x = (W + longest) / 2 - s.len / 2;
    s.y = y - s.h / 2;
    y -= s.h + s.gap;
  }
  return stones;
}

// Sur une pierre très fine, le trait s'affine et pâlit pour que le dessin reste lisible.
const strokeFor = (s, lw) => Math.min(lw, Math.max(0.9, s.h * 0.085));
const outlineAlpha = (s, unit) => 0.66 + 0.16 * Math.max(0, Math.min(1, (s.h / unit - 14) / 24));

// Les deux cordes qui portent les lamelles, comme sur un vrai xylophone.
function cords(stones) {
  if (!stones.length) return [];
  return [-1, 1].map((side) => {
    const pts = stones.map((s) => [s.x + side * s.len * 0.28, s.y]);
    const first = stones[0], last = stones[stones.length - 1];
    const start = [pts[0][0] + side * first.len * 0.02, first.y + first.h * 1.1];
    const end = [pts[pts.length - 1][0] - side * last.len * 0.02, last.y - last.h * 1.3];
    return { d: smoothPath([start, ...pts, end], false), ends: [start, end] };
  });
}

// Courbes de niveau : le contour répété vers l'intérieur, à intervalle régulier, en glissant vers un « sommet ».
function levelsOf(s, wanted, unit) {
  const out = [];
  const count = Math.min(wanted, Math.floor(s.h / (16 * unit))); // sinon les traits se touchent
  for (let i = 1; i <= count; i++) {
    const d = (s.h * 0.42 * i) / (count + 0.6);
    const sx = 1 - (2 * d) / s.len * 2.2, sy = 1 - (2 * d) / s.h;
    if (sx <= 0.1 || sy <= 0.1) break;
    out.push({ sx, sy, tx: s.summit[0] * s.len * 0.5 * (1 - sx), ty: s.summit[1] * s.h * 0.5 * (1 - sy) });
  }
  return out;
}

const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const isC = (name) => /^C-?\d/.test(name || '');
export const noteName = (p) => NAMES[p % 12] + (Math.floor(p / 12) - 2); // convention des séquenceurs : 60 = C3

// Quelles pierres, pour quelles notes : seulement les notes jouées (regroupées au-delà de `maxStones`), ou un
// clavier entier, chromatique, de `keyLow` à `keyHigh` (par défaut les 88 notes d'un piano).
export function pebbleKeys(groups, notes, { range = 'played', maxStones = 20, keyLow = 21, keyHigh = 108 }) {
  if (range !== 'keyboard') return holeLayout(groups, notes, maxStones);
  const lo = Math.min(keyLow, keyHigh), hi = Math.max(keyLow, keyHigh);
  const map = new Map();
  for (let p = lo; p <= hi; p++) map.set(p, p - lo);
  return { holes: hi - lo + 1, map };
}

// Un libellé par pierre : sa note, ou l'intervalle quand plusieurs notes se la partagent.
export function pebbleLabels(layout) {
  const byStone = [];
  for (const [pitch, k] of layout.map) (byStone[k] || (byStone[k] = [])).push(pitch);
  return byStone.map((p) => (p.length > 1 ? noteName(Math.min(...p)) + '–' + noteName(Math.max(...p)) : noteName(p[0])));
}

// Cotes : un axe sur la verticale d'alignement, et pour chaque pierre un trait de rappel vers la colonne des notes.
function dimensions(W, H, stones, align) {
  if (!stones.length) return null;
  const unit = Math.min(W, H) / 1080;
  let step = Infinity;
  for (let k = 1; k < stones.length; k++) step = Math.min(step, stones[k - 1].y - stones[k].y);
  const dense = step * 0.78 < 15 * unit; // trop serré pour tout nommer : les do, et les notes jouées
  const size = dense ? Math.max(7, 17 * unit) : Math.max(7, Math.min(25 * unit, step * 0.78));
  const side = align === 'right' ? -1 : 1; // les notes se rangent du côté libre
  const left = Math.min(...stones.map((s) => s.x - s.len / 2)), right = Math.max(...stones.map((s) => s.x + s.len / 2));
  const room = size * 4.2;
  const column = side > 0 ? Math.min(W - room, right + 22 * unit) : Math.max(room, left - 22 * unit);
  const first = stones[0], last = stones[stones.length - 1];
  return {
    size, side, column, dense,
    axis: {
      x: align === 'left' ? left : align === 'right' ? right : W / 2,
      y0: Math.min(H, first.y + first.h * 1.6), y1: Math.max(0, last.y - last.h * 2),
    },
    leaders: stones.map((s) => ({ from: s.x + side * (s.len / 2 + 7 * unit), to: column, y: s.y })),
  };
}

const SHADES = [['#46464f', '#222228', '#09090b'], ['#3b3d43', '#1c1d21', '#070709'], ['#47423e', '#24211f', '#0a0908']];
const shadeOf = (s) => SHADES[Math.min(SHADES.length - 1, Math.floor(s.shade * SHADES.length))];

export function renderPebbles(ctx, W, H, state, cache) {
  const {
    groups, notes, t, maxStones = 20, strings = true, grain = true, line = 1,
    vibration = 1, life = 1.4, gain = 1.2, ripple = 0.5, trackColors = false, color = '#ffd39a',
    style = 'line', contours = 2, labels = true, align = 'center',
  } = state;
  const technical = style === 'line';

  const vis = groups.map((g) => (g.visible && !g.drums ? 1 : 0)).join('');
  const noteKey = [notes.length, vis, maxStones, state.range, state.keyLow, state.keyHigh].join('|');
  if (cache.noteKey !== noteKey || cache.notes !== notes) {
    cache.layout = pebbleKeys(groups, notes, state);
    cache.noteKey = noteKey; cache.notes = notes;
  }
  const lay = cache.layout;
  const geoKey = [W, H, lay.holes, state.lowLength, state.highRatio, state.thickness, state.spacing, state.irregular, state.sway, state.seed, align, style, line, contours].join('|');
  if (cache.geoKey !== geoKey) {
    cache.stones = pebbleLayout(W, H, lay.holes, state);
    cache.stones.forEach((s) => {
      s.path = new Path2D(s.d);
      s.veinPaths = s.veins.map((d) => new Path2D(d));
      s.ridgePath = new Path2D(s.ridge);
      s.levelPaths = levelsOf(s, contours, Math.min(W, H) / 1080).map((l) => {
        const p = new Path2D();
        p.addPath(s.path, new DOMMatrix().translate(l.tx, l.ty).scale(l.sx, l.sy));
        return p;
      });
    });
    cache.cords = cords(cache.stones).map((c) => ({ path: new Path2D(c.d), ends: c.ends }));
    cache.halos = new Map();
    cache.dims = dimensions(W, H, cache.stones, align);
    cache.geoKey = geoKey;
  }
  const stones = cache.stones;
  const unit = Math.min(W, H) / 1080;
  const lw = Math.max(1, 1.4 * unit * line);

  // --- État de chaque pierre à l'instant t ---
  const live = stones.map(() => ({ light: 0, shake: 0, age: Infinity, rgb: null }));
  for (const n of notes) {
    if (n.time > t) break;
    const g = groups[n.g]; if (!g.visible || g.drums) continue;
    const k = lay.map.get(n.pitch); if (k === undefined) continue;
    const age = t - n.time, since = t - n.end;
    if (since > life * 3 && age > life * 3) continue;
    const strength = 0.55 + 0.45 * n.vel / 127;
    const attack = Math.min(1, age / 0.025);
    // Frappe nette qui retombe ; tant que la note est tenue, il reste une lueur de fond.
    const body = Math.max(0.35 * Math.exp(-Math.max(0, since) / (life * 0.35)), Math.exp(-age / (life * 0.6)));
    const light = strength * attack * body;
    const st = live[k];
    if (light > st.light) { st.light = light; st.rgb = hexToRgb(trackColors ? g.color : color); }
    if (age < st.age) { st.age = age; st.shake = strength * Math.exp(-age / (life * 0.4)); }
  }
  // Déplacement de la pierre : une oscillation amortie, plus rapide pour les aiguës.
  stones.forEach((s, k) => {
    const st = live[k];
    const amp = st.shake > 0.01 ? st.shake * vibration : 0;
    const phase = amp ? Math.PI * 2 * (6.5 + 3 * (k / Math.max(1, stones.length - 1))) * st.age : 0;
    st.dy = amp * Math.sin(phase) * (s.h * 0.075 + 1.5 * unit);
    st.angle = s.tilt + amp * Math.sin(phase + 1.4) * 0.012;
    st.amp = amp;
  });
  const place = (s, st, dy = st.dy) => {
    ctx.translate(s.x, s.y + dy);
    ctx.rotate(st.angle);
  };

  ctx.save();
  ctx.globalAlpha = 1; ctx.shadowBlur = 0;
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';

  if (strings) {
    for (const c of cache.cords) {
      ctx.strokeStyle = 'rgba(255,255,255,0.24)'; ctx.lineWidth = lw; ctx.stroke(c.path);
      for (const [x, y] of c.ends) {
        ctx.beginPath(); ctx.arc(x, y, lw * 2.6, 0, Math.PI * 2);
        ctx.fillStyle = '#000'; ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.stroke();
      }
    }
  }

  // --- Axe et cotes ---
  const dims = labels ? cache.dims : null;
  const names = dims ? pebbleLabels(lay) : null;
  if (dims) {
    ctx.lineWidth = lw * 0.8;
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.setLineDash([18 * unit, 7 * unit, 3 * unit, 7 * unit]); // trait d'axe
    ctx.beginPath(); ctx.moveTo(dims.axis.x, dims.axis.y0); ctx.lineTo(dims.axis.x, dims.axis.y1); ctx.stroke();
    ctx.setLineDash([]);
    ctx.font = `300 ${dims.size}px Montserrat, system-ui, sans-serif`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = dims.side > 0 ? 'left' : 'right';
    dims.leaders.forEach((l, k) => {
      const lit = Math.min(1, live[k].light);
      if (dims.dense && lit < 0.2 && !isC(names[k])) return;
      ctx.strokeStyle = `rgba(255,255,255,${(0.18 + 0.4 * lit).toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(l.from, l.y); ctx.lineTo(l.to, l.y);
      ctx.moveTo(l.to, l.y - dims.size * 0.32); ctx.lineTo(l.to, l.y + dims.size * 0.32);
      ctx.stroke();
      ctx.fillStyle = `rgba(255,255,255,${(0.66 + 0.34 * lit).toFixed(3)})`;
      ctx.fillText(names[k], l.to + dims.side * dims.size * 0.45, l.y);
    });
  }

  // --- Les pierres ---
  stones.forEach((s, k) => {
    const st = live[k];
    // Pendant la vibration, un contour fantôme reste à la position opposée.
    if (st.amp > 0.03 && Math.abs(st.dy) > 0.4) {
      ctx.save(); place(s, st, -st.dy);
      ctx.strokeStyle = `rgba(255,255,255,${(0.16 * Math.min(1, st.amp)).toFixed(3)})`; ctx.lineWidth = lw; ctx.stroke(s.path);
      ctx.restore();
    }
    ctx.save(); place(s, st);
    if (technical) {
      // Aucun remplissage : le noir ne sert qu'à masquer ce qui passe derrière (cordes, axe).
      ctx.fillStyle = '#000'; ctx.fill(s.path);
      const sw = strokeFor(s, lw);
      ctx.strokeStyle = 'rgba(255,255,255,0.3)'; ctx.lineWidth = sw * 0.7;
      for (const p of s.levelPaths) ctx.stroke(p);
      ctx.strokeStyle = `rgba(255,255,255,${outlineAlpha(s, unit).toFixed(3)})`; ctx.lineWidth = sw; ctx.stroke(s.path);
      ctx.restore();
      return;
    }
    const [hi, mid, lo] = shadeOf(s);
    const gr = ctx.createLinearGradient(-s.h * 0.3, -s.h / 2, s.h * 0.3, s.h / 2);
    gr.addColorStop(0, hi); gr.addColorStop(0.45, mid); gr.addColorStop(1, lo);
    ctx.fillStyle = gr; ctx.fill(s.path);
    if (grain) {
      ctx.save(); ctx.clip(s.path);
      ctx.strokeStyle = 'rgba(255,255,255,0.11)'; ctx.lineWidth = lw * 0.8;
      for (const v of s.veinPaths) ctx.stroke(v);
      ctx.strokeStyle = 'rgba(255,255,255,0.17)'; ctx.stroke(s.ridgePath);
      ctx.fillStyle = 'rgba(255,255,255,0.2)';
      for (const [x, y, r] of s.specks) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }
      ctx.restore();
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.36)'; ctx.lineWidth = lw; ctx.stroke(s.path);
    ctx.restore();
  });

  // --- La lumière, ajoutée par-dessus : elle déborde sur les pierres voisines ---
  ctx.globalCompositeOperation = 'lighter';
  stones.forEach((s, k) => {
    const st = live[k];
    if (st.light < 0.01) return;
    const B = 1 - Math.exp(-gain * st.light * 1.5);
    const blur = Math.min(90 * unit, s.h * 0.8 + 14 * unit);

    // Halo : l'ombre floutée de la silhouette, calculée une fois par pierre et par couleur.
    const key = k + '|' + st.rgb.join(',');
    let halo = cache.halos.get(key);
    if (!halo) {
      const pad = Math.ceil(blur * 2);
      halo = document.createElement('canvas');
      halo.width = Math.ceil(s.len + pad * 2); halo.height = Math.ceil(s.h + pad * 2);
      const c = halo.getContext('2d');
      const far = halo.width * 2; // la forme est dessinée hors champ : seule son ombre reste visible
      c.shadowColor = rgba(st.rgb, 1); c.shadowBlur = blur; c.shadowOffsetX = far;
      c.translate(halo.width / 2 - far, halo.height / 2);
      if (technical) { c.lineWidth = Math.min(lw * 6, s.h * 0.22); for (let i = 0; i < 3; i++) c.stroke(s.path); }
      else { c.fill(s.path); c.fill(s.path); }
      cache.halos.set(key, halo);
    }
    ctx.save(); place(s, st);
    ctx.globalAlpha = Math.min(1, (technical ? 1 : 0.55) * B);
    ctx.drawImage(halo, -halo.width / 2, -halo.height / 2);
    if (technical && s.h > 30 * unit) ctx.drawImage(halo, -halo.width / 2, -halo.height / 2); // un trait rayonne moins qu'une surface
    ctx.globalAlpha = 1;

    if (technical) {
      // Seuls les traits s'allument.
      ctx.strokeStyle = rgba(st.rgb, 0.85 * B); ctx.lineWidth = strokeFor(s, lw);
      for (const p of s.levelPaths) ctx.stroke(p);
      ctx.strokeStyle = rgba(mix(st.rgb, 0.2), B); ctx.lineWidth = strokeFor(s, lw) * (1 + 1.6 * B); ctx.stroke(s.path);
    } else {
      // Lueur intérieure, depuis le point de frappe au centre.
      ctx.save(); ctx.clip(s.path);
      ctx.scale(1, Math.max(0.2, s.h / s.len) * 2);
      const rg = ctx.createRadialGradient(0, 0, 0, 0, 0, s.len * 0.55);
      rg.addColorStop(0, rgba(mix(st.rgb, 0.6), 0.9 * B)); rg.addColorStop(0.45, rgba(st.rgb, 0.4 * B)); rg.addColorStop(1, rgba(st.rgb, 0.08 * B));
      ctx.fillStyle = rg; ctx.fillRect(-s.len, -s.len, s.len * 2, s.len * 2);
      ctx.restore();
      ctx.strokeStyle = rgba(mix(st.rgb, 0.55), 0.9 * B); ctx.lineWidth = lw * 1.3; ctx.stroke(s.path);
    }

    // Onde : le contour de la pierre s'écarte et s'efface après la frappe.
    const progress = st.age / (life * 0.75);
    if (ripple > 0 && progress < 1) {
      for (let r = 0; r < 2; r++) {
        const p = progress - r * 0.22;
        if (p <= 0) continue;
        const d = (s.h * 0.35 + 10 * unit) * (1 - (1 - p) * (1 - p));
        const ring = new Path2D();
        ring.addPath(s.path, new DOMMatrix().scale(1 + (2 * d) / s.len, 1 + (2 * d) / s.h));
        ctx.strokeStyle = rgba(st.rgb, ripple * (1 - p) * (1 - p) * B); ctx.lineWidth = lw; ctx.stroke(ring);
      }
    }
    ctx.restore();
  });
  ctx.restore();
}

// Le xylophone au repos, en vectoriel.
export function pebblesSVG(W, H, count, settings, names = []) {
  const { strings = true, grain = true, line = 1, style = 'line', contours = 2, labels = true, align = 'center' } = settings;
  const stones = pebbleLayout(W, H, count, settings);
  const lw = f1(Math.max(1, 1.4 * (Math.min(W, H) / 1080) * line));
  const deg = (a) => f1((a * 180) / Math.PI);
  const defs = SHADES.map(([a, b, c], i) => (
    `<linearGradient id="stone${i}" x1="0.47" y1="0" x2="0.53" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="0.45" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></linearGradient>`
  )).join('')
    + stones.map((s) => `<clipPath id="clip${s.k}"><path d="${s.d}"/></clipPath>`).join('');
  const strs = !strings ? '' : cords(stones).map((c) => (
    `<path d="${c.d}" fill="none" stroke="#fff" stroke-opacity="0.24" stroke-width="${lw}"/>`
    + c.ends.map(([x, y]) => `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(lw * 2.6)}" fill="#000" stroke="#fff" stroke-opacity="0.4" stroke-width="${lw}"/>`).join('')
  )).join('');
  const dims = labels ? dimensions(W, H, stones, align) : null;
  const unit = Math.min(W, H) / 1080;
  const rule = (x1, y1, x2, y2, extra = '') => `<line x1="${f1(x1)}" y1="${f1(y1)}" x2="${f1(x2)}" y2="${f1(y2)}" stroke="#fff" stroke-width="${f1(lw * 0.8)}"${extra}/>`;
  const notes = !dims ? '' : rule(dims.axis.x, dims.axis.y0, dims.axis.x, dims.axis.y1, ` stroke-opacity="0.28" stroke-dasharray="${[18, 7, 3, 7].map((v) => f1(v * unit)).join(' ')}"`)
    + dims.leaders.map((l, k) => (dims.dense && !isC(names[k]) ? '' :
      rule(l.from, l.y, l.to, l.y, ' stroke-opacity="0.18"')
      + rule(l.to, l.y - dims.size * 0.32, l.to, l.y + dims.size * 0.32, ' stroke-opacity="0.18"')
      + `<text x="${f1(l.to + dims.side * dims.size * 0.45)}" y="${f1(l.y)}" dy="0.35em" fill="#fff" fill-opacity="0.66" font-family="Montserrat, sans-serif" font-weight="300" font-size="${f1(dims.size)}" text-anchor="${dims.side > 0 ? 'start' : 'end'}">${names[k] || ''}</text>`
    )).join('');
  const body = stones.map((s) => {
    const open = `<g transform="translate(${f1(s.x)} ${f1(s.y)}) rotate(${deg(s.tilt)})">`;
    if (style === 'line') {
      // `non-scaling-stroke` : les courbes de niveau, réduites, gardent la même épaisseur de trait.
      const levels = levelsOf(s, contours, unit).map((l) => (
        `<path d="${s.d}" transform="translate(${f1(l.tx)} ${f1(l.ty)}) scale(${l.sx.toFixed(4)} ${l.sy.toFixed(4)})" fill="none" stroke="#fff" stroke-opacity="0.3" stroke-width="${f1(strokeFor(s, +lw) * 0.7)}" vector-effect="non-scaling-stroke"/>`
      )).join('');
      return `${open}<path d="${s.d}" fill="#000"/>${levels}<path d="${s.d}" fill="none" stroke="#fff" stroke-opacity="${outlineAlpha(s, unit).toFixed(2)}" stroke-width="${f1(strokeFor(s, +lw))}"/></g>`;
    }
    const shade = SHADES.indexOf(shadeOf(s));
    const veins = !grain ? '' : `<g clip-path="url(#clip${s.k})">`
      + s.veins.map((d) => `<path d="${d}" fill="none" stroke="#fff" stroke-opacity="0.11" stroke-width="${f1(lw * 0.8)}"/>`).join('')
      + `<path d="${s.ridge}" fill="none" stroke="#fff" stroke-opacity="0.17" stroke-width="${f1(lw * 0.8)}"/>`
      + s.specks.map(([x, y, r]) => `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(r)}" fill="#fff" fill-opacity="0.2"/>`).join('')
      + '</g>';
    return `${open}<path d="${s.d}" fill="url(#stone${shade})"/>${veins}`
      + `<path d="${s.d}" fill="none" stroke="#fff" stroke-opacity="0.36" stroke-width="${lw}"/></g>`;
  }).join('');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">`
    + `<defs>${defs}</defs><rect width="${W}" height="${H}" fill="#000"/>${strs}${notes}${body}</svg>\n`;
}
