// Fond vidéo (modèle Constellation) : compression dans le navigateur avant tout envoi, aperçu synchronisé sur la
// lecture, et lecture image par image pour l'export. Le moteur de rendu reçoit un canevas, comme pour une photo ;
// `live` lui indique que son contenu change d'une image à l'autre.
import {
  Input, Output, Conversion, Quality, BlobSource, BufferTarget, Mp4OutputFormat, CanvasSink, ALL_FORMATS,
} from 'mediabunny';

// `side` : petit côté maximal ; `bpp` : bits par pixel et par image (la qualité demandée à l'encodeur).
export const VIDEO_QUALITIES = {
  light: { side: 720, bpp: 0.09, perMinute: 20 },
  balanced: { side: 1080, bpp: 0.11, perMinute: 50 },
  high: { side: 1440, bpp: 0.13, perMinute: 110 },
};

const even = (v) => Math.max(2, Math.round(v / 2) * 2);

async function inspect(file) {
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  const track = await input.getPrimaryVideoTrack();
  if (!track || !(await track.canDecode())) throw new Error('unreadable');
  const first = await track.getFirstTimestamp();
  return {
    input,
    track,
    first,
    duration: Math.max(0.001, (await track.computeDuration()) - first),
    width: await track.getDisplayWidth(),
    height: await track.getDisplayHeight(),
  };
}

/*
Réduit une vidéo à un MP4 H.264 raisonnable, sans le son. Une vidéo déjà assez légère est gardée telle quelle :
la recompresser ne ferait que l'abîmer. `signal` permet d'annuler.
*/
export async function compressVideo(file, quality, { onProgress, signal } = {}) {
  const { side, bpp } = VIDEO_QUALITIES[quality] || VIDEO_QUALITIES.balanced;
  const { input, track, duration, width, height } = await inspect(file);
  const sourceFps = (await track.computePacketStats(120)).averagePacketRate || 30;
  const fps = Math.min(30, sourceFps);
  const scale = Math.min(1, side / Math.min(width, height));
  const outWidth = even(width * scale), outHeight = even(height * scale);
  const bitrate = Math.round(outWidth * outHeight * fps * bpp);

  const playsEverywhere = /\.mp4$/i.test(file.name) && (await track.getCodec()) === 'avc';
  if (playsEverywhere && scale === 1 && (file.size * 8) / duration <= bitrate * 1.15) return { file, kept: true };

  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() });
  const conversion = await Conversion.init({
    input,
    output,
    video: {
      width: outWidth,
      height: outHeight,
      fit: 'fill',
      codec: 'avc',
      quality: new Quality({ bitrate }),
      keyFrameInterval: 1, // des images clés rapprochées : on se déplace vite dans la vidéo
      forceTranscode: true,
      allowRotationMetadata: false,
      ...(sourceFps > 30.5 ? { frameRate: 30 } : {}),
    },
    audio: { discard: true },
  });
  if (!conversion.isValid) throw new Error('unreadable');
  conversion.onProgress = onProgress;
  const cancel = () => conversion.cancel();
  signal?.addEventListener('abort', cancel);
  try {
    signal?.throwIfAborted();
    await conversion.execute();
  } finally {
    signal?.removeEventListener('abort', cancel);
  }

  // Une source déjà très bien compressée peut ressortir plus lourde : autant la garder.
  if (playsEverywhere && output.target.buffer.byteLength >= file.size) return { file, kept: true };
  const name = file.name.replace(/\.[^.]+$/, '') + '.mp4';
  return { file: new File([output.target.buffer], name, { type: 'video/mp4' }), kept: false };
}

// ---------- Aperçu ----------

export async function openVideo(file) {
  const video = document.createElement('video');
  video.muted = true;
  video.loop = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.src = URL.createObjectURL(file);
  try {
    await new Promise((resolve, reject) => {
      video.onloadeddata = resolve;
      video.onerror = () => reject(new Error('unreadable'));
    });
  } catch (error) {
    URL.revokeObjectURL(video.src);
    throw error;
  }
  const canvas = document.createElement('canvas');
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  canvas.getContext('2d').drawImage(video, 0, 0);
  canvas.live = true;
  canvas.video = video;
  canvas.file = file;
  return canvas;
}

export function closeVideo(canvas) {
  const video = canvas?.video;
  if (!video) return;
  video.pause();
  URL.revokeObjectURL(video.src);
}

/*
Cale la vidéo sur l'instant `time` (secondes réelles ; elle boucle si le morceau est plus long) et recopie l'image
affichée dans le canevas. Elle joue tant que le temps avance, et s'arrête avec lui.
*/
export function syncVideo(canvas, time) {
  const video = canvas?.video;
  if (!video) return;
  const now = performance.now();
  const sync = canvas.sync || (canvas.sync = { time: -1, changed: 0, advancing: false });
  if (time !== sync.time) {
    sync.advancing = time > sync.time && time - sync.time < 0.5; // un saut n'est pas une lecture
    sync.time = time;
    sync.changed = now;
  }
  const duration = video.duration || 1;
  const target = time % duration;
  const gap = Math.min(Math.abs(video.currentTime - target), duration - Math.abs(video.currentTime - target));
  if (sync.advancing && now - sync.changed < 150) {
    if (gap > 0.3) video.currentTime = target;
    if (video.paused) video.play().catch(() => {});
  } else {
    if (!video.paused) video.pause();
    if (gap > 0.03 && !video.seeking) video.currentTime = target;
  }
  // Si plus personne n'affiche ce fond (autre modèle, autre écran), la vidéo ne tourne pas dans le vide.
  clearTimeout(sync.watchdog);
  sync.watchdog = setTimeout(() => video.pause(), 300);
  if (video.readyState >= 2) canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
}

// ---------- Export ----------

// Les images exactes de la vidéo, une par image exportée (`next` avance d'un cran dans le canevas `image`).
export async function createFrameReader(file, frameCount, frameDuration) {
  const { track, first, duration, width, height } = await inspect(file);
  const sink = new CanvasSink(track, { poolSize: 2 });
  const frames = sink.canvasesAtTimestamps((function* times() {
    for (let i = 0; i < frameCount; i++) yield first + ((i * frameDuration) % duration);
  }()));
  const image = document.createElement('canvas');
  image.width = width;
  image.height = height;
  image.live = true;
  const ctx = image.getContext('2d');
  return {
    image,
    async next() {
      const { value } = await frames.next();
      if (value) ctx.drawImage(value.canvas, 0, 0, width, height);
    },
    close: () => frames.return(),
  };
}
