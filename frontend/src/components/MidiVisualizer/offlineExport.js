// Export vidéo "hors-ligne" (image par image, pas de capture temps réel). Contrairement à
// videoExport.js (canvas.captureStream + MediaRecorder, qui capture de façon opportuniste et produit
// un fichier à frame rate variable), ici chaque frame est calculée pour un instant `t` précis, encodée
// via WebCodecs (mediabunny) et écrite à un timestamp exact : le fichier de sortie est donc à frame
// rate réellement constant, lisible sans réencodage dans un logiciel de montage comme After Effects.
// Module isolé, réservé à l'outil privé /midigen — jamais importé par MidiVisualizer.js.
import { Output, Mp4OutputFormat, BufferTarget, CanvasSource, AudioBufferSource, QUALITY_HIGH } from 'mediabunny';
import { loadMidiSources, prepareGroups, applyStyling, computeRange } from '../../lib/midi/song';
import { renderFrame } from '../../lib/midi/renderFrame';
import { renderIris } from '../../lib/midi/renderIris';
import { renderSnow } from '../../lib/midi/renderSnow';
import { renderFlute } from '../../lib/midi/renderFlute';
import { renderPebbles } from '../../lib/midi/renderPebbles';
import { renderMountain } from '../../lib/midi/renderMountain';
import { renderConstellation } from '../../lib/midi/renderConstellation';
import { renderGemstones } from '../../lib/midi/renderGemstones';
import { createFrameReader } from '../../lib/midi/backgroundVideo';
import { loadCustomShapeImages } from '../../lib/midi/customSprite';
import { buildSynthGraph, scheduleNote } from '../../lib/midi/synth';

const FPS = 30;

export function offlineExportSupported() {
  return typeof window !== 'undefined' && !!window.VideoEncoder && !!window.AudioEncoder;
}

// Une note s'entend si sa piste est active (par défaut : les pistes mélodiques).
const isHeard = (g, override) => (override ? override.visible : !g.drums);

function hasAudibleNotes(song, tracks) {
  return song.notes.some((n) => isHeard(song.groups[n.g], tracks && tracks[n.g]));
}

// Décode le fichier audio et en extrait exactement la fenêtre [offset, offset+duration] : l'export
// doit démarrer pile au même instant que l'aperçu (qui saute directement à `offset` avant de jouer).
async function decodeAudioWindow(audioFile, offset, duration, totalDuration) {
  const arrBuf = await audioFile.arrayBuffer();
  const actx = new (window.AudioContext || window.webkitAudioContext)();
  let decoded;
  try { decoded = await actx.decodeAudioData(arrBuf); } finally { actx.close(); }
  const sr = decoded.sampleRate;
  const startSample = Math.max(0, Math.floor(offset * sr));
  const frameCount = Math.max(1, Math.floor(duration * sr));
  // Le buffer peut être plus long que la fenêtre (fin de l'export) : la suite reste silencieuse.
  const out = new AudioBuffer({ length: Math.max(frameCount, Math.floor(totalDuration * sr)), numberOfChannels: decoded.numberOfChannels, sampleRate: sr });
  for (let ch = 0; ch < decoded.numberOfChannels; ch++) {
    const src = decoded.getChannelData(ch).subarray(startSample, startSample + frameCount);
    out.getChannelData(ch).set(src);
  }
  return out;
}

// Rejoue le synthé dans un OfflineAudioContext, avec exactement la même planification que
// startLocalClock() dans Midigen.js (mêmes notes, même conversion temps MIDI -> temps réel via `rate`).
async function renderSynthOffline(song, tracks, rate, duration, allDrums) {
  const sr = 44100;
  const octx = new OfflineAudioContext(2, Math.max(1, Math.ceil(duration * sr)), sr);
  const master = buildSynthGraph(octx);
  for (const n of song.notes) {
    const g = song.groups[n.g];
    if (!isHeard(g, tracks && tracks[n.g])) continue;
    const when = n.time / (rate || 1);
    if (when >= duration) continue;
    scheduleNote(octx, master, n, when, allDrums || g.drums);
  }
  return octx.startRendering();
}

// `cancelRef` : objet { current: false } — le mettre à true depuis l'appelant annule l'export en cours.
export async function exportVideoOffline({
  midiSources, palette, tracks, format, width, height, fps = FPS,
  shape, customShapeSrcs, tint, secondsVisible, headPosition, noteSize, spread, lines, steps, glow, trail, whiteLine, playheadLine, spinSpeed, mode, iris, snow, flute, pebbles, bunch, constellation, gemstones, backdrop,
  rate, duration, offset, audioFile, synthEnabled,
  cancelRef, onProgress, onDone, onError,
}) {
  let output = null;
  let video = null; // fond vidéo, lu image par image
  try {
    const { groups: rawGroups } = await loadMidiSources(midiSources);
    const prepared = prepareGroups(rawGroups);
    applyStyling(prepared.groups, palette, tracks);
    const range = computeRange(prepared.groups);
    const song = { groups: prepared.groups, notes: prepared.notes, lo: range.lo, hi: range.hi };
    const customImages = customShapeSrcs && customShapeSrcs.length ? await loadCustomShapeImages(customShapeSrcs) : [];

    // Fin d'export : en mode irisation, la vidéo se prolonge jusqu'à ce que l'onde de la dernière note ait
    // fini de se propager et de s'éteindre (sa durée de vie = « persistance », convertie en temps réel).
    let tail = 0;
    if (mode === 'iris' && iris) {
      let lastOnset = 0;
      for (const n of song.notes) {
        const g = song.groups[n.g];
        if (g.visible && !g.drums && n.time > lastOnset) lastOnset = n.time;
      }
      tail = Math.max(0, (lastOnset + iris.life) / (rate || 1) - duration);
    }
    if (mode === 'snow' && snow) {
      // La dernière note a besoin de temps pour s'éteindre (3 × la durée d'extinction choisie).
      let lastEnd = 0;
      for (const n of song.notes) {
        const g = song.groups[n.g];
        if (g.visible && !g.drums && n.end > lastEnd) lastEnd = n.end;
      }
      tail = Math.max(0, (lastEnd + snow.decay * 3) / (rate || 1) - duration);
    }
    if (mode === 'flute' && flute) {
      // Le dernier trait de lumière met un moment à s'éteindre (3 × la persistance choisie).
      let lastEnd = 0;
      for (const n of song.notes) {
        const g = song.groups[n.g];
        if (g.visible && !g.drums && n.end > lastEnd) lastEnd = n.end;
      }
      tail = Math.max(0, (lastEnd + flute.life * 3) / (rate || 1) - duration);
    }
    if (mode === 'pebbles' && pebbles) {
      // La dernière pierre frappée met un moment à s'éteindre.
      let lastEnd = 0;
      for (const n of song.notes) {
        const g = song.groups[n.g];
        if (g.visible && !g.drums && n.end > lastEnd) lastEnd = n.end;
      }
      tail = Math.max(0, (lastEnd + pebbles.life * 2) / (rate || 1) - duration);
    }
    if (mode === 'bunch' && bunch) {
      let lastOnset = 0;
      for (const n of song.notes) if (song.groups[n.g].visible && n.time > lastOnset) lastOnset = n.time;
      tail = Math.max(0, (lastOnset + bunch.decay * 4) / (rate || 1) - duration);
    }
    if (mode === 'constellation' && constellation) {
      let lastEnd = 0;
      for (const n of song.notes) if (song.groups[n.g].visible && n.end > lastEnd) lastEnd = n.end;
      tail = Math.max(0, (lastEnd + constellation.life * 2) / (rate || 1) - duration);
    }
    if (mode === 'gemstones' && gemstones) {
      // La dernière pierre finit de bouger.
      let lastEnd = 0;
      for (const n of song.notes) if (song.groups[n.g].visible && n.end > lastEnd) lastEnd = n.end;
      tail = Math.max(0, (lastEnd + gemstones.life * 2.5) / (rate || 1) - duration);
    }
    const totalDuration = duration + tail;

    const willHaveAudio = !!audioFile || (synthEnabled && hasAudibleNotes(song, tracks));
    // Décodage/rendu de l'audio en parallèle du rendu vidéo (indépendants l'un de l'autre).
    const audioPromise = audioFile
      ? decodeAudioWindow(audioFile, offset, duration, totalDuration)
      : (willHaveAudio ? renderSynthOffline(song, tracks, rate, totalDuration, mode === 'bunch' && bunch.drumSound) : Promise.resolve(null));

    const canvas = document.createElement('canvas');
    canvas.width = width; canvas.height = height;
    const ctx = canvas.getContext('2d');
    const spriteCache = [];
    const irisCache = {};
    const snowCache = {};
    const fluteCache = {};
    const pebblesCache = {};
    const bunchCache = {};
    const gemstonesCache = {};

    output = new Output({ format: new Mp4OutputFormat(), target: new BufferTarget() });
    const videoSource = new CanvasSource(canvas, { codec: 'avc', quality: QUALITY_HIGH });
    output.addVideoTrack(videoSource, { frameRate: fps });
    let audioSource = null;
    if (willHaveAudio) {
      // `transform` normalise vers un taux d'échantillonnage/nombre de canaux standard avant
      // l'encodage AAC : certains fichiers sources (mono, taux d'échantillonnage inhabituel comme
      // 16 kHz) font échouer l'encodeur si on les lui passe tels quels.
      audioSource = new AudioBufferSource({
        codec: 'aac',
        quality: QUALITY_HIGH,
        transform: { numberOfChannels: 2, sampleRate: 44100 },
      });
      output.addAudioTrack(audioSource);
    }
    await output.start();

    const totalFrames = Math.max(1, Math.round(totalDuration * fps));
    const frameDur = 1 / fps;
    if (backdrop?.image?.live) video = await createFrameReader(backdrop.image.file, totalFrames, frameDur);
    for (let i = 0; i < totalFrames; i++) {
      if (cancelRef && cancelRef.current) { await output.cancel(); onDone && onDone({ cancelled: true }); return; }
      const elapsedReal = i * frameDur;
      const t = elapsedReal * (rate || 1);
      if (video) await video.next();
      const under = video ? { ...backdrop, image: video.image } : backdrop;
      if (mode === 'iris') {
        renderIris(ctx, width, height, {
          groups: song.groups, notes: song.notes, t, lo: song.lo, hi: song.hi, head: headPosition, ...iris, ...under,
        }, irisCache);
      } else if (mode === 'flute') {
        renderFlute(ctx, width, height, {
          groups: song.groups, notes: song.notes, t, lo: song.lo, hi: song.hi, ...flute, ...under,
        }, fluteCache);
      } else if (mode === 'pebbles') {
        renderPebbles(ctx, width, height, {
          groups: song.groups, notes: song.notes, t, ...pebbles, ...under,
        }, pebblesCache);
      } else if (mode === 'bunch') {
        renderMountain(ctx, width, height, {
          groups: song.groups, notes: song.notes, t, ...bunch, ...under,
        }, bunchCache);
      } else if (mode === 'constellation') {
        renderConstellation(ctx, width, height, {
          groups: song.groups, notes: song.notes, t, ...constellation, ...under,
        });
      } else if (mode === 'gemstones') {
        renderGemstones(ctx, width, height, {
          groups: song.groups, notes: song.notes, t, ...gemstones, ...under,
        }, gemstonesCache);
      } else if (mode === 'snow') {
        renderSnow(ctx, width, height, {
          groups: song.groups, notes: song.notes, t, lo: song.lo, hi: song.hi, ...snow, ...under,
        }, snowCache);
      } else {
        renderFrame(ctx, width, height, {
          groups: song.groups, notes: song.notes, t,
          lo: song.lo, hi: song.hi, secs: secondsVisible, head: headPosition,
          size: noteSize, spread, lines, steps, glow, trail, whiteLine, playheadLine, shape, tint, customImages, spin: (spinSpeed || 0) * Math.PI / 180, ...under,
        }, spriteCache);
      }
      await videoSource.add(elapsedReal, frameDur);
      if (onProgress) onProgress(Math.min(0.9, (i + 1) / totalFrames * 0.9));
    }
    videoSource.close();

    if (audioSource) {
      const audioBuffer = await audioPromise;
      if (audioBuffer) await audioSource.add(audioBuffer);
      audioSource.close();
    }
    if (onProgress) onProgress(0.95);

    await output.finalize();
    const blob = new Blob([output.target.buffer], { type: 'video/mp4' });
    const names = { notes: 'midi', iris: 'irisation', snow: 'snowflake', bunch: 'mountain' };
    const filename = `visuel-${names[mode] || mode}-${format}.mp4`;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    if (onProgress) onProgress(1);
    onDone && onDone({ cancelled: false });
  } catch (e) {
    if (output) { try { await output.cancel(); } catch (e2) { /* déjà arrêté */ } }
    onError && onError('Échec de l’export : ' + (e && e.message ? e.message : String(e)));
  } finally {
    if (video) await video.close();
  }
}
