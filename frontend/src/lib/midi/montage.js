// Montage : plusieurs visuels dans un même cadre, côte à côte ou superposés, chacun avec son moment d'entrée.
// Comme les moteurs, tout se déduit du temps et des réglages : l'aperçu et l'export sont identiques.
import { paintBase } from './backdrop';
import { renderVisual } from './renderVisual';

// Une place par défaut : au centre, aussi grand que possible.
export const NEW_CLIP = { x: 0.5, y: 0.5, size: 1, format: null, blend: 'screen', opacity: 1, start: 0, fadeIn: 0, fadeOut: 0, end: 'stay', volume: 1 };

/*
Le rectangle d'un clip dans un cadre W×H. (x, y) : son centre, de 0 à 1 ; `size` 1 : le visuel entier tient tout
juste dans le cadre. `ratios` associe chaque format à sa largeur / hauteur.
*/
export function clipBox(clip, visual, W, H, ratios) {
  const ratio = ratios[clip.format || visual.format];
  const h = Math.min(H, W / ratio) * clip.size;
  const w = h * ratio;
  return { x: clip.x * W - w / 2, y: clip.y * H - h / 2, w, h };
}

// Longueur du montage : la fin du dernier clip. Un clip en boucle ne l'allonge pas, il tourne tant que ça dure.
export function montageDuration(clips, visuals) {
  const placed = clips.filter((c) => visuals[c.animation]);
  const fixed = placed.filter((c) => c.end !== 'loop');
  const ends = (fixed.length ? fixed : placed).map((c) => c.start + visuals[c.animation].duration + visuals[c.animation].tail);
  return ends.length ? Math.max(...ends) : 1;
}

// Quand un clip quitte la scène (la fin du montage, sauf s'il disparaît à sa propre fin).
export const clipEnd = (clip, visual, total) => (
  clip.end === 'hide' ? Math.min(total, clip.start + visual.duration + visual.tail) : total
);

// Visibilité d'un clip à l'instant T (0 : absent), fondus compris.
export function clipLevel(clip, visual, T, total) {
  const end = clipEnd(clip, visual, total);
  if (T < clip.start || (clip.end === 'hide' && T >= end)) return 0;
  const fadeIn = clip.fadeIn > 0 ? Math.min(1, (T - clip.start) / clip.fadeIn) : 1;
  const fadeOut = clip.fadeOut > 0 ? Math.min(1, Math.max(0, end - T) / clip.fadeOut) : 1;
  return fadeIn * fadeOut;
}

/*
Dessine le montage à l'instant T. Chaque visuel est rendu à part, à la taille de sa case, puis posé sur le cadre ;
en fusion « lumière », son noir est transparent. `cache` se garde d'une image à l'autre ; `frozen` désigne un clip
en cours de redimensionnement, qu'on étire sans le recalculer.
*/
export function drawMontage(ctx, W, H, { clips, visuals, T, total, backdrop, ratios, frozen = null }, cache) {
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  paintBase(ctx, W, H, backdrop || {});
  for (const clip of clips) {
    const visual = visuals[clip.animation];
    if (!visual) continue;
    const level = clipLevel(clip, visual, T, total) * clip.opacity;
    if (level <= 0.001) continue;
    const box = clipBox(clip, visual, W, H, ratios);
    const layer = cache[clip.key] || (cache[clip.key] = { canvas: document.createElement('canvas'), own: {}, visual });
    // Le visuel a été rechargé : ses calques ne valent plus.
    if (layer.visual !== visual) { layer.own = {}; layer.visual = visual; }
    const w = Math.max(2, Math.round(box.w)), h = Math.max(2, Math.round(box.h));
    const { canvas } = layer;
    if (frozen !== clip.key && (canvas.width !== w || canvas.height !== h)) { canvas.width = w; canvas.height = h; }
    const local = T - clip.start;
    renderVisual(canvas.getContext('2d'), canvas.width, canvas.height, {
      mode: visual.mode,
      song: visual.song,
      t: (clip.end === 'loop' ? local % visual.duration : local) * visual.rate,
      head: visual.head,
      settings: visual.settings,
      customImages: visual.customImages,
    }, layer.own);
    ctx.save();
    ctx.globalAlpha = level;
    ctx.globalCompositeOperation = clip.blend === 'normal' ? 'source-over' : 'screen';
    ctx.drawImage(canvas, box.x, box.y, box.w, box.h);
    ctx.restore();
  }
}
