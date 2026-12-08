// Un seul point d'entrée pour dessiner n'importe quel modèle : l'aperçu, l'export et le montage passent par ici,
// un visuel assemblé est donc dessiné exactement comme dans son atelier.
import { renderFrame } from './renderFrame';
import { renderIris } from './renderIris';
import { renderSnow } from './renderSnow';
import { renderFlute } from './renderFlute';
import { renderPebbles } from './renderPebbles';
import { renderMountain } from './renderMountain';
import { renderConstellation } from './renderConstellation';
import { renderGemstones } from './renderGemstones';

/*
`settings` : les réglages du modèle tels que son moteur les attend.
`cache` : un objet vide, à garder d'une image à l'autre pour un même canevas.
`backdrop` : photo ou vidéo de fond ; sans elle, le fond est noir.
*/
export function renderVisual(ctx, W, H, { mode, song, t, head, settings = {}, customImages = [], backdrop }, cache) {
  const base = { groups: song.groups, notes: song.notes, t };
  const ranged = { ...base, lo: song.lo, hi: song.hi };
  const own = cache[mode] || (cache[mode] = mode === 'notes' ? [] : {});

  if (mode === 'iris') renderIris(ctx, W, H, { ...ranged, head, ...settings, ...backdrop }, own);
  else if (mode === 'flute') renderFlute(ctx, W, H, { ...ranged, ...settings, ...backdrop }, own);
  else if (mode === 'snow') renderSnow(ctx, W, H, { ...ranged, ...settings, ...backdrop }, own);
  else if (mode === 'pebbles') renderPebbles(ctx, W, H, { ...base, ...settings, ...backdrop }, own);
  else if (mode === 'bunch') renderMountain(ctx, W, H, { ...base, ...settings, ...backdrop }, own);
  else if (mode === 'constellation') renderConstellation(ctx, W, H, { ...base, ...settings, ...backdrop });
  else if (mode === 'gemstones') renderGemstones(ctx, W, H, { ...base, ...settings, ...backdrop }, own);
  else {
    const { secondsVisible, noteSize, spread, lines, steps, glow, trail, whiteLine, playheadLine, shape, tint, spinSpeed = 0 } = settings;
    renderFrame(ctx, W, H, {
      ...ranged, secs: secondsVisible, head, size: noteSize, spread, lines, steps, glow, trail, whiteLine, playheadLine,
      shape, tint, customImages, spin: spinSpeed * Math.PI / 180, ...backdrop,
    }, own);
  }
}

// Chaque modèle met un moment à s'éteindre après la dernière note : [percussions ignorées, repère, durée de l'extinction].
const TAILS = {
  iris: [true, 'time', (s) => s.life],
  snow: [true, 'end', (s) => s.decay * 3],
  flute: [true, 'end', (s) => s.life * 3],
  pebbles: [true, 'end', (s) => s.life * 2],
  bunch: [false, 'time', (s) => s.decay * 4],
  constellation: [false, 'end', (s) => s.life * 2],
  gemstones: [false, 'end', (s) => s.life * 2.5],
};

// Secondes réelles à ajouter à `duration` pour voir la fin de l'animation.
export function visualTail(mode, song, settings, rate, duration) {
  if (!TAILS[mode] || !settings) return 0;
  const [melodicOnly, mark, fade] = TAILS[mode];
  let last = 0;
  for (const n of song.notes) {
    const g = song.groups[n.g];
    if (g.visible && !(melodicOnly && g.drums) && n[mark] > last) last = n[mark];
  }
  return Math.max(0, (last + fade(settings)) / (rate || 1) - duration);
}
