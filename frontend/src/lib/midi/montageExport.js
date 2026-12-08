// Export MP4 d'un montage, image par image (voir offlineExport.js).
import { Output, Mp4OutputFormat, BufferTarget, CanvasSource, AudioBufferSource, QUALITY_HIGH } from 'mediabunny';
import { drawMontage } from './montage';
import { scheduleMontageAudio, montageHasSound } from './montageAudio';
import { createFrameReader } from './backgroundVideo';

const FPS = 30;
const SAMPLE_RATE = 44100;

async function renderAudio(montage) {
  const ctx = new OfflineAudioContext(2, Math.max(1, Math.ceil(montage.total * SAMPLE_RATE)), SAMPLE_RATE);
  scheduleMontageAudio(ctx, montage, 0, 0).tick(Infinity);
  return ctx.startRendering();
}

// `montage` : { clips, visuals, total, backdrop, ratios }. Renvoie le fichier, ou null si l'export est annulé.
export async function exportMontage(montage, { width, height, cancelRef, onProgress }) {
  let output = null;
  let video = null;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    output = new Output({ format: new Mp4OutputFormat(), target: new BufferTarget() });
    const videoSource = new CanvasSource(canvas, { codec: 'avc', quality: QUALITY_HIGH });
    output.addVideoTrack(videoSource, { frameRate: FPS });
    let audioSource = null;
    if (montageHasSound(montage)) {
      audioSource = new AudioBufferSource({ codec: 'aac', quality: QUALITY_HIGH, transform: { numberOfChannels: 2, sampleRate: SAMPLE_RATE } });
      output.addAudioTrack(audioSource);
    }
    await output.start();

    const frames = Math.max(1, Math.round(montage.total * FPS));
    const { backdrop } = montage;
    if (backdrop?.image?.live) video = await createFrameReader(backdrop.image.file, frames, 1 / FPS);
    const cache = {};
    for (let i = 0; i < frames; i++) {
      if (cancelRef?.current) { await output.cancel(); output = null; return null; }
      if (video) await video.next();
      drawMontage(ctx, width, height, { ...montage, T: i / FPS, backdrop: video ? { ...backdrop, image: video.image } : backdrop }, cache);
      await videoSource.add(i / FPS, 1 / FPS);
      onProgress?.(Math.min(0.9, ((i + 1) / frames) * 0.9));
    }
    videoSource.close();

    if (audioSource) {
      await audioSource.add(await renderAudio(montage));
      audioSource.close();
    }
    await output.finalize();
    const blob = new Blob([output.target.buffer], { type: 'video/mp4' });
    output = null;
    return blob;
  } finally {
    if (output) { try { await output.cancel(); } catch { /* déjà arrêté */ } }
    if (video) await video.close();
  }
}
