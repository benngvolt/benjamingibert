// Mode « Constellation » : une étoile à quatre branches par note différente jouée, placée à la main sur une photo
// ou une vidéo facultative, et reliée aux autres par des traits très fins. Chaque note fait briller son étoile.
// Comme les autres moteurs, c'est une fonction pure du temps (aperçu = export).

// Pseudo-aléatoire stable dans [0, 1[.
function rnd(a, b) {
  let h = Math.imul(a + 1, 2654435761) ^ Math.imul(b + 7, 40503);
  h = Math.imul(h ^ (h >>> 15), 2246822519);
  h = Math.imul(h ^ (h >>> 13), 3266489917);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// Les notes différentes jouées sur les pistes actives, de la plus grave à la plus aiguë : une étoile chacune.
export function constellationPitches(groups, notes) {
  const set = new Set();
  for (const n of notes) if (groups[n.g].visible) set.add(n.pitch);
  return [...set].sort((a, b) => a - b);
}

// Place de la photo dans un cadre W×H : remplie (rognée) ou entière, puis zoomée et décalée.
export function photoRect(W, H, image, { photoFit = 'cover', photoZoom = 1, photoX = 0, photoY = 0 }) {
  if (!image) return { x: 0, y: 0, w: W, h: H };
  const fit = photoFit === 'contain' ? Math.min : Math.max;
  const scale = fit(W / image.width, H / image.height) * photoZoom;
  const w = image.width * scale, h = image.height * scale;
  return { x: ((W - w) / 2) * (1 + photoX), y: ((H - h) / 2) * (1 + photoY), w, h };
}

// Disposition de départ : les graves en bas, les aigus en haut, étalés en largeur sans se coller.
function scatter(pitches, seed, ratio) {
  const placed = [];
  const n = pitches.length;
  pitches.forEach((pitch, i) => {
    const y = n > 1 ? 0.86 - (0.72 * i) / (n - 1) : 0.5;
    let best = null, bestGap = -1;
    for (let k = 0; k < 8; k++) {
      const cand = [0.14 + 0.72 * rnd(pitch, seed * 31 + k), y + (rnd(pitch, seed * 17 + k + 100) - 0.5) * 0.06];
      let gap = Infinity;
      for (const p of placed) gap = Math.min(gap, Math.hypot((cand[0] - p[0]) * ratio, cand[1] - p[1]));
      if (gap > bestGap) { best = cand; bestGap = gap; }
    }
    placed.push(best);
  });
  return placed;
}

/*
Positions des étoiles dans le cadre, de 0 à 1. `ratio` = largeur / hauteur du cadre.
Une étoile déplacée à la main est mémorisée par rapport à la photo (ou au cadre sans photo) : elle reste sur le même
détail quand on change de format ou qu'on recadre.
*/
export function constellationStars(ratio, pitches, params) {
  const { positions = {}, seed = 1, image = null } = params;
  const rect = photoRect(ratio, 1, image, params);
  const auto = scatter(pitches, seed, ratio);
  return pitches.map((pitch, i) => {
    const saved = positions[pitch];
    if (!saved) return { pitch, x: auto[i][0], y: auto[i][1] };
    return {
      pitch,
      x: clamp((rect.x + saved[0] * rect.w) / ratio, 0.01, 0.99),
      y: clamp(rect.y + saved[1] * rect.h, 0.01, 0.99),
    };
  });
}

// L'inverse : d'un point du cadre (0 à 1) vers la position à mémoriser.
export function frameToSaved(ratio, x, y, params) {
  const rect = photoRect(ratio, 1, params.image || null, params);
  return [(x * ratio - rect.x) / rect.w, (y - rect.y) / rect.h];
}

// Liaisons « proches » : le chemin le plus court qui relie toutes les étoiles (arbre couvrant), comme sur une carte du ciel.
function nearestLinks(stars, ratio) {
  const n = stars.length;
  if (n < 2) return [];
  const links = [];
  const best = new Array(n).fill(Infinity), from = new Array(n).fill(0), done = new Array(n).fill(false);
  let current = 0;
  done[0] = true;
  for (let step = 1; step < n; step++) {
    let next = -1;
    for (let i = 0; i < n; i++) {
      if (done[i]) continue;
      const d = Math.hypot((stars[i].x - stars[current].x) * ratio, stars[i].y - stars[current].y);
      if (d < best[i]) { best[i] = d; from[i] = current; }
      if (next < 0 || best[i] < best[next]) next = i;
    }
    done[next] = true;
    links.push([stars[from[next]].pitch, stars[next].pitch]);
    current = next;
  }
  return links;
}

// Liaisons « mélodie » : deux étoiles sont reliées quand une voix passe de l'une à l'autre.
function melodyLinks(groups) {
  const seen = new Map();
  for (const g of groups) {
    if (!g.visible) continue;
    for (const voice of g.voices) {
      for (let i = 1; i < voice.length; i++) {
        const a = voice[i - 1].pitch, b = voice[i].pitch;
        if (a !== b) seen.set(Math.min(a, b) * 128 + Math.max(a, b), [a, b]);
      }
    }
  }
  return [...seen.values()];
}

export function constellationLinks(ratio, stars, groups, params) {
  if (params.linkMode === 'manual') return params.links || [];
  if (params.linkMode === 'melody') return melodyLinks(groups);
  return nearestLinks(stars, ratio);
}

const rgbOf = (hex) => {
  const v = parseInt(hex.slice(1), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
};
// Couleur à mi-chemin entre le blanc (k = 0) et la couleur (k = 1).
const mix = (c, k) => c.map((v) => Math.round(255 + (v - 255) * k)).join(',');

// Étoile à quatre branches aux flancs creusés ; `thin` près de 1 = branches très effilées.
function starPath(ctx, x, y, r, thin) {
  const k = r * (0.3 - 0.28 * thin);
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x + k, y - k, x + r, y);
  ctx.quadraticCurveTo(x + k, y + k, x, y + r);
  ctx.quadraticCurveTo(x - k, y + k, x - r, y);
  ctx.quadraticCurveTo(x - k, y - k, x, y - r);
  ctx.closePath();
}

// La photo (ou l'image de la vidéo) recadrée et assombrie.
function paintBackground(ctx, W, H, params) {
  const { image, photoLight = 0.55 } = params;
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  const rect = photoRect(W, H, image, params);
  ctx.globalAlpha = photoLight;
  ctx.drawImage(image, rect.x, rect.y, rect.w, rect.h);
  ctx.globalAlpha = 1;
}

// Une photo ne change pas : on la prépare une fois pour toutes les images.
function stillBackground(W, H, params, cache) {
  const { image, photoFit, photoZoom, photoX, photoY, photoLight = 0.55 } = params;
  const key = [W, H, photoFit, photoZoom, photoX, photoY, photoLight].join('|');
  if (cache.bgKey !== key || cache.bgImage !== image) {
    const canvas = cache.bg || document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    paintBackground(canvas.getContext('2d'), W, H, params);
    cache.bg = canvas; cache.bgKey = key; cache.bgImage = image;
  }
  return cache.bg;
}

export function renderConstellation(ctx, W, H, state, cache) {
  const {
    groups, notes, t, image = null,
    size = 1, thin = 0.7, twinkle = 0.4, lineOpacity = 0.45, lineWidth = 1,
    life = 1.4, gain = 1.2, trackColors = false, color = '#ffd39a',
  } = state;
  const unit = Math.min(W, H) / 1080;
  ctx.globalAlpha = 1; ctx.shadowBlur = 0; ctx.globalCompositeOperation = 'source-over';
  if (image?.live) paintBackground(ctx, W, H, state);
  else if (image) ctx.drawImage(stillBackground(W, H, state, cache), 0, 0);
  else { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); }

  const ratio = W / H;
  const pitches = constellationPitches(groups, notes);
  if (!pitches.length) return;
  const stars = constellationStars(ratio, pitches, state);

  // Éclat de chaque étoile à l'instant t : attaque vive, palier tant que la note tient, puis extinction.
  const glow = new Map();
  for (const n of notes) {
    if (n.time > t) break;
    const g = groups[n.g];
    if (!g.visible || t - n.end > life * 4) continue;
    const held = (x) => 0.65 + 0.35 * Math.exp(-x / 0.25);
    const env = t <= n.end ? held(t - n.time) : held(n.end - n.time) * Math.exp(-(t - n.end) / (life * 0.45));
    const level = env * (0.6 + (0.4 * n.vel) / 127);
    if (level > (glow.get(n.pitch)?.level || 0.003)) glow.set(n.pitch, { level, group: g });
  }
  const colorOf = (hit) => rgbOf(trackColors && hit ? hit.group.color : color);

  const at = new Map(stars.map((s) => {
    const hit = glow.get(s.pitch);
    const level = hit ? hit.level : 0;
    return [s.pitch, { x: s.x * W, y: s.y * H, level, rgb: colorOf(hit), r: 20 * unit * size * (1 + 0.6 * level) }];
  }));

  // --- Liaisons : un trait très fin, arrêté avant l'étoile, qui s'éclaire du côté de la note jouée ---
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(0.5, 1.1 * unit * lineWidth);
  for (const [a, b] of constellationLinks(ratio, stars, groups, state)) {
    const p = at.get(a), q = at.get(b);
    if (!p || !q) continue;
    const dx = q.x - p.x, dy = q.y - p.y, len = Math.hypot(dx, dy);
    const gapP = p.r * 0.7, gapQ = q.r * 0.7;
    if (len <= gapP + gapQ) continue;
    const x0 = p.x + (dx / len) * gapP, y0 = p.y + (dy / len) * gapP;
    const x1 = q.x - (dx / len) * gapQ, y1 = q.y - (dy / len) * gapQ;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1);
    ctx.strokeStyle = `rgba(255,255,255,${lineOpacity})`;
    ctx.stroke();
    if (lineOpacity > 0 && (p.level > 0.01 || q.level > 0.01)) {
      const grad = ctx.createLinearGradient(x0, y0, x1, y1);
      grad.addColorStop(0, `rgba(${mix(p.rgb, 0.8)},${Math.min(1, p.level * gain * 0.8)})`);
      grad.addColorStop(1, `rgba(${mix(q.rgb, 0.8)},${Math.min(1, q.level * gain * 0.8)})`);
      ctx.strokeStyle = grad;
      ctx.globalCompositeOperation = 'lighter';
      ctx.stroke();
      ctx.globalCompositeOperation = 'source-over';
    }
  }

  // --- Étoiles : halo, branches, cœur ---
  for (const [pitch, s] of at) {
    const { x, y, level, rgb, r } = s;
    const shimmer = 1 - twinkle * 0.45 * (0.5 + 0.5 * Math.sin(t * (1.3 + 2.2 * rnd(pitch, 3)) + 6.283 * rnd(pitch, 4)));
    const halo = r * (1.6 + 3.2 * level * gain);
    const strength = Math.min(0.85, 0.14 * shimmer + 0.55 * level * gain);
    const grad = ctx.createRadialGradient(x, y, 0, x, y, halo);
    grad.addColorStop(0, `rgba(${mix(rgb, 0.7)},${strength})`);
    grad.addColorStop(0.35, `rgba(${mix(rgb, 1)},${strength * 0.3})`);
    grad.addColorStop(1, `rgba(${mix(rgb, 1)},0)`);
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = grad;
    ctx.fillRect(x - halo, y - halo, halo * 2, halo * 2);
    ctx.globalCompositeOperation = 'source-over';

    ctx.fillStyle = `rgba(${mix(rgb, 0.25 + 0.55 * level)},${Math.min(1, 0.92 * shimmer + level)})`;
    starPath(ctx, x, y, r, thin);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(x, y, r * (0.09 + 0.07 * level), 0, Math.PI * 2); ctx.fill();
  }
}
