// Le fond commun à tous les modèles : noir, ou une photo / une vidéo recadrée, floutée et assombrie.
// Les moteurs de rendu appellent `paintBase` à la place de leur aplat noir, puis dessinent par-dessus.

// Place de la photo dans un cadre W×H : remplie (rognée) ou entière, puis zoomée et décalée.
export function photoRect(W, H, image, { photoFit = 'cover', photoZoom = 1, photoX = 0, photoY = 0 }) {
  if (!image) return { x: 0, y: 0, w: W, h: H };
  const fit = photoFit === 'contain' ? Math.min : Math.max;
  const scale = fit(W / image.width, H / image.height) * photoZoom;
  const w = image.width * scale, h = image.height * scale;
  return { x: ((W - w) / 2) * (1 + photoX), y: ((H - h) / 2) * (1 + photoY), w, h };
}

const resize = (canvas, w, h) => {
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  const c = canvas.getContext('2d');
  c.globalAlpha = 1;
  c.clearRect(0, 0, w, h);
  c.imageSmoothingQuality = 'high';
  return c;
};

/*
Dessine l'image floutée dans `target` (W×H). Le flou se calcule sur une version réduite : le résultat est le même,
en bien plus léger pour une vidéo. Les bords sont d'abord prolongés, sinon ils s'assombriraient.
*/
function drawBlurred(target, W, H, image, rect, radius, layer) {
  const k = Math.min(1, 6 / radius);
  const r = radius * k;
  const w = Math.max(2, Math.round(W * k)), h = Math.max(2, Math.round(H * k));
  const p = Math.ceil(r * 3.5); // marge assez large pour que le flou ne rencontre jamais le vide
  const sharp = layer.sharp || (layer.sharp = document.createElement('canvas'));
  const soft = layer.soft || (layer.soft = document.createElement('canvas'));

  const a = resize(sharp, w + 2 * p, h + 2 * p);
  a.fillStyle = '#000'; a.fillRect(0, 0, sharp.width, sharp.height);
  a.save();
  a.beginPath(); a.rect(p, p, w, h); a.clip();
  a.drawImage(image, p + (rect.x * w) / W, p + (rect.y * h) / H, (rect.w * w) / W, (rect.h * h) / H);
  a.restore();
  a.drawImage(sharp, p, p, 1, h, 0, p, p, h); // bord gauche
  a.drawImage(sharp, p + w - 1, p, 1, h, p + w, p, p, h); // bord droit
  a.drawImage(sharp, 0, p, sharp.width, 1, 0, 0, sharp.width, p); // haut
  a.drawImage(sharp, 0, p + h - 1, sharp.width, 1, 0, p + h, sharp.width, p); // bas

  const b = resize(soft, sharp.width, sharp.height);
  if ('filter' in b) {
    b.filter = `blur(${r}px)`;
    b.drawImage(sharp, 0, 0);
    b.filter = 'none';
  } else {
    // Sans filtre de canevas (Safari) : réduire encore puis agrandir adoucit de la même façon.
    const tiny = layer.tiny || (layer.tiny = document.createElement('canvas'));
    const shrink = Math.max(1, r * 1.6);
    const tw = Math.max(2, Math.round(sharp.width / shrink)), th = Math.max(2, Math.round(sharp.height / shrink));
    resize(tiny, tw, th).drawImage(sharp, 0, 0, tw, th);
    b.drawImage(tiny, 0, 0, soft.width, soft.height);
  }
  target.drawImage(soft, p, p, w, h, 0, 0, W, H);
}

// Un calque par canevas de destination : l'aperçu et l'export ne se gênent pas.
const layers = new WeakMap();

/*
Peint le fond et renvoie son calque (null si c'est le noir), pour qu'un moteur puisse le replacer là où il veut
masquer un trait. Une photo n'est préparée qu'une fois ; une vidéo (`image.live`) change à chaque image.
*/
export function paintBase(ctx, W, H, state) {
  const { image = null, photoFit, photoZoom, photoX, photoY, photoLight = 0.55, photoBlur = 0 } = state;
  if (!image) {
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
    return null;
  }
  let layer = layers.get(ctx);
  if (!layer) {
    layer = { canvas: document.createElement('canvas') };
    layers.set(ctx, layer);
  }
  const key = [W, H, photoFit, photoZoom, photoX, photoY, photoLight, photoBlur].join('|');
  if (image.live || layer.key !== key || layer.image !== image) {
    const { canvas } = layer;
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    const c = canvas.getContext('2d');
    c.globalAlpha = 1;
    c.fillStyle = '#000'; c.fillRect(0, 0, W, H);
    const rect = photoRect(W, H, image, state);
    c.globalAlpha = photoLight;
    // Le rayon suit la taille du cadre : l'aperçu et la vidéo exportée ont le même flou.
    const radius = photoBlur * 0.05 * Math.min(W, H);
    if (radius >= 0.5) drawBlurred(c, W, H, image, rect, radius, layer);
    else c.drawImage(image, rect.x, rect.y, rect.w, rect.h);
    layer.key = key;
    layer.image = image;
  }
  ctx.drawImage(layer.canvas, 0, 0);
  return layer.canvas;
}
